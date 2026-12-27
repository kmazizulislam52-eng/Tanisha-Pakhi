import { useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { TANISHA_PORTRAIT_URL } from "../lib/storage";
import type { LiveConnectionState } from "../hooks/useVoiceEngine";

interface VoiceHaloProps {
  liveState: LiveConnectionState;
  isSpeaking: boolean;
  isDictating: boolean;
  audioLevel: number;
  compact?: boolean;
  onToggleVoice: () => void;
  onInterrupt: () => void;
}

export function VoiceHalo({
  liveState,
  isSpeaking,
  isDictating,
  audioLevel,
  compact = false,
  onToggleVoice,
  onInterrupt,
}: VoiceHaloProps) {
  const [imgError, setImgError] = useState(false);

  const isActive =
    liveState === "listening" ||
    liveState === "speaking" ||
    liveState === "connecting" ||
    isSpeaking ||
    isDictating;

  const scaleInner = 1 + audioLevel * 0.14;
  const scaleOuter = 1 + audioLevel * 0.28;

  const statusText =
    liveState === "connecting"
      ? "সংযোগ হচ্ছে..."
      : liveState === "speaking" || isSpeaking
      ? "তানিশা কথা বলছে..."
      : liveState === "listening"
      ? "আমি শুনছি, Aziz Sir..."
      : isDictating
      ? "ভয়েস রেকর্ড হচ্ছে..."
      : "কথা বলতে প্রস্তুত";

  const sizeClass = compact ? "w-16 h-16" : "w-28 h-28 sm:w-32 sm:h-32";

  return (
    <div
      className={`flex items-center ${
        compact ? "gap-4" : "flex-col text-center gap-3"
      }`}
    >
      <div className="relative flex items-center justify-center shrink-0">
        {/* Outer reactive acoustic halo driven strictly by real audio RMS */}
        <div
          aria-hidden="true"
          className={`absolute rounded-full transition-transform duration-150 ease-out pointer-events-none ${
            compact ? "inset-[-10px]" : "inset-[-18px]"
          }`}
          style={{
            transform: `scale(${isActive ? scaleOuter : 1})`,
            opacity: isActive ? 0.28 + audioLevel * 0.35 : 0.08,
            background:
              "radial-gradient(circle, rgba(166,61,92,0.42) 0%, rgba(166,61,92,0) 72%)",
          }}
        />
        <div
          aria-hidden="true"
          className={`absolute rounded-full border border-[#A63D5C]/30 transition-transform duration-150 ease-out pointer-events-none ${
            compact ? "inset-[-4px]" : "inset-[-7px]"
          }`}
          style={{
            transform: `scale(${isActive ? scaleInner : 1})`,
            opacity: isActive ? 0.55 + audioLevel * 0.45 : 0.25,
          }}
        />

        <div
          className={`relative rounded-full overflow-hidden border border-[#E6DFD8] bg-[#F7ECEF] ${sizeClass}`}
        >
          {!imgError ? (
            <img
              src={TANISHA_PORTRAIT_URL}
              alt="Tanisha, personal AI assistant of Aziz Sir"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F7ECEF] to-[#EDE2DE] text-[#A63D5C] font-semibold text-2xl">
              T
            </div>
          )}
        </div>
      </div>

      <div className={compact ? "min-w-0 flex-1" : "space-y-1.5"}>
        <div className="flex items-center gap-2 justify-center lg:justify-start">
          <h2
            className={`font-semibold text-[#211B1E] tracking-tight ${
              compact ? "text-base" : "text-xl"
            }`}
          >
            Tanisha
          </h2>
          {!compact && (
            <>
              <span aria-hidden="true" className="text-[#B8ACB0]">
                ·
              </span>
              <span className="text-sm text-[#6B5E63]">তানিশা</span>
            </>
          )}
        </div>
        <p className="text-xs text-[#6B5E63]">{statusText}</p>

        {!compact && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onToggleVoice}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                liveState === "listening" ||
                liveState === "speaking" ||
                liveState === "connecting"
                  ? "bg-[#211B1E] text-white hover:bg-[#3A3035]"
                  : "bg-[#A63D5C] text-white hover:bg-[#8E324D]"
              }`}
            >
              {liveState === "listening" ||
              liveState === "speaking" ||
              liveState === "connecting" ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  End Voice Mode
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Start Voice Mode
                </>
              )}
            </button>

            {(isSpeaking || liveState === "speaking") && (
              <button
                type="button"
                onClick={onInterrupt}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-[#E6DFD8] bg-white text-[#211B1E] hover:bg-[#F7ECEF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#A63D5C]" />
                Interrupt
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
