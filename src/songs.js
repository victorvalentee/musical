import { semitoneToDegree } from "./theory.js";

export const BUILT_IN_SONGS = [
  {
    title: "Dire Straits — Sultans of Swing (Solo)",
    tempo: 145,
    beatsPerBar: 4,
    fixedPitchClass: 2, // D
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
    // Dm -> C -> Bb -> A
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
      { d: "3", s: 4, at: 0,    b: 1 },   { d: "3", s: 4, at: 1,    b: 1 },   { d: "4", s: 5, at: 2,  b: 1 }, { d: "5", s: 7, at: 3,  b: 1 },
      { d: "5", s: 7, at: 4,    b: 1 },   { d: "4", s: 5, at: 5,    b: 1 },   { d: "3", s: 4, at: 6,  b: 1 }, { d: "2", s: 2, at: 7,  b: 1 },
      { d: "1", s: 0, at: 8,    b: 1 },   { d: "1", s: 0, at: 9,    b: 1 },   { d: "2", s: 2, at: 10, b: 1 }, { d: "3", s: 4, at: 11, b: 1 },
      { d: "3", s: 4, at: 12,   b: 1.5 }, { d: "2", s: 2, at: 13.5, b: 0.5 }, { d: "2", s: 2, at: 14, b: 2 }
    ],
    chords: [
      { offsets: [0, 4, 7],   at: 0,  b: 4 },
      { offsets: [-5, -1, 2], at: 4,  b: 4 },
      { offsets: [0, 4, 7],   at: 8,  b: 4 },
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
      { offsets: [0, 4, 7],   at: 0, b: 1 }, { offsets: [-5, -1, 2], at: 1, b: 1 },
      { offsets: [-3, 0, 4],  at: 2, b: 1 }, { offsets: [-8, -5, -1], at: 3, b: 1 },
      { offsets: [-7, -3, 0], at: 4, b: 1 }, { offsets: [0, 4, 7],   at: 5, b: 1 },
      { offsets: [-7, -3, 0], at: 6, b: 1 }, { offsets: [-5, -1, 2], at: 7, b: 1 }
    ]
  },
  {
    title: "Mozart — Eine kleine Nachtmusik",
    tempo: 120,
    beatsPerBar: 4,
    notes: [
      { d: "1", s: 0,  at: 0.0,  b: 1.0 }, { d: "5", s: -5, at: 1.5,  b: 0.5 },
      { d: "1", s: 0,  at: 2.0,  b: 1.0 }, { d: "5", s: -5, at: 3.5,  b: 0.5 },
      { d: "1", s: 0,  at: 4.0,  b: 0.5 }, { d: "5", s: -5, at: 4.5,  b: 0.5 },
      { d: "1", s: 0,  at: 5.0,  b: 0.5 }, { d: "3", s: 4,  at: 5.5,  b: 0.5 },
      { d: "5", s: 7,  at: 6.0,  b: 2.0 },
      { d: "4", s: 5,  at: 8.0,  b: 1.0 }, { d: "2", s: 2,  at: 9.5,  b: 0.5 },
      { d: "4", s: 5,  at: 10.0, b: 1.0 }, { d: "2", s: 2,  at: 11.5, b: 0.5 },
      { d: "7", s: -1, at: 12.0, b: 0.5 }, { d: "2", s: 2,  at: 12.5, b: 0.5 },
      { d: "5", s: -5, at: 13.0, b: 2.0 }
    ],
    chords: [
      { offsets: [0, 4, 7],      at: 0, b: 8 },
      { offsets: [-5, -1, 2, 5], at: 8, b: 7 }
    ]
  },
  {
    title: "Bach — Minuet in G Major",
    tempo: 115,
    beatsPerBar: 3,
    notes: [
      { d: "5", s: 7,  at: 0,  b: 1 },   { d: "1", s: 0,  at: 1,   b: 0.5 }, { d: "2", s: 2,  at: 1.5, b: 0.5 },
      { d: "3", s: 4,  at: 2,  b: 0.5 }, { d: "4", s: 5,  at: 2.5, b: 0.5 },
      { d: "5", s: 7,  at: 3,  b: 1 },   { d: "1", s: 0,  at: 4,   b: 1 },   { d: "1", s: 0,  at: 5,   b: 1 },
      { d: "6", s: 9,  at: 6,  b: 1 },   { d: "4", s: 5,  at: 7,   b: 0.5 }, { d: "5", s: 7,  at: 7.5, b: 0.5 },
      { d: "6", s: 9,  at: 8,  b: 0.5 }, { d: "7", s: 11, at: 8.5, b: 0.5 },
      { d: "1", s: 12, at: 9,  b: 1 },   { d: "1", s: 0,  at: 10,  b: 1 },   { d: "1", s: 0,  at: 11,  b: 1 }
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
      { d: "1", s: 0, at: 0,  b: 1 },   { d: "3", s: 4, at: 1,    b: 1 },   { d: "3", s: 4, at: 2,  b: 1 }, { d: "3", s: 4, at: 3,  b: 1 },
      { d: "2", s: 2, at: 4,  b: 0.5 }, { d: "1", s: 0, at: 4.5,  b: 0.5 }, { d: "5", s: 7, at: 5,  b: 2 },
      { d: "5", s: 7, at: 7,  b: 0.5 }, { d: "4", s: 5, at: 7.5,  b: 0.5 },
      { d: "3", s: 4, at: 8,  b: 1 },   { d: "3", s: 4, at: 9,    b: 1 },   { d: "3", s: 4, at: 10, b: 1 },
      { d: "2", s: 2, at: 11, b: 0.5 }, { d: "1", s: 0, at: 11.5, b: 0.5 }, { d: "5", s: 7, at: 12, b: 2 }
    ],
    chords: [
      { offsets: [0, 4, 7], at: 0, b: 14 }
    ]
  }
];

