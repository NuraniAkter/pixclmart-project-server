import express from "express";
import cors from "cors";
import router from "./routes";
import globalErrorHandler from "./middlewares/globalErrorHandler";
import env from "./config/env";
import AppError from "./errors/AppError";

const app = express();

const allowedOrigins = Array.from(
  new Set([
    ...env.CLIENT_URL.split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""))
      .filter(Boolean),
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ])
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server requests with no Origin header.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "PixelMart Express TypeScript API is running",
  });
});

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({ success: true, message: "OK" });
});

// Register all application routes
app.use("/api/v1", router);

app.use((_req, _res, next) => {
  next(new AppError(404, "Route not found"));
});

// Global error handler
app.use(globalErrorHandler);

export default app;
