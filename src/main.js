import { AudioEngine } from "./audio.js";
import { loadPrefs, savePrefs } from "./storage.js";
import { PocketController } from "./pocket.js";
import { MelodyController } from "./melody.js";

const prefs = loadPrefs();
const audio = new AudioEngine();
const pocket = new PocketController(audio, prefs);
const melody = new MelodyController(audio, prefs);

const tabPocket = document.getElementById("tabPocket");
const tabMelody = document.getElementById("tabMelody");
const pocketView = document.getElementById("pocketView");
const melodyView = document.getElementById("melodyView");

let activeTab = null;

function switchTab(tab) {
  if (activeTab === tab) return;
  if (pocket.isRunning) pocket.pause();
  if (melody.isPlaying || audio.hasDrone()) melody.pause(false);

  activeTab = tab;
  savePrefs({ tab });

  const isPocket = tab === "pocket";
  tabPocket.classList.toggle("active", isPocket);
  tabMelody.classList.toggle("active", !isPocket);
  tabPocket.setAttribute("aria-selected", String(isPocket));
  tabMelody.setAttribute("aria-selected", String(!isPocket));
  pocketView.classList.toggle("hidden", !isPocket);
  melodyView.classList.toggle("hidden", isPocket);

  if (!isPocket) {
    melody.ensureLoaded();
  }
}

tabPocket.addEventListener("click", () => switchTab("pocket"));
tabMelody.addEventListener("click", () => switchTab("melody"));

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && (pocket.isRunning || melody.isPlaying)) {
    audio.acquireWakeLock();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
  if (activeTab !== "melody") return;

  if (e.key >= "1" && e.key <= "7") {
    melody.submitGuess(e.key);
  } else if (e.code === "Space") {
    e.preventDefault();
    melody.el.playBtn.click();
  } else if (e.key === "r" || e.key === "R") {
    e.preventDefault();
    melody.playCurrentBar();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    melody.moveCursor(1);
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    melody.moveCursor(-1);
  }
});

switchTab(prefs.tab === "melody" ? "melody" : "pocket");
