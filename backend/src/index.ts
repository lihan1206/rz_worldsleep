import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { redis } from "./config/redis.js";
import { logger } from "./logger.js";

async function bootstrap() {
  const app = createApp();

  try {
    await prisma.$connect();
    logger.info("数据库连接成功");
  } catch (error) {
    logger.error({ err: error }, "数据库连接失败");
    process.exit(1);
  }

  try {
    await redis.connect();
    logger.info("Redis 连接成功");
  } catch (error) {
    logger.warn({ err: error }, "Redis 连接失败，系统将继续运行");
  }

  app.listen(env.PORT, "0.0.0.0", () => {
    logger.info({ port: env.PORT }, "WorldSleep 后端服务启动完成");
  });
}

void bootstrap();
