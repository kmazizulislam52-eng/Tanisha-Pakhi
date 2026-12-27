import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CheckSquare,
  ExternalLink,
  Keyboard,
  MessageSquareText,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  AppLaunchAction,
  AssistantAction,
  ChatMessage,
  ConfirmationRequest,
  ContactItem,
  NoteItem,
  ReminderItem,
  TaskItem,
  VoicePreset,
  VoiceSettings,
} from "./types/assistant";
import {
  createGreetingMessage,
  storage,
  TANISHA_GREETING_START,
  TANISHA_PORTRAIT_URL,
} from "./lib/storage";
import { playSoftChime } from "./lib/audio";
import {
  readBatteryStatus,
  requestCurrentLocation,
  setMobileFlashlight,
  shareOrCopyText,
  vibrateSubtle,
} from "./lib/device";
import { useVoiceEngine } from "./hooks/useVoiceEngine";
import {
  ContactsView,
  NotesView,
  RemindersView,
  TasksView,
} from "./components/AgendaViews";
import { VoiceSettingsView } from "./components/VoiceSettingsView";

type DrawerTab = "agenda" | "settings" | "transcript" | null;
type AgendaSubTab = "tasks" | "reminders" | "notes" | "contacts";

const QUICK_APPS: Array<{ label: string; url: string; schemeUrl?: string }> = [
  { label: "YouTube", url: "https://www.youtube.com", schemeUrl: "vnd.youtube://" },
  { label: "Facebook", url: "https://www.facebook.com", schemeUrl: "fb://feed" },
  { label: "WhatsApp", url: "https://web.whatsapp.com", schemeUrl: "whatsapp://" },
  { label: "Instagram", url: "https://www.instagram.com", schemeUrl: "instagram://app" },
  { label: "Google", url: "https://www.google.com" },
  { label: "Gmail", url: "https://mail.google.com", schemeUrl: "googlegmail://" },
  { label: "Maps", url: "https://maps.google.com", schemeUrl: "comgooglemaps://" },
  { label: "Messenger", url: "https://www.messenger.com", schemeUrl: "fb-messenger://" },
];

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatMessageTime(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildSendLink(conf: ConfirmationRequest): string {
  const text = conf.messageText || "";
  const waDigits = (conf.phoneNumber || "").replace(/[^\d]/g, "");
  if (conf.channel === "email") {
    const subject = encodeURIComponent("Message from Aziz Sir");
    return `mailto:${encodeURIComponent(conf.recipient || "")}?subject=${subject}&body=${encodeURIComponent(text)}`;
  }
  if (conf.channel === "sms") {
    return `sms:${encodeURIComponent(conf.phoneNumber || conf.recipient || "")}?body=${encodeURIComponent(text)}`;
  }
  return waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Triggers an anchor-based navigation in a new tab (avoids window.open popup calls).
 */
function triggerAnchorLaunch(url: string): boolean {
  try {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [drawer, setDrawer] = useState<DrawerTab>(null);
  const [agendaTab, setAgendaTab] = useState<AgendaSubTab>("tasks");
  const [commandSheetOpen, setCommandSheetOpen] = useState(false);

  const [tasks, setTasks] = useState<TaskItem[]>(() => storage.loadTasks());
  const [reminders, setReminders] = useState<ReminderItem[]>(() =>
    storage.loadReminders()
  );
  const [notes, setNotes] = useState<NoteItem[]>(() => storage.loadNotes());
  const [contacts, setContacts] = useState<ContactItem[]>(() =>
    storage.loadContacts()
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    storage.loadMessages()
  );
  const [settings, setSettings] = useState<VoiceSettings>(() =>
    storage.loadSettings()
  );
  const [voices, setVoices] = useState<VoicePreset[]>([]);

  const [batteryState, setBatteryState] = useState<{
    level?: number;
    charging?: boolean;
    label?: string;
  }>({});
  const [locationLabel, setLocationLabel] = useState<string | undefined>();
  const [flashlightOn, setFlashlightOn] = useState(false);

  const [activeAppLaunch, setActiveAppLaunch] = useState<AppLaunchAction | null>(null);
  const [activeConfirmation, setActiveConfirmation] =
    useState<ConfirmationRequest | null>(null);

  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [dueBanner, setDueBanner] = useState<ReminderItem | null>(null);
  const [captionText, setCaptionText] = useState<string>(TANISHA_GREETING_START);
  const [captionSpeaker, setCaptionSpeaker] = useState<"tanisha" | "aziz">("tanisha");
  const [callSeconds, setCallSeconds] = useState(0);
  const [portraitFailed, setPortraitFailed] = useState(false);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const remindersRef = useRef(reminders);
  remindersRef.current = reminders;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const batteryRef = useRef(batteryState);
  batteryRef.current = batteryState;
  const locationRef = useRef(locationLabel);
  locationRef.current = locationLabel;
  const flashlightRef = useRef(flashlightOn);
  flashlightRef.current = flashlightOn;

  // Persist to localStorage
  useEffect(() => storage.saveTasks(tasks), [tasks]);
  useEffect(() => storage.saveReminders(reminders), [reminders]);
  useEffect(() => storage.saveNotes(notes), [notes]);
  useEffect(() => storage.saveContacts(contacts), [contacts]);
  useEffect(() => storage.saveMessages(messages), [messages]);
  useEffect(() => storage.saveSettings(settings), [settings]);

  // Read live battery status quietly on mount (zero prompt)
  useEffect(() => {
    readBatteryStatus().then((info) => {
      if (info.supported && typeof info.level === "number") {
        setBatteryState({
          level: info.level,
          charging: info.charging,
          label: `${info.level}%${info.charging ? " · Charging" : ""}`,
        });
      }
    });
  }, []);

  // Fetch female voice presets from server
  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d: { voices?: VoicePreset[] }) => {
        if (Array.isArray(d.voices) && d.voices.length > 0) {
          setVoices(d.voices);
        }
      })
      .catch(() => {});
  }, []);

  const getContextSnapshot = useCallback(
    () => ({
      tasks: tasksRef.current,
      reminders: remindersRef.current,
      notes: notesRef.current,
      contacts: contactsRef.current,
      device: {
        batteryLevel: batteryRef.current.level,
        batteryCharging: batteryRef.current.charging,
        locationLabel: locationRef.current,
        flashlightOn: flashlightRef.current,
      },
      ownerName: "Aziz Sir",
      currentTimeLabel: new Date().toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
        dateStyle: "full",
        timeStyle: "short",
      }),
    }),
    []
  );

  const applyActions = useCallback(
    (
      actions: AssistantAction[],
      newConfirmations: ConfirmationRequest[]
    ) => {
      for (const action of actions) {
        if (action.type === "add_task") {
          const newTask: TaskItem = {
            id: String(action.id || `task-${Date.now()}`),
            title: String(action.title || ""),
            dueTime: action.dueTime ? String(action.dueTime) : undefined,
            priority:
              action.priority === "high" || action.priority === "low"
                ? action.priority
                : "medium",
            completed: false,
            createdAt: new Date().toISOString(),
          };
          if (newTask.title) setTasks((prev) => [newTask, ...prev]);
        } else if (action.type === "complete_task") {
          const id = String(action.taskId || "");
          setTasks((prev) =>
            prev.map((t) => (t.id === id ? { ...t, completed: true } : t))
          );
        } else if (action.type === "add_reminder") {
          const newRem: ReminderItem = {
            id: String(action.id || `rem-${Date.now()}`),
            title: String(action.title || ""),
            triggerAt: String(action.triggerAt || new Date().toISOString()),
            note: action.note ? String(action.note) : undefined,
            dismissed: false,
            fired: false,
          };
          if (newRem.title) setReminders((prev) => [newRem, ...prev]);
        } else if (action.type === "dismiss_reminder") {
          const id = String(action.reminderId || "");
          setReminders((prev) =>
            prev.map((r) => (r.id === id ? { ...r, dismissed: true } : r))
          );
        } else if (action.type === "save_note") {
          const newNote: NoteItem = {
            id: String(action.id || `note-${Date.now()}`),
            title: String(action.title || "Note"),
            content: String(action.content || ""),
            updatedAt: new Date().toISOString(),
          };
          if (newNote.content) setNotes((prev) => [newNote, ...prev]);
        } else if (action.type === "open_app") {
          const launch: AppLaunchAction = {
            type: "open_app",
            appName: String(action.appName || "App"),
            url: String(action.url || ""),
            schemeUrl: action.schemeUrl ? String(action.schemeUrl) : undefined,
            searchQuery: action.searchQuery
              ? String(action.searchQuery)
              : undefined,
          };
          if (launch.url) {
            // Show prominent launch card on call screen AND attempt auto-open via anchor click
            vibrateSubtle(35);
            setActiveAppLaunch(launch);
            triggerAnchorLaunch(launch.url);
          }
        } else if (action.type === "get_battery_status") {
          readBatteryStatus().then((info) => {
            if (info.supported && typeof info.level === "number") {
              const label = `${info.level}%${info.charging ? " · Charging" : ""}`;
              setBatteryState({ level: info.level, charging: info.charging, label });
              setCaptionSpeaker("tanisha");
              setCaptionText(
                `Aziz Sir, আপনার ফোনে এখন ${info.level}% চার্জ আছে${info.charging ? " (চার্জিং চলছে)" : ""}।`
              );
            } else {
              setBatteryState({ label: "Unavailable in this browser" });
              setCaptionSpeaker("tanisha");
              setCaptionText(
                "Aziz Sir, এই ব্রাউজারটি ব্যাটারি পার্সেন্টেজ শেয়ার করছে না।"
              );
            }
          });
        } else if (action.type === "get_location") {
          requestCurrentLocation().then((info) => {
            if (info.ok && info.mapsUrl) {
              setLocationLabel(info.label);
              setActiveAppLaunch({
                type: "open_app",
                appName: "Current Location",
                url: info.mapsUrl,
                schemeUrl: info.latitude
                  ? `geo:${info.latitude},${info.longitude}`
                  : undefined,
              });
              setCaptionSpeaker("tanisha");
              setCaptionText(
                `Aziz Sir, আপনার লোকেশন পেয়েছি (${info.label})। ম্যাপে দেখতে বাটনে ট্যাপ করুন।`
              );
            } else {
              setCaptionSpeaker("tanisha");
              setCaptionText(info.error || "লোকেশন পাওয়া যায়নি, Aziz Sir।");
            }
          });
        } else if (action.type === "toggle_flashlight") {
          const wantOn = Boolean(action.on);
          setMobileFlashlight(wantOn).then((res) => {
            setFlashlightOn(res.on);
            if (!res.ok) {
              setErrorBanner(res.message);
            } else {
              setCaptionSpeaker("tanisha");
              setCaptionText(
                res.on
                  ? "ফ্ল্যাশলাইট জ্বালিয়ে দিয়েছি, Aziz Sir!"
                  : "ফ্ল্যাশলাইট বন্ধ করে দিয়েছি, Aziz Sir।"
              );
            }
          });
        } else if (action.type === "share_text") {
          shareOrCopyText(
            String(action.title || "Tanisha"),
            String(action.text || "")
          ).then((res) => {
            if (res.ok) {
              setCaptionSpeaker("tanisha");
              setCaptionText(
                res.method === "clipboard"
                  ? "ক্লিপবোর্ডে কপি করে দিয়েছি, Aziz Sir!"
                  : "শেয়ার মেনু খুলে দিয়েছি, Aziz Sir!"
              );
            }
          });
        } else if (action.type === "update_voice_settings") {
          const u = (action.updates || {}) as Partial<VoiceSettings>;
          setSettings((prev) => ({
            ...prev,
            ...(u.languageMode ? { languageMode: u.languageMode } : {}),
            ...(typeof u.speed === "number"
              ? { speed: Math.max(0.7, Math.min(1.4, u.speed)) }
              : {}),
            ...(typeof u.pitch === "number"
              ? { pitch: Math.max(0.8, Math.min(1.3, u.pitch)) }
              : {}),
            ...(typeof u.volume === "number"
              ? { volume: Math.max(0, Math.min(1, u.volume)) }
              : {}),
            ...(typeof u.wakeWordEnabled === "boolean"
              ? { wakeWordEnabled: u.wakeWordEnabled }
              : {}),
            ...(typeof u.continuousMode === "boolean"
              ? { continuousMode: u.continuousMode }
              : {}),
          }));
        }
      }

      if (newConfirmations.length > 0) {
        const latest = newConfirmations[newConfirmations.length - 1];
        setActiveConfirmation({ ...latest, status: "pending" });
      }
    },
    []
  );

  const voice = useVoiceEngine({
    settings,
    getContextSnapshot,
    onActions: (actions, newConfs) => applyActions(actions, newConfs),
    onUserTranscript: (text, isFinal) => {
      if (text) {
        setCaptionSpeaker("aziz");
        setCaptionText(text);
      }
      if (isFinal && text) {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-u-${Date.now()}`,
            role: "user",
            text,
            timestamp: new Date().toISOString(),
            source: "voice",
          },
        ]);
      }
    },
    onAssistantTranscript: (text, isFinal) => {
      if (text) {
        setCaptionSpeaker("tanisha");
        setCaptionText(text);
      }
      if (isFinal && text) {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-a-${Date.now()}`,
            role: "assistant",
            text,
            timestamp: new Date().toISOString(),
            source: "voice",
          },
        ]);
      }
    },
    onError: (message) => {
      setErrorBanner(message);
    },
  });

  const isOnCall =
    voice.liveState === "connecting" ||
    voice.liveState === "listening" ||
    voice.liveState === "speaking";

  // Real call timer while connected
  useEffect(() => {
    if (!isOnCall) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOnCall]);

  // Keep Live API session synced with updated tasks/reminders/notes
  useEffect(() => {
    voice.syncLiveContext();
  }, [tasks, reminders, notes, settings.languageMode, voice.syncLiveContext]);

  // Monitor scheduled reminders
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      const due = remindersRef.current.find((r) => {
        if (r.dismissed || r.fired) return false;
        const t = new Date(r.triggerAt).getTime();
        return !isNaN(t) && t <= now;
      });
      if (due) {
        setReminders((prev) =>
          prev.map((r) => (r.id === due.id ? { ...r, fired: true } : r))
        );
        setDueBanner(due);
        playSoftChime("reminder");
        if (settingsRef.current.autoSpeak && voice.liveState === "idle") {
          voice.speakText(`Aziz Sir, আপনার একটি রিমাইন্ডার আছে: ${due.title}।`);
        }
      }
    };
    const timer = window.setInterval(checkDue, 15000);
    return () => clearInterval(timer);
  }, [voice]);

  const sendCommand = useCallback(
    async (rawText: string, source: "text" | "voice" = "text") => {
      const text = rawText.trim();
      if (!text || isSending) return;
      setErrorBanner(null);
      setInput("");
      setCommandSheetOpen(false);

      // If Aziz Sir is already in a live call, send directly into the active call!
      if (isOnCall && voice.sendLiveText(text)) {
        setCaptionSpeaker("aziz");
        setCaptionText(text);
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-u-${Date.now()}`,
            role: "user",
            text,
            timestamp: new Date().toISOString(),
            source,
          },
        ]);
        return;
      }

      voice.stopSpeaking();
      setCaptionSpeaker("aziz");
      setCaptionText(text);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-u-${Date.now()}`,
          role: "user",
          text,
          timestamp: new Date().toISOString(),
          source,
        },
      ]);
      setIsSending(true);

      try {
        const history = messages.slice(-14).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history,
            contextSnapshot: getContextSnapshot(),
            languageMode: settingsRef.current.languageMode,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          actions?: AssistantAction[];
          confirmations?: ConfirmationRequest[];
          error?: string;
        };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || "Tanisha could not respond right now.");
        }

        applyActions(data.actions || [], data.confirmations || []);

        setCaptionSpeaker("tanisha");
        setCaptionText(data.reply);

        const assistantMsg: ChatMessage = {
          id: `msg-a-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          timestamp: new Date().toISOString(),
          source: "text",
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (settingsRef.current.autoSpeak && !isOnCall) {
          voice.speakText(data.reply, { messageId: assistantMsg.id });
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to reach Tanisha.";
        setErrorBanner(msg);
      } finally {
        setIsSending(false);
      }
    },
    [applyActions, getContextSnapshot, isOnCall, isSending, messages, voice]
  );

  const handleCallToggle = useCallback(() => {
    setErrorBanner(null);
    if (isOnCall) {
      voice.stopLiveSession();
      setCaptionSpeaker("tanisha");
      setCaptionText(TANISHA_GREETING_START);
    } else {
      voice.startLiveSession(true);
    }
  }, [isOnCall, voice]);

  const handleConfirmActive = useCallback(() => {
    if (!activeConfirmation) return;
    if (activeConfirmation.kind === "delete_task") {
      setTasks((prev) =>
        prev.filter((t) =>
          activeConfirmation.taskId
            ? t.id !== activeConfirmation.taskId
            : t.title.toLowerCase() !==
              (activeConfirmation.taskTitle || "").toLowerCase()
        )
      );
      const reply = "হয়ে গেছে Aziz Sir! কাজটি মুছে দিয়েছি। আর কিছু করতে হবে?";
      setCaptionSpeaker("tanisha");
      setCaptionText(reply);
      if (settingsRef.current.autoSpeak && !isOnCall) {
        voice.speakText(reply);
      }
    }
    setActiveConfirmation(null);
  }, [activeConfirmation, isOnCall, voice]);

  const pendingCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks]
  );

  const isAudioActive = isOnCall || voice.isSpeaking || voice.isDictating;
  const ringScaleInner = 1 + voice.audioLevel * 0.16;
  const ringScaleMid = 1 + voice.audioLevel * 0.34;
  const ringScaleOuter = 1 + voice.audioLevel * 0.52;

  const callStatusLabel =
    voice.liveState === "connecting"
      ? "Calling Tanisha..."
      : voice.isMuted && isOnCall
      ? "Microphone muted"
      : voice.liveState === "speaking" || voice.isSpeaking
      ? "Tanisha is speaking"
      : isSending
      ? "Thinking..."
      : voice.liveState === "listening"
      ? "Listening to Aziz Sir..."
      : voice.isDictating
      ? "Recording voice..."
      : "Ready to call";

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#171115] text-[#FAF6F4] flex flex-col select-none">
      {/* Subtle ambient portrait glow behind call stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        {!portraitFailed && (
          <img
            src={TANISHA_PORTRAIT_URL}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-125 opacity-[0.14] blur-3xl"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 38%, rgba(166,61,92,0.22) 0%, rgba(23,17,21,0.88) 58%, rgba(15,10,13,0.98) 100%)",
          }}
        />
      </div>

      {/* Minimal Top Call Header */}
      <header className="relative z-20 h-16 px-5 sm:px-8 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {voice.wakeWordSupported ? (
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  wakeWordEnabled: !prev.wakeWordEnabled,
                }))
              }
              className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.wakeWordEnabled
                  ? "border-[#D46082]/70 bg-[#D46082]/20 text-[#FFD9E3]"
                  : "border-white/15 bg-white/5 text-[#CBBCC2] hover:text-white"
              }`}
            >
              {voice.wakeWordActive ? "Hey Tanisha · On" : "Hey Tanisha"}
            </button>
          ) : (
            <span className="text-xs text-[#B9A8B0] whitespace-nowrap">
              Personal Call
            </span>
          )}
        </div>

        {/* Live Call Timer */}
        <div className="font-mono text-sm tabular-nums text-[#E5D7DD] tracking-wider whitespace-nowrap">
          {isOnCall ? formatDuration(callSeconds) : ""}
        </div>

        {/* Minimal corner drawer triggers */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawer("transcript")}
            aria-label="Open transcript"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#D8C9D0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <MessageSquareText className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setDrawer("agenda")}
            aria-label="Open tasks and reminders"
            className="relative w-10 h-10 rounded-full flex items-center justify-center text-[#D8C9D0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <CheckSquare className="w-4.5 h-4.5" />
            {pendingCount > 0 && (
              <span className="absolute top-1.5 right-1.5 font-mono text-[9px] tabular-nums bg-[#D46082] text-white rounded-full min-w-[14px] h-[14px] px-1 flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setDrawer("settings")}
            aria-label="Voice settings"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#D8C9D0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* Due Reminder Alert */}
      {dueBanner && (
        <div className="relative z-20 mx-auto max-w-md w-[92%] mb-2 rounded-2xl bg-[#3A222B]/95 border border-[#D46082]/40 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-[#F3A1B8] shrink-0" />
            <p className="text-xs sm:text-sm text-[#FAF6F4] truncate">
              {dueBanner.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReminders((prev) =>
                prev.map((r) =>
                  r.id === dueBanner.id ? { ...r, dismissed: true } : r
                )
              );
              setDueBanner(null);
            }}
            className="text-xs font-medium text-[#FFD9E3] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error Notice */}
      {errorBanner && (
        <div className="relative z-20 mx-auto max-w-md w-[92%] mb-2 rounded-2xl bg-[#3D1D1E]/95 border border-[#F04438]/40 px-4 py-2.5 flex items-center justify-between gap-3">
          <p className="text-xs text-[#FECACA]">{errorBanner}</p>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="text-[#FECACA] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Center Phone Call Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center min-h-0">
        {/* Identity & Reactive Portrait */}
        <div className="relative flex items-center justify-center mb-8">
          {/* Concentric reactive acoustic rings */}
          <div
            aria-hidden="true"
            className="absolute w-52 h-52 sm:w-64 sm:h-64 rounded-full pointer-events-none transition-transform duration-150 ease-out"
            style={{
              transform: `scale(${isAudioActive ? ringScaleOuter : 1})`,
              opacity: isAudioActive ? 0.14 + voice.audioLevel * 0.22 : 0.04,
              background:
                "radial-gradient(circle, rgba(212,96,130,0.6) 0%, rgba(212,96,130,0) 70%)",
            }}
          />
          <div
            aria-hidden="true"
            className="absolute w-48 h-48 sm:w-56 sm:h-56 rounded-full border border-[#D46082]/35 pointer-events-none transition-transform duration-150 ease-out"
            style={{
              transform: `scale(${isAudioActive ? ringScaleMid : 1})`,
              opacity: isAudioActive ? 0.45 + voice.audioLevel * 0.45 : 0.18,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-[#F3B6C6]/45 pointer-events-none transition-transform duration-150 ease-out"
            style={{
              transform: `scale(${isAudioActive ? ringScaleInner : 1})`,
              opacity: isAudioActive ? 0.6 + voice.audioLevel * 0.4 : 0.25,
            }}
          />

          <div className="relative w-40 h-40 sm:w-48 sm:h-48 rounded-full overflow-hidden border-2 border-white/20 bg-[#2A1D23] shadow-2xl">
            {!portraitFailed ? (
              <img
                src={TANISHA_PORTRAIT_URL}
                alt="Tanisha"
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-5xl font-semibold text-[#F3B6C6]">
                T
              </div>
            )}
          </div>
        </div>

        {/* Name & Call Status */}
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
          Tanisha
        </h1>
        <p className="mt-1.5 text-sm text-[#D6C6CD] tracking-wide">
          {callStatusLabel}
        </p>

        {/* Single Floating Spoken Caption (NOT a chat feed) */}
        <div className="mt-6 max-w-lg min-h-[52px] flex items-center justify-center px-2">
          <p className="text-sm sm:text-base leading-relaxed text-[#FAF6F4]/90 line-clamp-3">
            {captionSpeaker === "aziz" && (
              <span className="text-[#F3A1B8] text-xs font-medium mr-2">
                Aziz Sir:
              </span>
            )}
            {captionText}
          </p>
        </div>

        {/* Floating App Launch Overlay (YouTube, Facebook, WhatsApp, etc.) */}
        {activeAppLaunch && (
          <div className="mt-6 w-full max-w-sm rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-4 flex flex-col gap-3 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  {activeAppLaunch.appName}
                </p>
                <p className="text-xs text-[#D6C6CD] mt-0.5">
                  Tap below if your browser blocked the new tab
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAppLaunch(null)}
                aria-label="Close app launcher"
                className="p-1 rounded-full text-[#D6C6CD] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={activeAppLaunch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#D46082] text-white text-sm font-medium hover:bg-[#BC4E6E] transition-colors whitespace-nowrap"
              >
                Open {activeAppLaunch.appName}
                <ExternalLink className="w-4 h-4" />
              </a>
              {activeAppLaunch.schemeUrl && (
                <a
                  href={activeAppLaunch.schemeUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 text-white text-sm font-medium hover:bg-white/25 transition-colors whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4" />
                  App
                </a>
              )}
            </div>
          </div>
        )}

        {/* Floating Sensitive Action Confirmation Card */}
        {activeConfirmation && (
          <div className="mt-5 w-full max-w-sm rounded-2xl bg-[#2B1D23]/95 backdrop-blur-md border border-[#D46082]/45 p-4 space-y-3 text-left">
            <p className="text-xs font-semibold text-[#F3A1B8]">
              Confirm · {activeConfirmation.title}
            </p>
            {activeConfirmation.kind === "send_message" && (
              <textarea
                value={activeConfirmation.messageText || ""}
                onChange={(e) =>
                  setActiveConfirmation((prev) =>
                    prev ? { ...prev, messageText: e.target.value } : null
                  )
                }
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-[#D46082]/60 resize-none"
              />
            )}
            {activeConfirmation.kind === "make_call" && (
              <p className="text-sm text-[#FAF6F4] tabular-nums">
                {activeConfirmation.recipient} · {activeConfirmation.phoneNumber}
              </p>
            )}
            <div className="flex items-center gap-2">
              {activeConfirmation.kind === "send_message" ? (
                <a
                  href={buildSendLink(activeConfirmation)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleConfirmActive}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-medium hover:bg-[#15803D] transition-colors"
                >
                  Confirm &amp; Open
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : activeConfirmation.kind === "make_call" ? (
                <a
                  href={`tel:${(activeConfirmation.phoneNumber || "").replace(/[^\d+]/g, "")}`}
                  onClick={handleConfirmActive}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-medium hover:bg-[#15803D] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call Now
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmActive}
                  className="flex-1 px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  Confirm Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveConfirmation(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Phone Call Control Dock */}
      <footer className="relative z-20 pb-9 pt-4 px-6 flex flex-col items-center gap-3 shrink-0">
        {!isOnCall ? (
          <>
            <div className="flex items-center justify-center gap-7 sm:gap-9">
              {/* Quick Apps & Type sheet */}
              <button
                type="button"
                onClick={() => setCommandSheetOpen(true)}
                aria-label="Open apps or type command"
                className="w-14 h-14 rounded-full bg-white/10 border border-white/15 text-[#FAF6F4] flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Keyboard className="w-5 h-5" />
              </button>

              {/* Main Call Button */}
              <button
                type="button"
                onClick={handleCallToggle}
                aria-label="Call Tanisha"
                className="w-[76px] h-[76px] rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
              >
                <Phone className="w-8 h-8" />
              </button>

              {/* One-tap Quick Voice Command */}
              <button
                type="button"
                onClick={() => {
                  if (voice.isDictating) {
                    voice.stopDictation();
                  } else {
                    voice.startDictation((spoken) => sendCommand(spoken, "voice"));
                  }
                }}
                aria-label={voice.isDictating ? "Stop recording" : "Quick speak"}
                className={`w-14 h-14 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  voice.isDictating
                    ? "bg-[#D46082] border-[#D46082] text-white"
                    : "bg-white/10 border-white/15 text-[#FAF6F4] hover:bg-white/20"
                }`}
              >
                {voice.isDictating ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            </div>
            <p className="text-xs text-[#B9A8B0]">
              {voice.isDictating
                ? "Listening... tap mic to finish"
                : "Tap green button to call Tanisha"}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center justify-center gap-4 sm:gap-6">
              {/* Mute Mic */}
              <button
                type="button"
                onClick={voice.toggleMute}
                aria-label={voice.isMuted ? "Unmute microphone" : "Mute microphone"}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  voice.isMuted
                    ? "bg-white text-[#171115]"
                    : "bg-white/12 text-white hover:bg-white/22"
                }`}
              >
                {voice.isMuted ? (
                  <MicOff className="w-6 h-6" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </button>

              {/* Speaker / Interrupt */}
              <button
                type="button"
                onClick={() => {
                  if (voice.isSpeaking) {
                    voice.stopSpeaking();
                  } else {
                    voice.toggleSpeakerMute();
                  }
                }}
                aria-label={
                  voice.isSpeaking
                    ? "Interrupt Tanisha"
                    : voice.isSpeakerMuted
                    ? "Unmute speaker"
                    : "Mute speaker"
                }
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  voice.isSpeakerMuted
                    ? "bg-white text-[#171115]"
                    : "bg-white/12 text-white hover:bg-white/22"
                }`}
              >
                {voice.isSpeakerMuted ? (
                  <VolumeX className="w-6 h-6" />
                ) : (
                  <Volume2 className="w-6 h-6" />
                )}
              </button>

              {/* Mid-call Quick Type / Apps */}
              <button
                type="button"
                onClick={() => setCommandSheetOpen(true)}
                aria-label="Open apps or type"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/12 text-white flex items-center justify-center hover:bg-white/22 transition-colors cursor-pointer"
              >
                <Keyboard className="w-6 h-6" />
              </button>

              {/* End Call */}
              <button
                type="button"
                onClick={handleCallToggle}
                aria-label="End call"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </div>
            <p className="text-xs text-[#B9A8B0]">
              {voice.isSpeaking
                ? "Tap speaker to interrupt · Speak naturally anytime"
                : "Live call active · Aziz Sir & Tanisha"}
            </p>
          </>
        )}
      </footer>

      {/* Quick Apps & Command Slide-Up Sheet */}
      {commandSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setCommandSheetOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#23181E] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl sm:mb-8 p-5 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Quick Launch &amp; Command
              </h2>
              <button
                type="button"
                onClick={() => setCommandSheetOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[#CBBCC2] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct Instant App Links (Guaranteed Browser Open on Click) */}
            <div className="grid grid-cols-4 gap-2.5">
              {QUICK_APPS.map((app) => (
                <a
                  key={app.label}
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setCommandSheetOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-2xl bg-white/8 border border-white/10 text-xs font-medium text-[#FAF6F4] hover:bg-[#D46082]/25 hover:border-[#D46082]/50 transition-colors"
                >
                  <span>{app.label}</span>
                  <ExternalLink className="w-3 h-3 text-[#CBBCC2]" />
                </a>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendCommand(input, "text");
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="বাংলা, Banglish বা English-এ নির্দেশ দিন..."
                autoFocus
                className="flex-1 h-11 px-4 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#D46082]/60"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending}
                aria-label="Send command"
                className="w-11 h-11 rounded-xl bg-[#D46082] text-white flex items-center justify-center hover:bg-[#BC4E6E] disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer for Agenda, Voice Settings, and Optional Call Transcript */}
      {drawer && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex justify-end"
          onClick={() => setDrawer(null)}
        >
          <div
            className="w-full max-w-xl h-full bg-[#F8F5F2] text-[#211B1E] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 border-b border-[#E6DFD8] bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <h2 className="text-base font-semibold text-[#211B1E]">
                  {drawer === "agenda"
                    ? "Aziz Sir's Agenda"
                    : drawer === "settings"
                    ? "Voice Settings"
                    : "Call Transcript"}
                </h2>
                {drawer === "agenda" && (
                  <div className="flex items-center gap-1 p-1 bg-[#EFEAE5] rounded-lg">
                    {(["tasks", "reminders", "notes", "contacts"] as const).map(
                      (tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setAgendaTab(tab)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer ${
                            agendaTab === tab
                              ? "bg-white text-[#211B1E]"
                              : "text-[#6B5E63]"
                          }`}
                        >
                          {tab}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                aria-label="Close panel"
                className="p-2 rounded-lg text-[#6B5E63] hover:bg-[#F8F5F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {drawer === "agenda" ? (
                agendaTab === "tasks" ? (
                  <TasksView
                    tasks={tasks}
                    onAdd={(title, dueTime, priority) =>
                      setTasks((prev) => [
                        {
                          id: `task-${Date.now()}`,
                          title,
                          dueTime: dueTime || undefined,
                          priority,
                          completed: false,
                          createdAt: new Date().toISOString(),
                        },
                        ...prev,
                      ])
                    }
                    onToggle={(id) =>
                      setTasks((prev) =>
                        prev.map((t) =>
                          t.id === id ? { ...t, completed: !t.completed } : t
                        )
                      )
                    }
                    onDelete={(id) =>
                      setTasks((prev) => prev.filter((t) => t.id !== id))
                    }
                    onReadAloud={() => {
                      setDrawer(null);
                      sendCommand("আজকের কাজগুলো বলো।", "text");
                    }}
                  />
                ) : agendaTab === "reminders" ? (
                  <RemindersView
                    reminders={reminders}
                    onAdd={(title, triggerAt, note) =>
                      setReminders((prev) => [
                        {
                          id: `rem-${Date.now()}`,
                          title,
                          triggerAt,
                          note: note || undefined,
                          dismissed: false,
                          fired: false,
                        },
                        ...prev,
                      ])
                    }
                    onDismiss={(id) =>
                      setReminders((prev) =>
                        prev.map((r) =>
                          r.id === id ? { ...r, dismissed: true } : r
                        )
                      )
                    }
                    onDelete={(id) =>
                      setReminders((prev) => prev.filter((r) => r.id !== id))
                    }
                  />
                ) : agendaTab === "notes" ? (
                  <NotesView
                    notes={notes}
                    onAdd={(title, content) =>
                      setNotes((prev) => [
                        {
                          id: `note-${Date.now()}`,
                          title,
                          content,
                          updatedAt: new Date().toISOString(),
                        },
                        ...prev,
                      ])
                    }
                    onDelete={(id) =>
                      setNotes((prev) => prev.filter((n) => n.id !== id))
                    }
                  />
                ) : (
                  <ContactsView
                    contacts={contacts}
                    onAdd={(name, phone, aliases) =>
                      setContacts((prev) => [
                        {
                          id: `c-${Date.now()}`,
                          name,
                          phone,
                          aliases: aliases || undefined,
                        },
                        ...prev,
                      ])
                    }
                    onDelete={(id) =>
                      setContacts((prev) => prev.filter((c) => c.id !== id))
                    }
                  />
                )
              ) : drawer === "settings" ? (
                <VoiceSettingsView
                  settings={settings}
                  voices={voices}
                  browserVoices={voice.browserVoices}
                  wakeWordSupported={voice.wakeWordSupported}
                  batteryLabel={batteryState.label}
                  locationLabel={locationLabel}
                  flashlightOn={flashlightOn}
                  onCheckBattery={async () => {
                    const info = await readBatteryStatus();
                    setBatteryState(
                      info.supported && typeof info.level === "number"
                        ? {
                            level: info.level,
                            charging: info.charging,
                            label: `${info.level}%${info.charging ? " · Charging" : ""}`,
                          }
                        : { label: "Unavailable in this browser" }
                    );
                  }}
                  onCheckLocation={async () => {
                    const info = await requestCurrentLocation();
                    setLocationLabel(info.ok ? info.label : info.error);
                  }}
                  onToggleFlashlight={async () => {
                    const res = await setMobileFlashlight(!flashlightOn);
                    setFlashlightOn(res.on);
                    if (!res.ok) setErrorBanner(res.message);
                  }}
                  onChange={setSettings}
                  onPreviewVoice={(voiceId, forceBrowser) =>
                    voice.speakText(TANISHA_GREETING_START, {
                      voiceOverride: voiceId,
                      forceBrowser,
                    })
                  }
                />
              ) : (
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E6DFD8] pb-3">
                    <p className="text-xs text-[#6B5E63] tabular-nums">
                      {messages.length} turns saved
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([createGreetingMessage()]);
                        setCaptionSpeaker("tanisha");
                        setCaptionText(TANISHA_GREETING_START);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#A63D5C] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Clear history
                    </button>
                  </div>
                  <div className="divide-y divide-[#EBE4DE]">
                    {messages.map((m) => (
                      <div key={m.id} className="py-3 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#6B5E63] tabular-nums">
                          <span className="font-semibold text-[#211B1E]">
                            {m.role === "user" ? "Aziz Sir" : "Tanisha"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatMessageTime(m.timestamp)}</span>
                        </div>
                        <p className="text-sm text-[#3D3237] leading-relaxed whitespace-pre-wrap">
                          {m.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
