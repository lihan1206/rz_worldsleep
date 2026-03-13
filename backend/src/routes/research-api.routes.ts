import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma } from "../config/prisma.js";
import { AnonymizationService, AnonymizationLevel } from "../services/anonymization.js";
import { AuditService } from "../services/audit.js";
import { DataAccessLevel, ResearcherApplicationStatus } from "@prisma/client";
import crypto from "crypto";
import { logger } from "../logger.js";

const router = Router();

// 扩展的Request类型
interface ResearchRequest extends Request {
  researchApplication?: any;
  apiKey?: any;
}

/**
 * API密钥认证中间件
 */
async function authenticateApiKey(req: ResearchRequest, res: Response, next: NextFunction) {
  const apiKey = req.headers["x-api-key"] as string;

  if (!apiKey) {
    return res.status(401).json({ error: "缺少API密钥" });
  }

  // 计算API密钥哈希
  const keyHash = crypto.createHash("sha256").update(apiKey).digest("hex");

  // 查找API密钥
  const apiKeyRecord = await prisma.researchApiKey.findUnique({
    where: { keyHash },
    include: {
      application: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!apiKeyRecord) {
    return res.status(401).json({ error: "无效的API密钥" });
  }

  if (!apiKeyRecord.isActive) {
    return res.status(401).json({ error: "API密钥已被禁用" });
  }

  if (apiKeyRecord.expiresAt && new Date() > apiKeyRecord.expiresAt) {
    return res.status(401).json({ error: "API密钥已过期" });
  }

  // 检查申请状态
  if (apiKeyRecord.application.status !== ResearcherApplicationStatus.APPROVED) {
    return res.status(403).json({ error: "研究者申请未通过审核" });
  }

  // 更新最后使用时间
  await prisma.researchApiKey.update({
    where: { id: apiKeyRecord.id },
    data: { lastUsedAt: new Date() },
  });

  // 将应用信息附加到请求
  req.researchApplication = apiKeyRecord.application;
  req.apiKey = apiKeyRecord;

  next();
}

/**
 * 速率限制检查中间件
 */
async function checkRateLimit(req: ResearchRequest, res: Response, next: NextFunction) {
  const apiKey = req.apiKey;
  const rateLimit = apiKey.rateLimit;

  // 获取最近一小时的请求数
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const recentRequests = await prisma.auditLog.count({
    where: {
      applicationId: apiKey.applicationId,
      actionType: "API_CALL",
      createdAt: { gte: oneHourAgo },
    },
  });

  if (recentRequests >= rateLimit) {
    return res.status(429).json({
      error: "请求过于频繁",
      limit: rateLimit,
      window: "1h",
      retryAfter: 3600,
    });
  }

  next();
}

/**
 * 记录API调用
 */
async function logApiCall(req: ResearchRequest, res: Response) {
  const startTime = Date.now();

  res.on("finish", async () => {
    const duration = Date.now() - startTime;

    await AuditService.logApiCall({
      applicationId: req.researchApplication.id,
      endpoint: req.path,
      method: req.method,
      statusCode: res.statusCode,
      responseTime: duration,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
  });
}

// 应用中间件
router.use(authenticateApiKey);
router.use(checkRateLimit);
router.use(logApiCall);

// ==================== API端点 ====================

/**
 * @swagger
 * /api/research-data/v1/sleep-records:
 *   get:
 *     summary: 获取睡眠记录数据
 *     tags: [Research Data API]
 *     security:
 *       - apiKey: []
 *     parameters:
 *       - name: startDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 *         description: 开始日期
 *       - name: endDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 *         description: 结束日期
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 100
 *           maximum: 1000
 *         description: 返回记录数限制
 *       - name: offset
 *         in: query
 *         schema:
 *           type: integer
 *           default: 0
 *         description: 偏移量
 */
router.get("/v1/sleep-records", async (req: ResearchRequest, res: Response) => {
  const application = req.researchApplication;
  const {
    startDate,
    endDate,
    limit = "100",
    offset = "0",
  } = req.query;

  // 检查权限
  if (application.accessLevel === DataAccessLevel.NONE) {
    return res.status(403).json({ error: "没有数据访问权限" });
  }

  // 构建查询条件
  const where: any = {};
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate as string);
    if (endDate) where.createdAt.lte = new Date(endDate as string);
  }

  // 查询数据
  const [records, total] = await Promise.all([
    prisma.sleepRecord.findMany({
      where,
      take: Math.min(Number(limit), 1000),
      skip: Number(offset),
      orderBy: { createdAt: "desc" },
    }),
    prisma.sleepRecord.count({ where }),
  ]);

  // 根据权限级别进行匿名化处理
  const anonymizationLevel = getAnonymizationLevel(application.accessLevel);
  const anonymizedRecords = AnonymizationService.anonymizeSleepRecords(
    records,
    anonymizationLevel
  );

  // 记录数据访问
  await AuditService.logDataAccess({
    applicationId: application.id,
    dataType: "SLEEP_RECORDS",
    recordCount: records.length,
    filters: { startDate, endDate },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json({
    data: anonymizedRecords,
    pagination: {
      total,
      limit: Number(limit),
      offset: Number(offset),
      hasMore: Number(offset) + records.length < total,
    },
    meta: {
      anonymizationLevel,
      accessedAt: new Date().toISOString(),
    },
  });
});

/**
 * @swagger
 * /api/research-data/v1/assessments:
 *   get:
 *     summary: 获取睡眠评估数据
 *     tags: [Research Data API]
 *     security:
 *       - apiKey: []
 *     parameters:
 *       - name: startDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 *       - name: endDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 *       - name: riskLevel
 *         in: query
 *         schema:
 *           type: string
 *           enum: [LOW, MEDIUM, HIGH]
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 100
 *       - name: offset
 *         in: query
 *         schema:
 *           type: integer
 *           default: 0
 */
router.get("/v1/assessments", async (req: ResearchRequest, res: Response) => {
  const application = req.researchApplication;
  const {
    startDate,
    endDate,
    riskLevel,
    limit = "100",
    offset = "0",
  } = req.query;

  if (application.accessLevel === DataAccessLevel.NONE) {
    return res.status(403).json({ error: "没有数据访问权限" });
  }

  const where: any = {};
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate as string);
    if (endDate) where.createdAt.lte = new Date(endDate as string);
  }
  if (riskLevel) where.riskLevel = riskLevel;

  const [records, total] = await Promise.all([
    prisma.sleepAssessment.findMany({
      where,
      take: Math.min(Number(limit), 1000),
      skip: Number(offset),
      orderBy: { createdAt: "desc" },
    }),
    prisma.sleepAssessment.count({ where }),
  ]);

  const anonymizationLevel = getAnonymizationLevel(application.accessLevel);
  const anonymizedRecords = AnonymizationService.anonymizeSleepAssessments(
    records,
    anonymizationLevel
  );

  await AuditService.logDataAccess({
    applicationId: application.id,
    dataType: "ASSESSMENTS",
    recordCount: records.length,
    filters: { startDate, endDate, riskLevel },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json({
    data: anonymizedRecords,
    pagination: {
      total,
      limit: Number(limit),
      offset: Number(offset),
      hasMore: Number(offset) + records.length < total,
    },
    meta: {
      anonymizationLevel,
      accessedAt: new Date().toISOString(),
    },
  });
});

/**
 * @swagger
 * /api/research-data/v1/statistics:
 *   get:
 *     summary: 获取统计数据
 *     tags: [Research Data API]
 *     security:
 *       - apiKey: []
 *     parameters:
 *       - name: type
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *           enum: [sleep_quality, risk_distribution, duration_trends]
 *       - name: startDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 *       - name: endDate
 *         in: query
 *         schema:
 *           type: string
 *           format: date
 */
router.get("/v1/statistics", async (req: ResearchRequest, res: Response) => {
  const application = req.researchApplication;
  const { type, startDate, endDate } = req.query;

  if (application.accessLevel === DataAccessLevel.NONE) {
    return res.status(403).json({ error: "没有数据访问权限" });
  }

  const dateFilter: any = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.gte = new Date(startDate as string);
    if (endDate) dateFilter.createdAt.lte = new Date(endDate as string);
  }

  let statistics: any = {};

  switch (type) {
    case "sleep_quality":
      const qualityStats = await prisma.sleepRecord.aggregate({
        where: dateFilter,
        _avg: { qualityScore: true, durationHours: true },
        _min: { qualityScore: true, durationHours: true },
        _max: { qualityScore: true, durationHours: true },
      });
      statistics = {
        averageQualityScore: qualityStats._avg.qualityScore,
        averageDuration: qualityStats._avg.durationHours,
        qualityScoreRange: {
          min: qualityStats._min.qualityScore,
          max: qualityStats._max.qualityScore,
        },
        durationRange: {
          min: qualityStats._min.durationHours,
          max: qualityStats._max.durationHours,
        },
      };
      break;

    case "risk_distribution":
      const riskDistribution = await prisma.sleepAssessment.groupBy({
        by: ["riskLevel"],
        where: dateFilter,
        _count: { riskLevel: true },
      });
      statistics = {
        distribution: riskDistribution.map(item => ({
          riskLevel: item.riskLevel,
          count: item._count.riskLevel,
        })),
      };
      break;

    case "duration_trends":
      const records = await prisma.sleepRecord.findMany({
        where: dateFilter,
        select: {
          durationHours: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      });

      // 按月分组计算平均睡眠时长
      const monthlyTrends = new Map<string, { total: number; count: number }>();
      for (const record of records) {
        const month = record.createdAt.toISOString().slice(0, 7); // YYYY-MM
        const current = monthlyTrends.get(month) || { total: 0, count: 0 };
        current.total += record.durationHours;
        current.count++;
        monthlyTrends.set(month, current);
      }

      statistics = {
        trends: Array.from(monthlyTrends.entries()).map(([month, data]) => ({
          month,
          averageDuration: parseFloat((data.total / data.count).toFixed(2)),
          sampleSize: data.count,
        })),
      };
      break;

    default:
      return res.status(400).json({ error: "未知的统计类型" });
  }

  await AuditService.logDataAccess({
    applicationId: application.id,
    dataType: `STATISTICS_${type}`,
    recordCount: 0,
    filters: { type, startDate, endDate },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json({
    type,
    statistics,
    period: { startDate, endDate },
    generatedAt: new Date().toISOString(),
  });
});

/**
 * @swagger
 * /api/research-data/v1/aggregated:
 *   get:
 *     summary: 获取聚合数据（用于多中心研究）
 *     tags: [Research Data API]
 *     security:
 *       - apiKey: []
 *     parameters:
 *       - name: dimensions
 *         in: query
 *         schema:
 *           type: string
 *         description: 聚合维度，逗号分隔（age_group, gender, month）
 *       - name: metrics
 *         in: query
 *         schema:
 *           type: string
 *         description: 聚合指标，逗号分隔（avg_quality, avg_duration, count）
 */
router.get("/v1/aggregated", async (req: ResearchRequest, res: Response) => {
  const application = req.researchApplication;
  const { dimensions = "", metrics = "avg_quality,avg_duration,count" } = req.query;

  // 聚合数据需要至少BASIC权限
  if (application.accessLevel === DataAccessLevel.NONE) {
    return res.status(403).json({ error: "没有数据访问权限" });
  }

  const dimArray = (dimensions as string).split(",").filter(Boolean);
  const metricArray = (metrics as string).split(",").filter(Boolean);

  // 获取睡眠记录
  const records = await prisma.sleepRecord.findMany({
    take: 10000,
    include: {
      user: {
        select: {
          age: true,
          gender: true,
        },
      },
    },
  });

  // 执行聚合
  const aggregated = aggregateData(records, dimArray, metricArray);

  await AuditService.logDataAccess({
    applicationId: application.id,
    dataType: "AGGREGATED",
    recordCount: records.length,
    filters: { dimensions, metrics },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json({
    dimensions: dimArray,
    metrics: metricArray,
    data: aggregated,
    sampleSize: records.length,
    generatedAt: new Date().toISOString(),
  });
});

/**
 * @swagger
 * /api/research-data/v1/schema:
 *   get:
 *     summary: 获取数据schema信息
 *     tags: [Research Data API]
 *     security:
 *       - apiKey: []
 */
router.get("/v1/schema", async (req: ResearchRequest, res: Response) => {
  const application = req.researchApplication;

  res.json({
    version: "1.0.0",
    endpoints: [
      {
        path: "/v1/sleep-records",
        method: "GET",
        description: "获取睡眠记录数据",
        fields: [
          { name: "pseudonym", type: "string", description: "用户假名ID" },
          { name: "sleepStart", type: "datetime", description: "入睡时间" },
          { name: "sleepEnd", type: "datetime", description: "醒来时间" },
          { name: "durationHours", type: "float", description: "睡眠时长（小时）" },
          { name: "qualityScore", type: "integer", description: "睡眠质量评分（1-10）" },
          { name: "noiseLevel", type: "integer", description: "环境噪音水平", nullable: true },
          { name: "temperature", type: "float", description: "环境温度", nullable: true },
          { name: "humidity", type: "float", description: "环境湿度", nullable: true },
          { name: "lightLevel", type: "integer", description: "光照水平", nullable: true },
        ],
      },
      {
        path: "/v1/assessments",
        method: "GET",
        description: "获取睡眠评估数据",
        fields: [
          { name: "pseudonym", type: "string", description: "用户假名ID" },
          { name: "totalScore", type: "integer", description: "评估总分" },
          { name: "riskLevel", type: "string", description: "风险等级（LOW/MEDIUM/HIGH）" },
          { name: "createdAt", type: "datetime", description: "评估时间" },
        ],
      },
    ],
    anonymizationLevels: ["NONE", "STANDARD", "STRICT"],
    rateLimit: {
      requests: req.apiKey.rateLimit,
      window: "1h",
    },
    accessLevel: application.accessLevel,
  });
});

// ==================== 辅助函数 ====================

/**
 * 根据访问级别获取匿名化级别
 */
function getAnonymizationLevel(accessLevel: DataAccessLevel): AnonymizationLevel {
  switch (accessLevel) {
    case DataAccessLevel.FULL:
      return AnonymizationLevel.NONE;
    case DataAccessLevel.ANONYMOUS:
      return AnonymizationLevel.STANDARD;
    case DataAccessLevel.BASIC:
      return AnonymizationLevel.STRICT;
    default:
      return AnonymizationLevel.STRICT;
  }
}

/**
 * 聚合数据
 */
function aggregateData(
  records: any[],
  dimensions: string[],
  metrics: string[]
): any[] {
  const groups = new Map<string, any[]>();

  // 分组
  for (const record of records) {
    const keyParts: string[] = [];

    for (const dim of dimensions) {
      switch (dim) {
        case "age_group":
          const age = record.user?.age;
          keyParts.push(age ? `${Math.floor(age / 10) * 10}-${Math.floor(age / 10) * 10 + 9}` : "unknown");
          break;
        case "gender":
          keyParts.push(record.user?.gender || "unknown");
          break;
        case "month":
          keyParts.push(record.createdAt.toISOString().slice(0, 7));
          break;
        default:
          keyParts.push("unknown");
      }
    }

    const key = keyParts.join("|") || "all";
    const group = groups.get(key) || [];
    group.push(record);
    groups.set(key, group);
  }

  // 计算指标
  const result: any[] = [];
  for (const [key, groupRecords] of groups) {
    const row: any = {};

    // 维度值
    const keyParts = key.split("|");
    for (let i = 0; i < dimensions.length; i++) {
      row[dimensions[i]] = keyParts[i];
    }

    // 指标值
    for (const metric of metrics) {
      switch (metric) {
        case "count":
          row[metric] = groupRecords.length;
          break;
        case "avg_quality":
          const avgQuality = groupRecords.reduce((sum, r) => sum + (r.qualityScore || 0), 0) / groupRecords.length;
          row[metric] = parseFloat(avgQuality.toFixed(2));
          break;
        case "avg_duration":
          const avgDuration = groupRecords.reduce((sum, r) => sum + (r.durationHours || 0), 0) / groupRecords.length;
          row[metric] = parseFloat(avgDuration.toFixed(2));
          break;
      }
    }

    result.push(row);
  }

  return result;
}

export default router;
