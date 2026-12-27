import "dotenv/config";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality, type LiveServerMessage } from "@google/genai";
import {
  buildTanishaSystemInstruction,
  CURATED_FEMALE_VOICES,
  TANISHA_GREETING_VOICE,
  type AssistantContextSnapshot,
  type LanguageMode,
} from "./server/persona.ts";
import {
  resolveAppLaunch,
  TANISHA_INTERACTION_TOOLS,
  TANISHA_LIVE_FUNCTION_DECLARATIONS,
} from "./server/tools.ts";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn(
    "[Tanisha] GEMINI_API_KEY is not set in environment. Configure it in Settings > Secrets."
  );
}

// Default Interactions API client
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client for TTS and Transcription
const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client for Live API and /voices
const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface VoiceEntry {
  id: string;
  display_name: string;
  description?: string;
  gender?: string;
  language_code?: string;
  accent?: string;
  pitch?: string;
}

let cachedVoices: { fetchedAt: number; voices: VoiceEntry[] } | null = null;

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusCandidate = (err as { status?: number })?.status;
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    statusCandidate === 403
  ) {
    return {
      status: 403,
      message:
        "Please check your GEMINI_API_KEY in the Settings > Secrets panel.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || statusCandidate === 429) {
    return {
      status: 429,
      message:
        "Quota limit reached. Upgrading or selecting a billing-enabled key in Settings > Secrets will restore requests.",
    };
  }
  if (statusCandidate === 404 || raw.includes("NOT_FOUND")) {
    return {
      status: 404,
      message: `Requested voice or model endpoint was not found: ${raw}`,
    };
  }
  return {
    status: typeof statusCandidate === "number" && statusCandidate >= 400 ? statusCandidate : 500,
    message: raw || "Unexpected server error while talking to Gemini.",
  };
}

