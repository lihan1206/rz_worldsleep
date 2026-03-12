import { RiskLevel } from "@prisma/client";

export function computeAssessment(qList: number[]): { totalScore: number; riskLevel: RiskLevel; suggestion: string } {
  const totalScore = qList.reduce((sum, item) => sum + item, 0);

  if (totalScore <= 7) {
    return {
      totalScore,
      riskLevel: RiskLevel.LOW,
      suggestion: "当前睡眠风险较低，建议保持规律作息并持续记录睡眠日记。"
    };
  }

  if (totalScore <= 14) {
    return {
      totalScore,
      riskLevel: RiskLevel.MEDIUM,
      suggestion: "建议执行 2 周睡眠限制与放松训练，并每周复评一次。"
    };
  }

  return {
    totalScore,
    riskLevel: RiskLevel.HIGH,
    suggestion: "睡眠风险较高，建议尽快预约医生进行个性化干预评估。"
  };
}
