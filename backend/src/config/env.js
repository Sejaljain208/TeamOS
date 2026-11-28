// Central place for environment settings. Imported AFTER dotenv has loaded (see server.js).
const required = ["MONGO_URI", "JWT_SECRET"];

export const assertEnv = () => {
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Missing required environment variable(s): ${missing.join(", ")}. See .env.example`);
    process.exit(1);
  }
  if (process.env.JWT_SECRET.length < 32) {
    console.warn("WARNING: JWT_SECRET is shorter than 32 characters. Use a long random value in production.");
  }
};

// Browser origins allowed to call the API / open a socket. Comma-separated list.
export const getAllowedOrigins = () =>
  (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
