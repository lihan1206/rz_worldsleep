import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";
import { ResearchService } from "../services/research.js";

const router = Router();

const createProjectSchema = z.object({
  name: z.string().min(2, "项目名称至少 2 个字符"),
  description: z.string().min(10, "项目描述至少 10 个字符"),
  institution: z.string().min(2, "机构名称至少 2 个字符"),
  principalInvestigator: z.string().min(2, "负责人姓名至少 2 个字符"),
  contactEmail: z.string().email("请输入有效的邮箱地址"),
  startDate: z.string().transform((v) => new Date(v)),
  endDate: z.string().transform((v) => new Date(v))
});

const accessRequestSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  dataTypes: z.string().min(1, "请选择数据类型"),
  purpose: z.string().min(10, "研究目的至少 10 个字符"),
  startDate: z.string().transform((v) => new Date(v)),
  endDate: z.string().transform((v) => new Date(v))
});

const reviewAccessSchema = z.object({
  approved: z.boolean(),
  comment: z.string().max(500).optional()
});

const signAgreementSchema = z.object({
  agreementText: z.string().min(50, "协议内容至少 50 个字符")
});

const querySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "ACTIVE", "FINISHED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const auditQuerySchema = z.object({
  projectId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  action: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

const exportSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  dataTypes: z.array(z.string())
});

router.post(
  "/projects",
  requireAuth,
  requireRole([Role.RESEARCHER, Role.ADMIN]),
  validateBody(createProjectSchema),
  async (req, res) => {
    const data = req.body as z.infer<typeof createProjectSchema>;
    
    const project = await prisma.researchProject.create({
      data: {
        ...data,
        createdById: req.auth!.userId
      }
    });

    await ResearchService.logAudit(
      req.auth!.userId,
      "CREATE_PROJECT",
      "ResearchProject",
      project.id,
      `创建研究项目: ${project.name}`,
      req.ip,
      req.headers["user-agent"] as string,
      project.id
    );

    res.status(201).json({ message: "研究项目创建成功", project });
  }
);

