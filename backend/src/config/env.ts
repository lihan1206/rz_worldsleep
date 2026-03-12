import { config } from "dotenv";
import { z } from "zod";

config();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  PORT: z.coerce.number().default(8000),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  DATABASE_URL: z.string().url().or(z.string().startsWith("mysql://")),
  REDIS_URL: z.string().url().default("redis://localhost:6379")
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`环境变量校验失败: ${parsed.error.message}`);
}

export const env = parsed.data;
