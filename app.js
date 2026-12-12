// =========================================================
// Constants & Music Helpers
// =========================================================
const NOTE_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const DEGREE_NAMES = ["1", "b2", "2", "b3", "3", "4", "#4", "5", "b6", "6", "b7", "7"];

const MAJOR_DEGREES = [
  { semitones: 2,  name: "2", spoken: "2" },
  { semitones: 4,  name: "3", spoken: "3" },
  { semitones: 5,  name: "4", spoken: "4" },
  { semitones: 7,  name: "5", spoken: "5" },
  { semitones: 9,  name: "6", spoken: "6" },
  { semitones: 11, name: "7", spoken: "7" },
  { semitones: 12, name: "1", spoken: "1" }
];

const ROUNDS_PER_KEY = 5;

function midiToNoteName(midi) {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function semitoneToDegree(semitones) {
  return DEGREE_NAMES[((semitones % 12) + 12) % 12];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// =========================================================
// Shared Audio Bus, Instruments & Drone
// =========================================================
let audioCtx = null;
let masterBus = null;
let bassOutput = null;
let chordOutput = null;

let bassInstrument = null;
let loadedBassName = null;
let chordInstrument = null;

let droneNodes = null;
let activeVoices = [];
let wakeLock = null;

const instrumentSelect = document.getElementById("instrumentSelect");
const phaseText = document.getElementById("phaseText");
const melodyStatus = document.getElementById("melodyStatus");

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.005, now);
    compressor.release.setValueAtTime(0.15, now);

    const limiter = audioCtx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-2, now);
    limiter.knee.setValueAtTime(0, now);
    limiter.ratio.setValueAtTime(20, now);
    limiter.attack.setValueAtTime(0.001, now);
    limiter.release.setValueAtTime(0.05, now);

    masterBus = audioCtx.createGain();
    masterBus.gain.setValueAtTime(0.9, now);

    bassOutput = audioCtx.createGain();
    bassOutput.gain.setValueAtTime(2.2, now);

    chordOutput = audioCtx.createGain();
    chordOutput.gain.setValueAtTime(0.9, now);

    bassOutput.connect(compressor);
    chordOutput.connect(compressor);
    masterBus.connect(compressor);
    compressor.connect(limiter);
    limiter.connect(audioCtx.destination);
  }
  return audioCtx;
}

async function ensureInstruments(needChords = false) {
  ensureAudioContext();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const desiredBass = instrumentSelect.value;
  const needBass = !bassInstrument || loadedBassName !== desiredBass;
  const needEp = needChords && !chordInstrument;

  if (needBass || needEp) {
    phaseText.textContent = "Loading instruments...";
    melodyStatus.textContent = "Loading instruments...";
    toggleBtn.disabled = true;
    melodyPlayBtn.disabled = true;
  }

  if (needBass) {
    bassInstrument = await Soundfont.instrument(audioCtx, desiredBass, {
      soundfont: "MusyngKite",
      destination: bassOutput
    });
    loadedBassName = desiredBass;
  }

  if (needEp) {
    chordInstrument = await Soundfont.instrument(audioCtx, "electric_piano_1", {
      soundfont: "MusyngKite",
      destination: chordOutput
    });
  }

  toggleBtn.disabled = false;
  melodyPlayBtn.disabled = false;
  return { bass: bassInstrument, chords: chordInstrument };
}

function trackVoice(voice) {
  if (voice && typeof voice.stop === "function") {
    activeVoices.push(voice);
  }
}

function stopActiveVoices() {
  activeVoices.forEach((v) => {
    try { v.stop(); } catch {}
  });
  activeVoices = [];
}

function startDrone(midi) {
  ensureAudioContext();
  if (droneNodes && droneNodes.midi === midi) return;
  stopDrone();

  const now = audioCtx.currentTime;
  const rootFreq = midiToFreq(midi);

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(380, now);

  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(0.18, now + 0.6);

  filter.connect(masterGain);
  masterGain.connect(masterBus || audioCtx.destination);

  const specs = [
    { type: "sine",     freq: rootFreq,         gain: 0.7 },
    { type: "triangle", freq: rootFreq * 1.002, gain: 0.25 },
    { type: "sine",     freq: rootFreq * 1.5,   gain: 0.18 }
  ];

  const oscs = specs.map((s) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = s.type;
    osc.frequency.setValueAtTime(s.freq, now);
    g.gain.setValueAtTime(s.gain, now);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    return osc;
  });

  droneNodes = { midi, masterGain, oscs };
}

function stopDrone() {
  if (!droneNodes || !audioCtx) return;
  const { masterGain, oscs } = droneNodes;
  droneNodes = null;
  const now = audioCtx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(masterGain.gain.value, now);
  masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
  setTimeout(() => {
    oscs.forEach((o) => {
      try { o.stop(); } catch {}
    });
  }, 400);
}

