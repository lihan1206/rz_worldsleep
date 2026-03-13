import { Router } from "express";
import { prisma } from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AuditService } from "../services/audit.js";
import { AnonymizationService, AnonymizationLevel } from "../services/anonymization.js";
import { AuditActionType, DataAccessLevel, ResearcherApplicationStatus } from "@prisma/client";
import crypto from "crypto";
import { logger } from "../logger.js";

const router = Router();

// 认证中间件适配器
const authenticate = requireAuth;

// ==================== 研究者申请管理 ====================

/**
 * @swagger
 * /api/research/apply:
 *   post:
 *     summary: 提交研究者申请
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - institution
 *               - researchField
 *               - researchPurpose
 *             properties:
 *               institution:
 *                 type: string
 *               researchField:
 *                 type: string
 *               researchPurpose:
 *                 type: string
 *               credentials:
 *                 type: string
 */
router.post("/apply", authenticate, async (req, res) => {
  const userId = req.auth!.userId;
  const { institution, researchField, researchPurpose, credentials } = req.body;

  // 检查是否已提交申请
  const existingApp = await prisma.researcherApplication.findUnique({
    where: { userId },
  });

  if (existingApp) {
    return res.status(400).json({ message: "您已提交过申请，请勿重复提交" });
  }

  const application = await prisma.researcherApplication.create({
    data: {
      userId,
      institution,
      researchField,
      researchPurpose,
      credentials,
      status: ResearcherApplicationStatus.PENDING,
    },
  });

  res.status(201).json({
    message: "申请已提交，等待审核",
    application,
  });
});

/**
 * @swagger
 * /api/research/application:
 *   get:
 *     summary: 获取当前用户的研究者申请状态
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 */
router.get("/application", authenticate, async (req, res) => {
  const userId = req.auth!.userId;

  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
    include: {
      dataAgreements: {
        where: { isActive: true },
        orderBy: { signedAt: "desc" },
        take: 1,
      },
    },
  });

  if (!application) {
    return res.status(404).json({ message: "未找到申请记录" });
  }

  res.json({ application });
});

/**
 * @swagger
 * /api/research/applications:
 *   get:
 *     summary: 获取所有研究者申请（管理员）
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: status
 *         in: query
 *         schema:
 *           type: string
 *       - name: page
 *         in: query
 *         schema:
 *           type: integer
 *       - name: pageSize
 *         in: query
 *         schema:
 *           type: integer
 */
router.get("/applications", authenticate, requireRole(["ADMIN"]), async (req, res) => {
  const { status, page = "1", pageSize = "20" } = req.query;

  const where: any = {};
  if (status) where.status = status;

  const [applications, total] = await Promise.all([
    prisma.researcherApplication.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        reviewer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      skip: (Number(page) - 1) * Number(pageSize),
      take: Number(pageSize),
      orderBy: { createdAt: "desc" },
    }),
    prisma.researcherApplication.count({ where }),
  ]);

  res.json({
    applications,
    pagination: {
      total,
      page: Number(page),
      pageSize: Number(pageSize),
      totalPages: Math.ceil(total / Number(pageSize)),
    },
  });
});

/**
 * @swagger
 * /api/research/applications/{id}/review:
 *   post:
 *     summary: 审核研究者申请（管理员）
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [APPROVED, REJECTED]
 *               accessLevel:
 *                 type: string
 *                 enum: [BASIC, ANONYMOUS, FULL]
 *               rejectionReason:
 *                 type: string
 */
