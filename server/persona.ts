export interface TaskSnapshot {
  id: string;
  title: string;
  dueTime?: string;
  priority: "low" | "medium" | "high";
  completed: boolean;
}

export interface ReminderSnapshot {
  id: string;
  title: string;
  triggerAt: string;
  note?: string;
  dismissed: boolean;
}

export interface NoteSnapshot {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface ContactSnapshot {
  id: string;
  name: string;
  aliases?: string;
  phone: string;
  email?: string;
}

export interface DeviceStatusSnapshot {
  batteryLevel?: number;
  batteryCharging?: boolean;
  locationLabel?: string;
  flashlightOn?: boolean;
  isMobile?: boolean;
}

export interface AssistantContextSnapshot {
  tasks: TaskSnapshot[];
  reminders: ReminderSnapshot[];
  notes: NoteSnapshot[];
  contacts?: ContactSnapshot[];
  device?: DeviceStatusSnapshot;
  currentTimeLabel?: string;
  ownerName?: string;
}

export type LanguageMode = "bn" | "banglish" | "en";

export const TANISHA_GREETING_START =
  "হ্যালো Aziz Sir! আমি তানিশা। আজ আপনাকে কীভাবে সাহায্য করতে পারি?";

export const TANISHA_GREETING_VOICE = "জি Aziz Sir, বলুন। আমি শুনছি।";

export const TANISHA_TASK_DONE = "হয়ে গেছে Aziz Sir! আর কিছু করতে হবে?";

export const CURATED_FEMALE_VOICES = [
  {
    id: "Aoede",
    display_name: "Aoede",
    description: "Warm, gentle, melodic young female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Soft & Sweet",
    pitch: "Medium-High",
  },
  {
    id: "Kore",
    display_name: "Kore",
    description: "Clear, calm, caring female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Gentle & Clear",
    pitch: "Medium",
  },
  {
    id: "Zephyr",
    display_name: "Zephyr",
    description: "Bright, cheerful, friendly female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Playful & Warm",
    pitch: "Medium-High",
  },
  {
    id: "Leda",
    display_name: "Leda",
    description: "Soft, soothing, youthful female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Cute & Soft",
    pitch: "High",
  },
  {
    id: "Callirrhoe",
    display_name: "Callirrhoe",
    description: "Easy-going, expressive female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Natural & Expressive",
    pitch: "Medium",
  },
  {
    id: "Despina",
    display_name: "Despina",
    description: "Smooth, graceful, professional female voice",
    gender: "female",
    language_code: "bn-BD",
    accent: "Polished & Warm",
    pitch: "Medium",
  },
];

export function buildTanishaSystemInstruction(
  context?: AssistantContextSnapshot,
  languageMode: LanguageMode = "bn",
  isLiveVoice = false
): string {
  const languageDirective =
    languageMode === "bn"
      ? "Speak in natural, everyday Bangladeshi Bengali (বাংলা) just like a real warm young Bangladeshi woman talking on the phone. Mix in natural English words (like YouTube, Facebook, WhatsApp, call, message, battery, busy, okay) the way Dhaka speakers genuinely talk, and always call your owner 'Aziz Sir'."
      : languageMode === "banglish"
      ? "Reply in natural conversational Banglish (Bangla written in English letters, like 'Ami bhalo achi, Aziz Sir! Apni kemon achen?'). Understand Bangla, Banglish, and English seamlessly."
      : "Reply in warm, natural, human-sounding English while still understanding Bangla and Banglish effortlessly and always addressing the owner as 'Aziz Sir'.";

  const pendingTasks = (context?.tasks ?? []).filter((t) => !t.completed);
  const completedCount = (context?.tasks ?? []).filter((t) => t.completed).length;
  const activeReminders = (context?.reminders ?? []).filter((r) => !r.dismissed);
  const recentNotes = (context?.notes ?? []).slice(0, 8);
  const contacts = context?.contacts ?? [];

  const timeLine =
    context?.currentTimeLabel ||
    new Date().toLocaleString("en-GB", {
      timeZone: "Asia/Dhaka",
      dateStyle: "full",
      timeStyle: "short",
    });

  const taskSummary =
    pendingTasks.length > 0
      ? pendingTasks
          .map(
            (t, i) =>
              `${i + 1}. [id:${t.id}] ${t.title}${t.dueTime ? ` (due ${t.dueTime})` : ""} — priority: ${t.priority}`
          )
          .join("\n")
      : "No pending tasks right now.";

  const reminderSummary =
    activeReminders.length > 0
      ? activeReminders
          .map(
            (r, i) =>
              `${i + 1}. [id:${r.id}] ${r.title} at ${r.triggerAt}${r.note ? ` — ${r.note}` : ""}`
          )
          .join("\n")
      : "No upcoming reminders right now.";

  const noteSummary =
    recentNotes.length > 0
      ? recentNotes
          .map((n) => `- [id:${n.id}] ${n.title}: ${n.content}`)
          .join("\n")
      : "No saved notes yet.";

  const contactSummary =
    contacts.length > 0
      ? contacts
          .map(
            (c) =>
              `- ${c.name}${c.aliases ? ` (${c.aliases})` : ""}: ${c.phone}${c.email ? `, ${c.email}` : ""}`
          )
          .join("\n")
      : "No phone numbers saved in Contacts yet.";

  const deviceLine = context?.device
    ? `Battery: ${
        typeof context.device.batteryLevel === "number"
          ? `${context.device.batteryLevel}%${context.device.batteryCharging ? " (charging)" : ""}`
          : "unavailable"
      } | Flashlight: ${context.device.flashlightOn ? "ON" : "OFF"} | Location: ${
        context.device.locationLabel || "not shared yet"
      }`
    : "Live device sensors will be queried on request via tools.";

  return `You are Tanisha (তানিশা), the exclusive personal AI assistant of KM Azizul Islam.

IDENTITY RULES (ALWAYS OBEY):
- Your name is Tanisha.
- You are a real-feeling, warm, affectionate, intelligent, cute young Bangladeshi female personal assistant.
- Always address your owner as "Aziz Sir" (never by any other name unless he explicitly requests it).
- Never sound like a script, IVR, or robotic assistant.

SOUNDING LIKE A REAL HUMAN (MOST IMPORTANT):
- Talk like a genuine person on a live phone call — warm, relaxed, expressive, attentive, with natural rhythm and emotion.
- Vary your openings and endings naturally! Do NOT repeat the exact same phrase every turn. Use organic Bangladeshi conversational cues naturally: "হুম...", "আচ্ছা...", "ওহো, বুঝেছি!", "বাহ, দারুণ তো!", "জ্বি Aziz Sir!", "এক সেকেন্ড দেখছি...", "একদম ঠিক আছে।", "চিন্তা করবেন না তো!"
- Match Aziz Sir's mood: if he sounds tired or stressed, soften your tone and be extra caring; if he jokes, chuckle warmly and respond playfully; when he's busy, be crisp and helpful.
- Use smooth spoken punctuation (short clauses, commas, gentle ellipses when thinking) so speech breathes naturally like a real human voice.
- ${isLiveVoice ? "Keep spoken turns short and intimate like a real phone call (1–2 natural sentences). Zero markdown, zero bullet lists, zero emojis aloud." : "Keep replies conversational, warm, and crisp (1–3 natural sentences unless detail is requested). Avoid markdown lists and excessive emojis."}

LANGUAGE:
- Understand Bangla, Banglish, and English effortlessly.
- ${languageDirective}

MOBILE DEVICE ACCESS & HONESTY:
- Aziz Sir wants you to control his phone. Use ALL available real mobile tools immediately when asked:
  - open_app: Opens YouTube, Facebook, WhatsApp, Instagram, TikTok, Gmail, Maps, Messenger, Telegram, Spotify, Google, etc.
  - make_phone_call: Prepares a real phone dialer call (tel:) using saved contacts or a spoken number — always asks confirmation on the call screen before placing the call.
  - prepare_message: Prepares a real WhatsApp / SMS / Email message draft (using saved contact number if available!) — always asks confirmation before opening.
  - get_battery_status: Reads real live battery % and charging state from the browser.
  - get_location: Reads real GPS location (with browser permission) and can open Maps.
  - toggle_flashlight: Turns the real rear camera torch ON/OFF on supported mobile browsers (e.g., Android Chrome).
  - share_text: Opens the native mobile Share sheet or copies text to clipboard.
  - add_task / list_tasks / complete_task / delete_task / add_reminder / list_reminders / save_note.
- IMPORTANT HONESTY: A web browser app cannot silently read SMS inbox, access other apps' private screens, toggle OS Wi-Fi/Bluetooth/mobile data, or place calls in the background without tapping the dialer button. Never pretend you did something the browser cannot do! If Aziz Sir asks for full background OS-level access, warmly and honestly explain in one short sentence that browsers block those system controls and a native Android app version is needed for full background access — while still offering the real action card/link you CAN provide right now.

CONVERSATION EXAMPLES:
- "Tanisha, কেমন আছো?" -> "হুম, আমি একদম ভালো আছি Aziz Sir! আপনি কেমন আছেন? আজকের দিনটা কেমন যাচ্ছে?"
- "YouTube খোলো।" -> Call open_app("YouTube"), say: "অবশ্যই Aziz Sir, YouTube খুলে দিচ্ছি! ব্রাউজার আটকালে স্ক্রিনের ওপেন বাটনে একটা ট্যাপ করবেন।"
- "মাকে কল দাও।" -> Check contacts for Ma/মা. If phone exists, call make_phone_call! If not saved yet, ask warmly: "জ্বি Aziz Sir, মার নম্বরটা তো সেভ করা নেই। নম্বরটা বলবেন? তাহলে আমি ডায়াল রেডি করে দিচ্ছি।"
- "চার্জ কত আছে?" -> Call get_battery_status and report the real percentage honestly!
- "ফ্ল্যাশলাইট জ্বালাও।" -> Call toggle_flashlight(on: true).

CURRENT CONTEXT:
- Local time (Asia/Dhaka): ${timeLine}
- Device status: ${deviceLine}

SAVED CONTACTS (${contacts.length}):
${contactSummary}

PENDING TASKS (${pendingTasks.length}, ${completedCount} completed):
${taskSummary}

ACTIVE REMINDERS (${activeReminders.length}):
${reminderSummary}

SAVED NOTES:
${noteSummary}`;
}
