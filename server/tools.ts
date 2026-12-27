import { Type, type FunctionDeclaration } from "@google/genai";

export const TANISHA_INTERACTION_TOOLS = [
  {
    type: "function" as const,
    name: "list_tasks",
    description:
      "Retrieve Aziz Sir's current tasks (pending and completed).",
    parameters: {
      type: "object",
      properties: {
        filter: {
          type: "string",
          enum: ["all", "pending", "completed"],
          description: "Which tasks to list.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "add_task",
    description: "Add a new task to Aziz Sir's personal task list.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short, clear task title.",
        },
        dueTime: {
          type: "string",
          description: "Optional due time or date label (e.g. 'Today 5:00 PM').",
        },
        priority: {
          type: "string",
          enum: ["low", "medium", "high"],
          description: "Priority level.",
        },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "complete_task",
    description: "Mark one of Aziz Sir's tasks as completed.",
    parameters: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: "ID of the task to mark complete.",
        },
        titleMatch: {
          type: "string",
          description: "Title keyword to match if taskId is uncertain.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "delete_task",
    description:
      "Request deletion of a task. This is a sensitive action, so the UI will ask Aziz Sir to confirm before deleting.",
    parameters: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: "ID of the task to delete.",
        },
        title: {
          type: "string",
          description: "Title of the task for confirmation display.",
        },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "list_reminders",
    description: "List Aziz Sir's active reminders.",
    parameters: {
      type: "object",
      properties: {
        includeDismissed: {
          type: "boolean",
          description: "Whether to include dismissed reminders.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "add_reminder",
    description:
      "Schedule a new reminder for Aziz Sir. Convert relative times like 'in 15 minutes' or 'tonight 9 PM' into an ISO 8601 timestamp using current local Asia/Dhaka time (+06:00).",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "What to remind Aziz Sir about.",
        },
        triggerAt: {
          type: "string",
          description:
            "ISO 8601 datetime string (e.g. '2026-12-27T21:00:00+06:00') or clear time description.",
        },
        note: {
          type: "string",
          description: "Optional extra detail for the reminder.",
        },
      },
      required: ["title", "triggerAt"],
    },
  },
  {
    type: "function" as const,
    name: "dismiss_reminder",
    description: "Dismiss an active reminder.",
    parameters: {
      type: "object",
      properties: {
        reminderId: {
          type: "string",
          description: "ID of the reminder.",
        },
        titleMatch: {
          type: "string",
          description: "Title keyword to match if reminderId is uncertain.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "save_note",
    description: "Save a personal note or memory for Aziz Sir.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short note heading.",
        },
        content: {
          type: "string",
          description: "Full note content.",
        },
      },
      required: ["title", "content"],
    },
  },
  {
    type: "function" as const,
    name: "open_app",
    description:
      "Prepare a quick-launch action for an app or web service (WhatsApp, YouTube, Gmail, Calendar, Maps, Messenger, Facebook, Telegram, GitHub).",
    parameters: {
      type: "object",
      properties: {
        appName: {
          type: "string",
          description: "App name requested by Aziz Sir (e.g. 'WhatsApp').",
        },
        searchQuery: {
          type: "string",
          description: "Optional search query if opening YouTube or Maps.",
        },
      },
      required: ["appName"],
    },
  },
  {
    type: "function" as const,
    name: "prepare_message",
    description:
      "Prepare a message to send via WhatsApp or Email. Always requires Aziz Sir's explicit confirmation before opening or sending. Only call this when both recipient and message text are known.",
    parameters: {
      type: "object",
      properties: {
        channel: {
          type: "string",
          enum: ["whatsapp", "email", "sms"],
          description: "Messaging platform.",
        },
        recipient: {
          type: "string",
          description: "Recipient name (e.g. 'Ma', 'মা') or phone/email.",
        },
        messageText: {
          type: "string",
          description: "Exact message content to prepare for confirmation.",
        },
      },
      required: ["channel", "recipient", "messageText"],
    },
  },
  {
    type: "function" as const,
    name: "make_phone_call",
    description:
      "Prepare a real mobile phone call via tel: dialer using a saved contact name or phone number. Always asks Aziz Sir to confirm on screen before opening the dialer.",
    parameters: {
      type: "object",
      properties: {
        recipient: {
          type: "string",
          description: "Contact name (e.g. 'Ma', 'মা') or person name.",
        },
        phoneNumber: {
          type: "string",
          description: "Phone number if known or spoken.",
        },
      },
      required: ["recipient"],
    },
  },
  {
    type: "function" as const,
    name: "get_battery_status",
    description: "Check the real current battery percentage and charging status of Aziz Sir's device.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "get_location",
    description: "Request Aziz Sir's real current GPS location via the browser and prepare a Google Maps link.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "toggle_flashlight",
    description: "Turn the mobile camera flashlight (torch) ON or OFF on supported Android browsers.",
    parameters: {
      type: "object",
      properties: {
        on: {
          type: "boolean",
          description: "true to turn flashlight ON, false to turn OFF.",
        },
      },
      required: ["on"],
    },
  },
  {
    type: "function" as const,
    name: "share_text",
    description: "Share or copy text using the mobile Share sheet / clipboard.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        text: { type: "string" },
      },
      required: ["text"],
    },
  },
  {
    type: "function" as const,
    name: "update_voice_settings",
    description:
      "Adjust Tanisha's voice settings (language mode, speed, pitch, volume, wake word, or continuous conversation) when Aziz Sir asks.",
    parameters: {
      type: "object",
      properties: {
        languageMode: {
          type: "string",
          enum: ["bn", "banglish", "en"],
        },
        speed: {
          type: "number",
          description: "Speaking rate between 0.7 and 1.4.",
        },
        pitch: {
          type: "number",
          description: "Pitch adjustment between 0.8 and 1.3.",
        },
        volume: {
          type: "number",
          description: "Volume between 0 and 1.",
        },
        wakeWordEnabled: {
          type: "boolean",
        },
        continuousMode: {
          type: "boolean",
        },
      },
    },
  },
];