router.post("/applications/:id/review", authenticate, requireRole(["ADMIN"]), async (req, res) => {
  const applicationId = Number(req.params.id);
  const adminId = req.auth!.userId;
  const { status, accessLevel, rejectionReason } = req.body;

  const application = await prisma.researcherApplication.findUnique({
    where: { id: applicationId },
  });

  if (!application) {
    return res.status(404).json({ message: "申请不存在" });
  }

  if (application.status !== ResearcherApplicationStatus.PENDING) {
    return res.status(400).json({ message: "该申请已被处理" });
  }

  const updated = await prisma.researcherApplication.update({
    where: { id: applicationId },
    data: {
      status: status as ResearcherApplicationStatus,
      accessLevel: accessLevel ? (accessLevel as DataAccessLevel) : application.accessLevel,
      rejectionReason: status === "REJECTED" ? rejectionReason : null,
      reviewedBy: adminId,
      reviewedAt: new Date(),
    },
  });

  // 记录审计日志
  await AuditService.logPermissionChange({
    applicationId,
    changedBy: adminId,
    oldLevel: application.accessLevel,
    newLevel: updated.accessLevel,
    reason: status === "REJECTED" ? rejectionReason : "申请审核",
    ipAddress: req.ip,
  });

  res.json({
    message: status === "APPROVED" ? "申请已通过" : "申请已拒绝",
    application: updated,
  });
});

// ==================== 数据使用协议 ====================

/**
 * @swagger
 * /api/research/agreement:
 *   post:
 *     summary: 签署数据使用协议
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - version
 *               - dataUsageScope
 *               - dataRetentionDays
 *             properties:
 *               version:
 *                 type: string
 *               dataUsageScope:
 *                 type: string
 *               dataRetentionDays:
 *                 type: integer
 *               allowThirdParty:
 *                 type: boolean
 *               allowPublication:
 *                 type: boolean
 */
router.post("/agreement", authenticate, async (req, res) => {
  const userId = req.auth!.userId;
  const {
    version,
    dataUsageScope,
    dataRetentionDays,
    allowThirdParty = false,
    allowPublication = true,
  } = req.body;

  // 检查申请状态
  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
  });

  if (!application || application.status !== ResearcherApplicationStatus.APPROVED) {
    return res.status(403).json({ message: "您需要先通过研究者申请审核" });
  }

  // 停用旧协议
  await prisma.dataUseAgreement.updateMany({
    where: { applicationId: application.id, isActive: true },
    data: { isActive: false },
  });

  // 创建新协议
  const agreement = await prisma.dataUseAgreement.create({
    data: {
      applicationId: application.id,
      version,
      agreementText: generateAgreementText(version, dataUsageScope),
      signedAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1年有效期
      dataUsageScope,
      dataRetentionDays,
      allowThirdParty,
      allowPublication,
    },
  });

  // 记录审计日志
  await AuditService.logAgreementSign({
    applicationId: application.id,
    agreementId: agreement.id,
    version,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.status(201).json({
    message: "协议签署成功",
    agreement,
  });
});

/**
 * @swagger
 * /api/research/agreement/current:
 *   get:
 *     summary: 获取当前有效的数据使用协议
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 */
router.get("/agreement/current", authenticate, async (req, res) => {
  const userId = req.auth!.userId;

  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
    include: {
      dataAgreements: {
        where: { isActive: true },
        orderBy: { signedAt: "desc" },
        take: 1,
      },
    },
  });

  if (!application || application.dataAgreements.length === 0) {
    return res.status(404).json({ message: "未找到有效的数据使用协议" });
  }

  res.json({ agreement: application.dataAgreements[0] });
});

// ==================== 数据导出 ====================

/**
 * @swagger
 * /api/research/export:
 *   post:
 *     summary: 申请数据导出
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - exportType
 *             properties:
 *               exportType:
 *                 type: string
 *                 enum: [SLEEP_RECORDS, ASSESSMENTS, BOTH]
 *               filters:
 *                 type: object
 *               anonymizationLevel:
 *                 type: string
 *                 enum: [NONE, STANDARD, STRICT]
 */