function speak(text) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    const voices = window.speechSynthesis.getVoices();
    const enVoice =
      voices.find((v) => v.lang === "en-US") ||
      voices.find((v) => v.lang.startsWith("en"));
    if (enVoice) utter.voice = enVoice;
    utter.rate = 1.0;
    utter.volume = 0.65;
    utter.onend = resolve;
    utter.onerror = resolve;
    window.speechSynthesis.speak(utter);
  });
}

async function acquireWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {}
}

async function releaseWakeLock() {
  if (!wakeLock) return;
  try {
    await wakeLock.release();
  } catch {}
  wakeLock = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && (isRunning || melodyPlaying)) {
    acquireWakeLock();
  }
});

// =========================================================
// Tab Switching
// =========================================================
const tabPocket = document.getElementById("tabPocket");
const tabMelody = document.getElementById("tabMelody");
const pocketView = document.getElementById("pocketView");
const melodyView = document.getElementById("melodyView");

let activeTab = "pocket";

function switchTab(tab) {
  if (activeTab === tab) return;
  if (isRunning) stopLoop();
  if (melodyPlaying || droneNodes) pauseMelody(false);
  activeTab = tab;

  const isPocket = tab === "pocket";
  tabPocket.classList.toggle("active", isPocket);
  tabMelody.classList.toggle("active", !isPocket);
  tabPocket.setAttribute("aria-selected", String(isPocket));
  tabMelody.setAttribute("aria-selected", String(!isPocket));
  pocketView.classList.toggle("hidden", !isPocket);
  melodyView.classList.toggle("hidden", isPocket);

  if (!isPocket && currentBuiltInIndex === -1 && !customMidi) {
    loadBuiltInMelody(null, false);
  }
}

tabPocket.addEventListener("click", () => switchTab("pocket"));
tabMelody.addEventListener("click", () => switchTab("melody"));

// =========================================================
// Pocket Mode
// =========================================================
const answerText = document.getElementById("answerText");
const toggleBtn = document.getElementById("toggleBtn");
const tonicSelect = document.getElementById("tonicSelect");
const droneSelect = document.getElementById("droneSelect");
const gapSelect = document.getElementById("gapSelect");

let isRunning = false;
let runId = 0;
let lastDegree = null;
let currentExercise = null;
let currentTonic = null;
let roundsInKey = 0;

function pickTonicMidi() {
  const val = tonicSelect.value;
  if (val !== "random") {
    currentTonic = parseInt(val, 10);
    roundsInKey = 0;
    return currentTonic;
  }
  if (currentTonic === null || roundsInKey >= ROUNDS_PER_KEY) {
    const pool = [40, 41, 42, 43, 44, 45, 46, 47, 48].filter((n) => n !== currentTonic);
    currentTonic = pool[Math.floor(Math.random() * pool.length)];
    roundsInKey = 0;
  }
  roundsInKey += 1;
  return currentTonic;
}

tonicSelect.addEventListener("change", () => {
  currentTonic = null;
  roundsInKey = 0;
});

droneSelect.addEventListener("change", () => {
  if (!isRunning) return;
  if (droneSelect.value === "on" && currentTonic !== null) {
    startDrone(currentTonic);
  } else {
    stopDrone();
  }
});

function pickDegree() {
  const candidates = MAJOR_DEGREES.filter((d) => d !== lastDegree);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastDegree = chosen;
  return chosen;
}

async function runLoop(currentRunId) {
  try {
    const { bass } = await ensureInstruments(false);
    if (!isRunning || currentRunId !== runId) return;

    while (isRunning && currentRunId === runId) {
      if (!currentExercise) {
        const tonic = pickTonicMidi();
        const degree = pickDegree();
        const base = tonic + degree.semitones;
        const rawCandidates =
          degree.semitones === 12
            ? [tonic - 12, tonic + 12]
            : [base - 12, base];
        const octaveCandidates = rawCandidates.filter((n) => n >= 28 && n <= 64);
        const target = octaveCandidates[Math.floor(Math.random() * octaveCandidates.length)];
        currentExercise = { tonic, degree, target };
      }

      const { tonic, degree, target } = currentExercise;
      if (droneSelect.value === "on") {
        startDrone(tonic);
      } else {
        stopDrone();
      }

      answerText.textContent = "—";

      phaseText.textContent = "Tonic";
      trackVoice(bass.play(tonic, audioCtx.currentTime, { duration: 1.0, gain: 1.0 }));
      await sleep(2000);
      if (!isRunning || currentRunId !== runId) break;

      phaseText.textContent = "Interval";
      trackVoice(bass.play(target, audioCtx.currentTime, { duration: 1.0, gain: 1.0 }));
      await sleep(2000);
      if (!isRunning || currentRunId !== runId) break;

      phaseText.textContent = "Harmonic (Both)";
      const now = audioCtx.currentTime;
      trackVoice(bass.play(tonic, now, { duration: 3.0, gain: 0.78 }));
      trackVoice(bass.play(target, now, { duration: 3.0, gain: 0.78 }));
      await sleep(4000);
      if (!isRunning || currentRunId !== runId) break;

      phaseText.textContent = "Answer";
      answerText.textContent = `${degree.name} (${midiToNoteName(tonic)}, ${midiToNoteName(target)})`;
      await speak(degree.spoken);
      if (!isRunning || currentRunId !== runId) break;

      currentExercise = null;
      const gap = parseInt(gapSelect.value, 10);
      phaseText.textContent = "Next...";
      await sleep(gap);
    }
  } catch (err) {
    console.error(err);
    phaseText.textContent = "Error loading audio";
    stopLoop();
  }
}

