
import { GoogleGenAI, Modality } from "@google/genai";
import { VoiceName, TranscriptSegment, SpeakerVoiceMap } from "../types";
import { base64ToUint8Array, addWavHeader } from "./audioUtils";

const API_KEY = process.env.API_KEY || ''; 
const ai = new GoogleGenAI({ apiKey: API_KEY });

// 1. Transcribe Audio (With Speaker Diarization)
export const transcribeAudio = async (audioBlob: Blob): Promise<TranscriptSegment[]> => {
  const reader = new FileReader();
  const base64Promise = new Promise<string>((resolve, reject) => {
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
  });
  reader.readAsDataURL(audioBlob);
  const base64Audio = await base64Promise;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'audio/wav',
            data: base64Audio
          }
        },
        {
          text: `
            Analyze the audio and provide a transcript with speaker identification.
            
            Return the result ONLY as a JSON array of objects.
            Format:
            [
              { "speaker": "Speaker 1", "text": "Hello, how are you?" },
              { "speaker": "Speaker 2", "text": "I am fine, thanks." }
            ]

            Rules:
            1. Identify distinct speakers (e.g., "Speaker 1", "Speaker 2", or "Narrator").
            2. If you can infer gender or role, use labels like "Male Speaker 1", "Female Speaker 1".
            3. Do not include timestamps.
            4. Output VALID JSON only. No markdown formatting.
          `
        }
      ]
    },
    config: {
      responseMimeType: "application/json"
    }
  });

  try {
    const jsonText = response.text || "[]";
    const rawSegments = JSON.parse(jsonText);
    
    // Map to our internal structure
    return rawSegments.map((seg: any) => ({
      speaker: seg.speaker || "Speaker 1",
      original: seg.text || "",
      translated: "" // Empty initially
    }));
  } catch (e) {
    console.error("Failed to parse transcription JSON", e);
    // Fallback if JSON fails
    return [{ speaker: "Speaker 1", original: response.text || "", translated: "" }];
  }
};

// 2. Translate Text (Preserving Structure)
export const translateSegments = async (segments: TranscriptSegment[], targetLanguage: string): Promise<TranscriptSegment[]> => {
  const inputJson = JSON.stringify(segments.map(s => ({ speaker: s.speaker, text: s.original })));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `
      Role: Professional Video Dubbing Translator.
      Task: Translate the 'text' field in the provided JSON array into ${targetLanguage}.
      
      CRITICAL INSTRUCTIONS:
      1. Keep the 'speaker' field EXACTLY as is.
      2. **Duration Matching**: The translation MUST take approximately the same amount of time to speak as the original text.
      3. **Lip-Sync Compatibility**: Prefer words that match the rhythm.
      4. Output ONLY the valid JSON array.
      
      Input JSON:
      ${inputJson}
    `,
    config: {
      responseMimeType: "application/json"
    }
  });

  try {
    const translatedJson = JSON.parse(response.text || "[]");
    
    // Merge translation back into original segments
    return segments.map((seg, index) => {
      const trans = translatedJson[index];
      return {
        ...seg,
        translated: trans ? trans.text : ""
      };
    });
  } catch (e) {
    console.error("Failed to parse translation JSON", e);
    // Fallback: return segments with empty translation or raw text
    return segments.map(s => ({ ...s, translated: "Translation Error" }));
  }
};

// 3. Generate Speech (Multi-Speaker TTS)
export const generateMultiSpeakerSpeech = async (segments: TranscriptSegment[], speakerVoiceMap: SpeakerVoiceMap): Promise<string> => {
  
  // 1. Construct the Script string (Speaker: Text)
  let promptText = "TTS the following conversation:\n";
  segments.forEach(seg => {
    // Ensure speaker name doesn't contain colons to avoid parsing issues, though API handles it well usually.
    const safeSpeaker = seg.speaker.replace(':', '');
    promptText += `${safeSpeaker}: ${seg.translated}\n`;
  });

  // 2. Construct Speaker Configs
  const uniqueSpeakers = Array.from(new Set(segments.map(s => s.speaker)));
  const speakerConfigs = uniqueSpeakers.map(speaker => ({
    speaker: speaker.replace(':', ''),
    voiceConfig: {
      prebuiltVoiceConfig: {
        voiceName: speakerVoiceMap[speaker] || VoiceName.Puck // Default fallback
      }
    }
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: [
      { parts: [{ text: promptText }] }
    ],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: speakerConfigs
        }
      }
    }
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  
  if (!base64Audio) {
    throw new Error("No audio data returned from Gemini");
  }

  const pcmBytes = base64ToUint8Array(base64Audio);
  const wavBuffer = addWavHeader(pcmBytes, 24000, 1);
  const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
  
  return URL.createObjectURL(wavBlob);
};
