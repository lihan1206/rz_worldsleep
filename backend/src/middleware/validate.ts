import type { NextFunction, Request, Response } from "express";
import type { ZodError, ZodTypeAny } from "zod";
import { HttpError } from "../types/http-error.js";

export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      const zodError = error as ZodError;
      const message = zodError.issues?.[0]?.message ?? "请求参数不合法";
      throw new HttpError(400, message);
    }
  };
}

export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.query = schema.parse(req.query);
      next();
    } catch (error) {
      const zodError = error as ZodError;
      const message = zodError.issues?.[0]?.message ?? "查询参数不合法";
      throw new HttpError(400, message);
    }
  };
}

export function validateParams(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.params = schema.parse(req.params);
      next();
    } catch (error) {
      const zodError = error as ZodError;
      const message = zodError.issues?.[0]?.message ?? "路径参数不合法";
      throw new HttpError(400, message);
    }
  };
}