function startLoop() {
  isRunning = true;
  runId += 1;
  toggleBtn.textContent = "Pause";
  toggleBtn.classList.add("running");
  acquireWakeLock();
  runLoop(runId);
}

function stopLoop() {
  isRunning = false;
  runId += 1;
  stopActiveVoices();
  stopDrone();
  releaseWakeLock();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  toggleBtn.textContent = "Resume";
  toggleBtn.classList.remove("running");
  toggleBtn.disabled = false;
  phaseText.textContent = "Paused";
}

toggleBtn.addEventListener("click", () => {
  if (isRunning) stopLoop();
  else startLoop();
});

// =========================================================
// Built-in Melodies (with bar timing & backing chords)
// =========================================================
// Each event uses beat offsets (`at`, `b` duration) for clean scheduling.
const BUILT_IN_MELODIES = [
  {
    title: "Dire Straits — Sultans of Swing (Solo)",
    tempo: 145,
    beatsPerBar: 4,
    fixedTonic: 50, // D3
    notes: [
      { d: "5",  s: 7,  at: 0.0,  b: 1.0 },
      { d: "5",  s: 7,  at: 1.0,  b: 0.75 },
      { d: "5",  s: 7,  at: 1.75, b: 0.75 },
      { d: "4",  s: 5,  at: 2.5,  b: 0.5 },
      { d: "b3", s: 3,  at: 3.0,  b: 0.5 },
      { d: "4",  s: 5,  at: 3.5,  b: 0.5 },
      { d: "b3", s: 3,  at: 4.0,  b: 0.5 },
      { d: "2",  s: 2,  at: 4.5,  b: 0.5 },
      { d: "b3", s: 3,  at: 5.0,  b: 0.5 },
      { d: "2",  s: 2,  at: 5.5,  b: 0.5 },
      { d: "1",  s: 0,  at: 6.0,  b: 1.0 },
      { d: "b3", s: 3,  at: 7.0,  b: 0.5 },
      { d: "5",  s: 7,  at: 7.5,  b: 0.5 },
      { d: "1",  s: 12, at: 8.0,  b: 2.0 }
    ],
    // Dm -> C -> Bb -> A backing chords (semitone offsets from tonic)
    chords: [
      { offsets: [0, 3, 7],   at: 0, b: 4 },
      { offsets: [-2, 2, 5],  at: 4, b: 2 },
      { offsets: [-4, 0, 3],  at: 6, b: 2 },
      { offsets: [-5, -1, 2], at: 8, b: 2 }
    ]
  },
  {
    title: "Beethoven — Ode to Joy",
    tempo: 112,
    beatsPerBar: 4,
    notes: [
      { d: "3", s: 4, at: 0,  b: 1 }, { d: "3", s: 4, at: 1,  b: 1 }, { d: "4", s: 5, at: 2,  b: 1 }, { d: "5", s: 7, at: 3,  b: 1 },
      { d: "5", s: 7, at: 4,  b: 1 }, { d: "4", s: 5, at: 5,  b: 1 }, { d: "3", s: 4, at: 6,  b: 1 }, { d: "2", s: 2, at: 7,  b: 1 },
      { d: "1", s: 0, at: 8,  b: 1 }, { d: "1", s: 0, at: 9,  b: 1 }, { d: "2", s: 2, at: 10, b: 1 }, { d: "3", s: 4, at: 11, b: 1 },
      { d: "3", s: 4, at: 12, b: 1.5 }, { d: "2", s: 2, at: 13.5, b: 0.5 }, { d: "2", s: 2, at: 14, b: 2 }
    ],
    chords: [
      { offsets: [0, 4, 7],  at: 0,  b: 4 },
      { offsets: [-5, -1, 2], at: 4, b: 4 },
      { offsets: [0, 4, 7],  at: 8,  b: 4 },
      { offsets: [-5, -1, 2], at: 12, b: 4 }
    ]
  },
  {
    title: "Pachelbel — Canon in D",
    tempo: 85,
    beatsPerBar: 4,
    notes: [
      { d: "1", s: 12, at: 0, b: 1 }, { d: "5", s: 7, at: 1, b: 1 }, { d: "6", s: 9, at: 2, b: 1 }, { d: "3", s: 4, at: 3, b: 1 },
      { d: "4", s: 5,  at: 4, b: 1 }, { d: "1", s: 0, at: 5, b: 1 }, { d: "4", s: 5, at: 6, b: 1 }, { d: "5", s: 7, at: 7, b: 1 }
    ],
    chords: [
      { offsets: [0, 4, 7],  at: 0, b: 1 }, { offsets: [-5, -1, 2], at: 1, b: 1 },
      { offsets: [-3, 0, 4], at: 2, b: 1 }, { offsets: [-8, -5, -1], at: 3, b: 1 },
      { offsets: [-7, -3, 0], at: 4, b: 1 }, { offsets: [0, 4, 7],  at: 5, b: 1 },
      { offsets: [-7, -3, 0], at: 6, b: 1 }, { offsets: [-5, -1, 2], at: 7, b: 1 }
    ]
  },
  {
    title: "Mozart — Eine kleine Nachtmusik",
    tempo: 120,
    beatsPerBar: 4,
    notes: [
      { d: "1", s: 0,  at: 0.0, b: 1.0 }, { d: "5", s: -5, at: 1.5, b: 0.5 },
      { d: "1", s: 0,  at: 2.0, b: 1.0 }, { d: "5", s: -5, at: 3.5, b: 0.5 },
      { d: "1", s: 0,  at: 4.0, b: 0.5 }, { d: "5", s: -5, at: 4.5, b: 0.5 },
      { d: "1", s: 0,  at: 5.0, b: 0.5 }, { d: "3", s: 4,  at: 5.5, b: 0.5 },
      { d: "5", s: 7,  at: 6.0, b: 2.0 },
      { d: "4", s: 5,  at: 8.0, b: 1.0 }, { d: "2", s: 2,  at: 9.5, b: 0.5 },
      { d: "4", s: 5,  at: 10.0, b: 1.0 }, { d: "2", s: 2, at: 11.5, b: 0.5 },
      { d: "7", s: -1, at: 12.0, b: 0.5 }, { d: "2", s: 2, at: 12.5, b: 0.5 },
      { d: "5", s: -5, at: 13.0, b: 2.0 }
    ],
    chords: [
      { offsets: [0, 4, 7],   at: 0, b: 8 },
      { offsets: [-5, -1, 2, 5], at: 8, b: 7 }
    ]
  },
  {
    title: "Bach — Minuet in G Major",
    tempo: 115,
    beatsPerBar: 3,
    notes: [
      { d: "5", s: 7, at: 0,   b: 1 },   { d: "1", s: 0,  at: 1,   b: 0.5 }, { d: "2", s: 2, at: 1.5, b: 0.5 },
      { d: "3", s: 4, at: 2,   b: 0.5 }, { d: "4", s: 5,  at: 2.5, b: 0.5 },
      { d: "5", s: 7, at: 3,   b: 1 },   { d: "1", s: 0,  at: 4,   b: 1 },   { d: "1", s: 0, at: 5,   b: 1 },
      { d: "6", s: 9, at: 6,   b: 1 },   { d: "4", s: 5,  at: 7,   b: 0.5 }, { d: "5", s: 7, at: 7.5, b: 0.5 },
      { d: "6", s: 9, at: 8,   b: 0.5 }, { d: "7", s: 11, at: 8.5, b: 0.5 },
      { d: "1", s: 12, at: 9,  b: 1 },   { d: "1", s: 0,  at: 10,  b: 1 },   { d: "1", s: 0, at: 11,  b: 1 }
    ],
    chords: [
      { offsets: [0, 4, 7], at: 0, b: 6 },
      { offsets: [0, 5, 9], at: 6, b: 3 },
      { offsets: [0, 4, 7], at: 9, b: 3 }
    ]
  },
  {
    title: "Vivaldi — Spring",
    tempo: 115,
    beatsPerBar: 4,
    notes: [
      { d: "1", s: 0, at: 0,   b: 1 }, { d: "3", s: 4, at: 1, b: 1 }, { d: "3", s: 4, at: 2, b: 1 }, { d: "3", s: 4, at: 3, b: 1 },
      { d: "2", s: 2, at: 4,   b: 0.5 }, { d: "1", s: 0, at: 4.5, b: 0.5 }, { d: "5", s: 7, at: 5, b: 2 },
      { d: "5", s: 7, at: 7,   b: 0.5 }, { d: "4", s: 5, at: 7.5, b: 0.5 },
      { d: "3", s: 4, at: 8,   b: 1 }, { d: "3", s: 4, at: 9, b: 1 }, { d: "3", s: 4, at: 10, b: 1 },
      { d: "2", s: 2, at: 11,  b: 0.5 }, { d: "1", s: 0, at: 11.5, b: 0.5 }, { d: "5", s: 7, at: 12, b: 2 }
    ],
    chords: [
      { offsets: [0, 4, 7], at: 0, b: 14 }
    ]
  }
];

