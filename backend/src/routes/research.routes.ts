import { AuditAction, RequestStatus, Role, AgreementStatus, ResearchStatus } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody, validateQuery, validateParams } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";
import { anonymizationService } from "../services/anonymization.js";
import { auditService } from "../services/audit.js";

const router = Router();

const researcherProfileSchema = z.object({
  institution: z.string().min(2, "机构名称至少2个字符"),
  department: z.string().min(2, "部门名称至少2个字符"),
  researchField: z.string().min(2, "研究领域至少2个字符"),
  experience: z.coerce.number().int().min(0).optional(),
  publications: z.string().optional(),
  verificationDoc: z.string().optional()
});

const dataAccessRequestSchema = z
  .object({
    projectId: z.coerce.number().int().optional(),
    requestPurpose: z.string().min(10, "申请目的至少10个字符"),
    dataTypes: z.string().min(1, "请选择数据类型"),
    dateRangeStart: z.string().datetime().optional(),
    dateRangeEnd: z.string().datetime().optional(),
    sampleSize: z.coerce.number().int().min(1).optional()
  })
  .superRefine((data, ctx) => {
    if (data.dateRangeStart && data.dateRangeEnd) {
      const start = new Date(data.dateRangeStart);
      const end = new Date(data.dateRangeEnd);
      if (end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "结束日期必须晚于开始日期",
          path: ["dateRangeEnd"]
        });
      }
    }
  });

const researchProjectSchema = z
  .object({
    name: z.string().min(2, "项目名称至少2个字符"),
    description: z.string().min(10, "项目描述至少10个字符"),
    institution: z.string().min(2, "机构名称至少2个字符"),
    ethicsApprovalNo: z.string().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    multiCenter: z.boolean().optional(),
    centerLocations: z.string().optional(),
    dataRequirements: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate) {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      if (end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "结束日期必须晚于开始日期",
          path: ["endDate"]
        });
      }
    }
  });

const agreementSignSchema = z.object({
  termsAccepted: z.boolean(),
  legalReview: z.boolean().optional()
});

const exportQuerySchema = z
  .object({
    dataType: z.enum(["sleepRecords", "sleepAssessments", "all"]),
    dateRangeStart: z.string().datetime().optional(),
    dateRangeEnd: z.string().datetime().optional(),
    format: z.enum(["json", "csv"]).default("json")
  })
  .superRefine((data, ctx) => {
    if (data.dateRangeStart && data.dateRangeEnd) {
      const start = new Date(data.dateRangeStart);
      const end = new Date(data.dateRangeEnd);
      if (end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "结束日期必须晚于开始日期",
          path: ["dateRangeEnd"]
        });
      }
    }
  });

const projectStatusSchema = z.object({
  status: z.nativeEnum(ResearchStatus, { errorMap: () => ({ message: "项目状态不正确" }) })
});

const rejectRequestSchema = z.object({
  rejectionReason: z.string().min(5, "拒绝原因至少5个字符")
});

const auditQuerySchema = z.object({
  actorId: z.coerce.number().int().optional(),
  action: z.nativeEnum(AuditAction).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0)
});

const idParamSchema = z.object({
  id: z.coerce.number().int().min(1, "ID必须大于0")
});

router.use(requireAuth);

router.get("/profile", requireRole([Role.RESEARCHER]), async (req, res) => {
  const profile = await prisma.researcherProfile.findUnique({
    where: { userId: req.auth!.userId },
    include: { user: { select: { name: true, email: true } } }
  });
  res.json(profile);
});

router.post(
  "/profile",
  requireRole([Role.RESEARCHER, Role.ADMIN]),
  validateBody(researcherProfileSchema),
  async (req, res) => {
    const data = req.body as z.infer<typeof researcherProfileSchema>;

    const existing = await prisma.researcherProfile.findUnique({
      where: { userId: req.auth!.userId }
    });

    let profile;
    if (existing) {
      profile = await prisma.researcherProfile.update({
        where: { userId: req.auth!.userId },
        data
      });
    } else {
      profile = await prisma.researcherProfile.create({
        data: {
          ...data,
          userId: req.auth!.userId
        }
      });
    }

    await auditService.log(req, AuditAction.PROFILE_UPDATE, "ResearcherProfile", profile.id);
    res.json({ message: "研究者资料已保存", data: profile });
  }
);

