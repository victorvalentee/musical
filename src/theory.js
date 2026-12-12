export const NOTE_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
export const DEGREE_NAMES = ["1", "b2", "2", "b3", "3", "4", "#4", "5", "b6", "6", "b7", "7"];

export const MAJOR_DEGREES = [
  { semitones: 2,  name: "2", spoken: "2" },
  { semitones: 4,  name: "3", spoken: "3" },
  { semitones: 5,  name: "4", spoken: "4" },
  { semitones: 7,  name: "5", spoken: "5" },
  { semitones: 9,  name: "6", spoken: "6" },
  { semitones: 11, name: "7", spoken: "7" },
  { semitones: 12, name: "1", spoken: "1" }
];

export const INSTRUMENTS = [
  { id: "electric_bass_finger", label: "Electric Bass (Finger)", bassRegister: true },
  { id: "acoustic_bass",        label: "Acoustic Bass",          bassRegister: true },
  { id: "electric_bass_pick",   label: "Electric Bass (Pick)",   bassRegister: true },
  { id: "electric_guitar_clean", label: "Clean Guitar",          bassRegister: false },
  { id: "acoustic_grand_piano", label: "Grand Piano",            bassRegister: false },
  { id: "electric_piano_1",     label: "Electric Piano",         bassRegister: false }
];

export function midiToNoteName(midi) {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function semitoneToDegree(semitones) {
  return DEGREE_NAMES[((semitones % 12) + 12) % 12];
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
