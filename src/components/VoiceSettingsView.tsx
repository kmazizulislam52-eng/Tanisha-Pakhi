import { BatteryCharging, Flashlight, MapPin, RotateCcw, Volume2 } from "lucide-react";
import type {
  LanguageMode,
  VoiceEngineMode,
  VoicePreset,
  VoiceSettings,
} from "../types/assistant";
import {
  DEFAULT_VOICE_SETTINGS,
  TANISHA_GREETING_START,
} from "../lib/storage";

interface VoiceSettingsViewProps {
  settings: VoiceSettings;
  voices: VoicePreset[];
  browserVoices: SpeechSynthesisVoice[];
  wakeWordSupported: boolean;
  batteryLabel?: string;
  locationLabel?: string;
  flashlightOn?: boolean;
  onCheckBattery?: () => void;
  onCheckLocation?: () => void;
  onToggleFlashlight?: () => void;
  onChange: (next: VoiceSettings) => void;
  onPreviewVoice: (voiceId: string, forceBrowser?: boolean) => void;
}

export function VoiceSettingsView({
  settings,
  voices,
  browserVoices,
  wakeWordSupported,
  batteryLabel,
  locationLabel,
  flashlightOn,
  onCheckBattery,
  onCheckLocation,
  onToggleFlashlight,
  onChange,
  onPreviewVoice,
}: VoiceSettingsViewProps) {
  const update = <K extends keyof VoiceSettings>(
    key: K,
    value: VoiceSettings[K]
  ) => {
    onChange({ ...settings, [key]: value });
  };

  const engines: Array<{ id: VoiceEngineMode; label: string; desc: string }> = [
    {
      id: "neural_tts",
      label: "Neural Bangla Voice",
      desc: "Expressive Bangladeshi Bengali speech via Gemini TTS",
    },
    {
      id: "live",
      label: "Gemini Live Voice",
      desc: "Low-latency two-way real-time conversation with interruption",
    },
    {
      id: "browser_tts",
      label: "Browser Voice",
      desc: "Instant built-in speech synthesis from your device",
    },
  ];

  const languages: Array<{ id: LanguageMode; label: string; sample: string }> = [
    { id: "bn", label: "বাংলা (Default)", sample: "আমি ভালো আছি, Aziz Sir!" },
    { id: "banglish", label: "Banglish", sample: "Ami bhalo achi, Aziz Sir!" },
    { id: "en", label: "English", sample: "I am doing great, Aziz Sir!" },
  ];

  const banglaBrowserVoices = browserVoices.filter((v) =>
    v.lang.toLowerCase().startsWith("bn")
  );
  const selectableBrowserVoices =
    banglaBrowserVoices.length > 0 ? banglaBrowserVoices : browserVoices;

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-8 py-6 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DFD8] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#211B1E] tracking-tight">
            Voice Settings
          </h1>
          <p className="text-sm text-[#6B5E63] mt-1">
            Customize Tanisha&apos;s voice, accent, speed, pitch, and wake word
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_VOICE_SETTINGS)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E6DFD8] bg-white text-[#211B1E] hover:bg-[#F7ECEF] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* Default Language */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#211B1E]">
          Conversation Language
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          {languages.map((lang) => {
            const active = settings.languageMode === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => update("languageMode", lang.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? "border-[#A63D5C] bg-[#FBF1F4]"
                    : "border-[#E6DFD8] bg-white hover:bg-[#FBF9F7]"
                }`}
              >
                <p className="text-sm font-medium text-[#211B1E]">
                  {lang.label}
                </p>
                <p className="text-xs text-[#6B5E63] mt-1">{lang.sample}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice Engine */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#211B1E]">
          Speech Engine
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          {engines.map((eng) => {
            const active = settings.engine === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => update("engine", eng.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? "border-[#A63D5C] bg-[#FBF1F4]"
                    : "border-[#E6DFD8] bg-white hover:bg-[#FBF9F7]"
                }`}
              >
                <p className="text-sm font-medium text-[#211B1E]">
                  {eng.label}
                </p>
                <p className="text-xs text-[#6B5E63] mt-1 leading-relaxed">
                  {eng.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Female Voice Selection */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#211B1E]">
            Female Voice Selection
          </h2>
          <button
            type="button"
            onClick={() =>
              onPreviewVoice(
                settings.voiceName,
                settings.engine === "browser_tts"
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#A63D5C] text-white hover:bg-[#8E324D] transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Preview Greeting
          </button>
        </div>

        {settings.engine === "browser_tts" ? (
          <div className="bg-white border border-[#E6DFD8] rounded-xl p-4 space-y-2">
            <label
              htmlFor="browser-voice-select"
              className="text-xs text-[#6B5E63] block"
            >
              Device speech voice ({banglaBrowserVoices.length} Bangla available)
            </label>
            <select
              id="browser-voice-select"
              value={settings.browserVoiceUri}
              onChange={(e) => update("browserVoiceUri", e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
            >
              <option value="">Auto-select best female Bangla voice</option>
              {selectableBrowserVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {voices.map((v) => {
              const selected = settings.voiceName === v.id;
              return (
                <div
                  key={v.id}
                  onClick={() => update("voiceName", v.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      update("voiceName", v.id);
                    }
                  }}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? "border-[#A63D5C] bg-[#FBF1F4]"
                      : "border-[#E6DFD8] bg-white hover:bg-[#FBF9F7]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#211B1E]">
                      {v.display_name}
                    </p>
                    <p className="text-xs text-[#6B5E63] truncate">
                      {v.accent || "Warm"} · {v.pitch || "Medium"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      update("voiceName", v.id);
                      onPreviewVoice(v.id, false);
                    }}
                    aria-label={`Preview ${v.display_name}`}
                    className="p-2 rounded-lg border border-[#E6DFD8] bg-white text-[#A63D5C] hover:bg-[#F7ECEF] transition-colors shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-xs text-[#6B5E63]">
          Preview line: &ldquo;{TANISHA_GREETING_START}&rdquo;
        </p>
      </section>

      {/* Pitch, Speed, Volume */}
      <section className="space-y-4 bg-white border border-[#E6DFD8] rounded-xl p-5">
        <h2 className="text-sm font-semibold text-[#211B1E]">
          Voice Tone & Playback
        </h2>

        <div className="space-y-1.5">
          <div className="flex justify-between text-sm">
            <label htmlFor="pitch-slider" className="text-[#4F4449]">
              Pitch (Softness & Sweetness)
            </label>
            <span className="font-mono text-xs tabular-nums text-[#211B1E]">
              {settings.pitch.toFixed(2)}x
            </span>
          </div>
          <input
            id="pitch-slider"
            type="range"
            min={0.8}
            max={1.3}
            step={0.01}
            value={settings.pitch}
            onChange={(e) => update("pitch", parseFloat(e.target.value))}
            className="w-full accent-[#A63D5C]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-sm">
            <label htmlFor="speed-slider" className="text-[#4F4449]">
              Speaking Speed
            </label>
            <span className="font-mono text-xs tabular-nums text-[#211B1E]">
              {settings.speed.toFixed(2)}x
            </span>
          </div>
          <input
            id="speed-slider"
            type="range"
            min={0.7}
            max={1.4}
            step={0.02}
            value={settings.speed}
            onChange={(e) => update("speed", parseFloat(e.target.value))}
            className="w-full accent-[#A63D5C]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-sm">
            <label htmlFor="volume-slider" className="text-[#4F4449]">
              Volume
            </label>
            <span className="font-mono text-xs tabular-nums text-[#211B1E]">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
          <input
            id="volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => update("volume", parseFloat(e.target.value))}
            className="w-full accent-[#A63D5C]"
          />
        </div>
      </section>

      {/* Behavior Toggles */}
      <section className="divide-y divide-[#EBE4DE] bg-white border border-[#E6DFD8] rounded-xl overflow-hidden">
        <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-[#211B1E]">
              Auto-speak replies
            </p>
            <p className="text-xs text-[#6B5E63]">
              Tanisha reads her chat replies aloud in her sweet female voice
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.autoSpeak}
            onChange={(e) => update("autoSpeak", e.target.checked)}
            className="w-4 h-4 accent-[#A63D5C] cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-[#211B1E]">
              Continuous conversation mode
            </p>
            <p className="text-xs text-[#6B5E63]">
              Keep the microphone open across turns so you can talk naturally
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.continuousMode}
            onChange={(e) => update("continuousMode", e.target.checked)}
            className="w-4 h-4 accent-[#A63D5C] cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-[#211B1E]">
              &ldquo;Hey Tanisha&rdquo; wake word
            </p>
            <p className="text-xs text-[#6B5E63]">
              {wakeWordSupported
                ? 'Listen quietly while idle and start Voice Mode when you say "Hey Tanisha"'
                : "Speech recognition wake word is unavailable in this browser"}
            </p>
          </div>
          <input
            type="checkbox"
            disabled={!wakeWordSupported}
            checked={settings.wakeWordEnabled && wakeWordSupported}
            onChange={(e) => update("wakeWordEnabled", e.target.checked)}
            className="w-4 h-4 accent-[#A63D5C] cursor-pointer disabled:opacity-40"
          />
        </label>
      </section>

      {/* Mobile Device Access */}
      <section className="space-y-3 bg-white border border-[#E6DFD8] rounded-xl p-5">
        <div>
          <h2 className="text-sm font-semibold text-[#211B1E]">
            Mobile Device Access
          </h2>
          <p className="text-xs text-[#6B5E63] mt-1 leading-relaxed">
            Real browser-supported sensors and actions Tanisha can use on your phone. Full OS-level background control (silent calling, reading SMS, toggling Wi-Fi/system settings) is restricted by mobile browsers and requires a native Android app.
          </p>
        </div>

        <div className="divide-y divide-[#F0EAE4]">
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BatteryCharging className="w-4 h-4 text-[#A63D5C] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#211B1E]">Battery Status</p>
                <p className="text-xs text-[#6B5E63] tabular-nums truncate">
                  {batteryLabel || "Tap Check to read live battery"}
                </p>
              </div>
            </div>
            {onCheckBattery && (
              <button
                type="button"
                onClick={onCheckBattery}
                className="px-3 py-1.5 rounded-lg border border-[#E6DFD8] text-xs font-medium text-[#211B1E] hover:bg-[#F7ECEF] cursor-pointer shrink-0"
              >
                Check
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 text-[#A63D5C] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#211B1E]">GPS Location</p>
                <p className="text-xs text-[#6B5E63] tabular-nums truncate">
                  {locationLabel || "Grant when needed for Maps & nearby info"}
                </p>
              </div>
            </div>
            {onCheckLocation && (
              <button
                type="button"
                onClick={onCheckLocation}
                className="px-3 py-1.5 rounded-lg border border-[#E6DFD8] text-xs font-medium text-[#211B1E] hover:bg-[#F7ECEF] cursor-pointer shrink-0"
              >
                Allow
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Flashlight className="w-4 h-4 text-[#A63D5C] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#211B1E]">Camera Flashlight</p>
                <p className="text-xs text-[#6B5E63]">
                  {flashlightOn
                    ? "Torch is currently ON"
                    : "Works on supported mobile browsers (e.g. Android Chrome)"}
                </p>
              </div>
            </div>
            {onToggleFlashlight && (
              <button
                type="button"
                onClick={onToggleFlashlight}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
                  flashlightOn
                    ? "bg-[#A63D5C] text-white"
                    : "border border-[#E6DFD8] text-[#211B1E] hover:bg-[#F7ECEF]"
                }`}
              >
                {flashlightOn ? "Turn Off" : "Turn On"}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
