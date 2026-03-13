import { Router } from "express";
import { prisma } from "../config/prisma.js";
import { HttpError } from "../types/http-error.js";
import { ResearchService } from "../services/research.js";

const router = Router();

interface APIKeyInfo {
  id: number;
  projectId: number;
  permissions: string[];
  rateLimit: number;
  expiresAt: Date | null;
}

async function validateAPIKey(apiKey: string): Promise<APIKeyInfo | null> {
  const keyRecord = await prisma.aPIKey.findUnique({
    where: { key: apiKey, isActive: true },
    include: { project: true }
  });

  if (!keyRecord) return null;
  if (keyRecord.expiresAt && keyRecord.expiresAt < new Date()) return null;

  await prisma.aPIKey.update({
    where: { id: keyRecord.id },
    data: { lastUsedAt: new Date() }
  });

  return {
    id: keyRecord.id,
    projectId: keyRecord.projectId,
    permissions: keyRecord.permissions.split(","),
    rateLimit: keyRecord.rateLimit,
    expiresAt: keyRecord.expiresAt
  };
}

async function checkRateLimit(apiKeyId: number, limit: number): Promise<boolean> {
  const windowStart = new Date(Date.now() - 60000);
  const count = await prisma.aPIAccessLog.count({
    where: {
      apiKeyId,
      accessedAt: { gte: windowStart }
    }
  });
  return count < limit;
}

async function logAPIAccess(apiKeyId: number, endpoint: string, statusCode: number, ipAddress: string | undefined) {
  await prisma.aPIAccessLog.create({
    data: {
      apiKeyId,
      endpoint,
      statusCode,
      ipAddress
    }
  });
}

router.use(async (req, res, next) => {
  try {
    const apiKey = req.headers["x-api-key"] as string;
    if (!apiKey) {
      throw new HttpError(401, "缺少 API Key");
    }

    const keyInfo = await validateAPIKey(apiKey);
    if (!keyInfo) {
      throw new HttpError(401, "无效或已过期的 API Key");
    }

    const canProceed = await checkRateLimit(keyInfo.id, keyInfo.rateLimit);
    if (!canProceed) {
      throw new HttpError(429, "请求频率超限，请稍后重试");
    }

    req.apiKey = keyInfo;
    next();
  } catch (error) {
    next(error);
  }
});

router.get("/v1/sleep-records", async (req, res, next) => {
  try {
    const keyInfo = req.apiKey!;
    const { startDate, endDate, limit = 1000, offset = 0 } = req.query as Record<string, string>;

    if (!keyInfo.permissions.includes("sleep_records:read")) {
      throw new HttpError(403, "无权访问睡眠记录数据");
    }

    const where: Record<string, unknown> = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) (where.createdAt as Record<string, Date>).gte = new Date(startDate);
      if (endDate) (where.createdAt as Record<string, Date>).lte = new Date(endDate);
    }

    const records = await prisma.sleepRecord.findMany({
      where,
      include: { user: true },
      take: Math.min(Number(limit), 5000),
      skip: Number(offset),
      orderBy: { createdAt: "asc" }
    });

    const anonymized = await ResearchService.anonymizeSleepRecords(records);

    await logAPIAccess(keyInfo.id, "/v1/sleep-records", 200, req.ip);
    await ResearchService.logAudit(
      keyInfo.id,
      "API_ACCESS",
      "SleepRecord",
      null,
      `API访问睡眠记录: ${records.length} 条`,
      req.ip,
      req.headers["user-agent"] as string,
      keyInfo.projectId
    );

    res.json({
      data: anonymized,
      meta: {
        count: anonymized.length,
        offset: Number(offset),
        limit: Number(limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/v1/assessments", async (req, res, next) => {
  try {
    const keyInfo = req.apiKey!;
    const { startDate, endDate, limit = 1000, offset = 0 } = req.query as Record<string, string>;

    if (!keyInfo.permissions.includes("assessments:read")) {
      throw new HttpError(403, "无权访问评估数据");
    }

    const where: Record<string, unknown> = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) (where.createdAt as Record<string, Date>).gte = new Date(startDate);
      if (endDate) (where.createdAt as Record<string, Date>).lte = new Date(endDate);
    }

    const assessments = await prisma.sleepAssessment.findMany({
      where,
      include: { user: true },
      take: Math.min(Number(limit), 5000),
      skip: Number(offset),
      orderBy: { createdAt: "asc" }
    });

    const anonymized = await ResearchService.anonymizeAssessments(assessments);

    await logAPIAccess(keyInfo.id, "/v1/assessments", 200, req.ip);
    await ResearchService.logAudit(
      keyInfo.id,
      "API_ACCESS",
      "SleepAssessment",
      null,
      `API访问评估数据: ${assessments.length} 条`,
      req.ip,
      req.headers["user-agent"] as string,
      keyInfo.projectId
    );

    res.json({
      data: anonymized,
      meta: {
        count: anonymized.length,
        offset: Number(offset),
        limit: Number(limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/v1/statistics", async (req, res, next) => {
  try {
    const keyInfo = req.apiKey!;

    if (!keyInfo.permissions.includes("statistics:read")) {
      throw new HttpError(403, "无权访问统计数据");
    }

    const [totalRecords, totalAssessments, avgDuration, avgQuality] = await Promise.all([
      prisma.sleepRecord.count(),
      prisma.sleepAssessment.count(),
      prisma.sleepRecord.aggregate({ _avg: { durationHours: true } }),
      prisma.sleepRecord.aggregate({ _avg: { qualityScore: true } })
    ]);

    const riskDistribution = await prisma.sleepAssessment.groupBy({
      by: ["riskLevel"],
      _count: true
    });

    await logAPIAccess(keyInfo.id, "/v1/statistics", 200, req.ip);

    res.json({
      totalRecords,
      totalAssessments,
      averageDurationHours: avgDuration._avg.durationHours,
      averageQualityScore: avgQuality._avg.qualityScore,
      riskDistribution: riskDistribution.reduce((acc, item) => {
        acc[item.riskLevel] = item._count;
        return acc;
      }, {} as Record<string, number>)
    });
  } catch (error) {
    next(error);
  }
});

router.get("/v1/health", async (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

export default router;

declare global {
  namespace Express {
    interface Request {
      apiKey?: APIKeyInfo;
    }
  }
}
