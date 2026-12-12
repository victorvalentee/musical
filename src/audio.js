import { midiToFreq } from "./theory.js";

/**
 * Shared Web Audio engine:
 * - Master compressor + -2 dB brickwall limiter (prevents clipping across bass, chords, drone)
 * - Cached SoundFont instruments loaded on demand
 * - Automatic pruning of finished voices (prevents memory leaks)
 * - Smooth tonic drone & tonic anchor cue
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.droneBus = null;
    this.leadBus = null;
    this.chordBus = null;

    this.instruments = new Map(); // name -> Soundfont player
    this.loadingPromises = new Map();
    this.activeVoices = []; // { voice, endAt }
    this.droneNodes = null;
    this.wakeLock = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      const now = this.ctx.currentTime;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, now);
      compressor.knee.setValueAtTime(12, now);
      compressor.ratio.setValueAtTime(6, now);
      compressor.attack.setValueAtTime(0.005, now);
      compressor.release.setValueAtTime(0.15, now);

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-2, now);
      limiter.knee.setValueAtTime(0, now);
      limiter.ratio.setValueAtTime(20, now);
      limiter.attack.setValueAtTime(0.001, now);
      limiter.release.setValueAtTime(0.05, now);

      this.leadBus = this.ctx.createGain();
      this.leadBus.gain.setValueAtTime(2.0, now);

      this.chordBus = this.ctx.createGain();
      this.chordBus.gain.setValueAtTime(0.85, now);

      this.droneBus = this.ctx.createGain();
      this.droneBus.gain.setValueAtTime(0.9, now);

      this.leadBus.connect(compressor);
      this.chordBus.connect(compressor);
      this.droneBus.connect(compressor);
      compressor.connect(limiter);
      limiter.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async resume() {
    this.ensureContext();
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
  }

  async getInstrument(name, bus = "lead") {
    await this.resume();
    const key = `${name}:${bus}`;
    if (this.instruments.has(key)) {
      return this.instruments.get(key);
    }
    if (this.loadingPromises.has(key)) {
      return this.loadingPromises.get(key);
    }

    const destination = bus === "chord" ? this.chordBus : this.leadBus;
    const promise = window.Soundfont.instrument(this.ctx, name, {
      soundfont: "MusyngKite",
      destination
    }).then((inst) => {
      this.instruments.set(key, inst);
      this.loadingPromises.delete(key);
      return inst;
    });

    this.loadingPromises.set(key, promise);
    return promise;
  }

  pruneVoices() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.activeVoices = this.activeVoices.filter((entry) => entry.endAt > now);
  }

  playNote(inst, midi, when, duration, gain = 1.0) {
    this.pruneVoices();
    const voice = inst.play(midi, when, { duration, gain });
    if (voice && typeof voice.stop === "function") {
      this.activeVoices.push({ voice, endAt: when + duration + 0.5 });
    }
    return voice;
  }

  stopAllNotes() {
    this.activeVoices.forEach(({ voice }) => {
      try { voice.stop(); } catch {}
    });
    this.activeVoices = [];
  }

  startDrone(midi) {
    this.ensureContext();
    if (this.droneNodes && this.droneNodes.midi === midi) return;
    this.stopDrone();

    const now = this.ctx.currentTime;
    const rootFreq = midiToFreq(midi);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(360, now);

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.18, now + 0.5);

    filter.connect(masterGain);
    masterGain.connect(this.droneBus);

    const specs = [
      { type: "sine",     freq: rootFreq,         gain: 0.7 },
      { type: "triangle", freq: rootFreq * 1.002, gain: 0.24 },
      { type: "sine",     freq: rootFreq * 1.5,   gain: 0.16 }
    ];

    const oscs = specs.map((s) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = s.type;
      osc.frequency.setValueAtTime(s.freq, now);
      g.gain.setValueAtTime(s.gain, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      return osc;
    });

    this.droneNodes = { midi, masterGain, oscs };
  }

  stopDrone() {
    if (!this.droneNodes || !this.ctx) return;
    const { masterGain, oscs } = this.droneNodes;
    this.droneNodes = null;
    const now = this.ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.3);
    setTimeout(() => {
      oscs.forEach((o) => {
        try { o.stop(); } catch {}
      });
    }, 350);
  }

  hasDrone() {
    return this.droneNodes !== null;
  }

  async playTonicCue(tonicMidi) {
    const ep = await this.getInstrument("electric_piano_1", "chord");
    const now = this.ctx.currentTime + 0.04;
    // Play a clean tonic + fifth + octave anchor so the ear locks onto 1 without biasing major vs minor
    [tonicMidi, tonicMidi + 7, tonicMidi + 12].forEach((m) => {
      this.playNote(ep, m, now, 0.9, 0.55);
    });
  }

  speak(text) {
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

  cancelSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  async acquireWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request("screen");
    } catch {}
  }

  async releaseWakeLock() {
    if (!this.wakeLock) return;
    try {
      await this.wakeLock.release();
    } catch {}
    this.wakeLock = null;
  }
}
