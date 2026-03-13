import "express-async-errors";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { logger } from "./logger.js";
import { swaggerSpec } from "./config/swagger.js";
import authRoutes from "./routes/auth.routes.js";
import usersRoutes from "./routes/users.routes.js";
import assessmentRoutes from "./routes/assessments.routes.js";
import sleepRecordRoutes from "./routes/sleep-records.routes.js";
import planRoutes from "./routes/plans.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import healthRoutes from "./routes/health.routes.js";
import researchRoutes from "./routes/research.routes.js";
import researchApiRoutes from "./routes/research-api.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";

export function createApp() {
  const app = express();

  app.use((req, res, next) => {
    const startAt = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - startAt;
      const payload = { method: req.method, path: req.path, statusCode: res.statusCode, duration };
      if (res.statusCode >= 500) {
        logger.error(payload, "请求处理失败");
      } else if (res.statusCode >= 400) {
        logger.warn(payload, "请求处理告警");
      } else {
        logger.info(payload, "请求处理成功");
      }
    });
    next();
  });

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use("/api/health", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/users", usersRoutes);
  app.use("/api/assessments", assessmentRoutes);
  app.use("/api/sleep-records", sleepRecordRoutes);
  app.use("/api/plans", planRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/research", researchRoutes);
  app.use("/api/research-data", researchApiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
