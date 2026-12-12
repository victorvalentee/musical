import { INSTRUMENTS, MAJOR_DEGREES, midiToNoteName, sleep } from "./theory.js";
import { savePrefs } from "./storage.js";

const ROUNDS_PER_KEY = 5;

export class PocketController {
  constructor(audio, prefs) {
    this.audio = audio;
    this.isRunning = false;
    this.runId = 0;
    this.lastDegree = null;
    this.currentExercise = null;
    this.currentTonic = null;
    this.roundsInKey = 0;

    this.el = {
      phase: document.getElementById("phaseText"),
      answer: document.getElementById("answerText"),
      keyBadge: document.getElementById("pocketKeyBadge"),
      instrument: document.getElementById("pocketInstrument"),
      tonic: document.getElementById("pocketTonic"),
      drone: document.getElementById("pocketDronePill"),
      gap: document.getElementById("pocketGap"),
      toggleBtn: document.getElementById("pocketToggleBtn")
    };

    this.droneEnabled = Boolean(prefs.pocketDrone);
    this.initControls(prefs);
  }

  initControls(prefs) {
    INSTRUMENTS.forEach((inst) => {
      const opt = document.createElement("option");
      opt.value = inst.id;
      opt.textContent = inst.label;
      this.el.instrument.appendChild(opt);
    });

    this.el.instrument.value = prefs.pocketInstrument;
    this.el.tonic.value = String(prefs.pocketTonic);
    this.el.gap.value = String(prefs.pocketGap);
    this.syncDronePill();

    this.el.instrument.addEventListener("change", () => {
      savePrefs({ pocketInstrument: this.el.instrument.value });
    });

    this.el.tonic.addEventListener("change", () => {
      this.currentTonic = null;
      this.roundsInKey = 0;
      savePrefs({ pocketTonic: this.el.tonic.value });
    });

    this.el.gap.addEventListener("change", () => {
      savePrefs({ pocketGap: parseInt(this.el.gap.value, 10) });
    });

    this.el.drone.addEventListener("click", () => {
      this.droneEnabled = !this.droneEnabled;
      this.syncDronePill();
      savePrefs({ pocketDrone: this.droneEnabled });
      if (!this.isRunning) return;
      if (this.droneEnabled && this.currentTonic !== null) {
        this.audio.startDrone(this.currentTonic);
      } else {
        this.audio.stopDrone();
      }
    });

    this.el.toggleBtn.addEventListener("click", () => {
      if (this.isRunning) this.pause();
      else this.start();
    });
  }

  syncDronePill() {
    this.el.drone.classList.toggle("active", this.droneEnabled);
    this.el.drone.setAttribute("aria-pressed", String(this.droneEnabled));
  }

  pickTonicMidi() {
    const val = this.el.tonic.value;
    if (val !== "random") {
      this.currentTonic = parseInt(val, 10);
      this.roundsInKey = 0;
      return this.currentTonic;
    }
    if (this.currentTonic === null || this.roundsInKey >= ROUNDS_PER_KEY) {
      const pool = [40, 41, 42, 43, 44, 45, 46, 47, 48].filter((n) => n !== this.currentTonic);
      this.currentTonic = pool[Math.floor(Math.random() * pool.length)];
      this.roundsInKey = 0;
    }
    this.roundsInKey += 1;
    return this.currentTonic;
  }

  pickDegree() {
    const candidates = MAJOR_DEGREES.filter((d) => d !== this.lastDegree);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.lastDegree = chosen;
    return chosen;
  }

  start() {
    this.isRunning = true;
    this.runId += 1;
    this.el.toggleBtn.textContent = "Pause";
    this.el.toggleBtn.classList.add("running");
    this.audio.acquireWakeLock();
    this.loop(this.runId);
  }

  pause() {
    this.isRunning = false;
    this.runId += 1;
    this.audio.stopAllNotes();
    this.audio.stopDrone();
    this.audio.cancelSpeech();
    this.audio.releaseWakeLock();
    this.el.toggleBtn.textContent = this.currentExercise ? "Resume" : "Start";
    this.el.toggleBtn.classList.remove("running");
    this.el.toggleBtn.disabled = false;
    this.el.phase.textContent = "Paused";
  }

  async loop(currentRunId) {
    try {
      while (this.isRunning && currentRunId === this.runId) {
        const instName = this.el.instrument.value;
        this.el.phase.textContent = "Loading...";
        const inst = await this.audio.getInstrument(instName, "lead");
        if (!this.isRunning || currentRunId !== this.runId) break;

        if (!this.currentExercise) {
          const tonic = this.pickTonicMidi();
          const degree = this.pickDegree();
          const base = tonic + degree.semitones;
          const rawCandidates =
            degree.semitones === 12 ? [tonic - 12, tonic + 12] : [base - 12, base];
          const octaveCandidates = rawCandidates.filter((n) => n >= 28 && n <= 64);
          const target = octaveCandidates[Math.floor(Math.random() * octaveCandidates.length)];
          this.currentExercise = { tonic, degree, target };
        }

        const { tonic, degree, target } = this.currentExercise;
        this.el.keyBadge.textContent = `Key · ${midiToNoteName(tonic)}`;

        if (this.droneEnabled) this.audio.startDrone(tonic);
        else this.audio.stopDrone();

        this.el.answer.textContent = "—";

        // 1. Tonic (1.0s + 1.0s silence)
        this.el.phase.textContent = "Tonic";
        this.audio.playNote(inst, tonic, this.audio.ctx.currentTime, 1.0, 1.0);
        await sleep(2000);
        if (!this.isRunning || currentRunId !== this.runId) break;

        // 2. Target degree (1.0s + 1.0s silence)
        this.el.phase.textContent = "Scale Degree";
        this.audio.playNote(inst, target, this.audio.ctx.currentTime, 1.0, 1.0);
        await sleep(2000);
        if (!this.isRunning || currentRunId !== this.runId) break;

        // 3. Harmonic (3.0s + 1.0s silence)
        this.el.phase.textContent = "Harmonic";
        const now = this.audio.ctx.currentTime;
        this.audio.playNote(inst, tonic, now, 3.0, 0.78);
        this.audio.playNote(inst, target, now, 3.0, 0.78);
        await sleep(4000);
        if (!this.isRunning || currentRunId !== this.runId) break;

        // 4. Spoken & visual answer
        this.el.phase.textContent = "Answer";
        this.el.answer.textContent = `${degree.name} (${midiToNoteName(tonic)}, ${midiToNoteName(target)})`;
        await this.audio.speak(degree.spoken);
        if (!this.isRunning || currentRunId !== this.runId) break;

        // 5. Gap before next round
        this.currentExercise = null;
        const gap = parseInt(this.el.gap.value, 10) || 1500;
        this.el.phase.textContent = "Next...";
        await sleep(gap);
      }
    } catch (err) {
      console.error(err);
      this.el.phase.textContent = "Audio error";
      this.pause();
    }
  }
}
