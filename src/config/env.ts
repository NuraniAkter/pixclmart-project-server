import dotenv from "dotenv";

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: "development" | "production" | "test";
  MONGO_URI: string;
  BETTER_AUTH_URL: string;
  CLIENT_URL: string;
  STRIPE_SECRET_KEY: string;
  AI_API_KEY?: string;
  AI_BASE_URL: string;
  AI_MODEL: string;
  UPLOAD_DIR: string;
}

const env: EnvConfig = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV:
    (process.env.NODE_ENV as EnvConfig["NODE_ENV"]) || "development",
  MONGO_URI: process.env.MONGO_URI || "",
  BETTER_AUTH_URL: (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  ),
  CLIENT_URL: (process.env.CLIENT_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  ),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  AI_API_KEY: process.env.AI_API_KEY,
  AI_BASE_URL: (
    process.env.AI_BASE_URL || "https://api.openai.com/v1"
  ).replace(/\/$/, ""),
  AI_MODEL: process.env.AI_MODEL || "gpt-4o-mini",
  UPLOAD_DIR: process.env.UPLOAD_DIR || "storage",
};

export default env;
