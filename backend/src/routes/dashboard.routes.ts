import { Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/me", requireAuth, async (req, res) => {
  const { userId, role } = req.auth!;

  if (role === Role.USER) {
    const [assessmentCount, recordCount, latestAssessment, avgDurationData, pendingTasks] = await Promise.all([
      prisma.sleepAssessment.count({ where: { userId } }),
      prisma.sleepRecord.count({ where: { userId } }),
      prisma.sleepAssessment.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } }),
      prisma.sleepRecord.aggregate({
        where: { userId },
        _avg: { durationHours: true, qualityScore: true }
      }),
      prisma.interventionTask.count({ where: { plan: { userId }, completed: false } })
    ]);

    res.json({
      role,
      overview: {
        assessmentCount,
        recordCount,
        pendingTasks,
        latestRiskLevel: latestAssessment?.riskLevel ?? null,
        avgDurationHours: Number((avgDurationData._avg.durationHours ?? 0).toFixed(2)),
        avgQualityScore: Number((avgDurationData._avg.qualityScore ?? 0).toFixed(2))
      }
    });
    return;
  }

  const [patientCount, planCount, highRiskCount, pendingTaskCount] = await Promise.all([
    prisma.user.count({ where: { role: Role.USER } }),
    prisma.interventionPlan.count(),
    prisma.sleepAssessment.count({ where: { riskLevel: "HIGH" } }),
    prisma.interventionTask.count({ where: { completed: false } })
  ]);

  res.json({
    role,
    overview: {
      patientCount,
      planCount,
      highRiskCount,
      pendingTaskCount
    }
  });
});

export default router;
