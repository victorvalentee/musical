import { INSTRUMENTS, NOTE_NAMES, midiToNoteName, sleep } from "./theory.js";
import { savePrefs } from "./storage.js";
import {
  BUILT_IN_SONGS,
  buildPhraseFromBuiltIn,
  buildPhraseFromMidi,
  detectMidiKeyPitchClass,
  getFirstPopulatedBar
} from "./songs.js";

export class MelodyController {
  constructor(audio, prefs) {
    this.audio = audio;

    this.currentBuiltInIdx = -1;
    this.customMidi = null;
    this.customMidiTitle = "";
    this.phrase = null;

    this.guesses = [];
    this.cursor = 0;
    this.solved = false;
    this.firstPlayDone = false;

    this.isPlaying = false;
    this.runId = 0;
    this.rafId = null;
    this.auditionTimer = null;
    this.loopStartCtxTime = 0;
    this.loopTotalSec = 0;
    this.blankEls = [];
    this.playingIdx = -1;

    this.mix = {
      melody: Boolean(prefs.mixMelody),
      chords: Boolean(prefs.mixChords),
      drone: Boolean(prefs.mixDrone)
    };

    this.el = {
      sourceSelect: document.getElementById("melodySelect"),
      instrumentSelect: document.getElementById("melodyInstrument"),
      speedSelect: document.getElementById("melodySpeed"),
      dropZone: document.getElementById("midiDropZone"),
      fileInput: document.getElementById("midiFileInput"),
      fileName: document.getElementById("midiFileName"),
      midiPanel: document.getElementById("midiPanel"),
      melodyTrack: document.getElementById("midiMelodyTrack"),
      chordTrack: document.getElementById("midiChordTrack"),
      keySelect: document.getElementById("midiKeySelect"),
      barStart: document.getElementById("midiBarStart"),
      barEnd: document.getElementById("midiBarEnd"),

      pillMelody: document.getElementById("mixMelodyPill"),
      pillChords: document.getElementById("mixChordsPill"),
      pillDrone: document.getElementById("mixDronePill"),

      keyBadge: document.getElementById("melodyKeyBadge"),
      bpmBadge: document.getElementById("melodyBpmBadge"),
      status: document.getElementById("melodyStatus"),
      blanks: document.getElementById("melodyBlanks"),
      keypad: document.getElementById("melodyKeypad"),

      playBtn: document.getElementById("melodyPlayBtn"),
      barBtn: document.getElementById("melodyBarBtn"),
      nextBtn: document.getElementById("melodyNextBtn")
    };

    this.initControls(prefs);
  }

