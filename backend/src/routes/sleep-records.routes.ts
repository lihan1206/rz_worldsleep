import { DataSource } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";

const router = Router();

const recordSchema = z
  .object({
    sleepStart: z.string().datetime({ message: "入睡时间格式不正确" }),
    sleepEnd: z.string().datetime({ message: "醒来时间格式不正确" }),
    qualityScore: z.coerce.number().int().min(0).max(100),
    noiseLevel: z.coerce.number().int().min(0).max(120).optional(),
    temperature: z.coerce.number().min(10).max(45).optional(),
    humidity: z.coerce.number().min(0).max(100).optional(),
    lightLevel: z.coerce.number().int().min(0).max(1000).optional(),
    caffeineIntake: z.coerce.number().int().min(0).max(20).optional(),
    alcoholIntake: z.coerce.number().int().min(0).max(20).optional(),
    exerciseMinutes: z.coerce.number().int().min(0).max(300).optional(),
    source: z.nativeEnum(DataSource).optional()
  })
  .superRefine((data, ctx) => {
    const start = new Date(data.sleepStart);
    const end = new Date(data.sleepEnd);
    if (end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "醒来时间必须晚于入睡时间",
        path: ["sleepEnd"]
      });
    }
  });

type SleepRecordInput = z.infer<typeof recordSchema>;

router.post("/", requireAuth, validateBody(recordSchema), async (req, res) => {
  const payload = req.body as SleepRecordInput;
  const sleepStart = new Date(payload.sleepStart);
  const sleepEnd = new Date(payload.sleepEnd);
  const durationHours = Number(((sleepEnd.getTime() - sleepStart.getTime()) / 3600000).toFixed(1));

  const data = await prisma.sleepRecord.create({
    data: {
      userId: req.auth!.userId,
      sleepStart,
      sleepEnd,
      durationHours,
      qualityScore: payload.qualityScore,
      noiseLevel: payload.noiseLevel,
      temperature: payload.temperature,
      humidity: payload.humidity,
      lightLevel: payload.lightLevel,
      caffeineIntake: payload.caffeineIntake,
      alcoholIntake: payload.alcoholIntake,
      exerciseMinutes: payload.exerciseMinutes,
      source: payload.source ?? DataSource.MANUAL
    }
  });

  res.status(201).json({ message: "睡眠记录已保存", data });
});

router.get("/me", requireAuth, async (req, res) => {
  const data = await prisma.sleepRecord.findMany({
    where: { userId: req.auth!.userId },
    orderBy: { sleepStart: "desc" }
  });

  res.json(data);
});

router.delete("/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    throw new HttpError(400, "记录ID不合法");
  }

  const record = await prisma.sleepRecord.findUnique({ where: { id } });
  if (!record || record.userId !== req.auth!.userId) {
    throw new HttpError(404, "睡眠记录不存在");
  }

  await prisma.sleepRecord.delete({ where: { id } });
  res.json({ message: "睡眠记录已删除" });
});

export default router;
