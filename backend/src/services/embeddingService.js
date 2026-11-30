const GEMINI_EMBED_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent";
const LOCAL_DIM = 128;

// Deterministic FNV-1a 32-bit hash for offline bag-of-words / n-gram vector projection
const hashToken = (str) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

const addFeature = (vec, feature, weight) => {
  const h = hashToken(feature);
  const idx = h % LOCAL_DIM;
  const sign = (h & 1) === 0 ? 1 : -1;
  vec[idx] += sign * weight;
};

/**
 * Deterministic lightweight offline vectorizer (word tokens + character 3-grams).
 * Produces an L2-normalized 128-dimensional unit vector when no Gemini API key is configured.
 */
export const localEmbedText = (text) => {
  const normalized = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim();

  if (!normalized) return [];

  const vec = new Array(LOCAL_DIM).fill(0);
  const tokens = normalized.split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    addFeature(vec, `w:${token}`, 2.0);
    if (token.length >= 3) {
      for (let i = 0; i <= token.length - 3; i += 1) {
        addFeature(vec, `g:${token.slice(i, i + 3)}`, 0.9);
      }
    }
  }

  let sumSq = 0;
  for (let i = 0; i < LOCAL_DIM; i += 1) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (!norm) return [];

  return vec.map((v) => Number((v / norm).toFixed(6)));
};

/**
 * Generates an embedding vector using Gemini text-embedding-004 when GEMINI_API_KEY is set,
 * falling back cleanly to the offline local vectorizer if unavailable or unconfigured.
 */
export const embedText = async (text) => {
  const clean = String(text || "").trim();
  if (!clean) return [];

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return localEmbedText(clean);
  }

  try {
    const res = await fetch(`${GEMINI_EMBED_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "models/text-embedding-004",
        content: { parts: [{ text: clean }] },
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.embedding?.values) && data.embedding.values.length > 0) {
        return data.embedding.values;
      }
    }
  } catch {
    // Fall back safely to offline deterministic embedding
  }

  return localEmbedText(clean);
};

/**
 * Computes cosine similarity between two equal-length vectors, clamped to [0, 1].
 */
export const cosineSimilarity = (vecA, vecB) => {
  if (
    !Array.isArray(vecA) ||
    !Array.isArray(vecB) ||
    vecA.length === 0 ||
    vecA.length !== vecB.length
  ) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = Number(vecA[i]) || 0;
    const b = Number(vecB[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;

  return Math.max(0, Math.min(1, dot / denom));
};
