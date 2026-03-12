import bcrypt from "bcryptjs";
import { PrismaClient, Role, RiskLevel, TaskType } from "@prisma/client";
const prisma = new PrismaClient();
async function main() {
    const passwordHash = await bcrypt.hash("123456", 10);
    const admin = await prisma.user.upsert({
        where: { phone: "13800000000" },
        update: {},
        create: {
            phone: "13800000000",
            email: "admin@worldsleep.cn",
            passwordHash,
            name: "系统管理员",
            age: 35,
            gender: "男",
            role: Role.ADMIN,
            medicalHistory: "无",
            allergyHistory: "无"
        }
    });
    const doctor = await prisma.user.upsert({
        where: { phone: "13800000001" },
        update: {},
        create: {
            phone: "13800000001",
            email: "doctor@worldsleep.cn",
            passwordHash,
            name: "李医生",
            age: 42,
            gender: "女",
            role: Role.DOCTOR,
            medicalHistory: "睡眠医学专科",
            allergyHistory: "无"
        }
    });
    const user = await prisma.user.upsert({
        where: { phone: "13800000002" },
        update: {},
        create: {
            phone: "13800000002",
            email: "user@worldsleep.cn",
            passwordHash,
            name: "王小明",
            age: 29,
            gender: "男",
            role: Role.USER,
            medicalHistory: "偶发性失眠",
            allergyHistory: "青霉素过敏"
        }
    });
    const assessmentCount = await prisma.sleepAssessment.count({ where: { userId: user.id } });
    if (assessmentCount === 0) {
        await prisma.sleepAssessment.create({
            data: {
                userId: user.id,
                q1: 2,
                q2: 2,
                q3: 1,
                q4: 2,
                q5: 1,
                q6: 2,
                q7: 2,
                totalScore: 12,
                riskLevel: RiskLevel.MEDIUM,
                suggestion: "建议进行 2 周睡眠限制训练，并加入睡前呼吸练习。"
            }
        });
    }
    const recordCount = await prisma.sleepRecord.count({ where: { userId: user.id } });
    if (recordCount === 0) {
        const base = new Date();
        for (let i = 0; i < 5; i += 1) {
            const sleepStart = new Date(base.getTime() - (i + 1) * 86400000);
            sleepStart.setHours(23, 30, 0, 0);
            const sleepEnd = new Date(sleepStart.getTime() + (6 + Math.random()) * 3600000);
            await prisma.sleepRecord.create({
                data: {
                    userId: user.id,
                    sleepStart,
                    sleepEnd,
                    durationHours: Number(((sleepEnd.getTime() - sleepStart.getTime()) / 3600000).toFixed(1)),
                    qualityScore: 65 + i,
                    noiseLevel: 35,
                    temperature: 24,
                    humidity: 52,
                    lightLevel: 20,
                    caffeineIntake: 1,
                    alcoholIntake: 0,
                    exerciseMinutes: 20
                }
            });
        }
    }
    const planCount = await prisma.interventionPlan.count({ where: { userId: user.id } });
    if (planCount === 0) {
        await prisma.interventionPlan.create({
            data: {
                userId: user.id,
                createdById: doctor.id,
                title: "WST-I 两周基础干预计划",
                description: "结合 CBT-I、放松训练与睡眠卫生教育，逐步稳定入睡节律。",
                startDate: new Date(),
                tasks: {
                    create: [
                        {
                            title: "睡前 10 分钟腹式呼吸",
                            taskType: TaskType.BREATHING,
                            dueDate: new Date(Date.now() + 86400000)
                        },
                        {
                            title: "填写昨夜睡眠日记",
                            taskType: TaskType.DIARY,
                            dueDate: new Date(Date.now() + 2 * 86400000)
                        },
                        {
                            title: "完成 CBT-I 认知重建练习",
                            taskType: TaskType.CBTI,
                            dueDate: new Date(Date.now() + 3 * 86400000)
                        }
                    ]
                }
            }
        });
    }
    const noteCount = await prisma.doctorNote.count({ where: { patientId: user.id } });
    if (noteCount === 0) {
        await prisma.doctorNote.create({
            data: {
                doctorId: doctor.id,
                patientId: user.id,
                note: "患者入睡潜伏期较长，建议先固定起床时间，再逐步提前入睡时间。"
            }
        });
    }
    await prisma.user.update({
        where: { id: admin.id },
        data: { medicalHistory: "系统账号" }
    });
}
main()
    .catch(async (error) => {
    throw error;
})
    .finally(async () => {
    await prisma.$disconnect();
});
