import { HttpError } from "../utils/HttpError.js";

// A tiny dependency-free, in-memory rate limiter (fixed window).
// Good for a single server process. If you run several instances, swap this for a shared store (e.g. Redis).
export const rateLimit = ({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = "Too many requests, please try again later",
  keyGenerator = (req) => req.ip,
} = {}) => {
  const hits = new Map(); // key -> { count, resetAt }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs);
  sweep.unref(); // never keep the process alive just for cleanup

  return (req, res, next) => {
    const now = Date.now();
    const key = keyGenerator(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - entry.count)));
    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new HttpError(429, message));
    }
    next();
  };
};
