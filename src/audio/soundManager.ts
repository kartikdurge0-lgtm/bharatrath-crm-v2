export type SoundType =
  | "success"
  | "payment-success"
  | "error"
  | "notification";

const SOUND_VOLUME = 0.14;

let audioContext: AudioContext | null = null;
let speechTimer: ReturnType<typeof setTimeout> | null = null;
let pendingVoiceListener: (() => void) | null = null;
let speechRequestId = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  try {
    if (!audioContext || audioContext.state === "closed") {
      const AudioContextClass =
        window.AudioContext ||
        (
          window as typeof window & {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;

      if (!AudioContextClass) return null;

      audioContext = new AudioContextClass();
    }

    return audioContext;
  } catch (error) {
    console.warn("[CRM Audio] AudioContext unavailable:", error);
    return null;
  }
}

async function resumeAudioContext(): Promise<AudioContext | null> {
  const context = getAudioContext();
  if (!context) return null;

  try {
    if (context.state === "suspended") {
      await context.resume();
    }

    if (context.state !== "running") {
      console.warn("[CRM Audio] Context state:", context.state);
      return null;
    }

    return context;
  } catch (error) {
    console.warn("[CRM Audio] Resume failed:", error);
    return null;
  }
}

function playTone(
  context: AudioContext,
  frequency: number,
  duration: number,
  startDelay = 0,
  type: OscillatorType = "sine",
  volume = SOUND_VOLUME,
): void {
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  const startTime = context.currentTime + startDelay;
  const endTime = startTime + duration;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startTime);

  gainNode.gain.setValueAtTime(0.001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(
    volume,
    startTime + Math.min(0.035, duration / 3),
  );
  gainNode.gain.exponentialRampToValueAtTime(0.001, endTime);

  oscillator.connect(gainNode);
  gainNode.connect(context.destination);

  oscillator.onended = () => {
    oscillator.disconnect();
    gainNode.disconnect();
  };

  oscillator.start(startTime);
  oscillator.stop(endTime + 0.03);
}

export async function playSound(sound: SoundType): Promise<void> {
  const context = await resumeAudioContext();
  if (!context) return;

  try {
    switch (sound) {
      case "success":
        playTone(context, 659.25, 0.12);
        playTone(context, 880, 0.18, 0.1);
        break;

      case "payment-success":
        playTone(context, 523.25, 0.13);
        playTone(context, 659.25, 0.13, 0.12);
        playTone(context, 783.99, 0.16, 0.24);
        playTone(context, 1046.5, 0.24, 0.36, "sine", 0.12);
        break;

      case "error":
        playTone(context, 392, 0.13, 0, "triangle", 0.11);
        playTone(context, 311.13, 0.18, 0.14, "triangle", 0.11);
        break;

      case "notification":
        playTone(context, 659.25, 0.18, 0, "sine", 0.12);
        playTone(context, 880, 0.26, 0.13, "sine", 0.12);
        break;
    }
  } catch (error) {
    console.warn("[CRM Audio] Playback failed:", error);
  }
}

function getPreferredVoice(text: string): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return undefined;
  }

  const voices = window.speechSynthesis.getVoices();
  const containsHindi = /[\u0900-\u097F]/.test(text);

  const femaleNames = [
    "heera",
    "swara",
    "neerja",
    "priya",
    "veena",
    "lekha",
    "female",
    "woman",
  ];

  const languageVoices = voices.filter((voice) =>
    containsHindi ? /^hi(-|_)/i.test(voice.lang) : /^en(-|_)/i.test(voice.lang),
  );

  const indianVoices = languageVoices.filter((voice) =>
    containsHindi
      ? /^hi(-IN|_IN)?$/i.test(voice.lang)
      : /^en(-IN|_IN)$/i.test(voice.lang),
  );

  const preferredVoices = indianVoices.length ? indianVoices : languageVoices;

  const femaleVoice = preferredVoices.find((voice) =>
    femaleNames.some((name) => voice.name.toLowerCase().includes(name)),
  );

  const selectedVoice = femaleVoice || preferredVoices[0] || voices[0];

  console.info("[CRM Speech] Selected voice:", {
    name: selectedVoice?.name,
    language: selectedVoice?.lang,
    femaleMatch: femaleVoice ? true : false,
  });

  return selectedVoice;
}

function removePendingVoiceListener(): void {
  if (
    pendingVoiceListener &&
    typeof window !== "undefined" &&
    "speechSynthesis" in window
  ) {
    window.speechSynthesis.removeEventListener(
      "voiceschanged",
      pendingVoiceListener,
    );
  }

  pendingVoiceListener = null;
}

export function speak(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    volume?: number;
  },
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    console.warn("[CRM Speech] Speech synthesis unavailable.");
    return;
  }

  const synthesis = window.speechSynthesis;
  const requestId = ++speechRequestId;

  removePendingVoiceListener();

  if (speechTimer) {
    clearTimeout(speechTimer);
    speechTimer = null;
  }

  const speakNow = () => {
    if (requestId !== speechRequestId) return;

    removePendingVoiceListener();

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = getPreferredVoice(text);

      const containsHindi = /[\u0900-\u097F]/.test(text);

      utterance.lang = voice?.lang ?? (containsHindi ? "hi-IN" : "en-IN");

      if (voice) {
        utterance.voice = voice;
      }

      utterance.rate = options?.rate ?? 0.9;
      utterance.pitch = options?.pitch ?? 1.05;
      utterance.volume = options?.volume ?? 0.9;

      utterance.onstart = () => {
        console.info("[CRM Speech] Started", {
          voice: utterance.voice?.name ?? "browser default",
          language: utterance.lang,
        });
      };

      utterance.onerror = (event) => {
        console.warn("[CRM Speech] Error:", event.error);
      };

      utterance.onend = () => {
        console.info("[CRM Speech] Finished");
      };

      if (synthesis.speaking || synthesis.pending) {
        synthesis.cancel();
      }

      speechTimer = setTimeout(() => {
        speechTimer = null;

        if (requestId !== speechRequestId) return;

        try {
          synthesis.speak(utterance);
        } catch (error) {
          console.warn("[CRM Speech] Start failed:", error);
        }
      }, 100);
    } catch (error) {
      console.warn("[CRM Speech] Setup failed:", error);
    }
  };

  try {
    if (synthesis.getVoices().length > 0) {
      speakNow();
      return;
    }

    let handled = false;

    const handleVoicesChanged = () => {
      if (handled || requestId !== speechRequestId) return;

      handled = true;
      speakNow();
    };

    pendingVoiceListener = handleVoicesChanged;

    synthesis.addEventListener("voiceschanged", handleVoicesChanged);

    // Fallback for browsers that do not promptly load voices.
    setTimeout(() => {
      if (handled || requestId !== speechRequestId) return;

      handled = true;
      speakNow();
    }, 1000);
  } catch (error) {
    console.warn("[CRM Speech] Unavailable:", error);
  }
}

export async function playPaymentSuccess(): Promise<void> {
  await playSound("payment-success");
}

export function stopVoice(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }

  speechRequestId++;

  if (speechTimer) {
    clearTimeout(speechTimer);
    speechTimer = null;
  }

  removePendingVoiceListener();

  try {
    window.speechSynthesis.cancel();
  } catch (error) {
    console.warn("[CRM Speech] Stop failed:", error);
  }
}
