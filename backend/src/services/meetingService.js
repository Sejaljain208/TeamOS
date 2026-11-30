import { GoogleGenAI, Type } from "@google/genai";
import { HttpError } from "../utils/HttpError.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const toIsoDate = (dt) => dt.toISOString().slice(0, 10);

const parseRelativeDueDate = (sentence) => {
  const lower = sentence.toLowerCase();
  const now = new Date();

  const isoMatch = sentence.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  if (/\btoday\b/.test(lower)) return toIsoDate(now);
  if (/\btomorrow\b/.test(lower)) return toIsoDate(new Date(now.getTime() + DAY_MS));
  if (/\bnext week\b/.test(lower)) return toIsoDate(new Date(now.getTime() + 7 * DAY_MS));

  const inDays = lower.match(/\bin\s+(\d+)\s+days?\b/);
  if (inDays) return toIsoDate(new Date(now.getTime() + Number(inDays[1]) * DAY_MS));

  for (let idx = 0; idx < WEEKDAYS.length; idx += 1) {
    const dayRegex = new RegExp(`\\b(by|on|next)?\\s*${WEEKDAYS[idx]}\\b`, "i");
    if (dayRegex.test(lower)) {
      const current = now.getDay();
      let diff = (idx - current + 7) % 7;
      if (diff === 0) diff = 7;
      return toIsoDate(new Date(now.getTime() + diff * DAY_MS));
    }
  }

  return "";
};

const ACTION_VERB_REGEX =
  /\b(will\s+\w+|needs?\s+to\s+\w+|has\s+to\s+\w+|to\s+(?:build|fix|create|implement|test|deploy|review|update|design|write|check|verify|prepare|finish|setup|set up)|should\s+\w+|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|next week))\b/i;

const cleanTaskTitle = (sentence, matchedMemberName) => {
  let title = sentence.trim().replace(/^[-*•\d.)\s]+/, "");
  if (matchedMemberName) {
    const first = matchedMemberName.split(/\s+/)[0];
    const leadPattern = new RegExp(`^(@?${matchedMemberName}|@?${first})\\s*[:,-]?\\s*`, "i");
    title = title.replace(leadPattern, "");
  }
  title = title
    .replace(/^(will|needs to|has to|should|must|to|please)\s+/i, "")
    .replace(/\bby\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|next week)\b.*$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();

  if (!title) title = sentence.trim().slice(0, 72);
  if (title.length > 80) title = `${title.slice(0, 77).trim()}...`;
  return title.charAt(0).toUpperCase() + title.slice(1);
};

const extractOfflineActions = (transcriptText, members = []) => {
  const cleanTranscript = String(transcriptText || "").trim();
  const sentences = cleanTranscript
    .split(/[\r\n]+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const actions = [];

  for (const sentence of sentences) {
    if (!ACTION_VERB_REGEX.test(sentence)) continue;

    const lower = sentence.toLowerCase();
    const matchedMember = members.find((m) => {
      const full = String(m.name || "").trim().toLowerCase();
      const first = full.split(/\s+/)[0];
      return (full && lower.includes(full)) || (first && first.length >= 2 && new RegExp(`\\b${first}\\b`, "i").test(lower));
    });

    const title = cleanTaskTitle(sentence, matchedMember?.name || "");
    const dueDate = parseRelativeDueDate(sentence);

    actions.push({
      title,
      description: sentence,
      assigneeName: matchedMember?.name || "",
      dueDate,
      acceptanceCriteria: [
        "Implementation verified against meeting action item",
        "Tests and peer review completed",
      ],
    });
  }

  return {
    transcript: cleanTranscript,
    actions: actions.slice(0, 12),
  };
};

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: { type: Type.STRING },
    actions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          assigneeName: { type: Type.STRING },
          dueDate: { type: Type.STRING },
          acceptanceCriteria: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["title"],
      },
    },
  },
  required: ["transcript", "actions"],
};

/**
 * Extracts structured task proposals from meeting audio or transcript text.
 * Uses Gemini 2.5 Flash when GEMINI_API_KEY is configured, or falls back to
 * deterministic rule-based extraction when transcript text is supplied offline.
 */
export const extractMeetingActions = async ({
  audioBuffer,
  mimeType,
  transcriptText,
  members = [],
}) => {
  const hasAudio = Boolean(audioBuffer && audioBuffer.length > 0);
  const cleanTranscript = String(transcriptText || "").trim();

  if (!hasAudio && !cleanTranscript) {
    throw new HttpError(400, "Provide either a meeting audio file or transcript text");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    if (!cleanTranscript) {
      throw new HttpError(
        400,
        "Audio transcription requires GEMINI_API_KEY in backend/.env. Paste a transcript for offline extraction."
      );
    }
    return extractOfflineActions(cleanTranscript, members);
  }

  const memberList = members.map((m) => m.name).filter(Boolean).join(", ") || "None listed";
  const todayIso = toIsoDate(new Date());
  const prompt = [
    "You are an engineering project assistant extracting concrete action items from a team meeting.",
    `Today's date is ${todayIso}. Resolve relative dates (e.g. 'by Friday', 'tomorrow') to YYYY-MM-DD.`,
    `Workspace team members: ${memberList}. Match assigneeName to the closest workspace member if mentioned, otherwise leave empty string.`,
    "Return JSON strictly matching the schema with: transcript (verbatim transcript) and actions (title, description, assigneeName, dueDate as YYYY-MM-DD or empty string, acceptanceCriteria array of 1-3 short checks).",
    cleanTranscript ? `\nMeeting transcript:\n${cleanTranscript}` : "\nTranscribe the attached meeting audio accurately and extract every concrete task/action item.",
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const contents = hasAudio
      ? [
          { text: prompt },
          {
            inlineData: {
              data: audioBuffer.toString("base64"),
              mimeType: mimeType || "audio/webm",
            },
          },
        ]
      : prompt;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    return {
      transcript: parsed.transcript || cleanTranscript || "",
      actions,
    };
  } catch (err) {
    if (cleanTranscript) {
      return extractOfflineActions(cleanTranscript, members);
    }
    throw new HttpError(502, `Gemini transcription failed: ${err?.message || "Unknown error"}`);
  }
};
