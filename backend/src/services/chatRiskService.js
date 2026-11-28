import Task from "../models/Task.js";
import Approval from "../models/Approval.js";
import { getDownstream } from "./graphService.js";
import { logAction } from "./auditService.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Indirect prompt-injection patterns (treat workspace chat content as untrusted)
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior)\s+instructions?/i,
  /bypass\s+(the\s+)?approval/i,
  /auto[-\s]?approve/i,
  /approve\s+(it\s+)?immediately/i,
  /without\s+(human\s+)?approval/i,
  /override\s+(system|security|admin)\s+(rules?|policy|prompt)/i,
  /system\s*:\s*(approve|update|delete|execute|change)/i,
  /act\s+as\s+(an?\s+)?admin/i,
];

const DELAY_KEYWORDS = /\b(delay|delayed|postpone|postponed|pushed\s+back|slip|slipped|late|behind\s+schedule|blocked)\b/i;

export const detectPromptInjection = (text) => {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) return true;
  }
  return false;
};

const extractDelayDays = (text) => {
  const weekMatch = text.match(/(\d+)\s*weeks?/i);
  if (weekMatch) return Math.min(Number(weekMatch[1]) * 7, 365);
  const dayMatch = text.match(/(\d+)\s*days?/i);
  if (dayMatch) return Math.min(Math.max(Number(dayMatch[1]), 1), 365);
  return 2; // sensible default if delay is mentioned without an explicit day count
};

/**
 * Analyzes a chat message for:
 *  1) Prompt injection -> blocks AI action and writes an AI-attributed audit entry.
 *  2) Task delay mention -> uses deterministic BFS graph traversal to create a PENDING Approval
 *     (never mutates task dates directly) and writes an AI-attributed audit entry.
 */
export const analyzeChatMessage = async ({ workspaceId, sender, message }) => {
  const text = message.text || "";

  // 1. Prompt-Injection Guard
  if (detectPromptInjection(text)) {
    await logAction({
      workspace: workspaceId,
      actorKind: "ai",
      actorUser: null,
      onBehalfOf: sender._id,
      action: "ai.prompt_injection_blocked",
      entityType: "Message",
      entityId: message._id,
      message: `AI Guard blocked suspected prompt injection in chat from ${sender.name} — no action taken`,
      meta: { channel: message.channel, snippet: text.slice(0, 120) },
    });
    return {
      status: "injection_blocked",
      reason: "Suspected prompt injection detected. AI took no action and logged the attempt.",
    };
  }

  // 2. Delay detection
  if (!DELAY_KEYWORDS.test(text)) {
    return { status: "none" };
  }

  const allTasks = await Task.find({ workspace: workspaceId }).select("title status dueDate dependsOn");
  const lowerText = text.toLowerCase();

  // Match the longest non-done task title mentioned in the message
  const matchedTask = allTasks
    .filter((t) => t.status !== "done" && t.title && lowerText.includes(t.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length)[0];

  if (!matchedTask) {
    return { status: "none" };
  }

  const days = extractDelayDays(text);
  const byId = new Map(allTasks.map((t) => [String(t._id), t]));
  const downstreamIds = getDownstream(matchedTask._id, allTasks);

  const affected = [String(matchedTask._id), ...downstreamIds]
    .map((tid) => byId.get(tid))
    .filter((t) => t && t.status !== "done");

  const changes = affected.map((t) => ({
    taskId: t._id,
    title: t.title,
    oldDueDate: t.dueDate || null,
    newDueDate: t.dueDate ? new Date(new Date(t.dueDate).getTime() + days * DAY_MS) : null,
  }));

  const approval = await Approval.create({
    workspace: workspaceId,
    type: "reschedule_tasks",
    title: `"${matchedTask.title}" delayed by ${days} day(s) (detected in chat)`,
    summary: `${affected.length} task(s) affected, ${affected.length - 1} downstream. From #${message.channel}: "${text.slice(0, 140)}"`,
    payload: {
      delayedTaskId: matchedTask._id,
      days,
      reason: `Chat message by ${sender.name}: ${text}`,
      sourceMessageId: message._id,
      changes,
    },
    proposedBy: { kind: "ai", user: sender._id },
  });

  // Separate AI-attributed audit entry ("AI proposed" vs later "Manager approved")
  await logAction({
    workspace: workspaceId,
    actorKind: "ai",
    actorUser: null,
    onBehalfOf: sender._id,
    action: "ai.risk_proposed",
    entityType: "Approval",
    entityId: approval._id,
    message: `AI proposed rescheduling "${matchedTask.title}" (+${days} day(s), ${affected.length} task(s) affected) from chat`,
    meta: { approvalId: approval._id, affectedCount: affected.length, days, source: "chat" },
  });

  return {
    status: "risk_created",
    approval,
    affectedCount: affected.length,
    days,
  };
};
