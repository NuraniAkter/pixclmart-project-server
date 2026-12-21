import app from "../src/app";
import { connectDb } from "../src/config/db";

interface ServerResponseLike {
  status: (code: number) => { json: (body: unknown) => void };
}

let dbReady: Promise<unknown> | null = null;

/**
 * Vercel serverless entry point.
 * Every request goes through Express after ensuring MongoDB is connected.
 * The connection promise is cached across warm invocations.
 */
export default async function handler(req: unknown, res: unknown) {
  try {
    if (!dbReady) {
      dbReady = connectDb().catch((error) => {
        dbReady = null;
        throw error;
      });
    }
    await dbReady;
  } catch (error) {
    console.error("Database connection failed", error);
    const response = res as ServerResponseLike;
    response.status(500).json({
      success: false,
      message: "Database connection failed",
    });
    return;
  }

  return (app as unknown as (req: unknown, res: unknown) => void)(req, res);
}