router.get("/projects", requireAuth, validateQuery(querySchema), async (req, res) => {
  const { status, page, limit } = req.query as z.infer<typeof querySchema>;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (status) {
    where.status = status;
  }
  if (req.auth!.role !== Role.ADMIN) {
    where.OR = [
      { createdById: req.auth!.userId },
      { dataAccesses: { some: { requesterId: req.auth!.userId } } }
    ];
  }

  const [projects, total] = await Promise.all([
    prisma.researchProject.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        _count: { select: { dataAccesses: true, agreements: true } }
      }
    }),
    prisma.researchProject.count({ where })
  ]);

  res.json({ projects, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.get("/projects/:id", requireAuth, async (req, res) => {
  const projectId = parseInt(req.params.id);

  const project = await prisma.researchProject.findUnique({
    where: { id: projectId },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      dataAccesses: {
        include: { requester: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: "desc" }
      },
      agreements: {
        include: { signer: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: "desc" }
      }
    }
  });

  if (!project) {
    throw new HttpError(404, "研究项目不存在");
  }

  const canView =
    req.auth!.role === Role.ADMIN ||
    project.createdById === req.auth!.userId ||
    project.dataAccesses.some((d) => d.requesterId === req.auth!.userId);

  if (!canView) {
    throw new HttpError(403, "无权限查看该项目");
  }

  await ResearchService.logAudit(
    req.auth!.userId,
    "VIEW_DATA",
    "ResearchProject",
    projectId,
    `查看研究项目详情: ${project.name}`,
    req.ip,
    req.headers["user-agent"] as string,
    projectId
  );

  res.json(project);
});

router.put(
  "/projects/:id",
  requireAuth,
  requireRole([Role.RESEARCHER, Role.ADMIN]),
  validateBody(createProjectSchema.partial()),
  async (req, res) => {
    const projectId = parseInt(req.params.id);

    const project = await prisma.researchProject.findUnique({
      where: { id: projectId }
    });

    if (!project) {
      throw new HttpError(404, "研究项目不存在");
    }

    if (project.createdById !== req.auth!.userId && req.auth!.role !== Role.ADMIN) {
      throw new HttpError(403, "无权限修改该项目");
    }

    const updated = await prisma.researchProject.update({
      where: { id: projectId },
      data: req.body
    });

    await ResearchService.logAudit(
      req.auth!.userId,
      "UPDATE_PROJECT",
      "ResearchProject",
      projectId,
      `更新研究项目: ${updated.name}`,
      req.ip,
      req.headers["user-agent"] as string,
      projectId
    );

    res.json({ message: "项目更新成功", project: updated });
  }
);

router.post(
  "/access-requests",
  requireAuth,
  requireRole([Role.RESEARCHER]),
  validateBody(accessRequestSchema),
  async (req, res) => {
    const data = req.body as z.infer<typeof accessRequestSchema>;

    const project = await prisma.researchProject.findUnique({
      where: { id: data.projectId }
    });

    if (!project) {
      throw new HttpError(404, "研究项目不存在");
    }

    const existing = await prisma.dataAccessRequest.findFirst({
      where: { projectId: data.projectId, requesterId: req.auth!.userId }
    });

    if (existing && ["PENDING", "APPROVED"].includes(existing.status)) {
      throw new HttpError(400, "已存在待审批或已通过的申请");
    }

    const accessRequest = await prisma.dataAccessRequest.create({
      data: {
        projectId: data.projectId,
        requesterId: req.auth!.userId,
        dataTypes: data.dataTypes,
        purpose: data.purpose,
        startDate: data.startDate,
        endDate: data.endDate
      }
    });

    await ResearchService.logAudit(
      req.auth!.userId,
      "APPLY_ACCESS",
      "DataAccessRequest",
      accessRequest.id,
      `申请数据访问权限: 项目ID ${data.projectId}`,
      req.ip,
      req.headers["user-agent"] as string,
      data.projectId
    );

    res.status(201).json({ message: "申请已提交", accessRequest });
  }
);

router.get("/access-requests", requireAuth, validateQuery(querySchema), async (req, res) => {
  const { status, page, limit } = req.query as z.infer<typeof querySchema>;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (status) where.status = status;

  if (req.auth!.role === Role.RESEARCHER) {
    where.requesterId = req.auth!.userId;
  }

  const [requests, total] = await Promise.all([
    prisma.dataAccessRequest.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { id: true, name: true, institution: true } },
        requester: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true } }
      }
    }),
    prisma.dataAccessRequest.count({ where })
  ]);

  res.json({ requests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.put(
  "/access-requests/:id/review",
  requireAuth,
  requireRole([Role.ADMIN]),
  validateBody(reviewAccessSchema),
  async (req, res) => {
    const requestId = parseInt(req.params.id);
    const { approved, comment } = req.body as z.infer<typeof reviewAccessSchema>;

    const accessRequest = await prisma.dataAccessRequest.findUnique({
      where: { id: requestId },
      include: { project: true }
    });

    if (!accessRequest) {
      throw new HttpError(404, "申请不存在");
    }

    if (accessRequest.status !== "PENDING") {
      throw new HttpError(400, "该申请已处理");
    }

    const updated = await prisma.dataAccessRequest.update({
      where: { id: requestId },
      data: {
        status: approved ? "APPROVED" : "REJECTED",
        reviewedById: req.auth!.userId,
        reviewedAt: new Date(),
        reviewComment: comment
      }
    });

    if (approved) {
      const agreementText = generateDefaultAgreement(accessRequest.project, accessRequest);
      await prisma.dataUseAgreement.create({
        data: {
          accessRequestId: requestId,
          projectId: accessRequest.projectId,
          signerId: accessRequest.requesterId,
          agreementText
        }
      });
    }

    await ResearchService.logAudit(
      req.auth!.userId,
      approved ? "APPROVE_ACCESS" : "REJECT_ACCESS",
      "DataAccessRequest",
      requestId,
      `${approved ? "批准" : "拒绝"}数据访问申请: ${comment || ""}`,
      req.ip,
      req.headers["user-agent"] as string,
      accessRequest.projectId
    );

    res.json({ message: approved ? "申请已批准" : "申请已拒绝", accessRequest: updated });
  }
);

router.post(
  "/agreements/:id/sign",
  requireAuth,
  validateBody(signAgreementSchema),
  async (req, res) => {
    const agreementId = parseInt(req.params.id);

    const agreement = await prisma.dataUseAgreement.findUnique({
      where: { id: agreementId },
      include: { accessRequest: true }
    });

    if (!agreement) {
      throw new HttpError(404, "协议不存在");
    }

    if (agreement.signerId !== req.auth!.userId) {
      throw new HttpError(403, "无权签署此协议");
    }

    if (agreement.status !== "PENDING") {
      throw new HttpError(400, "协议已处理");
    }

    const updated = await prisma.dataUseAgreement.update({
      where: { id: agreementId },
      data: {
        status: "SIGNED",
        signedAt: new Date(),
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] as string
      }
    });

    await ResearchService.logAudit(
      req.auth!.userId,
      "SIGN_AGREEMENT",
      "DataUseAgreement",
      agreementId,
      "签署数据使用协议",
      req.ip,
      req.headers["user-agent"] as string,
      agreement.projectId
    );

    res.json({ message: "协议签署成功", agreement: updated });
  }
);

router.get("/agreements", requireAuth, validateQuery(querySchema), async (req, res) => {
  const { status, page, limit } = req.query as z.infer<typeof querySchema>;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (req.auth!.role === Role.RESEARCHER) {
    where.signerId = req.auth!.userId;
  }

  const [agreements, total] = await Promise.all([
    prisma.dataUseAgreement.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { id: true, name: true, institution: true } },
        signer: { select: { id: true, name: true, email: true } }
      }
    }),
    prisma.dataUseAgreement.count({ where })
  ]);

  res.json({ agreements, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.get("/audit-logs", requireAuth, requireRole([Role.ADMIN]), validateQuery(auditQuerySchema), async (req, res) => {
  const { projectId, userId, action, startDate, endDate, page, limit } = req.query as z.infer<typeof auditQuerySchema>;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (projectId) where.projectId = projectId;
  if (userId) where.userId = userId;
  if (action) where.action = action;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) (where.createdAt as Record<string, Date>).gte = new Date(startDate);
    if (endDate) (where.createdAt as Record<string, Date>).lte = new Date(endDate);
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        project: { select: { id: true, name: true } }
      }
    }),
    prisma.auditLog.count({ where })
  ]);

  res.json({ logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.post("/export", requireAuth, requireRole([Role.RESEARCHER]), validateBody(exportSchema), async (req, res) => {
  const { projectId, dataTypes } = req.body as z.infer<typeof exportSchema>;

  const hasAccess = await ResearchService.validateDataAccess(req.auth!.userId, projectId);
  if (!hasAccess && req.auth!.role !== Role.ADMIN) {
    throw new HttpError(403, "无权限导出该项目的数据");
  }

  const agreement = await prisma.dataUseAgreement.findFirst({
    where: {
      projectId,
      signerId: req.auth!.userId,
      status: "SIGNED"
    }
  });

  if (!agreement) {
    throw new HttpError(403, "请先签署数据使用协议");
  }

  const data = await ResearchService.exportAnonymizedData(projectId, dataTypes);

  const exportRecord = await prisma.anonymizedDataExport.create({
    data: {
      projectId,
      requesterId: req.auth!.userId,
      exportType: dataTypes.join(","),
      recordCount: Object.values(data).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0),
      fileHash: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }
  });

  await ResearchService.logAudit(
    req.auth!.userId,
    "EXPORT_DATA",
    "AnonymizedDataExport",
    exportRecord.id,
    `导出匿名化数据: ${dataTypes.join(", ")}`,
    req.ip,
    req.headers["user-agent"] as string,
    projectId
  );

  res.json({
    message: "数据导出成功",
    exportId: exportRecord.id,
    expiresAt: exportRecord.expiresAt,
    data
  });
});

router.post(
  "/api-keys",
  requireAuth,
  requireRole([Role.ADMIN]),
  async (req, res) => {
    const { projectId, name, permissions, rateLimit, expiresAt } = req.body as {
      projectId: number;
      name: string;
      permissions: string[];
      rateLimit?: number;
      expiresAt?: string;
    };

    const project = await prisma.researchProject.findUnique({
      where: { id: projectId }
    });

    if (!project) {
      throw new HttpError(404, "研究项目不存在");
    }

    const apiKey = crypto.randomBytes(32).toString("hex");

    const keyRecord = await prisma.aPIKey.create({
      data: {
        projectId,
        key: apiKey,
        name,
        permissions: permissions.join(","),
        rateLimit: rateLimit || 100,
        expiresAt: expiresAt ? new Date(expiresAt) : null
      }
    });

    await ResearchService.logAudit(
      req.auth!.userId,
      "CREATE_PROJECT",
      "APIKey",
      keyRecord.id,
      `创建API密钥: ${name}`,
      req.ip,
      req.headers["user-agent"] as string,
      projectId
    );

    res.status(201).json({
      message: "API密钥创建成功",
      apiKey: {
        id: keyRecord.id,
        key: apiKey,
        name: keyRecord.name,
        permissions: keyRecord.permissions.split(","),
        rateLimit: keyRecord.rateLimit,
        expiresAt: keyRecord.expiresAt
      }
    });
  }
);

router.get("/api-keys", requireAuth, requireRole([Role.ADMIN]), async (req, res) => {
  const { projectId } = req.query as { projectId?: string };

  const where: Record<string, unknown> = {};
  if (projectId) where.projectId = parseInt(projectId);

  const keys = await prisma.aPIKey.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, name: true } }
    }
  });

  res.json({ keys: keys.map(k => ({
    ...k,
    permissions: k.permissions.split(","),
    key: k.key.substring(0, 8) + "..."
  }))});
});

