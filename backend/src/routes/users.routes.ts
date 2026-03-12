import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";

const router = Router();

const profileSchema = z.object({
  name: z.string().min(2, "姓名至少 2 个字符").optional(),
  age: z.coerce.number().int().min(0).max(120).optional(),
  gender: z.string().max(16).optional(),
  medicalHistory: z.string().max(2000).optional(),
  allergyHistory: z.string().max(2000).optional()
});

const patientQuerySchema = z.object({
  keyword: z.string().optional()
});

const noteSchema = z.object({
  patientId: z.coerce.number().int().positive(),
  note: z.string().min(4, "随访内容至少 4 个字符")
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      age: true,
      gender: true,
      role: true,
      medicalHistory: true,
      allergyHistory: true,
      createdAt: true
    }
  });

  if (!user) {
    throw new HttpError(404, "用户不存在");
  }

  res.json(user);
});

router.put("/me", requireAuth, validateBody(profileSchema), async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.auth!.userId },
    data: req.body,
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      age: true,
      gender: true,
      role: true,
      medicalHistory: true,
      allergyHistory: true,
      updatedAt: true
    }
  });

  res.json({ message: "个人信息已更新", user });
});

router.get(
  "/patients",
  requireAuth,
  requireRole([Role.DOCTOR, Role.ADMIN]),
  validateQuery(patientQuerySchema),
  async (req, res) => {
    const { keyword } = req.query as { keyword?: string };
    const where = keyword
      ? {
          role: Role.USER,
          OR: [
            { name: { contains: keyword } },
            { phone: { contains: keyword } },
            { email: { contains: keyword } }
          ]
        }
      : { role: Role.USER };

    const patients = await prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        phone: true,
        age: true,
        gender: true,
        medicalHistory: true,
        allergyHistory: true,
        createdAt: true,
        _count: {
          select: {
            sleepAssessments: true,
            sleepRecords: true,
            plans: true
          }
        }
      }
    });

    res.json(patients);
  }
);

router.post("/doctor-notes", requireAuth, requireRole([Role.DOCTOR, Role.ADMIN]), validateBody(noteSchema), async (req, res) => {
  const { patientId, note } = req.body;

  const patient = await prisma.user.findUnique({ where: { id: patientId } });
  if (!patient || patient.role !== Role.USER) {
    throw new HttpError(404, "患者不存在");
  }

  const data = await prisma.doctorNote.create({
    data: {
      doctorId: req.auth!.userId,
      patientId,
      note
    }
  });

  res.status(201).json({ message: "随访记录已保存", data });
});

router.get("/doctor-notes/:patientId", requireAuth, requireRole([Role.DOCTOR, Role.ADMIN]), async (req, res) => {
  const patientId = Number(req.params.patientId);
  if (Number.isNaN(patientId)) {
    throw new HttpError(400, "患者ID不合法");
  }

  const notes = await prisma.doctorNote.findMany({
    where: { patientId },
    orderBy: { createdAt: "desc" },
    include: {
      doctor: {
        select: {
          id: true,
          name: true,
          role: true
        }
      }
    }
  });

  res.json(notes);
});

export default router;
