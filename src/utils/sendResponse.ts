import type { Response } from "express";

interface SendResponseOptions<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
}

const sendResponse = <T>(res: Response, options: SendResponseOptions<T>) => {
  const { statusCode, success, message, data, meta } = options;
  const payload: Record<string, unknown> = {
    success,
    message,
  };
  if (data !== undefined) payload.data = data;
  if (meta !== undefined) payload.meta = meta;
  res.status(statusCode).json(payload);
};

export default sendResponse;
