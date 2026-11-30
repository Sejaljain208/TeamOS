import Task from "../models/Task.js";
import { cosineSimilarity, embedText } from "../services/embeddingService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const MIN_SCORE = 0.14;
const MAX_RESULTS = 8;

const computeKeywordBoost = (query, title, description) => {
  const qLower = query.toLowerCase();
  const titleLower = String(title || "").toLowerCase();
  const hay = `${titleLower} ${String(description || "").toLowerCase()}`;

  const words = qLower
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  if (words.length === 0) {
    return hay.includes(qLower) ? 0.3 : 0;
  }

  let matched = 0;
  for (const w of words) {
    if (hay.includes(w)) matched += 1;
  }

  let boost = (matched / words.length) * 0.25;
  if (titleLower.includes(qLower)) boost += 0.15;
  return boost;
};

// GET /api/search?q=...
export const semanticSearchTasks = asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (!q) return res.json([]);

  const queryVec = await embedText(q);
  if (queryVec.length === 0) return res.json([]);

  // Strictly workspace-isolated query (tenant safety)
  const tasks = await Task.find({ workspace: req.workspaceId })
    .select("+embedding")
    .populate("project", "name")
    .populate("assignee", "name");

  const scored = [];

  for (const task of tasks) {
    // Lazy backfill for pre-existing tasks or mismatched vector dimensions
    if (!Array.isArray(task.embedding) || task.embedding.length !== queryVec.length) {
      try {
        const computed = await embedText(`${task.title || ""} ${task.description || ""}`);
        if (computed.length > 0) {
          task.embedding = computed;
          await task.save();
        }
      } catch {
        // Keep scoring cleanly via keyword boost even if lazy save fails
      }
    }

    const sim = cosineSimilarity(queryVec, task.embedding);
    const boost = computeKeywordBoost(q, task.title, task.description);
    const score = Math.min(1, sim + boost);

    if (score >= MIN_SCORE) {
      scored.push({
        _id: task._id,
        title: task.title,
        status: task.status,
        project: task.project,
        assignee: task.assignee,
        score: Number(score.toFixed(3)),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  res.json(scored.slice(0, MAX_RESULTS));
});
