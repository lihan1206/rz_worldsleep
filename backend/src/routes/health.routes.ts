import { Router } from "express";
import { prisma } from "../config/prisma.js";
import { redis } from "../config/redis.js";

const router = Router();

router.get("/", async (_req, res) => {
  await prisma.user.count();

  let redisStatus = "未连接";
  try {
    if (redis.status !== "ready") {
      await redis.connect();
    }
    await redis.ping();
    redisStatus = "正常";
  } catch {
    redisStatus = "异常";
  }

  res.json({
    message: "服务健康",
    database: "正常",
    redis: redisStatus,
    timestamp: new Date().toISOString()
  });
});

export default router;
