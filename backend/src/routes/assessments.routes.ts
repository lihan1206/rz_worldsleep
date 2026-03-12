import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { computeAssessment } from "../services/assessment.js";

const router = Router();

const assessmentSchema = z.object({
  q1: z.coerce.number().int().min(0).max(3),
  q2: z.coerce.number().int().min(0).max(3),
  q3: z.coerce.number().int().min(0).max(3),
  q4: z.coerce.number().int().min(0).max(3),
  q5: z.coerce.number().int().min(0).max(3),
  q6: z.coerce.number().int().min(0).max(3),
  q7: z.coerce.number().int().min(0).max(3)
});

router.post("/", requireAuth, validateBody(assessmentSchema), async (req, res) => {
  const { q1, q2, q3, q4, q5, q6, q7 } = req.body;
  const result = computeAssessment([q1, q2, q3, q4, q5, q6, q7]);

  const data = await prisma.sleepAssessment.create({
    data: {
      userId: req.auth!.userId,
      q1,
      q2,
      q3,
      q4,
      q5,
      q6,
      q7,
      totalScore: result.totalScore,
      riskLevel: result.riskLevel,
      suggestion: result.suggestion
    }
  });

  res.status(201).json({
    message: "评估提交成功",
    data
  });
});

router.get("/me", requireAuth, async (req, res) => {
  const data = await prisma.sleepAssessment.findMany({
    where: { userId: req.auth!.userId },
    orderBy: { createdAt: "desc" }
  });

  res.json(data);
});

export default router;