router.post("/export", authenticate, async (req, res) => {
  const userId = req.auth!.userId;
  const { exportType, filters = {}, anonymizationLevel = "STANDARD" } = req.body;

  // 检查权限
  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
    include: {
      dataAgreements: {
        where: { isActive: true },
        take: 1,
      },
    },
  });

  if (!application || application.status !== ResearcherApplicationStatus.APPROVED) {
    return res.status(403).json({ message: "您没有数据导出权限" });
  }

  if (application.dataAgreements.length === 0) {
    return res.status(403).json({ message: "您需要先签署数据使用协议" });
  }

  // 检查匿名化级别权限
  const level = anonymizationLevel as AnonymizationLevel;
  if (level === AnonymizationLevel.NONE && application.accessLevel !== DataAccessLevel.FULL) {
    return res.status(403).json({ message: "您没有权限导出非匿名化数据" });
  }

  // 创建导出记录
  const dataExport = await prisma.dataExport.create({
    data: {
      applicationId: application.id,
      exportType,
      filters: JSON.stringify(filters),
      anonymizationLevel: level,
      recordCount: 0,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7天有效期
      status: "PROCESSING",
    },
  });

  // 异步处理数据导出
  processDataExport(dataExport.id, exportType, filters, level, application.accessLevel)
    .catch(error => {
      logger.error({ error, exportId: dataExport.id }, "数据导出处理失败");
    });

  // 记录审计日志
  await AuditService.logDataExport({
    applicationId: application.id,
    exportId: dataExport.id,
    exportType,
    recordCount: 0,
    anonymizationLevel: level,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.status(202).json({
    message: "数据导出任务已创建",
    exportId: dataExport.id,
    status: "PROCESSING",
  });
});

/**
 * @swagger
 * /api/research/exports:
 *   get:
 *     summary: 获取数据导出记录
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 */
router.get("/exports", authenticate, async (req, res) => {
  const userId = req.auth!.userId;

  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
  });

  if (!application) {
    return res.status(404).json({ message: "未找到申请记录" });
  }

  const exports = await prisma.dataExport.findMany({
    where: { applicationId: application.id },
    orderBy: { createdAt: "desc" },
  });

  res.json({ exports });
});

/**
 * @swagger
 * /api/research/exports/{id}/download:
 *   get:
 *     summary: 下载导出的数据
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 */
router.get("/exports/:id/download", authenticate, async (req, res) => {
  const userId = req.auth!.userId;
  const exportId = Number(req.params.id);

  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
  });

  if (!application) {
    return res.status(404).json({ message: "未找到申请记录" });
  }

  const dataExport = await prisma.dataExport.findFirst({
    where: {
      id: exportId,
      applicationId: application.id,
    },
  });

  if (!dataExport) {
    return res.status(404).json({ message: "导出记录不存在" });
  }

  if (dataExport.status !== "COMPLETED") {
    return res.status(400).json({ message: "数据导出尚未完成" });
  }

  if (new Date() > dataExport.expiresAt) {
    return res.status(410).json({ message: "下载链接已过期" });
  }

  // 记录下载
  await prisma.dataExport.update({
    where: { id: exportId },
    data: {
      downloadedAt: new Date(),
      downloadCount: { increment: 1 },
    },
  });

  // 记录审计日志
  await AuditService.logDataDownload({
    applicationId: application.id,
    exportId,
    fileSize: dataExport.fileSize ?? undefined,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  // 返回文件URL
  res.json({
    downloadUrl: dataExport.fileUrl,
    checksum: dataExport.checksum,
    expiresAt: dataExport.expiresAt,
  });
});

// ==================== 审计日志查询 ====================

/**
 * @swagger
 * /api/research/audit-logs:
 *   get:
 *     summary: 查询审计日志
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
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
 *       - name: page
 *         in: query
 *         schema:
 *           type: integer
 */
router.get("/audit-logs", authenticate, async (req, res) => {
  const userId = req.auth!.userId;
  const { startDate, endDate, page = "1", pageSize = "20" } = req.query;

  const application = await prisma.researcherApplication.findUnique({
    where: { userId },
  });

  if (!application) {
    return res.status(404).json({ message: "未找到申请记录" });
  }

  const result = await AuditService.queryLogs({
    applicationId: application.id,
    startDate: startDate ? new Date(startDate as string) : undefined,
    endDate: endDate ? new Date(endDate as string) : undefined,
    page: Number(page),
    pageSize: Number(pageSize),
  });

  res.json(result);
});

// ==================== 多中心研究项目 ====================

/**
 * @swagger
 * /api/research/projects:
 *   get:
 *     summary: 获取多中心研究项目列表
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 */
router.get("/projects", authenticate, async (req, res) => {
  const projects = await prisma.researchProject.findMany({
    where: { status: "ACTIVE" },
    orderBy: { startDate: "desc" },
  });

  res.json({ projects });
});

