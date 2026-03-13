import { prisma } from "../config/prisma.js";
import { AuditActionType } from "@prisma/client";
import { logger } from "../logger.js";

/**
 * 审计日志服务
 * 用于记录科研数据访问和操作的审计日志
 */
export class AuditService {
  /**
   * 记录审计日志
   */
  static async log(params: {
    applicationId: number;
    actionType: AuditActionType;
    actionDetails?: Record<string, any>;
    ipAddress?: string;
    userAgent?: string;
    resourceType?: string;
    resourceId?: string;
    success?: boolean;
    errorMessage?: string;
  }): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          applicationId: params.applicationId,
          actionType: params.actionType,
          actionDetails: params.actionDetails ? JSON.stringify(params.actionDetails) : null,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          success: params.success ?? true,
          errorMessage: params.errorMessage,
        },
      });

      logger.info({
        applicationId: params.applicationId,
        actionType: params.actionType,
        resourceType: params.resourceType,
        success: params.success,
      }, "审计日志已记录");
    } catch (error) {
      logger.error({ error, params }, "记录审计日志失败");
      // 审计日志记录失败不应影响主业务流程
    }
  }

  /**
   * 记录数据访问
   */
  static async logDataAccess(params: {
    applicationId: number;
    dataType: string;
    recordCount: number;
    filters?: Record<string, any>;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.DATA_ACCESS,
      actionDetails: {
        dataType: params.dataType,
        recordCount: params.recordCount,
        filters: params.filters,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      resourceType: params.dataType,
      success: true,
    });
  }

  /**
   * 记录数据导出
   */
  static async logDataExport(params: {
    applicationId: number;
    exportId: number;
    exportType: string;
    recordCount: number;
    anonymizationLevel: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.DATA_EXPORT,
      actionDetails: {
        exportId: params.exportId,
        exportType: params.exportType,
        recordCount: params.recordCount,
        anonymizationLevel: params.anonymizationLevel,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      resourceType: "DATA_EXPORT",
      resourceId: params.exportId.toString(),
      success: true,
    });
  }

  /**
   * 记录数据下载
   */
  static async logDataDownload(params: {
    applicationId: number;
    exportId: number;
    fileSize?: number;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.DATA_DOWNLOAD,
      actionDetails: {
        exportId: params.exportId,
        fileSize: params.fileSize,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      resourceType: "DATA_EXPORT",
      resourceId: params.exportId.toString(),
      success: true,
    });
  }

  /**
   * 记录API调用
   */
  static async logApiCall(params: {
    applicationId: number;
    endpoint: string;
    method: string;
    statusCode: number;
    responseTime: number;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.API_CALL,
      actionDetails: {
        endpoint: params.endpoint,
        method: params.method,
        statusCode: params.statusCode,
        responseTime: params.responseTime,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      resourceType: "API",
      resourceId: params.endpoint,
      success: params.statusCode < 400,
    });
  }

  /**
   * 记录协议签署
   */
  static async logAgreementSign(params: {
    applicationId: number;
    agreementId: number;
    version: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.AGREEMENT_SIGN,
      actionDetails: {
        agreementId: params.agreementId,
        version: params.version,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      resourceType: "DATA_USE_AGREEMENT",
      resourceId: params.agreementId.toString(),
      success: true,
    });
  }

  /**
   * 记录权限变更
   */
  static async logPermissionChange(params: {
    applicationId: number;
    changedBy: number;
    oldLevel: string;
    newLevel: string;
    reason?: string;
    ipAddress?: string;
  }): Promise<void> {
    await this.log({
      applicationId: params.applicationId,
      actionType: AuditActionType.PERMISSION_CHANGE,
      actionDetails: {
        changedBy: params.changedBy,
        oldLevel: params.oldLevel,
        newLevel: params.newLevel,
        reason: params.reason,
      },
      ipAddress: params.ipAddress,
      resourceType: "ACCESS_LEVEL",
      success: true,
    });
  }

  /**
   * 查询审计日志
   */
  static async queryLogs(params: {
    applicationId?: number;
    actionType?: AuditActionType;
    startDate?: Date;
    endDate?: Date;
    resourceType?: string;
    success?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<{
    logs: any[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const {
      applicationId,
      actionType,
      startDate,
      endDate,
      resourceType,
      success,
      page = 1,
      pageSize = 20,
    } = params;

    const where: any = {};

    if (applicationId) where.applicationId = applicationId;
    if (actionType) where.actionType = actionType;
    if (resourceType) where.resourceType = resourceType;
    if (success !== undefined) where.success = success;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          application: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      logs: logs.map(log => ({
        ...log,
        actionDetails: log.actionDetails ? JSON.parse(log.actionDetails) : null,
      })),
      total,
      page,
      pageSize,
    };
  }

  /**
   * 获取审计统计
   */
  static async getStats(params: {
    applicationId?: number;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{
    totalActions: number;
    actionsByType: Record<string, number>;
    failedActions: number;
    uniqueResources: number;
  }> {
    const { applicationId, startDate, endDate } = params;

    const where: any = {};
    if (applicationId) where.applicationId = applicationId;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [
      totalActions,
      actionsByType,
      failedActions,
      uniqueResources,
    ] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.groupBy({
        by: ["actionType"],
        where,
        _count: { actionType: true },
      }),
      prisma.auditLog.count({ where: { ...where, success: false } }),
      prisma.auditLog.groupBy({
        by: ["resourceType", "resourceId"],
        where,
        _count: true,
      }).then(results => results.length),
    ]);

    const actionsByTypeMap = actionsByType.reduce((acc, item) => {
      acc[item.actionType] = item._count.actionType;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalActions,
      actionsByType: actionsByTypeMap,
      failedActions,
      uniqueResources,
    };
  }

  /**
   * 清理过期审计日志
   */
  static async cleanupOldLogs(retentionDays: number = 365): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const result = await prisma.auditLog.deleteMany({
      where: {
        createdAt: {
          lt: cutoffDate,
        },
      },
    });

    logger.info({ deletedCount: result.count, cutoffDate }, "清理过期审计日志");
    return result.count;
  }
}

export default AuditService;
