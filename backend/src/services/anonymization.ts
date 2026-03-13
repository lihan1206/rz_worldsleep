import { SleepRecord, SleepAssessment } from "@prisma/client";
import crypto from "crypto";

export interface AnonymizedUser {
  anonymousId: string;
  ageGroup: string;
  gender: string | null;
}

export interface AnonymizedSleepRecord {
  anonymousId: string;
  sleepStart: Date;
  sleepEnd: Date;
  durationHours: number;
  qualityScore: number;
  noiseLevel: number | null;
  temperature: number | null;
  humidity: number | null;
  lightLevel: number | null;
  caffeineIntake: number | null;
  alcoholIntake: number | null;
  exerciseMinutes: number | null;
  source: string;
}

export interface AnonymizedSleepAssessment {
  anonymousId: string;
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

export class AnonymizationService {
  private salt: string;

  constructor(salt?: string) {
    this.salt = salt || process.env.ANONYMIZATION_SALT || "default_salt_change_in_production";
  }

  private generateAnonymousId(userId: number): string {
    const data = `${userId}-${this.salt}`;
    return crypto.createHash("sha256").update(data).digest("hex").slice(0, 16);
  }

  private getAgeGroup(age: number | null): string {
    if (!age) return "UNKNOWN";
    if (age < 18) return "UNDER_18";
    if (age < 25) return "18-24";
    if (age < 35) return "25-34";
    if (age < 45) return "35-44";
    if (age < 55) return "45-54";
    if (age < 65) return "55-64";
    return "65_PLUS";
  }

  anonymizeUser(user: { id: number; age: number | null; gender: string | null }): AnonymizedUser {
    return {
      anonymousId: this.generateAnonymousId(user.id),
      ageGroup: this.getAgeGroup(user.age),
      gender: this.generalizeGender(user.gender)
    };
  }

  private generalizeGender(gender: string | null): string | null {
    if (!gender) return null;
    const normalized = gender.toLowerCase().trim();
    if (["male", "female", "other"].includes(normalized)) {
      return normalized;
    }
    return "OTHER";
  }

  anonymizeSleepRecord(record: SleepRecord & { userId: number }): AnonymizedSleepRecord {
    return {
      anonymousId: this.generateAnonymousId(record.userId),
      sleepStart: record.sleepStart,
      sleepEnd: record.sleepEnd,
      durationHours: this.generalizeFloat(record.durationHours),
      qualityScore: record.qualityScore,
      noiseLevel: record.noiseLevel,
      temperature: record.temperature ? this.generalizeFloat(record.temperature) : null,
      humidity: record.humidity,
      lightLevel: record.lightLevel,
      caffeineIntake: record.caffeineIntake,
      alcoholIntake: record.alcoholIntake,
      exerciseMinutes: record.exerciseMinutes,
      source: record.source
    };
  }

  anonymizeSleepAssessment(assessment: SleepAssessment & { userId: number }): AnonymizedSleepAssessment {
    return {
      anonymousId: this.generateAnonymousId(assessment.userId),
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
    };
  }

  private generalizeFloat(value: number): number {
    return Math.round(value * 10) / 10;
  }

  anonymizeSleepRecords(records: Array<SleepRecord & { userId: number }>): AnonymizedSleepRecord[] {
    return records.map(r => this.anonymizeSleepRecord(r));
  }

  anonymizeSleepAssessments(assessments: Array<SleepAssessment & { userId: number }>): AnonymizedSleepAssessment[] {
    return assessments.map(a => this.anonymizeSleepAssessment(a));
  }

  anonymizeBatch(
    records: Array<SleepRecord & { userId: number }>,
    assessments: Array<SleepAssessment & { userId: number }>
  ): { sleepRecords: AnonymizedSleepRecord[]; sleepAssessments: AnonymizedSleepAssessment[] } {
    const idMapping = new Map<number, string>();

    const anonymizedRecords = records.map(r => {
      if (!idMapping.has(r.userId)) {
        idMapping.set(r.userId, this.generateAnonymousId(r.userId));
      }
      const anonymousId = idMapping.get(r.userId)!;
      return {
        ...this.anonymizeSleepRecord(r),
        anonymousId
      };
    });

    const anonymizedAssessments = assessments.map(a => {
      if (!idMapping.has(a.userId)) {
        idMapping.set(a.userId, this.generateAnonymousId(a.userId));
      }
      const anonymousId = idMapping.get(a.userId)!;
      return {
        ...this.anonymizeSleepAssessment(a),
        anonymousId
      };
    });

    return {
      sleepRecords: anonymizedRecords,
      sleepAssessments: anonymizedAssessments
    };
  }

  isDataIdentifiable(data: any): boolean {
    const identifiers = [
      "name", "email", "phone", "id", "userId", "address",
      "ipAddress", "deviceId", "ssn", "passport"
    ];
    const keys = Object.keys(data).map(k => k.toLowerCase());
    return identifiers.some(id => keys.includes(id.toLowerCase()));
  }

  removeIdentifiers<T extends object>(data: T): Omit<T, "id" | "userId" | "name" | "email" | "phone"> {
    const { id, userId, name, email, phone, ...rest } = data as any;
    return rest;
  }
}

export const anonymizationService = new AnonymizationService();