// =========================================================
// Melody Mode & Custom MIDI Sequencer
// =========================================================
const melodySelect = document.getElementById("melodySelect");
const midiFileInput = document.getElementById("midiFileInput");
const midiFileName = document.getElementById("midiFileName");
const midiPanel = document.getElementById("midiPanel");
const midiMelodyTrack = document.getElementById("midiMelodyTrack");
const midiChordTrack = document.getElementById("midiChordTrack");
const midiKeySelect = document.getElementById("midiKeySelect");
const midiBarStart = document.getElementById("midiBarStart");
const midiBarEnd = document.getElementById("midiBarEnd");
const melodySpeedSelect = document.getElementById("melodySpeedSelect");
const melodyBackingSelect = document.getElementById("melodyBackingSelect");

const melodyBlanks = document.getElementById("melodyBlanks");
const melodyKeypad = document.getElementById("melodyKeypad");
const melodyPlayBtn = document.getElementById("melodyPlayBtn");
const melodyNextBtn = document.getElementById("melodyNextBtn");

BUILT_IN_MELODIES.forEach((m, idx) => {
  const opt = document.createElement("option");
  opt.value = String(idx);
  opt.textContent = m.title;
  melodySelect.appendChild(opt);
});

NOTE_NAMES.forEach((name, pitchClass) => {
  const opt = document.createElement("option");
  opt.value = String(pitchClass);
  opt.textContent = name;
  midiKeySelect.appendChild(opt);
});