router.get("/projects", requireRole([Role.RESEARCHER, Role.ADMIN]), async (req, res) => {
  const projects = await prisma.researchProject.findMany({
    where: {
      OR: [
        { leadResearcherId: req.auth!.userId },
        { members: { some: { researcherId: req.auth!.userId } } }
      ]
    },
    include: {
      leadResearcher: { select: { name: true } },
      members: { include: { researcher: { select: { user: { select: { name: true } } } } } }
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(projects);
});

router.post(
  "/projects",
  requireRole([Role.RESEARCHER]),
  validateBody(researchProjectSchema),
  async (req, res) => {
    const researcher = await prisma.researcherProfile.findUnique({
      where: { userId: req.auth!.userId }
    });

    if (!researcher) {
      throw new HttpError(400, "请先完善研究者资料");
    }

    const data = req.body as z.infer<typeof researchProjectSchema>;
    const project = await prisma.researchProject.create({
      data: {
        ...data,
        leadResearcherId: req.auth!.userId,
        startDate: data.startDate ? new Date(data.startDate) : undefined,
        endDate: data.endDate ? new Date(data.endDate) : undefined
      }
    });

    await prisma.researchProjectMember.create({
      data: {
        projectId: project.id,
        researcherId: researcher.id,
        role: "Principal Investigator"
      }
    });

    await auditService.log(req, AuditAction.PROFILE_UPDATE, "ResearchProject", project.id, "创建研究项目");
    res.status(201).json({ message: "研究项目已创建", data: project });
  }
);

router.put(
  "/projects/:id/status",
  requireRole([Role.ADMIN]),
  validateParams(idParamSchema),
  validateBody(projectStatusSchema),
  async (req, res) => {
    const projectId = Number(req.params.id);
    const { status } = req.body as z.infer<typeof projectStatusSchema>;

    const project = await prisma.researchProject.update({
      where: { id: projectId },
      data: { status: status as ResearchStatus }
    });

    await auditService.log(req, AuditAction.STATUS_CHANGE, "ResearchProject", project.id, `状态更新为 ${status}`);
    res.json({ message: "项目状态已更新", data: project });
  }
);

router.get("/requests", requireRole([Role.RESEARCHER, Role.ADMIN]), async (req, res) => {
  let where: any = {};

  if (req.auth!.role === Role.RESEARCHER) {
    const researcher = await prisma.researcherProfile.findUnique({
      where: { userId: req.auth!.userId }
    });
    if (!researcher) {
      return res.json([]);
    }
    where.researcherId = researcher.id;
  }

  const requests = await prisma.dataAccessRequest.findMany({
    where,
    include: {
      researcher: { include: { user: { select: { name: true } } } },
      project: { select: { name: true } },
      approvedBy: { select: { name: true } }
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(requests);
});

router.post(
  "/requests",
  requireRole([Role.RESEARCHER]),
  validateBody(dataAccessRequestSchema),
  async (req, res) => {
    const researcher = await prisma.researcherProfile.findUnique({
      where: { userId: req.auth!.userId }
    });

    if (!researcher) {
      throw new HttpError(400, "请先完善研究者资料");
    }

    const data = req.body as z.infer<typeof dataAccessRequestSchema>;
    const request = await prisma.dataAccessRequest.create({
      data: {
        ...data,
        researcherId: researcher.id,
        dateRangeStart: data.dateRangeStart ? new Date(data.dateRangeStart) : undefined,
        dateRangeEnd: data.dateRangeEnd ? new Date(data.dateRangeEnd) : undefined
      }
    });

    await prisma.dataUsageAgreement.create({
      data: {
        requestId: request.id,
        researcherId: researcher.id,
        projectId: data.projectId,
        agreementContent: "Standard Data Usage Agreement...",
        version: "1.0"
      }
    });

    await auditService.log(req, AuditAction.DATA_REQUEST, "DataAccessRequest", request.id);
    res.status(201).json({ message: "数据访问申请已提交", data: request });
  }
);

router.put(
  "/requests/:id/approve",
  requireRole([Role.ADMIN]),
  validateParams(idParamSchema),
  async (req, res) => {
    const requestId = Number(req.params.id);
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 6);

    const request = await prisma.dataAccessRequest.update({
      where: { id: requestId },
      data: {
        status: RequestStatus.APPROVED,
        approvedById: req.auth!.userId,
        approvedAt: new Date(),
        expiresAt
      }
    });

    await prisma.dataUsageAgreement.updateMany({
      where: { requestId },
      data: { status: AgreementStatus.ACTIVE, expiresAt }
    });

    await auditService.log(req, AuditAction.STATUS_CHANGE, "DataAccessRequest", request.id, "申请已批准");
    res.json({ message: "数据访问申请已批准", data: request });
  }
);

router.put(
  "/requests/:id/reject",
  requireRole([Role.ADMIN]),
  validateParams(idParamSchema),
  validateBody(rejectRequestSchema),
  async (req, res) => {
    const requestId = Number(req.params.id);
    const { rejectionReason } = req.body as z.infer<typeof rejectRequestSchema>;

    const request = await prisma.dataAccessRequest.update({
      where: { id: requestId },
      data: {
        status: RequestStatus.REJECTED,
        rejectionReason
      }
    });

    await auditService.log(req, AuditAction.STATUS_CHANGE, "DataAccessRequest", request.id, `申请已拒绝: ${rejectionReason}`);
    res.json({ message: "数据访问申请已拒绝", data: request });
  }
);

router.get("/agreements", requireRole([Role.RESEARCHER, Role.ADMIN]), async (req, res) => {
  let where: any = {};

  if (req.auth!.role === Role.RESEARCHER) {
    const researcher = await prisma.researcherProfile.findUnique({
      where: { userId: req.auth!.userId }
    });
    if (!researcher) return res.json([]);
    where.researcherId = researcher.id;
  }

  const agreements = await prisma.dataUsageAgreement.findMany({
    where,
    include: {
      researcher: { include: { user: { select: { name: true } } } },
      request: { select: { requestPurpose: true } }
    },
    orderBy: { createdAt: "desc" }
  });
  res.json(agreements);
});

router.post(
  "/agreements/:id/sign",
  requireRole([Role.RESEARCHER]),
  validateParams(idParamSchema),
  validateBody(agreementSignSchema),
  async (req, res) => {
    const agreementId = Number(req.params.id);
    const { termsAccepted, legalReview } = req.body;

    if (!termsAccepted) {
      throw new HttpError(400, "必须接受使用条款");
    }

    const agreement = await prisma.dataUsageAgreement.update({
      where: { id: agreementId },
      data: {
        termsAccepted,
        legalReview: legalReview ?? false,
        status: AgreementStatus.SIGNED,
        signedAt: new Date()
      }
    });

    await auditService.log(req, AuditAction.AGREEMENT_SIGN, "DataUsageAgreement", agreement.id);
    res.json({ message: "数据使用协议已签署", data: agreement });
  }
);

router.get(
  "/data/export",
  requireRole([Role.RESEARCHER, Role.ADMIN]),
  validateQuery(exportQuerySchema),
  async (req, res) => {
    if (req.auth!.role === Role.RESEARCHER) {
      const researcher = await prisma.researcherProfile.findUnique({
        where: { userId: req.auth!.userId }
      });

      if (!researcher?.isVerified) {
        throw new HttpError(403, "研究者账号未验证");
      }

      const activeRequest = await prisma.dataAccessRequest.findFirst({
        where: {
          researcherId: researcher.id,
          status: RequestStatus.APPROVED,
          expiresAt: { gt: new Date() }
        }
      });

      if (!activeRequest) {
        throw new HttpError(403, "无有效数据访问权限");
      }
    }

    const query = req.query as z.infer<typeof exportQuerySchema>;
    const dateFilter: any = {};
    if (query.dateRangeStart) dateFilter.gte = new Date(query.dateRangeStart);
    if (query.dateRangeEnd) dateFilter.lte = new Date(query.dateRangeEnd);

    let result: any = {};

    if (query.dataType === "sleepRecords" || query.dataType === "all") {
      const records = await prisma.sleepRecord.findMany({
        where: Object.keys(dateFilter).length ? { createdAt: dateFilter } : {},
        take: 10000
      });
      result.sleepRecords = anonymizationService.anonymizeSleepRecords(records as any);
    }

    if (query.dataType === "sleepAssessments" || query.dataType === "all") {
      const assessments = await prisma.sleepAssessment.findMany({
        where: Object.keys(dateFilter).length ? { createdAt: dateFilter } : {},
        take: 10000
      });
      result.sleepAssessments = anonymizationService.anonymizeSleepAssessments(assessments as any);
    }

    await auditService.log(
      req,
      AuditAction.DATA_EXPORT,
      "AnonymizedData",
      undefined,
      `导出 ${query.dataType} 格式: ${query.format}`
    );

    res.setHeader("Content-Disposition", `attachment; filename=research-data-${Date.now()}.${query.format}`);

    if (query.format === "csv") {
      res.json(result);
    } else {
      res.json(result);
    }
  }
);

router.get("/audit/logs", requireRole([Role.ADMIN]), validateQuery(auditQuerySchema), async (req, res) => {
  const { actorId, action, startDate, endDate, limit, offset } = req.query as z.infer<typeof auditQuerySchema>;

  const logs = await auditService.getLogs(
    actorId ? Number(actorId) : undefined,
    action as AuditAction | undefined,
    startDate ? new Date(startDate as string) : undefined,
    endDate ? new Date(endDate as string) : undefined,
    Number(limit),
    Number(offset)
  );

  res.json(logs);
});

router.get("/api/access", requireRole([Role.RESEARCHER]), async (req, res) => {
  const researcher = await prisma.researcherProfile.findUnique({
    where: { userId: req.auth!.userId }
  });

  if (!researcher?.isVerified) {
    throw new HttpError(403, "研究者账号未验证");
  }

  const activeAccess = await prisma.dataAccessRequest.findFirst({
    where: {
      researcherId: researcher.id,
      status: RequestStatus.APPROVED,
      expiresAt: { gt: new Date() }
    },
    orderBy: { createdAt: "desc" }
  });

  if (!activeAccess) {
    throw new HttpError(403, "无有效API访问权限");
  }

  res.json({
    message: "API访问已授权",
    access: {
      expiresAt: activeAccess.expiresAt,
      dataTypes: activeAccess.dataTypes,
      rateLimit: "100 requests per hour"
    }
  });
});

export default router;
