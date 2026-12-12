const STORAGE_KEY = "musical.prefs.v1";

const DEFAULTS = {
  tab: "pocket",
  pocketInstrument: "electric_bass_finger",
  pocketTonic: "random",
  pocketDrone: true,
  pocketGap: 1500,
  melodyInstrument: "electric_guitar_clean",
  melodySpeed: 1,
  mixMelody: true,
  mixChords: true,
  mixDrone: true
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(patch) {
  const next = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota/private-mode errors
  }
  return next;
}
