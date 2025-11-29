
export enum ProcessingStep {
  IDLE = 'idle',
  EXTRACTING = 'extracting',
  TRANSCRIBING = 'transcribing',
  TRANSLATING = 'translating',
  SYNTHESIZING = 'synthesizing',
  READY = 'ready',
  ERROR = 'error'
}

export enum Gender {
  MALE = 'Male',
  FEMALE = 'Female'
}

// Gemini TTS Voices
export enum VoiceName {
  Puck = 'Puck',   // Maleish
  Charon = 'Charon', // Maleish
  Kore = 'Kore',   // Femaleish
  Fenrir = 'Fenrir', // Maleish
  Zephyr = 'Zephyr'  // Femaleish
}

export interface VoiceOption {
  name: VoiceName;
  label: string; // Arabic label
  gender: Gender;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  { name: VoiceName.Puck, label: 'رجل - هادئ (Puck)', gender: Gender.MALE },
  { name: VoiceName.Charon, label: 'رجل - عميق (Charon)', gender: Gender.MALE },
  { name: VoiceName.Fenrir, label: 'رجل - قوي (Fenrir)', gender: Gender.MALE },
  { name: VoiceName.Kore, label: 'امرأة - هادئة (Kore)', gender: Gender.FEMALE },
  { name: VoiceName.Zephyr, label: 'امرأة - حيوية (Zephyr)', gender: Gender.FEMALE },
];

export interface TranscriptSegment {
  speaker: string;
  original: string;
  translated: string;
}

export interface SpeakerVoiceMap {
  [speakerName: string]: VoiceName;
}

export interface ProcessLog {
  step: ProcessingStep;
  message: string;
}
