import { PlanStatus, Role, TaskType } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";

const router = Router();

const createPlanSchema = z.object({
  userId: z.coerce.number().int().positive(),
  title: z.string().min(4, "计划标题至少 4 个字符"),
  description: z.string().min(8, "计划描述至少 8 个字符"),
  startDate: z.string().datetime({ message: "开始时间格式不正确" }),
  endDate: z.string().datetime({ message: "结束时间格式不正确" }).optional(),
  tasks: z
    .array(
      z.object({
        title: z.string().min(2, "任务标题至少 2 个字符"),
        taskType: z.nativeEnum(TaskType),
        dueDate: z.string().datetime({ message: "任务截止时间格式不正确" }).optional(),
        notes: z.string().optional()
      })
    )
    .min(1, "至少创建 1 条任务")
});

const completeTaskSchema = z.object({
  completed: z.boolean().default(true),
  notes: z.string().max(2000).optional()
});

router.post("/", requireAuth, requireRole([Role.DOCTOR, Role.ADMIN]), validateBody(createPlanSchema), async (req, res) => {
  const { userId, title, description, startDate, endDate, tasks } = req.body;

  const patient = await prisma.user.findUnique({ where: { id: userId } });
  if (!patient || patient.role !== Role.USER) {
    throw new HttpError(404, "患者不存在");
  }

  const data = await prisma.interventionPlan.create({
    data: {
      userId,
      createdById: req.auth!.userId,
      title,
      description,
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : null,
      tasks: {
        create: tasks.map((task: { title: string; taskType: TaskType; dueDate?: string; notes?: string }) => ({
          title: task.title,
          taskType: task.taskType,
          dueDate: task.dueDate ? new Date(task.dueDate) : null,
          notes: task.notes
        }))
      }
    },
    include: {
      tasks: true,
      user: {
        select: {
          id: true,
          name: true,
          phone: true
        }
      }
    }
  });

  res.status(201).json({ message: "干预计划创建成功", data });
});

router.get("/me", requireAuth, async (req, res) => {
  const data = await prisma.interventionPlan.findMany({
    where: {
      userId: req.auth!.userId,
      status: {
        in: [PlanStatus.ACTIVE, PlanStatus.PAUSED, PlanStatus.FINISHED]
      }
    },
    orderBy: { createdAt: "desc" },
    include: {
      tasks: {
        orderBy: { createdAt: "asc" }
      },
      createdBy: {
        select: {
          id: true,
          name: true,
          role: true
        }
      }
    }
  });

  res.json(data);
});

router.patch("/tasks/:id", requireAuth, validateBody(completeTaskSchema), async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    throw new HttpError(400, "任务ID不合法");
  }

  const task = await prisma.interventionTask.findUnique({
    where: { id },
    include: { plan: true }
  });

  if (!task) {
    throw new HttpError(404, "任务不存在");
  }

  const currentRole = req.auth!.role;
  const currentUserId = req.auth!.userId;
  const canModify = task.plan.userId === currentUserId || currentRole === Role.DOCTOR || currentRole === Role.ADMIN;

  if (!canModify) {
    throw new HttpError(403, "无权限修改该任务");
  }

  const data = await prisma.interventionTask.update({
    where: { id },
    data: {
      completed: req.body.completed,
      notes: req.body.notes ?? task.notes,
      completedAt: req.body.completed ? new Date() : null
    }
  });

  res.json({ message: "任务状态已更新", data });
});

export default router;
