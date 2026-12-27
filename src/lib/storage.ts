import type {
  ChatMessage,
  ContactItem,
  NoteItem,
  ReminderItem,
  TaskItem,
  VoiceSettings,
} from "../types/assistant";

export const TANISHA_GREETING_START =
  "হ্যালো Aziz Sir! আমি তানিশা। আজ আপনাকে কীভাবে সাহায্য করতে পারি?";

export const TANISHA_GREETING_VOICE = "জি Aziz Sir, বলুন। আমি শুনছি।";

export const TANISHA_PORTRAIT_URL =
  "/src/assets/images/tanisha_portrait_1798391263551.jpg";

export const TANISHA_BG_URL =
  "/src/assets/images/tanisha_ambient_bg_1798391262691.jpg";

const KEYS = {
  tasks: "tanisha_tasks_v1",
  reminders: "tanisha_reminders_v1",
  notes: "tanisha_notes_v1",
  contacts: "tanisha_contacts_v1",
  messages: "tanisha_messages_v1",
  settings: "tanisha_settings_v1",
};

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  engine: "live",
  voiceName: "Aoede",
  browserVoiceUri: "",
  languageMode: "bn",
  pitch: 1.0,
  speed: 1.0,
  volume: 0.95,
  autoSpeak: true,
  continuousMode: true,
  wakeWordEnabled: false,
};

export function createInitialTasks(): TaskItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: "task-welcome-1",
      title: "সকালের ইমেইলগুলো চেক করা",
      dueTime: "আজ সকাল ১১:০০",
      priority: "high",
      completed: false,
      createdAt: now,
    },
    {
      id: "task-welcome-2",
      title: "প্রোজেক্ট মিটিং নোটস প্রস্তুত করা",
      dueTime: "আজ দুপুর ৩:০০",
      priority: "medium",
      completed: false,
      createdAt: now,
    },
    {
      id: "task-welcome-3",
      title: "সন্ধ্যায় মাকে ফোন করা",
      dueTime: "আজ রাত ৮:০০",
      priority: "medium",
      completed: false,
      createdAt: now,
    },
  ];
}

export function createInitialReminders(): ReminderItem[] {
  const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: "rem-welcome-1",
      title: "পানি পান করার বিরতি",
      triggerAt: twoHoursLater,
      note: "কাজের ফাঁকে একটু বিশ্রাম নিন, Aziz Sir।",
      dismissed: false,
      fired: false,
    },
  ];
}

export function createInitialNotes(): NoteItem[] {
  return [
    {
      id: "note-welcome-1",
      title: "Owner Preferences",
      content: "KM Azizul Islam prefers to be addressed as Aziz Sir. Default language: natural Bangladeshi Bengali (Bangla).",
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function createGreetingMessage(): ChatMessage {
  return {
    id: `msg-greet-${Date.now()}`,
    role: "assistant",
    text: TANISHA_GREETING_START,
    timestamp: new Date().toISOString(),
    source: "text",
  };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const storage = {
  loadTasks: () => readJson<TaskItem[]>(KEYS.tasks, createInitialTasks()),
  saveTasks: (tasks: TaskItem[]) => writeJson(KEYS.tasks, tasks),

  loadReminders: () =>
    readJson<ReminderItem[]>(KEYS.reminders, createInitialReminders()),
  saveReminders: (reminders: ReminderItem[]) =>
    writeJson(KEYS.reminders, reminders),

  loadNotes: () => readJson<NoteItem[]>(KEYS.notes, createInitialNotes()),
  saveNotes: (notes: NoteItem[]) => writeJson(KEYS.notes, notes),

  loadContacts: () => readJson<ContactItem[]>(KEYS.contacts, []),
  saveContacts: (contacts: ContactItem[]) => writeJson(KEYS.contacts, contacts),

  loadMessages: () =>
    readJson<ChatMessage[]>(KEYS.messages, [createGreetingMessage()]),
  saveMessages: (messages: ChatMessage[]) =>
    writeJson(KEYS.messages, messages.slice(-80)),

  loadSettings: (): VoiceSettings => ({
    ...DEFAULT_VOICE_SETTINGS,
    ...readJson<Partial<VoiceSettings>>(KEYS.settings, {}),
  }),
  saveSettings: (settings: VoiceSettings) => writeJson(KEYS.settings, settings),
};