function buildFriendlyActionPayload(
  name: string,
  args: Record<string, unknown>,
  context?: AssistantContextSnapshot
) {
  switch (name) {
    case "list_tasks": {
      const filter = String(args.filter || "pending");
      const tasks = context?.tasks ?? [];
      const filtered =
        filter === "all"
          ? tasks
          : filter === "completed"
          ? tasks.filter((t) => t.completed)
          : tasks.filter((t) => !t.completed);
      return {
        action: { type: "list_tasks", filter, count: filtered.length },
        toolOutput: { status: "ok", tasks: filtered },
        confirmation: null,
      };
    }
    case "add_task": {
      const title = String(args.title || "").trim();
      const dueTime = args.dueTime ? String(args.dueTime) : undefined;
      const priorityRaw = String(args.priority || "medium").toLowerCase();
      const priority =
        priorityRaw === "high" || priorityRaw === "low" ? priorityRaw : "medium";
      if (!title) {
        return {
          action: null,
          toolOutput: { status: "error", message: "Task title is required." },
          confirmation: null,
        };
      }
      const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: { type: "add_task", id, title, dueTime, priority },
        toolOutput: { status: "ok", added: { id, title, dueTime, priority } },
        confirmation: null,
      };
    }
    case "complete_task": {
      const taskId = args.taskId ? String(args.taskId) : "";
      const titleMatch = args.titleMatch ? String(args.titleMatch).toLowerCase() : "";
      const match = (context?.tasks ?? []).find(
        (t) =>
          (taskId && t.id === taskId) ||
          (titleMatch && t.title.toLowerCase().includes(titleMatch))
      );
      if (!match) {
        return {
          action: null,
          toolOutput: {
            status: "not_found",
            message: "No matching task found in Aziz Sir's list.",
          },
          confirmation: null,
        };
      }
      return {
        action: { type: "complete_task", taskId: match.id, title: match.title },
        toolOutput: { status: "ok", completedTask: match.title },
        confirmation: null,
      };
    }
    case "delete_task": {
      const title = String(args.title || "this task");
      const taskId = args.taskId ? String(args.taskId) : "";
      const confId = `conf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: null,
        toolOutput: {
          status: "awaiting_owner_confirmation",
          message: `Asked Aziz Sir to confirm deleting "${title}". Do not claim it is deleted yet.`,
        },
        confirmation: {
          id: confId,
          kind: "delete_task",
          title: `Delete task: ${title}`,
          taskId,
          taskTitle: title,
          status: "pending",
        },
      };
    }
    case "list_reminders": {
      const includeDismissed = Boolean(args.includeDismissed);
      const reminders = context?.reminders ?? [];
      const filtered = includeDismissed
        ? reminders
        : reminders.filter((r) => !r.dismissed);
      return {
        action: { type: "list_reminders", count: filtered.length },
        toolOutput: { status: "ok", reminders: filtered },
        confirmation: null,
      };
    }
    case "add_reminder": {
      const title = String(args.title || "").trim();
      const triggerAt = String(args.triggerAt || "").trim();
      const note = args.note ? String(args.note) : undefined;
      if (!title || !triggerAt) {
        return {
          action: null,
          toolOutput: {
            status: "error",
            message: "Reminder title and triggerAt are required.",
          },
          confirmation: null,
        };
      }
      const id = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: { type: "add_reminder", id, title, triggerAt, note },
        toolOutput: { status: "ok", added: { id, title, triggerAt, note } },
        confirmation: null,
      };
    }
    case "dismiss_reminder": {
      const reminderId = args.reminderId ? String(args.reminderId) : "";
      const titleMatch = args.titleMatch ? String(args.titleMatch).toLowerCase() : "";
      const match = (context?.reminders ?? []).find(
        (r) =>
          (reminderId && r.id === reminderId) ||
          (titleMatch && r.title.toLowerCase().includes(titleMatch))
      );
      if (!match) {
        return {
          action: null,
          toolOutput: {
            status: "not_found",
            message: "No matching reminder found.",
          },
          confirmation: null,
        };
      }
      return {
        action: { type: "dismiss_reminder", reminderId: match.id, title: match.title },
        toolOutput: { status: "ok", dismissed: match.title },
        confirmation: null,
      };
    }
    case "save_note": {
      const title = String(args.title || "Note").trim();
      const content = String(args.content || "").trim();
      if (!content) {
        return {
          action: null,
          toolOutput: { status: "error", message: "Note content is required." },
          confirmation: null,
        };
      }
      const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: { type: "save_note", id, title, content },
        toolOutput: { status: "ok", saved: { id, title } },
        confirmation: null,
      };
    }
    case "open_app": {
      const appName = String(args.appName || "");
      const searchQuery = args.searchQuery ? String(args.searchQuery) : undefined;
      const resolved = resolveAppLaunch(appName, searchQuery);
      if (!resolved.found) {
        return {
          action: null,
          toolOutput: { status: "unavailable", message: resolved.note },
          confirmation: null,
        };
      }
      return {
        action: {
          type: "open_app",
          appName: resolved.label,
          url: resolved.url,
          schemeUrl: resolved.schemeUrl,
          searchQuery,
        },
        toolOutput: {
          status: "ready",
          label: resolved.label,
          url: resolved.url,
          message: `Triggered ${resolved.label} launch and displayed an Open button on the call screen. Tell Aziz Sir clearly: opening ${resolved.label}, and if the browser blocks the tab he can tap the Open button on screen.`,
        },
        confirmation: null,
      };
    }
    case "prepare_message": {
      const channelRaw = String(args.channel || "whatsapp").toLowerCase();
      const channel =
        channelRaw === "email" || channelRaw === "sms" ? channelRaw : "whatsapp";
      const recipient = String(args.recipient || "Recipient").trim();
      const messageText = String(args.messageText || "");
      const q = recipient.toLowerCase();
      const matchedContact = (context?.contacts ?? []).find(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.aliases || "").toLowerCase().includes(q)
      );
      const phoneDigits = matchedContact?.phone
        ? matchedContact.phone.replace(/[^\d+]/g, "")
        : "";
      const confId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: null,
        toolOutput: {
          status: "awaiting_owner_confirmation",
          matchedContact: matchedContact?.name || null,
          phoneFound: Boolean(phoneDigits),
          message: `Prepared draft for ${recipient}${phoneDigits ? ` (${phoneDigits})` : ""} via ${channel}. Ask Aziz Sir to confirm before opening. Never claim it has already been sent.`,
        },
        confirmation: {
          id: confId,
          kind: "send_message",
          title: `Send ${channel === "whatsapp" ? "WhatsApp" : channel === "email" ? "Email" : "SMS"} message to ${matchedContact?.name || recipient}`,
          channel,
          recipient: matchedContact?.name || recipient,
          phoneNumber: phoneDigits || undefined,
          messageText,
          status: "pending",
        },
      };
    }
    case "make_phone_call": {
      const recipient = String(args.recipient || "Contact").trim();
      const spokenPhone = args.phoneNumber ? String(args.phoneNumber).trim() : "";
      const q = recipient.toLowerCase();
      const matchedContact = (context?.contacts ?? []).find(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.aliases || "").toLowerCase().includes(q)
      );
      const finalPhone = (spokenPhone || matchedContact?.phone || "").replace(/[^\d+]/g, "");
      if (!finalPhone) {
        return {
          action: null,
          toolOutput: {
            status: "missing_number",
            message: `No phone number saved for "${recipient}". Ask Aziz Sir warmly for the phone number or to save it in Contacts.`,
          },
          confirmation: null,
        };
      }
      const confId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        action: null,
        toolOutput: {
          status: "awaiting_owner_confirmation",
          recipient: matchedContact?.name || recipient,
          phoneNumber: finalPhone,
          message: `Prepared real phone call button for ${matchedContact?.name || recipient} (${finalPhone}). Ask Aziz Sir to tap Call on screen to launch the dialer.`,
        },
        confirmation: {
          id: confId,
          kind: "make_call",
          title: `Call ${matchedContact?.name || recipient}`,
          recipient: matchedContact?.name || recipient,
          phoneNumber: finalPhone,
          status: "pending",
        },
      };
    }
    case "get_battery_status": {
      const level = context?.device?.batteryLevel;
      const charging = context?.device?.batteryCharging;
      return {
        action: { type: "get_battery_status" },
        toolOutput:
          typeof level === "number"
            ? {
                status: "ok",
                batteryPercent: level,
                charging: Boolean(charging),
              }
            : {
                status: "checking",
                message:
                  "Checking live battery sensor on Aziz Sir's device now. Tell him honestly if this browser doesn't expose battery percentage.",
              },
        confirmation: null,
      };
    }
    case "get_location": {
      return {
        action: { type: "get_location" },
        toolOutput: {
          status: "requesting_permission",
          currentKnown: context?.device?.locationLabel || null,
          message:
            "Requesting live GPS location from Aziz Sir's browser. If permission is granted, a Maps card will appear on screen.",
        },
        confirmation: null,
      };
    }
    case "toggle_flashlight": {
      const on = Boolean(args.on);
      return {
        action: { type: "toggle_flashlight", on },
        toolOutput: {
          status: "triggered",
          requestedState: on ? "ON" : "OFF",
          message: `Attempting to turn rear flashlight ${on ? "ON" : "OFF"} via mobile browser camera API. Note that desktop browsers and iOS Safari may not expose torch control; never falsely promise it turned on if the device reports unsupported.`,
        },
        confirmation: null,
      };
    }
    case "share_text": {
      const title = args.title ? String(args.title) : "From Tanisha";
      const text = String(args.text || "");
      return {
        action: { type: "share_text", title, text },
        toolOutput: {
          status: "ok",
          message: "Opened native share sheet or copied text to clipboard.",
        },
        confirmation: null,
      };
    }
    case "update_voice_settings": {
      return {
        action: { type: "update_voice_settings", updates: args },
        toolOutput: { status: "ok", applied: args },
        confirmation: null,
      };
    }
    default:
      return {
        action: null,
        toolOutput: { status: "error", message: `Unknown tool: ${name}` },
        confirmation: null,
      };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.get("/api/voices", async (_req, res) => {
    try {
      const now = Date.now();
      if (cachedVoices && now - cachedVoices.fetchedAt < 30 * 60 * 1000) {
        res.json({ voices: cachedVoices.voices });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.json({ voices: CURATED_FEMALE_VOICES });
        return;
      }
      const { voices = [] } = await liveAi.voices.list({
        type: ["prebuilt"],
        gender: ["female"],
        page_size: 40,
      });
      const curatedIds = new Set(CURATED_FEMALE_VOICES.map((v) => v.id));
      const dynamic: VoiceEntry[] = voices
        .filter((v) => v.id && !curatedIds.has(v.id))
        .slice(0, 14)
        .map((v) => ({
          id: v.id as string,
          display_name: (v.display_name || v.id) as string,
          description: v.description || "Natural female voice",
          gender: v.gender || "female",
          language_code: v.language_code || "bn-BD",
          accent: v.accent || "Expressive",
          pitch: v.pitch || "Medium",
        }));
      const merged = [...CURATED_FEMALE_VOICES, ...dynamic];
      cachedVoices = { fetchedAt: now, voices: merged };
      res.json({ voices: merged });
    } catch {
      res.json({ voices: CURATED_FEMALE_VOICES });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const {
        message,
        history = [],
        contextSnapshot,
        languageMode = "bn",
      } = req.body as {
        message?: string;
        history?: Array<{ role: "user" | "assistant"; text: string }>;
        contextSnapshot?: AssistantContextSnapshot;
        languageMode?: LanguageMode;
      };

      if (!message || typeof message !== "string" || !message.trim()) {
        res.status(400).json({ error: "Please provide a message." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            "GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.",
        });
        return;
      }

      const systemInstruction = buildTanishaSystemInstruction(
        contextSnapshot,
        languageMode,
        false
      );

      // Build stateless turn input preserving prior conversation context
      const inputSteps: Array<Record<string, unknown>> = [];
      for (const h of history.slice(-14)) {
        if (!h?.text?.trim()) continue;
        if (h.role === "user") {
          inputSteps.push({
            type: "user_input",
            content: [{ type: "text", text: h.text }],
          });
        } else {
          inputSteps.push({
            type: "model_output",
            content: [{ type: "text", text: h.text }],
          });
        }
      }
      inputSteps.push({
        type: "user_input",
        content: [{ type: "text", text: message.trim() }],
      });

      const collectedActions: Array<Record<string, unknown>> = [];
      const confirmations: Array<Record<string, unknown>> = [];

      let currentInput: Array<Record<string, unknown>> = inputSteps;
      let finalReply = "";
      let lastInteractionId = "";

      for (let loop = 0; loop < 4; loop++) {
        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: currentInput as never,
          system_instruction: systemInstruction,
          tools: TANISHA_INTERACTION_TOOLS as never,
          generation_config: { thinking_level: "low" },
          store: false,
        });

        lastInteractionId = interaction.id || lastInteractionId;

        const steps = interaction.steps ?? [];
        const functionCalls = steps.filter(
          (step): step is Extract<typeof step, { type: "function_call" }> =>
            step.type === "function_call"
        );

        if (functionCalls.length === 0) {
          finalReply = (interaction.output_text ?? "").trim();
          break;
        }

        const resultSteps = functionCalls.map((call) => {
          const parsedArgs =
            typeof call.arguments === "object" && call.arguments !== null
              ? (call.arguments as Record<string, unknown>)
              : {};
          const outcome = buildFriendlyActionPayload(
            call.name,
            parsedArgs,
            contextSnapshot
          );
          if (outcome.action) collectedActions.push(outcome.action);
          if (outcome.confirmation) confirmations.push(outcome.confirmation);
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(outcome.toolOutput),
          };
        });

        currentInput = [
          ...currentInput,
          ...(steps as unknown as Array<Record<string, unknown>>),
          ...(resultSteps as unknown as Array<Record<string, unknown>>),
        ];

        // If the model already emitted text alongside tool calls on final loop
        if (loop === 3 && interaction.output_text) {
          finalReply = interaction.output_text.trim();
        }
      }

      if (!finalReply) {
        finalReply = "হয়ে গেছে Aziz Sir! আর কিছু করতে হবে?";
      }

      res.json({
        reply: finalReply,
        interactionId: lastInteractionId,
        actions: collectedActions,
        confirmations,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const {
        text,
        voiceName = "Aoede",
        languageMode = "bn",
      } = req.body as {
        text?: string;
        voiceName?: string;
        languageMode?: LanguageMode;
      };

      if (!text || typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            "GEMINI_API_KEY is not configured. Please check Settings > Secrets.",
        });
        return;
      }

      // Clean emojis and markdown formatting before sending to TTS
      const cleanText = text
        .replace(/[*_`#>~]+/g, "")
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
        .replace(/\s+/g, " ")
        .trim();

      if (!cleanText) {
        res.status(400).json({ error: "No speakable text provided." });
        return;
      }

      const stylePrompt =
        languageMode === "en"
          ? "A real, warm, deeply natural young Bangladeshi woman speaking on a personal phone call to someone she respects and cares about. Soft, sweet, expressive human voice with genuine warmth, gentle natural breathing, slight smile in her tone, unhurried organic rhythm. Zero robotic or announcer cadence."
          : "A real, warm, deeply natural young Bangladeshi woman speaking everyday Dhaka Bengali on a personal phone call to Aziz Sir. Cute, sweet, soft, gentle, emotionally expressive human voice with natural Bangladeshi accent, subtle breathing pauses, a gentle smile in her voice, and authentic conversational intonation. Never robotic, never flat, never like a newsreader.";

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-tts",
        input: [
          {
            type: "text",
            text: cleanText,
            annotations: [
              {
                type: "speech_metadata",
                style: stylePrompt,
              },
            ],
          },
        ] as never,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: languageMode === "en" ? "en-US" : "bn-BD",
              voice: voiceName || "Aoede",
            },
          ],
        } as never,
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "No audio returned by voice synthesis." });
        return;
      }

      res.json({
        audio: audio.data,
        mimeType: audio.mime_type || "audio/wav",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType = "audio/webm" } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "Audio payload is required." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            "GEMINI_API_KEY is not configured. Please check Settings > Secrets.",
        });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: "text",
            text: "Transcribe exactly what the speaker said. The speaker may speak Bangladeshi Bengali (Bangla), Banglish, or English. Output only the spoken transcription text with no commentary.",
          },
        ] as never,
        store: false,
      });

      res.json({ text: (interaction.output_text ?? "").trim() });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for Gemini Live real-time voice
  const wss = new WebSocketServer({ server, path: "/api/live" });

  wss.on("connection", (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    let currentContext: AssistantContextSnapshot | undefined;
    let currentLanguage: LanguageMode = "bn";

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanup = () => {
      if (isClosing) return;
      isClosing = true;
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
      session = null;
    };

    clientWs.on("message", async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || "");

      if (type === "setup") {
        if (!process.env.GEMINI_API_KEY) {
          sendSafe({
            type: "error",
            message:
              "GEMINI_API_KEY is not configured. Please check Settings > Secrets.",
          });
          return;
        }
        try {
          cleanup();
          isClosing = false;
          const voiceName = String(msg.voiceName || "Aoede");
          currentLanguage = (msg.languageMode as LanguageMode) || "bn";
          currentContext = msg.contextSnapshot as
            | AssistantContextSnapshot
            | undefined;

          session = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: buildTanishaSystemInstruction(
                currentContext,
                currentLanguage,
                true
              ),
              tools: [
                { functionDeclarations: TANISHA_LIVE_FUNCTION_DECLARATIONS },
              ],
            },
            callbacks: {
              onmessage: (liveMsg: LiveServerMessage) => {
                const content = liveMsg.serverContent;
                if (content?.interrupted) {
                  sendSafe({ type: "interrupted" });
                }
                if (content?.inputTranscription?.text) {
                  sendSafe({
                    type: "input_transcript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  sendSafe({
                    type: "output_transcript",
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }
                if (liveMsg.toolCall?.functionCalls?.length) {
                  const processedCalls = liveMsg.toolCall.functionCalls.map(
                    (call) => {
                      const args = (call.args ?? {}) as Record<string, unknown>;
                      const outcome = buildFriendlyActionPayload(
                        call.name || "",
                        args,
                        currentContext
                      );
                      return {
                        id: call.id,
                        name: call.name,
                        action: outcome.action,
                        confirmation: outcome.confirmation,
                        toolOutput: outcome.toolOutput,
                      };
                    }
                  );

                  sendSafe({
                    type: "tool_actions",
                    actions: processedCalls
                      .map((p) => p.action)
                      .filter(Boolean),
                    confirmations: processedCalls
                      .map((p) => p.confirmation)
                      .filter(Boolean),
                  });

                  try {
                    session?.sendToolResponse({
                      functionResponses: processedCalls.map((p) => ({
                        id: p.id,
                        name: p.name,
                        response: p.toolOutput,
                      })),
                    });
                  } catch {
                    // ignore if closed
                  }
                }
                if (content?.turnComplete) {
                  sendSafe({ type: "turn_complete" });
                }
              },
              onerror: (e: unknown) => {
                const formatted = formatApiError(e);
                sendSafe({ type: "error", message: formatted.message });
              },
              onclose: () => {
                sendSafe({ type: "closed" });
              },
            },
          });

          sendSafe({ type: "ready" });

          // Optional immediate spoken greeting when Voice Mode begins
          if (msg.autoGreet !== false) {
            session.sendRealtimeInput({
              text: `Voice mode just started. Greet Aziz Sir warmly and naturally by saying exactly: "${TANISHA_GREETING_VOICE}"`,
            });
          }
        } catch (err) {
          const formatted = formatApiError(err);
          sendSafe({ type: "error", message: formatted.message });
        }
        return;
      }

      if (!session) return;

      if (type === "audio" && typeof msg.data === "string") {
        try {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } catch {
          // ignore transient send error
        }
      } else if (type === "text" && typeof msg.text === "string") {
        try {
          session.sendRealtimeInput({ text: msg.text });
        } catch {
          // ignore
        }
      } else if (type === "context_update") {
        currentContext = msg.contextSnapshot as
          | AssistantContextSnapshot
          | undefined;
        currentLanguage =
          (msg.languageMode as LanguageMode) || currentLanguage;
        try {
          session.sendContextUpdate({
            systemInstruction: buildTanishaSystemInstruction(
              currentContext,
              currentLanguage,
              true
            ),
          });
        } catch {
          // ignore if SDK version doesn't support mid-session update
        }
      } else if (type === "close") {
        cleanup();
      }
    });

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);
  });

  // Mount Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, "0.0.0.0", () => {
    console.log(`[Tanisha] Server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error("[Tanisha] Failed to start server:", err);
  process.exit(1);
});
