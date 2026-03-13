import crypto from "crypto";

/**
 * 匿名化级别
 */
export enum AnonymizationLevel {
  NONE = "NONE",         // 不匿名化
  STANDARD = "STANDARD", // 标准匿名化
  STRICT = "STRICT",     // 严格匿名化
}

/**
 * 睡眠记录数据接口
 */
interface SleepRecord {
  id: number;
  userId: number;
  sleepStart: Date;
  sleepEnd: Date;
  durationHours: number;
  qualityScore: number;
  noiseLevel?: number | null;
  temperature?: number | null;
  humidity?: number | null;
  lightLevel?: number | null;
  caffeineIntake?: number | null;
  alcoholIntake?: number | null;
  exerciseMinutes?: number | null;
  source: string;
  createdAt: Date;
}

/**
 * 睡眠评估数据接口
 */
interface SleepAssessment {
  id: number;
  userId: number;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
  totalScore: number;
  riskLevel: string;
  suggestion: string;
  createdAt: Date;
}

/**
 * 用户数据接口
 */
interface UserData {
  id: number;
  age?: number | null;
  gender?: string | null;
  createdAt: Date;
}

/**
 * 匿名化工具类
 * 符合HIPAA/GDPR标准的匿名化处理
 */
export class AnonymizationService {
  private static readonly SALT = process.env.ANONYMIZATION_SALT || "default-salt-change-in-production";

  /**
   * 生成用户假名ID
   * 使用HMAC-SHA256生成不可逆的假名
   */
  static generatePseudonym(userId: number): string {
    const hmac = crypto.createHmac("sha256", this.SALT);
    hmac.update(userId.toString());
    return hmac.digest("hex").substring(0, 16);
  }

  /**
   * 对年龄进行泛化处理
   */
  static generalizeAge(age: number | null | undefined, level: AnonymizationLevel): string | null {
    if (age === null || age === undefined) return null;

    switch (level) {
      case AnonymizationLevel.STANDARD:
        // 10岁区间
        const lower = Math.floor(age / 10) * 10;
        return `${lower}-${lower + 9}`;
      case AnonymizationLevel.STRICT:
        // 20岁区间
        const strictLower = Math.floor(age / 20) * 20;
        return `${strictLower}-${strictLower + 19}`;
      default:
        return age.toString();
    }
  }

  /**
   * 对时间进行泛化处理
   */
  static generalizeDateTime(date: Date, level: AnonymizationLevel): Date | string {
    switch (level) {
      case AnonymizationLevel.STANDARD:
        // 保留到小时，移除分钟和秒
        const standardDate = new Date(date);
        standardDate.setMinutes(0, 0, 0);
        return standardDate;
      case AnonymizationLevel.STRICT:
        // 只保留日期
        return date.toISOString().split("T")[0];
      default:
        return date;
    }
  }

  /**
   * 添加差分隐私噪声
   */
  static addNoise(value: number, epsilon: number = 1.0): number {
    // 使用拉普拉斯机制添加噪声
    const scale = 1 / epsilon;
    const u = Math.random() - 0.5;
    const noise = -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
    return value + noise;
  }

  /**
   * 匿名化睡眠记录
   */
  static anonymizeSleepRecord(
    record: SleepRecord,
    level: AnonymizationLevel
  ): Partial<SleepRecord> & { pseudonym: string } {
    const pseudonym = this.generatePseudonym(record.userId);

    if (level === AnonymizationLevel.NONE) {
      return { ...record, pseudonym };
    }

    const anonymized: any = {
      pseudonym,
      durationHours: record.durationHours,
      qualityScore: record.qualityScore,
      source: record.source,
    };

    // 时间泛化
    anonymized.sleepStart = this.generalizeDateTime(record.sleepStart, level);
    anonymized.sleepEnd = this.generalizeDateTime(record.sleepEnd, level);

    if (level === AnonymizationLevel.STANDARD) {
      // 标准级别：保留环境数据但添加轻微噪声
      anonymized.noiseLevel = record.noiseLevel !== null && record.noiseLevel !== undefined
        ? Math.round(this.addNoise(record.noiseLevel, 2.0))
        : null;
      anonymized.temperature = record.temperature !== null && record.temperature !== undefined
        ? parseFloat(this.addNoise(record.temperature, 2.0).toFixed(1))
        : null;
      anonymized.humidity = record.humidity !== null && record.humidity !== undefined
        ? Math.round(this.addNoise(record.humidity, 2.0))
        : null;
      anonymized.lightLevel = record.lightLevel !== null && record.lightLevel !== undefined
        ? Math.round(this.addNoise(record.lightLevel, 2.0))
        : null;
      anonymized.caffeineIntake = record.caffeineIntake;
      anonymized.alcoholIntake = record.alcoholIntake;
      anonymized.exerciseMinutes = record.exerciseMinutes;
    } else if (level === AnonymizationLevel.STRICT) {
      // 严格级别：移除敏感环境数据
      // 只保留睡眠时长和质量评分
      // 移除：noiseLevel, temperature, humidity, lightLevel
      // 移除：caffeineIntake, alcoholIntake, exerciseMinutes
    }

    return anonymized;
  }