  initControls(prefs) {
    BUILT_IN_SONGS.forEach((song, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = song.title;
      this.el.sourceSelect.appendChild(opt);
    });

    INSTRUMENTS.forEach((inst) => {
      const opt = document.createElement("option");
      opt.value = inst.id;
      opt.textContent = inst.label;
      this.el.instrumentSelect.appendChild(opt);
    });

    NOTE_NAMES.forEach((name, pc) => {
      const opt = document.createElement("option");
      opt.value = String(pc);
      opt.textContent = name;
      this.el.keySelect.appendChild(opt);
    });

    this.el.instrumentSelect.value = prefs.melodyInstrument;
    this.el.speedSelect.value = String(prefs.melodySpeed);
    this.syncMixerPills();

    this.el.sourceSelect.addEventListener("change", () => {
      if (this.el.sourceSelect.value === "random") {
        this.loadBuiltIn(null, false);
      } else {
        this.loadBuiltIn(parseInt(this.el.sourceSelect.value, 10), false);
      }
    });

    this.el.instrumentSelect.addEventListener("change", () => {
      savePrefs({ melodyInstrument: this.el.instrumentSelect.value });
      // Re-register built-in octave when switching between bass and lead instruments
      if (!this.customMidi && this.currentBuiltInIdx !== -1) {
        this.loadBuiltIn(this.currentBuiltInIdx, false);
      }
    });

    this.el.speedSelect.addEventListener("change", () => {
      savePrefs({ melodySpeed: parseFloat(this.el.speedSelect.value) });
    });

    // Mixer pills
    this.el.pillMelody.addEventListener("click", () => {
      this.mix.melody = !this.mix.melody;
      savePrefs({ mixMelody: this.mix.melody });
      this.syncMixerPills();
    });

    this.el.pillChords.addEventListener("click", () => {
      this.mix.chords = !this.mix.chords;
      savePrefs({ mixChords: this.mix.chords });
      this.syncMixerPills();
    });

    this.el.pillDrone.addEventListener("click", () => {
      this.mix.drone = !this.mix.drone;
      savePrefs({ mixDrone: this.mix.drone });
      this.syncMixerPills();
      if (!this.phrase || !this.firstPlayDone) return;
      if (this.mix.drone) {
        this.audio.startDrone(this.phrase.tonicMidi);
      } else {
        this.audio.stopDrone();
      }
    });

    // MIDI file picker & drag-and-drop
    this.el.fileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) this.loadMidiFile(file);
    });

    this.el.dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      this.el.dropZone.classList.add("drag-over");
    });

    this.el.dropZone.addEventListener("dragleave", () => {
      this.el.dropZone.classList.remove("drag-over");
    });

    this.el.dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      this.el.dropZone.classList.remove("drag-over");
      const file = e.dataTransfer?.files?.[0];
      if (file) this.loadMidiFile(file);
    });

    [this.el.melodyTrack, this.el.chordTrack, this.el.keySelect, this.el.barStart, this.el.barEnd].forEach(
      (el) => {
        el.addEventListener("change", () => {
          if (!this.customMidi) return;
          this.rebuildFromMidi(false);
        });
      }
    );

    this.el.melodyTrack.addEventListener("change", () => {
      if (!this.customMidi) return;
      const firstBar = getFirstPopulatedBar(this.customMidi, parseInt(this.el.melodyTrack.value, 10));
      this.el.barStart.value = String(firstBar);
      this.el.barEnd.value = String(firstBar + 3);
      this.rebuildFromMidi(false);
    });

    // Transport buttons
    this.el.playBtn.addEventListener("click", () => {
      if (this.isPlaying) this.pause(true);
      else this.start();
    });

    this.el.barBtn.addEventListener("click", () => {
      this.playCurrentBar();
    });

    this.el.nextBtn.addEventListener("click", () => {
      this.el.sourceSelect.value = "random";
      this.loadBuiltIn(null, true);
    });

    // Keypad
    this.el.keypad.addEventListener("click", (e) => {
      const btn = e.target.closest(".key-btn");
      if (!btn || btn.disabled) return;
      this.submitGuess(btn.dataset.deg);
    });
  }

  syncMixerPills() {
    const sync = (el, on) => {
      el.classList.toggle("active", on);
      el.setAttribute("aria-pressed", String(on));
    };
    sync(this.el.pillMelody, this.mix.melody);
    sync(this.el.pillChords, this.mix.chords);
    sync(this.el.pillDrone, this.mix.drone);
  }

  isUsingBassRegister() {
    const selected = INSTRUMENTS.find((i) => i.id === this.el.instrumentSelect.value);
    return Boolean(selected?.bassRegister);
  }

  ensureLoaded() {
    if (!this.phrase) {
      this.loadBuiltIn(null, false);
    }
  }

  loadBuiltIn(forcedIdx = null, autoPlay = true) {
    this.customMidi = null;
    this.el.midiPanel.classList.add("hidden");
    this.el.fileName.textContent = "Drop or choose .mid file";

    if (forcedIdx !== null) {
      this.currentBuiltInIdx = forcedIdx;
    } else if (this.el.sourceSelect.value !== "random") {
      this.currentBuiltInIdx = parseInt(this.el.sourceSelect.value, 10);
    } else {
      const pool = BUILT_IN_SONGS.map((_, i) => i).filter((i) => i !== this.currentBuiltInIdx);
      this.currentBuiltInIdx = pool[Math.floor(Math.random() * pool.length)];
    }

    const phrase = buildPhraseFromBuiltIn(
      BUILT_IN_SONGS[this.currentBuiltInIdx],
      this.isUsingBassRegister()
    );
    this.setPhrase(phrase, autoPlay);
  }

  async loadMidiFile(file) {
    try {
      const buf = await file.arrayBuffer();
      this.customMidi = new window.Midi(buf);
      this.customMidiTitle = file.name.replace(/\.(mid|midi)$/i, "");
      this.el.fileName.textContent = this.customMidiTitle;
      this.el.midiPanel.classList.remove("hidden");

      const tracks = this.customMidi.tracks
        .map((t, idx) => ({ t, idx }))
        .filter(({ t }) => t.notes.length > 0 && t.channel !== 9);

      if (tracks.length === 0) {
        this.el.status.textContent = "No pitched tracks found in MIDI";
        return;
      }

      this.el.melodyTrack.innerHTML = "";
      this.el.chordTrack.innerHTML = '<option value="none">None</option>';

      tracks.forEach(({ t, idx }) => {
        const label = t.name?.trim() || t.instrument?.name || `Track ${idx + 1}`;
        const text = `${label} (${t.notes.length})`;

        const o1 = document.createElement("option");
        o1.value = String(idx);
        o1.textContent = text;
        this.el.melodyTrack.appendChild(o1);

        const o2 = document.createElement("option");
        o2.value = String(idx);
        o2.textContent = text;
        this.el.chordTrack.appendChild(o2);
      });

      if (tracks.length > 1) {
        this.el.chordTrack.value = String(tracks[1].idx);
      }

      this.el.keySelect.value = String(detectMidiKeyPitchClass(this.customMidi));
      const firstBar = getFirstPopulatedBar(this.customMidi, tracks[0].idx);
      this.el.barStart.value = String(firstBar);
      this.el.barEnd.value = String(firstBar + 3);

      this.rebuildFromMidi(false);
    } catch (err) {
      console.error(err);
      this.el.status.textContent = "Could not parse MIDI file";
    }
  }

  rebuildFromMidi(autoPlay = false) {
    const phrase = buildPhraseFromMidi(this.customMidi, {
      title: this.customMidiTitle,
      melodyTrackIdx: parseInt(this.el.melodyTrack.value, 10),
      chordTrackVal: this.el.chordTrack.value,
      keyPc: parseInt(this.el.keySelect.value, 10),
      barStart: parseInt(this.el.barStart.value, 10),
      barEnd: parseInt(this.el.barEnd.value, 10)
    });
    this.setPhrase(phrase, autoPlay);
  }

  setPhrase(phrase, autoPlay = false) {
    this.pause(false);
    this.phrase = phrase;
    this.guesses = new Array(phrase.notes.length).fill(null);
    this.cursor = 0;
    this.solved = false;
    this.firstPlayDone = false;
    this.playingIdx = -1;

    this.el.keyBadge.textContent = `Key · ${midiToNoteName(phrase.tonicMidi)}`;
    this.el.bpmBadge.textContent = `${phrase.bpm} BPM`;

    if (phrase.notes.length === 0) {
      this.el.status.textContent = "No notes in this bar range — adjust bars";
    } else {
      this.el.status.textContent = `${phrase.notes.length} notes · Press Play to hear tonic + melody`;
    }

    this.el.playBtn.textContent = "Play";
    this.mountBlanks();
    this.setKeypadEnabled(phrase.notes.length > 0);
    this.el.barBtn.disabled = phrase.notes.length === 0;

    if (autoPlay && phrase.notes.length > 0) {
      this.start();
    }
  }

  // Build blank DOM once per phrase — zero DOM thrashing during playback
  mountBlanks() {
    this.el.blanks.innerHTML = "";
    this.blankEls = [];
    if (!this.phrase) return;

    let prevBar = null;
    this.phrase.notes.forEach((note, idx) => {
      if (prevBar !== null && note.bar !== prevBar) {
        const sep = document.createElement("span");
        sep.className = "bar-sep";
        sep.setAttribute("aria-hidden", "true");
        this.el.blanks.appendChild(sep);
      }
      prevBar = note.bar;

      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "blank";
      slot.style.width = `${Math.round(note.relWidth * 32)}px`;
      slot.textContent = "_";

      slot.addEventListener("click", () => this.auditionBlank(idx));
      this.el.blanks.appendChild(slot);
      this.blankEls.push(slot);
    });

    this.updateBlankClasses();
  }

  updateBlankClasses() {
    this.blankEls.forEach((slot, idx) => {
      const guess = this.guesses[idx];
      slot.textContent = guess || "_";
      slot.classList.toggle("correct", Boolean(guess));
      slot.classList.toggle("cursor", idx === this.cursor && !this.solved);
      slot.classList.toggle("playing", idx === this.playingIdx);
    });
  }

  setPlayingIdx(idx) {
    if (this.playingIdx === idx) return;
    if (this.playingIdx >= 0 && this.blankEls[this.playingIdx]) {
      this.blankEls[this.playingIdx].classList.remove("playing");
    }
    this.playingIdx = idx;
    if (idx >= 0 && this.blankEls[idx]) {
      this.blankEls[idx].classList.add("playing");
    }
  }

  setKeypadEnabled(enabled) {
    this.el.keypad.querySelectorAll(".key-btn").forEach((btn) => {
      btn.disabled = !enabled;
    });
  }

  async auditionBlank(idx) {
    if (!this.phrase) return;
    if (this.isPlaying) this.pause(true);
    clearTimeout(this.auditionTimer);
    this.audio.stopAllNotes();

    if (!this.solved && !this.guesses[idx]) {
      this.cursor = idx;
    }
    this.playingIdx = idx;
    this.updateBlankClasses();

    try {
      const inst = await this.audio.getInstrument(this.el.instrumentSelect.value, "lead");
      const note = this.phrase.notes[idx];
      const speed = parseFloat(this.el.speedSelect.value) || 1;
      const dur = Math.max(0.45, note.duration / speed);
      this.audio.playNote(inst, note.midi, this.audio.ctx.currentTime, dur, 1.0);
      this.auditionTimer = setTimeout(() => {
        if (!this.isPlaying) this.setPlayingIdx(-1);
      }, Math.round(dur * 1000));
    } catch (err) {
      console.error(err);
    }
  }

  async playCurrentBar() {
    if (!this.phrase || this.phrase.notes.length === 0) return;
    if (this.isPlaying) this.pause(true);
    clearTimeout(this.auditionTimer);
    this.audio.stopAllNotes();

    const targetBar = this.phrase.notes[this.cursor]?.bar ?? this.phrase.notes[0].bar;
    const barNotes = this.phrase.notes
      .map((n, idx) => ({ n, idx }))
      .filter(({ n }) => n.bar === targetBar);
    if (barNotes.length === 0) return;

    const minTime = barNotes[0].n.time;
    const maxEnd = barNotes.reduce((mx, { n }) => Math.max(mx, n.time + n.duration), minTime);
    const speed = parseFloat(this.el.speedSelect.value) || 1;

    try {
      const lead = await this.audio.getInstrument(this.el.instrumentSelect.value, "lead");
      const chords = this.mix.chords
        ? await this.audio.getInstrument("electric_piano_1", "chord")
        : null;

      if (this.mix.drone) this.audio.startDrone(this.phrase.tonicMidi);

      const startAt = this.audio.ctx.currentTime + 0.05;
      barNotes.forEach(({ n }) => {
        if (!this.mix.melody) return;
        const when = startAt + (n.time - minTime) / speed;
        const dur = Math.max(0.12, (n.duration / speed) * 0.92);
        this.audio.playNote(lead, n.midi, when, dur, 1.0);
      });

      if (chords && this.mix.chords) {
        this.phrase.chords
          .filter((c) => c.time + c.duration > minTime && c.time < maxEnd)
          .forEach((c) => {
            const relStart = Math.max(0, c.time - minTime);
            const dur = Math.max(0.15, (Math.min(c.time + c.duration, maxEnd) - Math.max(c.time, minTime)) / speed);
            this.audio.playNote(chords, c.midi, startAt + relStart / speed, dur, 0.52);
          });
      }

      const barRunToken = ++this.runId;
      const tick = () => {
        if (this.runId !== barRunToken) return;
        const elapsed = this.audio.ctx.currentTime - startAt;
        if (elapsed > (maxEnd - minTime) / speed + 0.1) {
          this.setPlayingIdx(-1);
          return;
        }
        let active = -1;
        for (const { n, idx } of barNotes) {
          const t0 = (n.time - minTime) / speed;
          const t1 = (n.time + n.duration - minTime) / speed;
          if (elapsed >= t0 && elapsed < t1) {
            active = idx;
            break;
          }
        }
        this.setPlayingIdx(active);
        this.rafId = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(tick);
    } catch (err) {
      console.error(err);
    }
  }

  scheduleCycle(lead, chords, speed) {
    const startAt = this.audio.ctx.currentTime + 0.06;
    this.loopStartCtxTime = startAt;
    this.loopTotalSec = this.phrase.durationSec / speed;

    if (this.firstPlayDone && this.mix.drone) {
      this.audio.startDrone(this.phrase.tonicMidi);
    }

    if (this.mix.melody) {
      this.phrase.notes.forEach((n) => {
        const when = startAt + n.time / speed;
        const dur = Math.max(0.12, (n.duration / speed) * 0.92);
        this.audio.playNote(lead, n.midi, when, dur, 1.0);
      });
    }

    if (chords && this.mix.chords) {
      this.phrase.chords.forEach((c) => {
        const when = startAt + c.time / speed;
        const dur = Math.max(0.15, (c.duration / speed) * 0.95);
        this.audio.playNote(chords, c.midi, when, dur, 0.52);
      });
    }
  }

  startPlayheadSync(currentId, speed) {
    const tick = () => {
      if (!this.isPlaying || currentId !== this.runId || !this.phrase) return;
      const elapsed = this.audio.ctx.currentTime - this.loopStartCtxTime;

      let active = -1;
      for (let i = 0; i < this.phrase.notes.length; i++) {
        const n = this.phrase.notes[i];
        const t0 = n.time / speed;
        const t1 = (n.time + n.duration) / speed;
        if (elapsed >= t0 && elapsed < t1) {
          active = i;
          break;
        }
      }
      this.setPlayingIdx(active);
      this.rafId = requestAnimationFrame(tick);
    };

    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(tick);
  }

  async loop(currentId) {
    try {
      while (this.isPlaying && currentId === this.runId && this.phrase) {
        const speed = parseFloat(this.el.speedSelect.value) || 1;
        this.el.status.textContent = "Loading...";

        const lead = await this.audio.getInstrument(this.el.instrumentSelect.value, "lead");
        const chords = this.mix.chords
          ? await this.audio.getInstrument("electric_piano_1", "chord")
          : null;
        if (!this.isPlaying || currentId !== this.runId) return;

        // Play a brief tonic anchor before the very first listen so the ear locks onto 1
        if (!this.firstPlayDone) {
          this.el.status.textContent = `Tonic anchor (${midiToNoteName(this.phrase.tonicMidi)})...`;
          await this.audio.playTonicCue(this.phrase.tonicMidi);
          await sleep(1100);
          if (!this.isPlaying || currentId !== this.runId) return;
        }

        this.el.status.textContent = this.firstPlayDone
          ? "Fill in the scale degrees"
          : "Listen to the phrase...";

        this.scheduleCycle(lead, chords, speed);
        this.startPlayheadSync(currentId, speed);

        await sleep(Math.ceil((this.loopTotalSec + 1.3) * 1000));
        if (!this.isPlaying || currentId !== this.runId) return;

        cancelAnimationFrame(this.rafId);
        this.setPlayingIdx(-1);

        if (!this.firstPlayDone) {
          this.firstPlayDone = true;
          if (this.mix.drone) this.audio.startDrone(this.phrase.tonicMidi);
          this.el.status.textContent = "Fill in the scale degrees";
        }
      }
    } catch (err) {
      console.error(err);
      this.el.status.textContent = "Audio error";
      this.pause(false);
    }
  }

  start() {
    this.ensureLoaded();
    if (!this.phrase || this.phrase.notes.length === 0) return;
    clearTimeout(this.auditionTimer);
    this.isPlaying = true;
    this.runId += 1;
    this.el.playBtn.textContent = "Pause";
    this.el.playBtn.classList.add("running");
    this.audio.acquireWakeLock();
    this.loop(this.runId);
  }

  pause(keepDrone = true) {
    this.isPlaying = false;
    this.runId += 1;
    clearTimeout(this.auditionTimer);
    cancelAnimationFrame(this.rafId);
    this.audio.stopAllNotes();
    if (!keepDrone || !this.firstPlayDone || !this.mix.drone) {
      this.audio.stopDrone();
    }
    this.audio.releaseWakeLock();
    this.el.playBtn.textContent = this.firstPlayDone ? "Resume" : "Play";
    this.el.playBtn.classList.remove("running");
    this.setPlayingIdx(-1);
  }

  moveCursor(delta) {
    if (!this.phrase || this.solved || this.phrase.notes.length === 0) return;
    const len = this.phrase.notes.length;
    this.cursor = (this.cursor + delta + len) % len;
    this.updateBlankClasses();
  }

  submitGuess(deg) {
    if (this.solved || !this.phrase || this.phrase.notes.length === 0) return;
    const expected = this.phrase.notes[this.cursor].degree;

    if (deg === expected) {
      this.guesses[this.cursor] = deg;
      const nextEmpty = this.guesses.findIndex((g) => g === null);
      if (nextEmpty === -1) {
        this.solved = true;
        this.pause(false);
        this.updateBlankClasses();
        this.setKeypadEnabled(false);
        this.el.status.textContent = `Solved · ${this.phrase.title}`;
      } else {
        this.cursor = nextEmpty;
        this.updateBlankClasses();
      }
    } else {
      const slot = this.blankEls[this.cursor];
      if (slot) {
        slot.classList.remove("wrong");
        void slot.offsetWidth;
        slot.classList.add("wrong");
      }
      this.el.status.textContent = `Not ${deg} — listen again`;
    }
  }
}