let currentBuiltInIndex = -1;
let customMidi = null; // parsed @tonejs/midi object

// Active normalized phrase:
// { title, tonicMidi, durationSec, notes: [{ time, duration, midi, degree, bar, relWidth }], chords: [{ time, duration, midi }] }
let activePhrase = null;
let melodyGuesses = [];
let melodyCursor = 0;
let melodyPlaying = false;
let melodyRunId = 0;
let melodySolved = false;
let melodyFirstPlayDone = false;
let rafId = null;
let loopStartCtxTime = 0;
let loopTotalSec = 0;

function buildPhraseFromBuiltIn(m) {
  const tonic = m.fixedTonic || (43 + Math.floor(Math.random() * 8));
  const beatSec = 60 / m.tempo;
  const beatsPerBar = m.beatsPerBar || 4;

  const notes = m.notes.map((n) => ({
    time: n.at * beatSec,
    duration: n.b * beatSec,
    midi: tonic + n.s,
    degree: n.d,
    bar: Math.floor(n.at / beatsPerBar) + 1,
    relWidth: Math.min(2.2, Math.max(0.75, n.b))
  }));

  const chords = [];
  (m.chords || []).forEach((c) => {
    c.offsets.forEach((off) => {
      chords.push({
        time: c.at * beatSec,
        duration: c.b * beatSec,
        midi: tonic + 12 + off
      });
    });
  });

  const maxNoteEnd = notes.reduce((mx, n) => Math.max(mx, n.time + n.duration), 0);
  const maxChordEnd = chords.reduce((mx, c) => Math.max(mx, c.time + c.duration), 0);

  return {
    title: m.title,
    tonicMidi: tonic,
    durationSec: Math.max(maxNoteEnd, maxChordEnd),
    notes,
    chords
  };
}

