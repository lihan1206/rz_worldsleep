import { useEffect, useState } from "react";
import {
  applyForResearcher,
  getMyResearchApplication,
  signDataAgreement,
  getCurrentAgreement,
  requestDataExport,
  getDataExports,
  downloadExport,
  getAuditLogs,
  getResearchProjects,
} from "../api/services";
import type {
  ResearcherApplication,
  DataUseAgreement,
  DataExport,
  AuditLog,
  ResearchProject,
} from "../types/models";

export default function ResearchPage() {
  const [activeTab, setActiveTab] = useState<"application" | "export" | "logs" | "projects">("application");
  const [application, setApplication] = useState<ResearcherApplication | null>(null);
  const [agreement, setAgreement] = useState<DataUseAgreement | null>(null);
  const [exports, setExports] = useState<DataExport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");

  // 申请表单状态
  const [applyForm, setApplyForm] = useState({
    institution: "",
    researchField: "",
    researchPurpose: "",
    credentials: "",
  });

  // 协议表单状态
  const [agreementForm, setAgreementForm] = useState({
    version: "1.0",
    dataUsageScope: "",
    dataRetentionDays: 365,
    allowThirdParty: false,
    allowPublication: true,
  });

  // 导出表单状态
  const [exportForm, setExportForm] = useState({
    exportType: "SLEEP_RECORDS" as "SLEEP_RECORDS" | "ASSESSMENTS" | "BOTH",
    anonymizationLevel: "STANDARD" as "NONE" | "STANDARD" | "STRICT",
    startDate: "",
    endDate: "",
  });

  useEffect(() => {
    loadApplication();
  }, []);

  useEffect(() => {
    if (activeTab === "export") {
      loadExports();
    } else if (activeTab === "logs") {
      loadAuditLogs();
    } else if (activeTab === "projects") {
      loadProjects();
    }
  }, [activeTab]);

  const loadApplication = async () => {
    try {
      const data = await getMyResearchApplication();
      setApplication(data.application);
      if (data.application.dataAgreements && data.application.dataAgreements.length > 0) {
        setAgreement(data.application.dataAgreements[0]);
      }
    } catch (err: any) {
      // 未找到申请记录是正常的
      if (err.response?.status !== 404) {
        setError("加载申请信息失败");
      }
    }
  };

  const loadExports = async () => {
    try {
      const data = await getDataExports();
      setExports(data.exports);
    } catch (err) {
      setError("加载导出记录失败");
    }
  };

  const loadAuditLogs = async () => {
    try {
      const data = await getAuditLogs();
      setAuditLogs(data.logs);
    } catch (err) {
      setError("加载审计日志失败");
    }
  };

  const loadProjects = async () => {
    try {
      const data = await getResearchProjects();
      setProjects(data.projects);
    } catch (err) {
      setError("加载研究项目失败");
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await applyForResearcher(applyForm);
      setApplication(data.application);
      setSuccess("申请已提交，等待审核");
    } catch (err: any) {
      setError(err.response?.data?.message || "申请提交失败");
    } finally {
      setLoading(false);
    }
  };

  const handleSignAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await signDataAgreement(agreementForm);
      setAgreement(data.agreement);
      setSuccess("协议签署成功");
    } catch (err: any) {
      setError(err.response?.data?.message || "协议签署失败");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const filters: any = {};
      if (exportForm.startDate) filters.startDate = exportForm.startDate;
      if (exportForm.endDate) filters.endDate = exportForm.endDate;

      const data = await requestDataExport({
        exportType: exportForm.exportType,
        anonymizationLevel: exportForm.anonymizationLevel,
        filters,
      });
      setSuccess(`数据导出任务已创建，任务ID: ${data.exportId}`);
      loadExports();
    } catch (err: any) {
      setError(err.response?.data?.message || "数据导出请求失败");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (exportId: number) => {
    try {
      const data = await downloadExport(exportId);
      // 实际下载逻辑
      window.open(data.downloadUrl, "_blank");
    } catch (err: any) {
      setError(err.response?.data?.message || "下载失败");
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      PENDING: "badge-warning",
      APPROVED: "badge-success",
      REJECTED: "badge-error",
      SUSPENDED: "badge-warning",
      PROCESSING: "badge-info",
      COMPLETED: "badge-success",
      FAILED: "badge-error",
      EXPIRED: "badge-ghost",
    };
    const labels: Record<string, string> = {
      PENDING: "待审核",
      APPROVED: "已通过",
      REJECTED: "已拒绝",
      SUSPENDED: "已暂停",
      PROCESSING: "处理中",
      COMPLETED: "已完成",
      FAILED: "失败",
      EXPIRED: "已过期",
    };
    return <span className={`badge ${styles[status] || "badge-ghost"}`}>{labels[status] || status}</span>;
  };

  const getAccessLevelBadge = (level: string) => {
    const styles: Record<string, string> = {
      NONE: "badge-ghost",
      BASIC: "badge-info",
      ANONYMOUS: "badge-warning",
      FULL: "badge-success",
    };
    const labels: Record<string, string> = {
      NONE: "无权限",
      BASIC: "基础统计",
      ANONYMOUS: "匿名数据",
      FULL: "完整数据",
    };
    return <span className={`badge ${styles[level] || "badge-ghost"}`}>{labels[level] || level}</span>;
  };

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">科研数据共享平台</h1>

      {error && (
        <div className="alert alert-error mb-4">
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success mb-4">
          <span>{success}</span>
        </div>
      )}

      {/* 标签页导航 */}
      <div className="tabs tabs-boxed mb-6">
        <button
          className={`tab ${activeTab === "application" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("application")}
        >
          研究者认证
        </button>
        <button
          className={`tab ${activeTab === "export" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("export")}
          disabled={!application || application.status !== "APPROVED"}
        >
          数据导出
        </button>
        <button
          className={`tab ${activeTab === "logs" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("logs")}
          disabled={!application}
        >
          审计日志
        </button>
        <button
          className={`tab ${activeTab === "projects" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("projects")}
        >
          多中心研究
        </button>
      </div>

      {/* 研究者认证标签页 */}
      {activeTab === "application" && (
        <div className="space-y-6">
          {!application ? (
            <div className="card bg-base-100 shadow-xl">
              <div className="card-body">
                <h2 className="card-title">申请成为研究者</h2>
                <p className="text-gray-500 mb-4">提交申请以获取科研数据访问权限</p>
                <form onSubmit={handleApply} className="space-y-4">
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">所属机构 *</span>
                    </label>
                    <input
                      type="text"
                      className="input input-bordered"
                      value={applyForm.institution}
                      onChange={(e) => setApplyForm({ ...applyForm, institution: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">研究领域 *</span>
                    </label>
                    <input
                      type="text"
                      className="input input-bordered"
                      value={applyForm.researchField}
                      onChange={(e) => setApplyForm({ ...applyForm, researchField: e.target.value })}
                      required
                      placeholder="例如：睡眠医学、神经科学、公共卫生"
                    />
                  </div>
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">研究目的 *</span>
                    </label>
                    <textarea
                      className="textarea textarea-bordered"
                      value={applyForm.researchPurpose}
                      onChange={(e) => setApplyForm({ ...applyForm, researchPurpose: e.target.value })}
                      required
                      rows={4}
                      placeholder="请详细描述您的研究目的和计划"
                    />
                  </div>
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">资质证明</span>
                    </label>
                    <input
                      type="text"
                      className="input input-bordered"
                      value={applyForm.credentials}
                      onChange={(e) => setApplyForm({ ...applyForm, credentials: e.target.value })}
                      placeholder="资质证明文件URL（可选）"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={loading}>
                    {loading ? "提交中..." : "提交申请"}
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* 申请状态卡片 */}
              <div className="card bg-base-100 shadow-xl">
                <div className="card-body">
                  <h2 className="card-title">申请状态</h2>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div>
                      <p className="text-sm text-gray-500">状态</p>
                      <p className="text-lg">{getStatusBadge(application.status)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">数据访问权限</p>
                      <p className="text-lg">{getAccessLevelBadge(application.accessLevel)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">所属机构</p>
                      <p className="text-lg">{application.institution}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">研究领域</p>
                      <p className="text-lg">{application.researchField}</p>
                    </div>
                  </div>
                  {application.rejectionReason && (
                    <div className="alert alert-error mt-4">
                      <span>拒绝原因：{application.rejectionReason}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 数据使用协议 */}
              {application.status === "APPROVED" && !agreement && (
                <div className="card bg-base-100 shadow-xl">
                  <div className="card-body">
                    <h2 className="card-title">签署数据使用协议</h2>
                    <p className="text-gray-500 mb-4">在使用数据前，您需要签署数据使用协议</p>
                    <form onSubmit={handleSignAgreement} className="space-y-4">
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">协议版本 *</span>
                        </label>
                        <input
                          type="text"
                          className="input input-bordered"
                          value={agreementForm.version}
                          onChange={(e) => setAgreementForm({ ...agreementForm, version: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">数据使用范围 *</span>
                        </label>
                        <textarea
                          className="textarea textarea-bordered"
                          value={agreementForm.dataUsageScope}
                          onChange={(e) =>
                            setAgreementForm({ ...agreementForm, dataUsageScope: e.target.value })
                          }
                          required
                          rows={3}
                          placeholder="描述您将如何使用这些数据"
                        />
                      </div>
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">数据保留天数 *</span>
                        </label>
                        <input
                          type="number"
                          className="input input-bordered"
                          value={agreementForm.dataRetentionDays}
                          onChange={(e) =>
                            setAgreementForm({
                              ...agreementForm,
                              dataRetentionDays: parseInt(e.target.value),
                            })
                          }
                          required
                          min={1}
                          max={1095}
                        />
                      </div>
                      <div className="form-control">
                        <label className="label cursor-pointer">
                          <span className="label-text">允许第三方使用</span>
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={agreementForm.allowThirdParty}
                            onChange={(e) =>
                              setAgreementForm({ ...agreementForm, allowThirdParty: e.target.checked })
                            }
                          />
                        </label>
                      </div>
                      <div className="form-control">
                        <label className="label cursor-pointer">
                          <span className="label-text">允许发表研究成果</span>
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={agreementForm.allowPublication}
                            onChange={(e) =>
                              setAgreementForm({ ...agreementForm, allowPublication: e.target.checked })
                            }
                          />
                        </label>
                      </div>
                      <div className="alert alert-warning">
                        <span>签署协议即表示您同意遵守HIPAA和GDPR等相关数据保护法规</span>
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? "签署中..." : "签署协议"}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {agreement && (
                <div className="card bg-base-100 shadow-xl">
                  <div className="card-body">
                    <h2 className="card-title">当前协议</h2>
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <div>
                        <p className="text-sm text-gray-500">协议版本</p>
                        <p className="text-lg">{agreement.version}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">签署时间</p>
                        <p className="text-lg">{new Date(agreement.signedAt).toLocaleDateString()}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">过期时间</p>
                        <p className="text-lg">{new Date(agreement.expiresAt).toLocaleDateString()}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">数据保留天数</p>
                        <p className="text-lg">{agreement.dataRetentionDays} 天</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 数据导出标签页 */}
      {activeTab === "export" && application?.status === "APPROVED" && (
        <div className="space-y-6">
          <div className="card bg-base-100 shadow-xl">
            <div className="card-body">
              <h2 className="card-title">申请数据导出</h2>
              <form onSubmit={handleExport} className="space-y-4">
                <div className="form-control">
                  <label className="label">
                    <span className="label-text">导出类型 *</span>
                  </label>
                  <select
                    className="select select-bordered"
                    value={exportForm.exportType}
                    onChange={(e) =>
                      setExportForm({
                        ...exportForm,
                        exportType: e.target.value as "SLEEP_RECORDS" | "ASSESSMENTS" | "BOTH",
                      })
                    }
                  >
                    <option value="SLEEP_RECORDS">睡眠记录</option>
                    <option value="ASSESSMENTS">睡眠评估</option>
                    <option value="BOTH">两者都导出</option>
                  </select>
                </div>
                <div className="form-control">
                  <label className="label">
                    <span className="label-text">匿名化级别 *</span>
                  </label>
                  <select
                    className="select select-bordered"
                    value={exportForm.anonymizationLevel}
                    onChange={(e) =>
                      setExportForm({
                        ...exportForm,
                        anonymizationLevel: e.target.value as "NONE" | "STANDARD" | "STRICT",
                      })
                    }
                    disabled={application.accessLevel !== "FULL"}
                  >
                    <option value="STANDARD">标准匿名化</option>
                    <option value="STRICT">严格匿名化</option>
                    {application.accessLevel === "FULL" && <option value="NONE">不匿名化</option>}
                  </select>
                  {application.accessLevel !== "FULL" && (
                    <label className="label">
                      <span className="label-text-alt text-warning">
                        您当前的权限仅支持匿名化数据导出
                      </span>
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">开始日期</span>
                    </label>
                    <input
                      type="date"
                      className="input input-bordered"
                      value={exportForm.startDate}
                      onChange={(e) => setExportForm({ ...exportForm, startDate: e.target.value })}
                    />
                  </div>
                  <div className="form-control">
                    <label className="label">
                      <span className="label-text">结束日期</span>
                    </label>
                    <input
                      type="date"
                      className="input input-bordered"
                      value={exportForm.endDate}
                      onChange={(e) => setExportForm({ ...exportForm, endDate: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? "提交中..." : "申请导出"}
                </button>
              </form>
            </div>
          </div>

          <div className="card bg-base-100 shadow-xl">
            <div className="card-body">
              <h2 className="card-title">导出记录</h2>
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>类型</th>
                      <th>匿名化级别</th>
                      <th>记录数</th>
                      <th>状态</th>
                      <th>创建时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exports.map((exp) => (
                      <tr key={exp.id}>
                        <td>{exp.id}</td>
                        <td>{exp.exportType}</td>
                        <td>{exp.anonymizationLevel}</td>
                        <td>{exp.recordCount}</td>
                        <td>{getStatusBadge(exp.status)}</td>
                        <td>{new Date(exp.createdAt).toLocaleDateString()}</td>
                        <td>
                          {exp.status === "COMPLETED" && (
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => handleDownload(exp.id)}
                            >
                              下载
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 审计日志标签页 */}
      {activeTab === "logs" && (
        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h2 className="card-title">审计日志</h2>
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>操作类型</th>
                    <th>资源类型</th>
                    <th>IP地址</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                      <td>{log.actionType}</td>
                      <td>{log.resourceType || "-"}</td>
                      <td>{log.ipAddress || "-"}</td>
                      <td>
                        {log.success ? (
                          <span className="badge badge-success">成功</span>
                        ) : (
                          <span className="badge badge-error">失败</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 多中心研究标签页 */}
      {activeTab === "projects" && (
        <div className="space-y-6">
          <div className="card bg-base-100 shadow-xl">
            <div className="card-body">
              <h2 className="card-title">多中心研究项目</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {projects.map((project) => (
                  <div key={project.id} className="card bg-base-200">
                    <div className="card-body">
                      <h3 className="card-title text-lg">{project.name}</h3>
                      <p className="text-sm text-gray-500">{project.description}</p>
                      <div className="text-sm mt-2">
                        <p>
                          <span className="font-semibold">开始时间：</span>
                          {new Date(project.startDate).toLocaleDateString()}
                        </p>
                        <p>
                          <span className="font-semibold">状态：</span>
                          {getStatusBadge(project.status)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