  /**
   * 匿名化睡眠评估
   */
  static anonymizeSleepAssessment(
    assessment: SleepAssessment,
    level: AnonymizationLevel
  ): Partial<SleepAssessment> & { pseudonym: string } {
    const pseudonym = this.generatePseudonym(assessment.userId);

    if (level === AnonymizationLevel.NONE) {
      return { ...assessment, pseudonym };
    }

    const anonymized: any = {
      pseudonym,
      totalScore: assessment.totalScore,
      riskLevel: assessment.riskLevel,
    };

    // 时间泛化
    anonymized.createdAt = this.generalizeDateTime(assessment.createdAt, level);

    if (level === AnonymizationLevel.STANDARD) {
      // 标准级别：保留各题得分
      anonymized.q1 = assessment.q1;
      anonymized.q2 = assessment.q2;
      anonymized.q3 = assessment.q3;
      anonymized.q4 = assessment.q4;
      anonymized.q5 = assessment.q5;
      anonymized.q6 = assessment.q6;
      anonymized.q7 = assessment.q7;
    }
    // 严格级别：只保留总分和风险等级

    return anonymized;
  }

  /**
   * 匿名化用户数据
   */
  static anonymizeUserData(
    user: UserData,
    level: AnonymizationLevel
  ): { pseudonym: string; ageGroup: string | null; gender: string | null } {
    const pseudonym = this.generatePseudonym(user.id);

    return {
      pseudonym,
      ageGroup: this.generalizeAge(user.age, level),
      gender: level === AnonymizationLevel.STRICT ? null : (user.gender ?? null),
    };
  }

  /**
   * 批量匿名化睡眠记录
   */
  static anonymizeSleepRecords(
    records: SleepRecord[],
    level: AnonymizationLevel
  ): Array<Partial<SleepRecord> & { pseudonym: string }> {
    return records.map(record => this.anonymizeSleepRecord(record, level));
  }

  /**
   * 批量匿名化睡眠评估
   */
  static anonymizeSleepAssessments(
    assessments: SleepAssessment[],
    level: AnonymizationLevel
  ): Array<Partial<SleepAssessment> & { pseudonym: string }> {
    return assessments.map(assessment => this.anonymizeSleepAssessment(assessment, level));
  }

  /**
   * 检查数据是否满足k-匿名性
   * k-匿名性要求：每个等价类中至少有k条记录
   */
  static checkKAnonymity(
    records: Array<{ pseudonym: string; [key: string]: any }>,
    k: number,
    quasiIdentifiers: string[]
  ): { isAnonymous: boolean; violations: number } {
    const groups = new Map<string, number>();

    for (const record of records) {
      const key = quasiIdentifiers.map(qi => record[qi]).join("|");
      groups.set(key, (groups.get(key) || 0) + 1);
    }

    let violations = 0;
    for (const count of groups.values()) {
      if (count < k) {
        violations++;
      }
    }

    return {
      isAnonymous: violations === 0,
      violations,
    };
  }

  /**
   * 验证匿名化结果
   * 确保关键标识符已被移除或转换
   */
  static validateAnonymization(data: any): { valid: boolean; issues: string[] } {
    const issues: string[] = [];
    const sensitiveFields = ["userId", "phone", "email", "name", "address"];

    for (const field of sensitiveFields) {
      if (field in data && data[field] !== undefined && data[field] !== null) {
        issues.push(`敏感字段 '${field}' 未被匿名化`);
      }
    }

    // 检查是否包含假名
    if (!data.pseudonym) {
      issues.push("缺少假名字段 'pseudonym'");
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  }
}

export default AnonymizationService;
