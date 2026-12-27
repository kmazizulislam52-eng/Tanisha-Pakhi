export type LanguageMode = "bn" | "banglish" | "en";

export type VoiceEngineMode = "live" | "neural_tts" | "browser_tts";

export type AssistantView = "chat" | "tasks" | "reminders" | "notes" | "settings";

export interface VoicePreset {
  id: string;
  display_name: string;
  description?: string;
  gender?: string;
  language_code?: string;
  accent?: string;
  pitch?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  dueTime?: string;
  priority: "low" | "medium" | "high";
  completed: boolean;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  triggerAt: string;
  note?: string;
  dismissed: boolean;
  fired?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface ContactItem {
  id: string;
  name: string;
  aliases?: string;
  phone: string;
  email?: string;
}

export interface AppLaunchAction {
  type: "open_app";
  appName: string;
  url: string;
  schemeUrl?: string;
  searchQuery?: string;
}

export interface ConfirmationRequest {
  id: string;
  kind: "send_message" | "delete_task" | "make_call";
  title: string;
  channel?: "whatsapp" | "email" | "sms";
  recipient?: string;
  phoneNumber?: string;
  messageText?: string;
  taskId?: string;
  taskTitle?: string;
  status: "pending" | "confirmed" | "cancelled";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  source?: "text" | "voice";
  appLaunch?: AppLaunchAction;
  confirmationId?: string;
  taskSummary?: string;
}

export interface VoiceSettings {
  engine: VoiceEngineMode;
  voiceName: string;
  browserVoiceUri: string;
  languageMode: LanguageMode;
  pitch: number; // 0.8 to 1.3
  speed: number; // 0.7 to 1.4
  volume: number; // 0 to 1
  autoSpeak: boolean;
  continuousMode: boolean;
  wakeWordEnabled: boolean;
}

export interface AssistantAction {
  type: string;
  [key: string]: unknown;
}