export const TANISHA_LIVE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "list_tasks",
    description: "Retrieve Aziz Sir's current tasks.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        filter: { type: Type.STRING, description: "all, pending, or completed" },
      },
    },
  },
  {
    name: "add_task",
    description: "Add a new task to Aziz Sir's task list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        dueTime: { type: Type.STRING },
        priority: { type: Type.STRING, description: "low, medium, or high" },
      },
      required: ["title"],
    },
  },
  {
    name: "complete_task",
    description: "Mark one of Aziz Sir's tasks as completed.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
      },
    },
  },
  {
    name: "delete_task",
    description:
      "Request deletion of a task (UI asks Aziz Sir to confirm before deleting).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        title: { type: Type.STRING },
      },
      required: ["title"],
    },
  },
  {
    name: "add_reminder",
    description: "Create a reminder for Aziz Sir.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        triggerAt: { type: Type.STRING },
        note: { type: Type.STRING },
      },
      required: ["title", "triggerAt"],
    },
  },
  {
    name: "list_reminders",
    description: "List Aziz Sir's active reminders.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeDismissed: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: "save_note",
    description: "Save a personal note or memory for Aziz Sir.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        content: { type: Type.STRING },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "open_app",
    description: "Prepare a quick-launch card for WhatsApp, YouTube, Gmail, Calendar, Maps, Messenger, etc.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: { type: Type.STRING },
        searchQuery: { type: Type.STRING },
      },
      required: ["appName"],
    },
  },
  {
    name: "prepare_message",
    description:
      "Prepare a WhatsApp/Email/SMS draft requiring Aziz Sir's explicit confirmation before sending.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        channel: { type: Type.STRING, description: "whatsapp, email, or sms" },
        recipient: { type: Type.STRING },
        messageText: { type: Type.STRING },
      },
      required: ["channel", "recipient", "messageText"],
    },
  },
  {
    name: "make_phone_call",
    description:
      "Prepare a real phone call via tel: dialer using a saved contact or spoken phone number (shows confirmation card before dialing).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient: { type: Type.STRING },
        phoneNumber: { type: Type.STRING },
      },
      required: ["recipient"],
    },
  },
  {
    name: "get_battery_status",
    description: "Read the real battery percentage and charging status of Aziz Sir's device.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_location",
    description: "Request Aziz Sir's real GPS location and open Google Maps if needed.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "toggle_flashlight",
    description: "Toggle mobile rear camera flashlight (torch) ON or OFF on supported Android browsers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        on: { type: Type.BOOLEAN },
      },
      required: ["on"],
    },
  },
  {
    name: "share_text",
    description: "Open native mobile Share sheet or copy text to clipboard.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        text: { type: Type.STRING },
      },
      required: ["text"],
    },
  },
  {
    name: "update_voice_settings",
    description: "Adjust Tanisha's voice settings when requested by Aziz Sir.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        languageMode: { type: Type.STRING, description: "bn, banglish, or en" },
        speed: { type: Type.NUMBER },
        pitch: { type: Type.NUMBER },
        volume: { type: Type.NUMBER },
        wakeWordEnabled: { type: Type.BOOLEAN },
        continuousMode: { type: Type.BOOLEAN },
      },
    },
  },
];

