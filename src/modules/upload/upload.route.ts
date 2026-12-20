import { Router } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import env from "../../config/env";
import { ALLOWED_UPLOAD_EXTENSIONS } from "../../constants/categories";
import AppError from "../../errors/AppError";
import { verifySeller } from "../../middlewares/auth";
import sendResponse from "../../utils/sendResponse";

const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR, "products");
fs.mkdirSync(uploadRoot, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
      return cb(
        new AppError(
          400,
          `Unsupported file type. Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}`
        )
      );
    }
    cb(null, true);
  },
});

export const UploadRoutes = Router();
UploadRoutes.post(
  "/product-file",
  ...verifySeller,
  upload.single("file"),
  (req, res, next) => {
    try {
      if (!req.file) throw new AppError(400, "No file uploaded");
      sendResponse(res, {
        statusCode: 201,
        success: true,
        message: "File uploaded successfully",
        data: {
          fileKey: req.file.filename,
          originalFileName: req.file.originalname,
          size: req.file.size,
          mimeType: req.file.mimetype,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
