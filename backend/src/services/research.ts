import { prisma } from "../config/prisma.js";
import type { SleepRecord, SleepAssessment, User } from "@prisma/client";
import crypto from "crypto";

export interface AnonymizedSleepRecord {
  anonymousId: string;
  ageGroup: string;
  gender: string;
  sleepStartHour: number;
  sleepEndHour: number;
  durationHours: number;
  qualityScore: number;
  noiseLevel: number | null;
  temperature: number | null;
  humidity: number | null;
  lightLevel: number | null;
  caffeineIntake: number | null;
  alcoholIntake: number | null;
  exerciseMinutes: number | null;
  createdAt: Date;
}

export interface AnonymizedAssessment {
  anonymousId: string;
  ageGroup: string;
  gender: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
  totalScore: number;
  riskLevel: string;
  createdAt: Date;
}

function generateAnonymousId(userId: number, salt: string): string {
  return crypto.createHash("sha256").update(`${userId}-${salt}`).digest("hex").substring(0, 16);
}

function getAgeGroup(age: number | null): string {
  if (!age) return "unknown";
  if (age < 18) return "under_18";
  if (age < 25) return "18_24";
  if (age < 35) return "25_34";
  if (age < 45) return "35_44";
  if (age < 55) return "45_54";
  if (age < 65) return "55_64";
  return "65_plus";
}

function extractHour(date: Date): number {
  return new Date(date).getHours();
}

export class ResearchService {
  private static ANONYMIZATION_SALT = process.env.ANONYMIZATION_SALT || "default-salt-change-in-production";

  static async anonymizeSleepRecords(
    records: (SleepRecord & { user: User })[]
  ): Promise<AnonymizedSleepRecord[]> {
    return records.map((record) => ({
      anonymousId: generateAnonymousId(record.userId, this.ANONYMIZATION_SALT),
      ageGroup: getAgeGroup(record.user.age),
      gender: record.user.gender || "unknown",
      sleepStartHour: extractHour(record.sleepStart),
      sleepEndHour: extractHour(record.sleepEnd),
      durationHours: record.durationHours,
      qualityScore: record.qualityScore,
      noiseLevel: record.noiseLevel,
      temperature: record.temperature,
      humidity: record.humidity,
      lightLevel: record.lightLevel,
      caffeineIntake: record.caffeineIntake,
      alcoholIntake: record.alcoholIntake,
      exerciseMinutes: record.exerciseMinutes,
      createdAt: record.createdAt
    }));
  }

  static async anonymizeAssessments(
    assessments: (SleepAssessment & { user: User })[]
  ): Promise<AnonymizedAssessment[]> {
    return assessments.map((assessment) => ({
      anonymousId: generateAnonymousId(assessment.userId, this.ANONYMIZATION_SALT),
      ageGroup: getAgeGroup(assessment.user.age),
      gender: assessment.user.gender || "unknown",
      q1: assessment.q1,
      q2: assessment.q2,
      q3: assessment.q3,
      q4: assessment.q4,
      q5: assessment.q5,
      q6: assessment.q6,
      q7: assessment.q7,
      totalScore: assessment.totalScore,
      riskLevel: assessment.riskLevel,
      createdAt: assessment.createdAt
    }));
  }

  static async exportAnonymizedData(projectId: number, dataTypes: string[]) {
    const project = await prisma.researchProject.findUnique({
      where: { id: projectId },
      include: { dataAccesses: { where: { status: "APPROVED" } } }
    });

    if (!project) {
      throw new Error("研究项目不存在");
    }

    const result: Record<string, unknown[]> = {};

    if (dataTypes.includes("sleep_records")) {
      const records = await prisma.sleepRecord.findMany({
        include: { user: true },
        orderBy: { createdAt: "asc" }
      });
      result.sleepRecords = await this.anonymizeSleepRecords(records);
    }

    if (dataTypes.includes("sleep_assessments")) {
      const assessments = await prisma.sleepAssessment.findMany({
        include: { user: true },
        orderBy: { createdAt: "asc" }
      });
      result.assessments = await this.anonymizeAssessments(assessments);
    }

    return result;
  }

  static async validateDataAccess(requesterId: number, projectId: number): Promise<boolean> {
    const access = await prisma.dataAccessRequest.findFirst({
      where: {
        requesterId,
        projectId,
        status: "APPROVED",
        endDate: { gte: new Date() }
      }
    });
    return !!access;
  }

  static async logAudit(
    userId: number,
    action: string,
    resourceType: string,
    resourceId: number | null,
    details: string | null,
    ipAddress: string | null,
    userAgent: string | null,
    projectId: number | null = null
  ) {
    await prisma.auditLog.create({
      data: {
        userId,
        projectId,
        action: action as never,
        resourceType,
        resourceId,
        details,
        ipAddress,
        userAgent
      }
    });
  }
}
