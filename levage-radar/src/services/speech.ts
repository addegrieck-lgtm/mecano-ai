/**
 * Dictée vocale via la reconnaissance vocale du navigateur (Web Speech API).
 * Selon le navigateur, la transcription est faite sur l'appareil ou par le service du fabricant
 * (Google pour Chrome, Apple pour Safari) : une connexion peut être nécessaire, ce qui est signalé.
 * Architecture prête pour un autre moteur : implémenter `SpeechEngine`.
 */

export interface SpeechEngine {
  readonly name: string;
  readonly needsNetwork: boolean;
  start(onText: (finalText: string, interim: string) => void, onEnd: (error?: string) => void): void;
  stop(): void;
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => RecognitionLike;

function ctor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function speechSupported() {
  return !!ctor();
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Accès au microphone refusé. Autorisez-le dans les réglages du navigateur.",
  "service-not-allowed": "Dictée non autorisée sur ce navigateur.",
  network: "La dictée nécessite une connexion Internet sur ce navigateur.",
  "no-speech": "Aucune parole détectée.",
  "audio-capture": "Aucun microphone disponible.",
};

export function browserEngine(lang: string): SpeechEngine | null {
  const C = ctor();
  if (!C) return null;
  let rec: RecognitionLike | null = null;
  return {
    name: "Reconnaissance vocale du navigateur",
    needsNetwork: true,
    start(onText, onEnd) {
      rec = new C();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      let finalText = "";
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += `${r[0].transcript} `;
          else interim += r[0].transcript;
        }
        onText(finalText.trim(), interim);
      };
      let err: string | undefined;
      rec.onerror = (e) => {
        if (e.error !== "aborted") err = ERRORS[e.error] ?? `Dictée interrompue (${e.error}).`;
      };
      rec.onend = () => onEnd(err);
      rec.start();
    },
    stop() {
      rec?.stop();
    },
  };
}