function buildPhraseFromMidi() {
  if (!customMidi) return null;
  const mTrackIdx = parseInt(midiMelodyTrack.value, 10);
  const cTrackVal = midiChordTrack.value;
  const keyPc = parseInt(midiKeySelect.value, 10);
  const barStart = Math.max(1, parseInt(midiBarStart.value, 10) || 1);
  const barEnd = Math.max(barStart, parseInt(midiBarEnd.value, 10) || barStart);

  const ppq = customMidi.header.ppq || 480;
  const timeSigs = customMidi.header.timeSignatures || [];
  const beatsPerBar = timeSigs[0]?.timeSignature?.[0] || 4;
  const ticksPerBar = ppq * beatsPerBar;

  const startTick = (barStart - 1) * ticksPerBar;
  const endTick = barEnd * ticksPerBar;
  const startSec = customMidi.header.ticksToSeconds(startTick);
  const endSec = customMidi.header.ticksToSeconds(endTick);

  const mTrack = customMidi.tracks[mTrackIdx];
  const rawNotes = (mTrack?.notes || []).filter(
    (n) => n.ticks >= startTick && n.ticks < endTick
  );

  // Use a bass-range tonic pitch (around C3=48) matching the selected pitch class
  const tonicMidi = 36 + keyPc + (keyPc < 4 ? 12 : 0);

  // Deduplicate simultaneous notes (pick highest voice if melody track has chords)
  const sorted = [...rawNotes].sort((a, b) => a.time - b.time || b.midi - a.midi);
  const monoNotes = [];
  for (const n of sorted) {
    const prev = monoNotes[monoNotes.length - 1];
    if (prev && Math.abs(n.time - prev.rawTime) < 0.03) {
      if (n.midi > prev.midi) {
        prev.midi = n.midi;
        prev.degree = semitoneToDegree(n.midi - keyPc);
      }
      continue;
    }
    const barNum = Math.floor((n.ticks - startTick) / ticksPerBar) + barStart;
    monoNotes.push({
      rawTime: n.time,
      time: n.time - startSec,
      duration: Math.max(0.12, n.duration),
      midi: n.midi,
      degree: semitoneToDegree(n.midi - keyPc),
      bar: barNum,
      relWidth: Math.min(2.2, Math.max(0.75, n.durationTicks / ppq))
    });
  }

  const chords = [];
  if (cTrackVal !== "none") {
    const cTrack = customMidi.tracks[parseInt(cTrackVal, 10)];
    (cTrack?.notes || [])
      .filter((n) => n.ticks >= startTick && n.ticks < endTick)
      .forEach((n) => {
        chords.push({
          time: n.time - startSec,
          duration: Math.max(0.15, n.duration),
          midi: n.midi
        });
      });
  }

  return {
    title: `${midiFileName.textContent} (Bars ${barStart}–${barEnd})`,
    tonicMidi,
    durationSec: Math.max(0.5, endSec - startSec),
    notes: monoNotes,
    chords
  };
}

function resetPhraseState(phrase, autoPlay = false) {
  pauseMelody(false);
  activePhrase = phrase;
  melodyGuesses = new Array(phrase.notes.length).fill(null);
  melodyCursor = 0;
  melodySolved = false;
  melodyFirstPlayDone = false;

  if (phrase.notes.length === 0) {
    melodyStatus.textContent = "No notes in this bar range — try other bars";
  } else {
    melodyStatus.textContent = `Key of ${midiToNoteName(phrase.tonicMidi)} · ${phrase.notes.length} notes`;
  }

  melodyPlayBtn.textContent = "Play";
  renderBlanks(-1);
  setKeypadEnabled(phrase.notes.length > 0);

  if (autoPlay && phrase.notes.length > 0) {
    startMelody();
  }
}

function loadBuiltInMelody(forcedIdx = null, autoPlay = true) {
  customMidi = null;
  midiPanel.classList.add("hidden");
  midiFileName.textContent = "Drop or Choose .mid";

  if (forcedIdx !== null) {
    currentBuiltInIndex = forcedIdx;
  } else if (melodySelect.value !== "random") {
    currentBuiltInIndex = parseInt(melodySelect.value, 10);
  } else {
    const candidates = BUILT_IN_MELODIES.map((_, i) => i).filter((i) => i !== currentBuiltInIndex);
    currentBuiltInIndex = candidates[Math.floor(Math.random() * candidates.length)];
  }

  const phrase = buildPhraseFromBuiltIn(BUILT_IN_MELODIES[currentBuiltInIndex]);
  resetPhraseState(phrase, autoPlay);
}

melodySelect.addEventListener("change", () => {
  if (melodySelect.value === "random") {
    loadBuiltInMelody(null, false);
  } else {
    loadBuiltInMelody(parseInt(melodySelect.value, 10), false);
  }
});

// MIDI Upload Handling
function detectMidiKeyPitchClass(midiObj) {
  const ks = midiObj.header.keySignatures?.[0];
  if (!ks) return 0; // default C
  // @tonejs/midi exposes ks.key as string like "C", "Dm", "Bb", etc.
  const root = ks.key.replace(/m$/, "");
  const map = {
    C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
    "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11
  };
  return map[root] ?? 0;
}

midiFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const buf = await file.arrayBuffer();
    customMidi = new Midi(buf);
    midiFileName.textContent = file.name.replace(/\.(mid|midi)$/i, "");
    midiPanel.classList.remove("hidden");

    const tracks = customMidi.tracks
      .map((t, idx) => ({ t, idx }))
      .filter(({ t }) => t.notes.length > 0 && t.channel !== 9);

    if (tracks.length === 0) {
      melodyStatus.textContent = "No pitched tracks found in MIDI";
      return;
    }

    midiMelodyTrack.innerHTML = "";
    midiChordTrack.innerHTML = '<option value="none">None</option>';

    tracks.forEach(({ t, idx }) => {
      const label = t.name?.trim() || t.instrument?.name || `Track ${idx + 1}`;
      const text = `${label} (${t.notes.length})`;

      const opt1 = document.createElement("option");
      opt1.value = String(idx);
      opt1.textContent = text;
      midiMelodyTrack.appendChild(opt1);

      const opt2 = document.createElement("option");
      opt2.value = String(idx);
      opt2.textContent = text;
      midiChordTrack.appendChild(opt2);
    });

    if (tracks.length > 1) {
      midiChordTrack.value = String(tracks[1].idx);
    }

    midiKeySelect.value = String(detectMidiKeyPitchClass(customMidi));
    midiBarStart.value = "1";
    midiBarEnd.value = "4";

    resetPhraseState(buildPhraseFromMidi(), false);
  } catch (err) {
    console.error(err);
    melodyStatus.textContent = "Could not parse MIDI file";
  }
});

[midiMelodyTrack, midiChordTrack, midiKeySelect, midiBarStart, midiBarEnd].forEach((el) => {
  el.addEventListener("change", () => {
    if (!customMidi) return;
    resetPhraseState(buildPhraseFromMidi(), false);
  });
});

function renderBlanks(playingIdx = -1) {
  if (!activePhrase) return;
  melodyBlanks.innerHTML = "";
  let prevBar = null;

  activePhrase.notes.forEach((note, idx) => {
    if (prevBar !== null && note.bar !== prevBar) {
      const sep = document.createElement("span");
      sep.className = "bar-sep";
      sep.setAttribute("aria-hidden", "true");
      melodyBlanks.appendChild(sep);
    }
    prevBar = note.bar;

    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "blank";
    slot.style.width = `${Math.round(note.relWidth * 32)}px`;

    if (melodyGuesses[idx]) {
      slot.textContent = melodyGuesses[idx];
      slot.classList.add("correct");
    } else {
      slot.textContent = "_";
    }
    if (idx === melodyCursor && !melodySolved) {
      slot.classList.add("cursor");
    }
    if (idx === playingIdx) {
      slot.classList.add("playing");
    }

    slot.addEventListener("click", async () => {
      if (melodyPlaying) pauseMelody(true);
      if (!melodySolved && !melodyGuesses[idx]) {
        melodyCursor = idx;
      }
      renderBlanks(idx);
      try {
        const { bass } = await ensureInstruments(false);
        const speed = parseFloat(melodySpeedSelect.value) || 1;
        const dur = Math.max(0.45, note.duration / speed);
        trackVoice(bass.play(note.midi, audioCtx.currentTime, { duration: dur, gain: 1.0 }));
        setTimeout(() => {
          if (!melodyPlaying) renderBlanks(-1);
        }, Math.round(dur * 1000));
      } catch (err) {
        console.error(err);
      }
    });

    melodyBlanks.appendChild(slot);
  });
}

function setKeypadEnabled(enabled) {
  melodyKeypad.querySelectorAll(".key-btn").forEach((btn) => {
    btn.disabled = !enabled;
  });
}

function schedulePhraseCycle(bass, chords, speed, backingMode) {
  if (!activePhrase) return;
  const startAt = audioCtx.currentTime + 0.06;
  loopStartCtxTime = startAt;
  loopTotalSec = activePhrase.durationSec / speed;

  if (melodyFirstPlayDone && (backingMode === "both" || backingMode === "drone")) {
    startDrone(activePhrase.tonicMidi);
  }

  activePhrase.notes.forEach((n) => {
    const when = startAt + n.time / speed;
    const dur = Math.max(0.12, (n.duration / speed) * 0.92);
    trackVoice(bass.play(n.midi, when, { duration: dur, gain: 1.0 }));
  });

  if (chords && (backingMode === "both" || backingMode === "chords")) {
    activePhrase.chords.forEach((c) => {
      const when = startAt + c.time / speed;
      const dur = Math.max(0.15, (c.duration / speed) * 0.95);
      trackVoice(chords.play(c.midi, when, { duration: dur, gain: 0.55 }));
    });
  }
}

function startPlayheadSync(currentId, speed) {
  let lastRenderedIdx = -2;

  function tick() {
    if (!melodyPlaying || currentId !== melodyRunId || !activePhrase) return;
    const elapsed = audioCtx.currentTime - loopStartCtxTime;

    let activeIdx = -1;
    for (let i = 0; i < activePhrase.notes.length; i++) {
      const n = activePhrase.notes[i];
      const t0 = n.time / speed;
      const t1 = (n.time + n.duration) / speed;
      if (elapsed >= t0 && elapsed < t1) {
        activeIdx = i;
        break;
      }
    }

    if (activeIdx !== lastRenderedIdx) {
      lastRenderedIdx = activeIdx;
      renderBlanks(activeIdx);
    }

    rafId = requestAnimationFrame(tick);
  }

  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tick);
}

