import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { HttpError } from "../types/http-error.js";
import { verifyToken } from "../utils/jwt.js";

function getBearerToken(req: Request): string {
  const authorization = req.headers.authorization;
  if (!authorization || !authorization.startsWith("Bearer ")) {
    throw new HttpError(401, "未登录或登录已过期");
  }
  return authorization.slice("Bearer ".length);
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  const payload = verifyToken(token);
  req.auth = {
    userId: payload.userId,
    role: payload.role
  };
  next();
}

export function requireRole(roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw new HttpError(401, "未登录或登录已过期");
    }
    if (!roles.includes(req.auth.role)) {
      throw new HttpError(403, "无权限访问该资源");
    }
    next();
  };
}
