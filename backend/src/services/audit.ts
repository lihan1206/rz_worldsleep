import { AuditAction, Role } from "@prisma/client";
import { Request } from "express";
import { prisma } from "../config/prisma.js";

export class AuditService {
  async log(
    req: Request,
    action: AuditAction,
    resourceType: string,
    resourceId?: number,
    details?: string
  ): Promise<void> {
    const actorId = req.auth?.userId;
    const actorRole = req.auth?.role as Role | undefined;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.get("User-Agent");

    try {
      await prisma.auditLog.create({
        data: {
          action,
          actorId,
          actorRole,
          resourceType,
          resourceId,
          details,
          ipAddress,
          userAgent
        }
      });
    } catch (error) {
      console.error("Failed to create audit log:", error);
    }
  }

  async getLogs(
    actorId?: number,
    action?: AuditAction,
    startDate?: Date,
    endDate?: Date,
    limit: number = 100,
    offset: number = 0
  ) {
    const where: any = {};

    if (actorId) where.actorId = actorId;
    if (action) where.action = action;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    return prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: {
        actor: {
          select: {
            name: true,
            role: true
          }
        }
      }
    });
  }

  async getLogsByResource(resourceType: string, resourceId: number) {
    return prisma.auditLog.findMany({
      where: {
        resourceType,
        resourceId
      },
      orderBy: { createdAt: "desc" }
    });
  }
}

export const auditService = new AuditService();