async function runMelodyLoop(currentId) {
  try {
    const backingMode = melodyBackingSelect.value;
    const needChords = backingMode === "both" || backingMode === "chords";
    const { bass, chords } = await ensureInstruments(needChords);
    if (!melodyPlaying || currentId !== melodyRunId || !activePhrase) return;

    while (melodyPlaying && currentId === melodyRunId) {
      const speed = parseFloat(melodySpeedSelect.value) || 1;
      const mode = melodyBackingSelect.value;

      melodyStatus.textContent = melodyFirstPlayDone
        ? `Key of ${midiToNoteName(activePhrase.tonicMidi)} · Fill in the degrees`
        : `Listen first... (Key of ${midiToNoteName(activePhrase.tonicMidi)})`;

      schedulePhraseCycle(bass, chords, speed, mode);
      startPlayheadSync(currentId, speed);

      const waitMs = Math.ceil((loopTotalSec + 1.4) * 1000);
      await sleep(waitMs);
      if (!melodyPlaying || currentId !== melodyRunId) return;

      cancelAnimationFrame(rafId);
      renderBlanks(-1);

      if (!melodyFirstPlayDone) {
        melodyFirstPlayDone = true;
        if (mode === "both" || mode === "drone") {
          startDrone(activePhrase.tonicMidi);
        }
        melodyStatus.textContent = `Key of ${midiToNoteName(activePhrase.tonicMidi)} · Fill in the degrees`;
      }
    }
  } catch (err) {
    console.error(err);
    melodyStatus.textContent = "Error loading audio";
    pauseMelody(false);
  }
}

function startMelody() {
  if (!activePhrase) loadBuiltInMelody(null, false);
  if (!activePhrase || activePhrase.notes.length === 0) return;
  melodyPlaying = true;
  melodyRunId += 1;
  melodyPlayBtn.textContent = "Pause";
  melodyPlayBtn.classList.add("running");
  acquireWakeLock();
  runMelodyLoop(melodyRunId);
}

function pauseMelody(keepDrone = true) {
  melodyPlaying = false;
  melodyRunId += 1;
  cancelAnimationFrame(rafId);
  stopActiveVoices();
  const mode = melodyBackingSelect.value;
  if (!keepDrone || !melodyFirstPlayDone || mode === "chords") {
    stopDrone();
  }
  releaseWakeLock();
  melodyPlayBtn.textContent = melodyFirstPlayDone ? "Resume" : "Play";
  melodyPlayBtn.classList.remove("running");
  if (!melodySolved && activePhrase) {
    renderBlanks(-1);
  }
}

function submitGuess(deg) {
  if (melodySolved || !activePhrase || activePhrase.notes.length === 0) return;
  const expected = activePhrase.notes[melodyCursor].degree;

  if (deg === expected) {
    melodyGuesses[melodyCursor] = deg;
    const nextEmpty = melodyGuesses.findIndex((g) => g === null);
    if (nextEmpty === -1) {
      melodySolved = true;
      pauseMelody(false);
      renderBlanks(-1);
      setKeypadEnabled(false);
      melodyStatus.textContent = `Solved! ${activePhrase.title}`;
    } else {
      melodyCursor = nextEmpty;
      renderBlanks(-1);
    }
  } else {
    const targetBlank = melodyBlanks.querySelectorAll(".blank")[melodyCursor];
    if (targetBlank) {
      targetBlank.classList.remove("wrong");
      void targetBlank.offsetWidth;
      targetBlank.classList.add("wrong");
    }
    melodyStatus.textContent = `Not ${deg} — try again`;
  }
}

melodyPlayBtn.addEventListener("click", () => {
  if (melodyPlaying) pauseMelody(true);
  else startMelody();
});

melodyNextBtn.addEventListener("click", () => {
  melodySelect.value = "random";
  loadBuiltInMelody(null, true);
});

melodyBackingSelect.addEventListener("change", () => {
  if (!activePhrase || !melodyFirstPlayDone) return;
  const mode = melodyBackingSelect.value;
  if (mode === "chords") {
    stopDrone();
  } else if (melodyPlaying || droneNodes) {
    startDrone(activePhrase.tonicMidi);
  }
});

melodyKeypad.addEventListener("click", (e) => {
  const btn = e.target.closest(".key-btn");
  if (!btn || btn.disabled) return;
  submitGuess(btn.dataset.deg);
});

document.addEventListener("keydown", (e) => {
  if (activeTab !== "melody" || melodySolved) return;
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
  if (e.key >= "1" && e.key <= "7") {
    submitGuess(e.key);
  } else if (e.code === "Space") {
    e.preventDefault();
    melodyPlayBtn.click();
  }
});