/**
 * @swagger
 * /api/research/projects:
 *   post:
 *     summary: 创建多中心研究项目（管理员/研究者）
 *     tags: [Research]
 *     security:
 *       - bearerAuth: []
 */
router.post("/projects", authenticate, requireRole(["ADMIN", "RESEARCHER"]), async (req, res) => {
  const userId = req.auth!.userId;
  const {
    name,
    description,
    participatingCenters,
    startDate,
    endDate,
    dataSharingAgreement,
  } = req.body;

  const project = await prisma.researchProject.create({
    data: {
      name,
      description,
      principalInvestigator: userId,
      participatingCenters: JSON.stringify(participatingCenters),
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : null,
      dataSharingAgreement,
    },
  });

  res.status(201).json({ project });
});

// ==================== 辅助函数 ====================

/**
 * 生成协议文本
 */
function generateAgreementText(version: string, scope: string): string {
  return `
数据使用协议 v${version}

1. 数据使用范围
${scope}

2. 数据保护义务
- 研究者必须遵守HIPAA和GDPR等相关法规
- 不得尝试反匿名化数据
- 数据仅用于申请中说明的研究目的
- 不得将数据用于商业目的

3. 数据安全
- 必须采取适当的技术和组织措施保护数据
- 数据存储必须符合安全标准
- 数据传输必须使用加密通道

4. 研究成果
- 研究成果发表时必须致谢数据来源
- 不得披露可能识别个人身份的信息

5. 违规后果
违反本协议将导致数据访问权限被立即撤销，并可能承担法律责任。

签署日期: ${new Date().toISOString()}
`;
}

/**
 * 处理数据导出
 */
async function processDataExport(
  exportId: number,
  exportType: string,
  filters: any,
  anonymizationLevel: AnonymizationLevel,
  accessLevel: DataAccessLevel
): Promise<void> {
  try {
    let records: any[] = [];
    let recordCount = 0;

    // 根据导出类型查询数据
    if (exportType === "SLEEP_RECORDS" || exportType === "BOTH") {
      const sleepRecords = await prisma.sleepRecord.findMany({
        where: buildFilters(filters),
        take: accessLevel === DataAccessLevel.BASIC ? 1000 : 10000, // 限制数据量
      });

      const anonymized = AnonymizationService.anonymizeSleepRecords(
        sleepRecords,
        anonymizationLevel
      );
      records.push(...anonymized);
      recordCount += anonymized.length;
    }

    if (exportType === "ASSESSMENTS" || exportType === "BOTH") {
      const assessments = await prisma.sleepAssessment.findMany({
        where: buildFilters(filters),
        take: accessLevel === DataAccessLevel.BASIC ? 1000 : 10000,
      });

      const anonymized = AnonymizationService.anonymizeSleepAssessments(
        assessments,
        anonymizationLevel
      );
      records.push(...anonymized);
      recordCount += anonymized.length;
    }

    // 生成文件（简化处理，实际应生成CSV/JSON文件并上传到存储）
    const fileContent = JSON.stringify(records, null, 2);
    const checksum = crypto.createHash("sha256").update(fileContent).digest("hex");

    // 更新导出记录
    await prisma.dataExport.update({
      where: { id: exportId },
      data: {
        recordCount,
        fileUrl: `/exports/${exportId}.json`, // 简化处理
        fileSize: Buffer.byteLength(fileContent),
        checksum,
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    logger.info({ exportId, recordCount }, "数据导出完成");
  } catch (error) {
    await prisma.dataExport.update({
      where: { id: exportId },
      data: {
        status: "FAILED",
        errorMessage: error instanceof Error ? error.message : "未知错误",
      },
    });
    throw error;
  }
}

/**
 * 构建查询过滤器
 */
function buildFilters(filters: any): any {
  const where: any = {};

  if (filters.startDate) {
    where.createdAt = { gte: new Date(filters.startDate) };
  }

  if (filters.endDate) {
    where.createdAt = { ...where.createdAt, lte: new Date(filters.endDate) };
  }

  if (filters.minQualityScore) {
    where.qualityScore = { gte: filters.minQualityScore };
  }

  return where;
}

export default router;
