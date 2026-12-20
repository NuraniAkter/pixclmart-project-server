import app from "./app";
import env from "./config/env";
import { connectDb } from "./config/db";

async function start() {
  await connectDb();
  const server = app.listen(env.PORT, () => {
    console.log(`PixelMart API running on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received. Shutting down server...`);
    server.close(() => {
      console.log("HTTP server closed");
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