interface AppDirectoryEntry {
  label: string;
  url: string;
  schemeUrl?: string;
  aliases: string[];
  searchUrl?: (q: string) => string;
}

const APP_DIRECTORY: AppDirectoryEntry[] = [
  {
    label: "YouTube",
    url: "https://www.youtube.com",
    schemeUrl: "vnd.youtube://",
    aliases: ["youtube", "yt", "ইউটিউব", "ইউ টিউব", "youtube app"],
    searchUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  },
  {
    label: "Facebook",
    url: "https://www.facebook.com",
    schemeUrl: "fb://feed",
    aliases: ["facebook", "fb", "ফেসবুক", "ফেস বুক", "face book"],
  },
  {
    label: "WhatsApp",
    url: "https://web.whatsapp.com",
    schemeUrl: "whatsapp://",
    aliases: ["whatsapp", "whats app", "wp", "হোয়াটসঅ্যাপ", "হোয়াটসঅ্যাপ", "হোয়াটস অ্যাপ"],
  },
  {
    label: "Instagram",
    url: "https://www.instagram.com",
    schemeUrl: "instagram://app",
    aliases: ["instagram", "insta", "ig", "ইন্সটাগ্রাম", "ইনস্টাগ্রাম"],
  },
  {
    label: "Messenger",
    url: "https://www.messenger.com",
    schemeUrl: "fb-messenger://",
    aliases: ["messenger", "মেসেঞ্জার", "ম্যাসেঞ্জার"],
  },
  {
    label: "TikTok",
    url: "https://www.tiktok.com",
    schemeUrl: "tiktok://",
    aliases: ["tiktok", "tik tok", "টিকটক", "টিক টক"],
  },
  {
    label: "Google",
    url: "https://www.google.com",
    aliases: ["google", "গুগল", "chrome", "ক্রোম", "browser", "ব্রাউজার"],
    searchUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    label: "Gmail",
    url: "https://mail.google.com",
    schemeUrl: "googlegmail://",
    aliases: ["gmail", "email", "mail", "জিমেইল", "ইমেইল", "মেইল"],
  },
  {
    label: "Google Maps",
    url: "https://maps.google.com",
    schemeUrl: "comgooglemaps://",
    aliases: ["maps", "map", "google maps", "ম্যাপ", "ম্যাপস"],
    searchUrl: (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,
  },
  {
    label: "Google Calendar",
    url: "https://calendar.google.com",
    aliases: ["calendar", "ক্যালেন্ডার"],
  },
  {
    label: "Telegram",
    url: "https://web.telegram.org",
    schemeUrl: "tg://",
    aliases: ["telegram", "টেলিগ্রাম"],
  },
  {
    label: "X (Twitter)",
    url: "https://x.com",
    schemeUrl: "twitter://",
    aliases: ["twitter", "x.com", "টুইটার"],
  },
  {
    label: "LinkedIn",
    url: "https://www.linkedin.com",
    aliases: ["linkedin", "লিংকডইন"],
  },
  {
    label: "Spotify",
    url: "https://open.spotify.com",
    schemeUrl: "spotify://",
    aliases: ["spotify", "স্পটিফাই", "music", "গান"],
  },
  {
    label: "Netflix",
    url: "https://www.netflix.com",
    aliases: ["netflix", "নেটফ্লিক্স"],
  },
  {
    label: "Daraz",
    url: "https://www.daraz.com.bd",
    aliases: ["daraz", "দারাজ"],
  },
  {
    label: "GitHub",
    url: "https://github.com",
    aliases: ["github", "গিটহাব"],
  },
  {
    label: "Google Drive",
    url: "https://drive.google.com",
    aliases: ["drive", "google drive", "ড্রাইভ"],
  },
];

export function resolveAppLaunch(appName: string, searchQuery?: string) {
  const key = appName.trim().toLowerCase();
  const matched = APP_DIRECTORY.find(
    (entry) =>
      entry.label.toLowerCase() === key ||
      entry.aliases.some((alias) => key.includes(alias.toLowerCase()))
  );
  if (!matched) {
    return {
      found: false,
      label: appName,
      url: "",
      schemeUrl: undefined,
      note: `"${appName}" is not supported directly in a web browser.`,
    };
  }
  const url =
    searchQuery && matched.searchUrl ? matched.searchUrl(searchQuery) : matched.url;
  return {
    found: true,
    label: matched.label,
    url,
    schemeUrl: searchQuery ? undefined : matched.schemeUrl,
    note: `Attempting to open ${matched.label} and showing an Open button on screen in case the browser blocks pop-ups.`,
  };
}