export function buildPhraseFromBuiltIn(song, useBassRegister = false) {
  const pitchClass =
    song.fixedPitchClass !== undefined
      ? song.fixedPitchClass
      : [0, 2, 4, 5, 7, 9, 10][Math.floor(Math.random() * 7)];

  // Bass register: G2..F#3 (43..54); Lead register (guitar/piano): G3..F#4 (55..66)
  const melodyTonic = useBassRegister
    ? 43 + ((pitchClass - 7 + 12) % 12)
    : 55 + ((pitchClass - 7 + 12) % 12);

  // Keep drone & chord foundation warm in the low-mid register (E2..D#3)
  const droneTonic = 40 + ((pitchClass - 4 + 12) % 12);
  const chordBase = droneTonic + 12;

  const beatSec = 60 / song.tempo;
  const beatsPerBar = song.beatsPerBar || 4;

  const notes = song.notes.map((n) => ({
    time: n.at * beatSec,
    duration: n.b * beatSec,
    midi: melodyTonic + n.s,
    degree: n.d,
    bar: Math.floor(n.at / beatsPerBar) + 1,
    relWidth: Math.min(2.2, Math.max(0.75, n.b))
  }));

  const chords = [];
  (song.chords || []).forEach((c) => {
    c.offsets.forEach((off) => {
      chords.push({
        time: c.at * beatSec,
        duration: c.b * beatSec,
        midi: chordBase + off
      });
    });
  });

  const maxNoteEnd = notes.reduce((mx, n) => Math.max(mx, n.time + n.duration), 0);
  const maxChordEnd = chords.reduce((mx, c) => Math.max(mx, c.time + c.duration), 0);

  return {
    title: song.title,
    bpm: song.tempo,
    tonicMidi: droneTonic,
    durationSec: Math.max(maxNoteEnd, maxChordEnd),
    notes,
    chords
  };
}

export function detectMidiKeyPitchClass(midiObj) {
  const ks = midiObj.header.keySignatures?.[0];
  if (!ks) return 0;
  const root = String(ks.key || "C").replace(/m$/, "");
  const map = {
    C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
    "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11
  };
  return map[root] ?? 0;
}

export function getFirstPopulatedBar(midiObj, trackIndex) {
  const track = midiObj.tracks[trackIndex];
  if (!track || track.notes.length === 0) return 1;
  const firstNote = track.notes[0];
  if (typeof firstNote.bars === "number" && Number.isFinite(firstNote.bars)) {
    return Math.max(1, Math.floor(firstNote.bars) + 1);
  }
  const ppq = midiObj.header.ppq || 480;
  const beatsPerBar = midiObj.header.timeSignatures?.[0]?.timeSignature?.[0] || 4;
  return Math.floor(firstNote.ticks / (ppq * beatsPerBar)) + 1;
}

export function buildPhraseFromMidi(midiObj, { title, melodyTrackIdx, chordTrackVal, keyPc, barStart, barEnd }) {
  const ppq = midiObj.header.ppq || 480;
  const beatsPerBar = midiObj.header.timeSignatures?.[0]?.timeSignature?.[0] || 4;
  const ticksPerBar = ppq * beatsPerBar;

  const startBar = Math.max(1, barStart || 1);
  const endBar = Math.max(startBar, barEnd || startBar);
  const startTick = (startBar - 1) * ticksPerBar;
  const endTick = endBar * ticksPerBar;

  const startSec = midiObj.header.ticksToSeconds(startTick);
  const endSec = midiObj.header.ticksToSeconds(endTick);
  const bpm = Math.round(midiObj.header.tempos?.[0]?.bpm || 120);

  const mTrack = midiObj.tracks[melodyTrackIdx];
  const rawNotes = (mTrack?.notes || []).filter(
    (n) => n.ticks >= startTick && n.ticks < endTick
  );

  const droneTonic = 40 + ((keyPc - 4 + 12) % 12);

  // Keep highest voice when simultaneous notes occur in the melody track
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
    const barNum = Math.floor((n.ticks - startTick) / ticksPerBar) + startBar;
    monoNotes.push({
      rawTime: n.time,
      time: Math.max(0, n.time - startSec),
      duration: Math.max(0.12, n.duration),
      midi: n.midi,
      degree: semitoneToDegree(n.midi - keyPc),
      bar: barNum,
      relWidth: Math.min(2.2, Math.max(0.75, n.durationTicks / ppq))
    });
  }

  const chords = [];
  if (chordTrackVal !== "none") {
    const cTrack = midiObj.tracks[parseInt(chordTrackVal, 10)];
    (cTrack?.notes || [])
      .filter((n) => n.ticks >= startTick && n.ticks < endTick)
      .forEach((n) => {
        chords.push({
          time: Math.max(0, n.time - startSec),
          duration: Math.max(0.15, n.duration),
          midi: n.midi
        });
      });
  }

  return {
    title: `${title} (Bars ${startBar}–${endBar})`,
    bpm,
    tonicMidi: droneTonic,
    durationSec: Math.max(0.5, endSec - startSec),
    notes: monoNotes,
    chords
  };
}
