import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AssistantAction,
  ConfirmationRequest,
  VoiceSettings,
} from "../types/assistant";
import {
  blobToBase64,
  computeRms,
  decodeBase64PcmToFloat32,
  float32ToInt16Base64,
  playSoftChime,
} from "../lib/audio";

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "listening"
  | "speaking"
  | "error";

interface UseVoiceEngineOptions {
  settings: VoiceSettings;
  getContextSnapshot: () => Record<string, unknown>;
  onActions: (actions: AssistantAction[], confirmations: ConfirmationRequest[]) => void;
  onUserTranscript: (text: string, isFinal: boolean) => void;
  onAssistantTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const WAKE_PATTERNS = [
  "hey tanisha",
  "hi tanisha",
  "hello tanisha",
  "tanisha",
  "হে তানিশা",
  "হেই তানিশা",
  "হ্যালো তানিশা",
  "তানিশা",
];

export function useVoiceEngine({
  settings,
  getContextSnapshot,
  onActions,
  onUserTranscript,
  onAssistantTranscript,
  onError,
}: UseVoiceEngineOptions) {
  const [liveState, setLiveState] = useState<LiveConnectionState>("idle");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [wakeWordActive, setWakeWordActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);

  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;
  const isSpeakerMutedRef = useRef(false);
  isSpeakerMutedRef.current = isSpeakerMuted;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const getContextRef = useRef(getContextSnapshot);
  getContextRef.current = getContextSnapshot;

  const onActionsRef = useRef(onActions);
  onActionsRef.current = onActions;

  const onUserTranscriptRef = useRef(onUserTranscript);
  onUserTranscriptRef.current = onUserTranscript;

  const onAssistantTranscriptRef = useRef(onAssistantTranscript);
  onAssistantTranscriptRef.current = onAssistantTranscript;

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Live API refs
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const assistantBufferRef = useRef("");
  const userBufferRef = useRef("");

  // TTS refs
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ttsAnalyserRef = useRef<AnalyserNode | null>(null);
  const ttsRafRef = useRef<number | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

  // Dictation refs
  const dictRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Wake word refs
  const wakeRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const liveStateRef = useRef(liveState);
  liveStateRef.current = liveState;

  // Load browser SpeechSynthesis voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setBrowserVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  // Dynamically update live gain node when volume slider or speaker mute changes
  useEffect(() => {
    const effective = isSpeakerMuted ? 0 : settings.volume;
    if (outputGainRef.current) {
      outputGainRef.current.gain.value = effective;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.volume = Math.max(0, Math.min(1, effective));
    }
  }, [settings.volume, isSpeakerMuted]);

  const stopLivePlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsSpeaking(false);
    if (liveStateRef.current === "speaking") {
      setLiveState("listening");
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    // Cancel pending TTS fetch
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;

    // Cancel TTS Web Audio
    if (ttsRafRef.current) {
      cancelAnimationFrame(ttsRafRef.current);
      ttsRafRef.current = null;
    }
    if (ttsSourceRef.current) {
      try {
        ttsSourceRef.current.stop();
      } catch {
        // ignore
      }
      ttsSourceRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    // Cancel browser speechSynthesis
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    // Interrupt Gemini Live playback too
    stopLivePlayback();
    setIsSpeaking(false);
    setSpeakingMessageId(null);
    setAudioLevel(0);
  }, [stopLivePlayback]);

  const stopLiveSession = useCallback(() => {
    try {
      wsRef.current?.send(JSON.stringify({ type: "close" }));
    } catch {
      // ignore
    }
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    stopLivePlayback();
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    outputGainRef.current = null;
    assistantBufferRef.current = "";
    userBufferRef.current = "";
    setLiveState("idle");
    setAudioLevel(0);
  }, [stopLivePlayback]);

  const scheduleLivePcmChunk = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    const gain = outputGainRef.current;
    if (!outCtx || !gain) return;

    if (outCtx.state === "suspended") {
      outCtx.resume().catch(() => {});
    }

    const samples = decodeBase64PcmToFloat32(base64Pcm);
    const rms = computeRms(samples);
    setAudioLevel(rms);

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;

    // Keep human voice completely natural at default 1.0; apply subtle shift only when customized
    const s = settingsRef.current;
    source.playbackRate.value = Math.max(0.7, Math.min(1.4, s.speed));
    source.detune.value = Math.abs(s.pitch - 1) < 0.02 ? 0 : (s.pitch - 1) * 160;

    source.connect(gain);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration / source.playbackRate.value;

    activeSourcesRef.current.add(source);
    setIsSpeaking(true);
    setLiveState("speaking");

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSpeaking(false);
        setAudioLevel(0);
        if (liveStateRef.current === "speaking") {
          setLiveState("listening");
        }
      }
    };
  }, []);

  const startLiveSession = useCallback(
    async (autoGreet = true) => {
      stopSpeaking();
      stopLiveSession();
      setLiveState("connecting");
      playSoftChime("wake");

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;

        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        const gainNode = outputCtx.createGain();
        gainNode.gain.value = settingsRef.current.volume;
        gainNode.connect(outputCtx.destination);

        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        outputGainRef.current = gainNode;
        nextStartTimeRef.current = outputCtx.currentTime;

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: "setup",
              voiceName: settingsRef.current.voiceName,
              languageMode: settingsRef.current.languageMode,
              contextSnapshot: getContextRef.current(),
              autoGreet,
            })
          );
        };

        ws.onmessage = (event) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          } catch {
            return;
          }

          const type = String(msg.type || "");
          if (type === "ready") {
            setLiveState("listening");
            // Begin microphone PCM streaming once Live session is ready
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);

            processor.onaudioprocess = (e) => {
              if (ws.readyState !== WebSocket.OPEN) return;
              if (isMutedRef.current) {
                if (activeSourcesRef.current.size === 0) setAudioLevel(0);
                return;
              }
              const pcm = e.inputBuffer.getChannelData(0);
              const rms = computeRms(pcm);
              if (activeSourcesRef.current.size === 0) {
                setAudioLevel(rms);
              }
              const base64 = float32ToInt16Base64(pcm);
              ws.send(JSON.stringify({ type: "audio", data: base64 }));
            };
          } else if (type === "audio" && typeof msg.data === "string") {
            scheduleLivePcmChunk(msg.data);
          } else if (type === "interrupted") {
            stopLivePlayback();
            if (assistantBufferRef.current.trim()) {
              onAssistantTranscriptRef.current(
                assistantBufferRef.current.trim(),
                true
              );
              assistantBufferRef.current = "";
            }
          } else if (type === "input_transcript" && typeof msg.text === "string") {
            userBufferRef.current += msg.text;
            onUserTranscriptRef.current(userBufferRef.current.trim(), false);
          } else if (type === "output_transcript" && typeof msg.text === "string") {
            if (userBufferRef.current.trim()) {
              onUserTranscriptRef.current(userBufferRef.current.trim(), true);
              userBufferRef.current = "";
            }
            assistantBufferRef.current += msg.text;
            onAssistantTranscriptRef.current(
              assistantBufferRef.current.trim(),
              false
            );
          } else if (type === "tool_actions") {
            const actions = (msg.actions as AssistantAction[]) || [];
            const confirmations = (msg.confirmations as ConfirmationRequest[]) || [];
            if (actions.length > 0 || confirmations.length > 0) {
              onActionsRef.current(actions, confirmations);
            }
          } else if (type === "turn_complete") {
            if (userBufferRef.current.trim()) {
              onUserTranscriptRef.current(userBufferRef.current.trim(), true);
              userBufferRef.current = "";
            }
            if (assistantBufferRef.current.trim()) {
              onAssistantTranscriptRef.current(
                assistantBufferRef.current.trim(),
                true
              );
              assistantBufferRef.current = "";
            }
            if (!settingsRef.current.continuousMode) {
              // In single-turn voice mode, close mic after Tanisha finishes speaking
              setTimeout(() => {
                if (activeSourcesRef.current.size === 0) {
                  stopLiveSession();
                }
              }, 600);
            }
          } else if (type === "error") {
            onErrorRef.current(String(msg.message || "Voice connection error."));
            stopLiveSession();
            setLiveState("error");
          } else if (type === "closed") {
            if (liveStateRef.current !== "idle") {
              setLiveState("idle");
            }
          }
        };

        ws.onerror = () => {
          onErrorRef.current(
            "Unable to connect live voice channel. You can still use Neural Bangla Voice chat."
          );
          stopLiveSession();
          setLiveState("error");
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
        };
      } catch (err) {
        const message =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Microphone permission was denied. Please allow microphone access to talk with Tanisha."
            : err instanceof Error
            ? err.message
            : "Could not start live voice session.";
        onErrorRef.current(message);
        stopLiveSession();
        setLiveState("error");
      }
    },
    [scheduleLivePcmChunk, stopLivePlayback, stopLiveSession, stopSpeaking]
  );

  // Push updated context to live session whenever tasks/reminders change
  const syncLiveContext = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "context_update",
          contextSnapshot: getContextRef.current(),
          languageMode: settingsRef.current.languageMode,
        })
      );
    }
  }, []);

  // Browser SpeechSynthesis playback fallback / option
  const speakWithBrowserTts = useCallback(
    (text: string, messageId?: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        onErrorRef.current("Browser speech synthesis is not supported here.");
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        text.replace(/[*_`#>~]+/g, "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
      );
      const s = settingsRef.current;
      const voices = window.speechSynthesis.getVoices();
      const chosen =
        voices.find((v) => v.voiceURI === s.browserVoiceUri) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("bn-bd")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("bn")) ||
        voices.find((v) =>
          /female|samantha|victoria|karen|zira|google.*english/i.test(v.name)
        );
      if (chosen) utterance.voice = chosen;
      utterance.lang = s.languageMode === "en" ? "en-US" : "bn-BD";
      utterance.rate = s.speed;
      utterance.pitch = s.pitch;
      utterance.volume = s.volume;

      setIsSpeaking(true);
      setSpeakingMessageId(messageId || null);

      const pulseTimer = window.setInterval(() => {
        setAudioLevel(0.22 + Math.random() * 0.35);
      }, 120);

      const cleanup = () => {
        clearInterval(pulseTimer);
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        setAudioLevel(0);
      };

      utterance.onend = cleanup;
      utterance.onerror = cleanup;
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  // Speak text using Neural Bangla TTS (/api/tts) or Browser TTS
  const speakText = useCallback(
    async (
      text: string,
      opts?: { messageId?: string; voiceOverride?: string; forceBrowser?: boolean }
    ) => {
      if (!text.trim()) return;
      stopSpeaking();

      const s = settingsRef.current;
      if (opts?.forceBrowser || s.engine === "browser_tts") {
        speakWithBrowserTts(text, opts?.messageId);
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSpeaking(true);
      setSpeakingMessageId(opts?.messageId || null);

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            text,
            voiceName: opts?.voiceOverride || s.voiceName,
            languageMode: s.languageMode,
          }),
        });

        const data = (await res.json()) as {
          audio?: string;
          mimeType?: string;
          error?: string;
        };

        if (!res.ok || !data.audio) {
          throw new Error(data.error || "Could not synthesize speech.");
        }

        // Decode WAV via Web Audio so pitch, speed, volume, and live RMS halo all work smoothly
        const binary = atob(data.audio);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!ttsAudioCtxRef.current || ttsAudioCtxRef.current.state === "closed") {
          ttsAudioCtxRef.current = new AudioCtx();
        }
        const ctx = ttsAudioCtxRef.current;
        if (ctx.state === "suspended") await ctx.resume();

        const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        source.buffer = decoded;
        source.playbackRate.value = Math.max(0.7, Math.min(1.4, s.speed));
        source.detune.value = Math.abs(s.pitch - 1) < 0.02 ? 0 : (s.pitch - 1) * 140;
        gain.gain.value = Math.max(0, Math.min(1, s.volume));

        source.connect(analyser);
        analyser.connect(gain);
        gain.connect(ctx.destination);

        ttsSourceRef.current = source;
        ttsAnalyserRef.current = analyser;

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!ttsAnalyserRef.current) return;
          ttsAnalyserRef.current.getByteTimeDomainData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) {
            const v = (freqData[i] - 128) / 128;
            sum += v * v;
          }
          setAudioLevel(Math.min(1, Math.sqrt(sum / freqData.length) * 4));
          ttsRafRef.current = requestAnimationFrame(tick);
        };
        ttsRafRef.current = requestAnimationFrame(tick);

        source.onended = () => {
          if (ttsRafRef.current) {
            cancelAnimationFrame(ttsRafRef.current);
            ttsRafRef.current = null;
          }
          ttsSourceRef.current = null;
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          setAudioLevel(0);
        };

        source.start(0);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        setAudioLevel(0);
        const msg =
          err instanceof Error
            ? err.message
            : "Neural voice playback failed.";
        onErrorRef.current(msg);
      }
    },
    [speakWithBrowserTts, stopSpeaking]
  );

  // Quick one-tap dictation (SpeechRecognition -> fallback MediaRecorder + /api/transcribe)
  const stopDictation = useCallback(() => {
    try {
      dictRecRef.current?.stop();
    } catch {
      // ignore
    }
    dictRecRef.current = null;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsDictating(false);
  }, []);

  const startDictation = useCallback(
    async (onFinalText: (text: string) => void) => {
      stopSpeaking();
      const Ctor = getSpeechRecognitionCtor();
      if (Ctor) {
        try {
          const rec = new Ctor();
          rec.continuous = false;
          rec.interimResults = true;
          rec.lang =
            settingsRef.current.languageMode === "en" ? "en-US" : "bn-BD";
          let finalTranscript = "";
          rec.onresult = (e) => {
            let interim = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
              const part = e.results[i][0]?.transcript || "";
              if (e.results[i].isFinal) finalTranscript += part;
              else interim += part;
            }
            const combined = (finalTranscript + " " + interim).trim();
            if (combined) onUserTranscriptRef.current(combined, false);
          };
          rec.onerror = () => {
            setIsDictating(false);
            dictRecRef.current = null;
          };
          rec.onend = () => {
            setIsDictating(false);
            dictRecRef.current = null;
            if (finalTranscript.trim()) {
              onFinalText(finalTranscript.trim());
            }
          };
          dictRecRef.current = rec;
          setIsDictating(true);
          rec.start();
          return;
        } catch {
          // Fall through to MediaRecorder + /api/transcribe
        }
      }

      // Fallback: record audio and transcribe via Gemini 3.5 Transcribe
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";
        const recorder = new MediaRecorder(stream, { mimeType });
        recordedChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsDictating(false);
          const blob = new Blob(recordedChunksRef.current, { type: mimeType });
          if (blob.size < 800) return;
          try {
            const audioBase64 = await blobToBase64(blob);
            const res = await fetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ audioBase64, mimeType }),
            });
            const data = (await res.json()) as { text?: string; error?: string };
            if (res.ok && data.text?.trim()) {
              onFinalText(data.text.trim());
            } else if (data.error) {
              onErrorRef.current(data.error);
            }
          } catch (e) {
            onErrorRef.current(
              e instanceof Error ? e.message : "Could not transcribe audio."
            );
          }
        };
        mediaRecorderRef.current = recorder;
        setIsDictating(true);
        recorder.start();
      } catch {
        setIsDictating(false);
        onErrorRef.current("Microphone permission is needed to record voice.");
      }
    },
    [stopSpeaking]
  );

  // Optional "Hey Tanisha" wake word listener (active only when enabled & idle)
  useEffect(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (
      !settings.wakeWordEnabled ||
      liveState !== "idle" ||
      isDictating ||
      !Ctor
    ) {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      setWakeWordActive(false);
      return;
    }

    let cancelled = false;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US"; // catches both "Hey Tanisha" and transliterated Bangla reliably

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const transcript = (e.results[i][0]?.transcript || "").toLowerCase();
        if (WAKE_PATTERNS.some((p) => transcript.includes(p))) {
          cancelled = true;
          try {
            rec.abort();
          } catch {
            // ignore
          }
          startLiveSession(true);
          return;
        }
      }
    };

    rec.onerror = () => {
      setWakeWordActive(false);
    };

    rec.onend = () => {
      if (!cancelled && settingsRef.current.wakeWordEnabled && liveStateRef.current === "idle") {
        setTimeout(() => {
          if (!cancelled) {
            try {
              rec.start();
            } catch {
              // ignore restart error
            }
          }
        }, 400);
      }
    };

    try {
      wakeRecRef.current = rec;
      rec.start();
      setWakeWordActive(true);
    } catch {
      setWakeWordActive(false);
    }

    return () => {
      cancelled = true;
      try {
        rec.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
      setWakeWordActive(false);
    };
  }, [settings.wakeWordEnabled, liveState, isDictating, startLiveSession]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLiveSession();
      stopSpeaking();
      stopDictation();
    };
  }, [stopDictation, stopLiveSession, stopSpeaking]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      return next;
    });
  }, []);

  const toggleSpeakerMute = useCallback(() => {
    setIsSpeakerMuted((prev) => !prev);
  }, []);

  const sendLiveText = useCallback((text: string): boolean => {
    if (wsRef.current?.readyState === WebSocket.OPEN && text.trim()) {
      wsRef.current.send(JSON.stringify({ type: "text", text: text.trim() }));
      return true;
    }
    return false;
  }, []);

  return {
    liveState,
    isSpeaking,
    isDictating,
    isMuted,
    isSpeakerMuted,
    wakeWordActive,
    wakeWordSupported: Boolean(getSpeechRecognitionCtor()),
    audioLevel,
    browserVoices,
    speakingMessageId,
    startLiveSession,
    stopLiveSession,
    syncLiveContext,
    speakText,
    stopSpeaking,
    startDictation,
    stopDictation,
    toggleMute,
    toggleSpeakerMute,
    sendLiveText,
  };
}
