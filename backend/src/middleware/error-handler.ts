import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import jwt from "jsonwebtoken";
import { HttpError } from "../types/http-error.js";
import { logger } from "../logger.js";

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new HttpError(404, "接口不存在"));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof jwt.TokenExpiredError || error instanceof jwt.JsonWebTokenError) {
    res.status(401).json({ message: "登录已过期，请重新登录" });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({ message: error.issues?.[0]?.message ?? "请求参数不合法" });
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
    return;
  }

  logger.error(
    {
      err: error,
      path: req.path,
      method: req.method
    },
    "未处理异常"
  );

  res.status(500).json({ message: "服务器繁忙，请稍后重试" });
}
