import type { ErrorRequestHandler } from "express";
import multer from "multer";

import AppError from "../errors/AppError";

const globalErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
  let statusCode = 500;
  let message = "Internal Server Error";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "File is too large. Maximum allowed size is 100MB"
        : err.message;
  } else if (err && err.name === "BSONError") {
    statusCode = 400;
    message = "Invalid identifier format";
  }

  if (res.headersSent) {
    return next(err);
  }

  if (statusCode === 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};

export default globalErrorHandler;