router.delete("/api-keys/:id", requireAuth, requireRole([Role.ADMIN]), async (req, res) => {
  const keyId = parseInt(req.params.id);

  const key = await prisma.aPIKey.findUnique({
    where: { id: keyId }
  });

  if (!key) {
    throw new HttpError(404, "API密钥不存在");
  }

  await prisma.aPIKey.update({
    where: { id: keyId },
    data: { isActive: false }
  });

  await ResearchService.logAudit(
    req.auth!.userId,
    "DELETE_PROJECT",
    "APIKey",
    keyId,
    `停用API密钥: ${key.name}`,
    req.ip,
    req.headers["user-agent"] as string,
    key.projectId
  );

  res.json({ message: "API密钥已停用" });
});

function generateDefaultAgreement(project: { name: string; institution: string }, request: { dataTypes: string; purpose: string }): string {
  return `数据使用协议

研究项目: ${project.name}
研究机构: ${project.institution}

一、数据使用范围
申请访问的数据类型: ${request.dataTypes}
研究目的: ${request.purpose}

二、数据使用承诺
1. 本研究所获取的数据仅用于上述研究目的，不得用于其他任何目的。
2. 严格遵守HIPAA和GDPR相关规定，确保数据安全。
3. 不得尝试重新识别匿名化数据中的个人身份。
4. 数据存储于安全环境中，采取必要的加密措施。
5. 研究完成后，按要求销毁或安全存储数据。

三、保密义务
1. 对所接触的数据严格保密。
2. 不向未授权的第三方披露任何数据。
3. 发生数据泄露时，立即通知数据提供方。

四、知识产权
研究成果的知识产权归属按双方另行约定执行。

五、违约责任
违反本协议的任何条款，将承担相应的法律责任。

签署本协议即表示同意以上所有条款。`;
}

export default router;
