import { useState, useEffect } from "react";
import { researchAPI } from "../api/services";
import type { ResearchProject, DataAccessRequest, DataUseAgreement, AuditLog } from "../types/models";

type TabType = "projects" | "requests" | "agreements" | "audit" | "export" | "apikeys";

interface CreateProjectForm {
  name: string;
  description: string;
  institution: string;
  principalInvestigator: string;
  contactEmail: string;
  startDate: string;
  endDate: string;
}

interface AccessRequestForm {
  projectId: number;
  dataTypes: string;
  purpose: string;
  startDate: string;
  endDate: string;
}

export default function ResearchPage() {
  const [activeTab, setActiveTab] = useState<TabType>("projects");
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [requests, setRequests] = useState<DataAccessRequest[]>([]);
  const [agreements, setAgreements] = useState<DataUseAgreement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [showAccessRequest, setShowAccessRequest] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [projectForm, setProjectForm] = useState<CreateProjectForm>({
    name: "",
    description: "",
    institution: "",
    principalInvestigator: "",
    contactEmail: "",
    startDate: "",
    endDate: ""
  });
  const [accessForm, setAccessForm] = useState<AccessRequestForm>({
    projectId: 0,
    dataTypes: "",
    purpose: "",
    startDate: "",
    endDate: ""
  });

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      switch (activeTab) {
        case "projects": {
          const res = await researchAPI.getProjects();
          setProjects(res.data.projects);
          break;
        }
        case "requests": {
          const res = await researchAPI.getAccessRequests();
          setRequests(res.data.requests);
          break;
        }
        case "agreements": {
          const res = await researchAPI.getAgreements();
          setAgreements(res.data.agreements);
          break;
        }
        case "audit": {
          const res = await researchAPI.getAuditLogs();
          setAuditLogs(res.data.logs);
          break;
        }
        case "projects":
        case "export": {
          const res = await researchAPI.getProjects();
          setProjects(res.data.projects);
          break;
        }
      }
    } catch (error) {
      console.error("加载数据失败:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await researchAPI.createProject(projectForm);
      setShowCreateProject(false);
      setProjectForm({
        name: "",
        description: "",
        institution: "",
        principalInvestigator: "",
        contactEmail: "",
        startDate: "",
        endDate: ""
      });
      loadData();
      alert("研究项目创建成功");
    } catch (error) {
      console.error("创建失败:", error);
      alert("创建失败");
    }
  };

  const handleCreateAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await researchAPI.createAccessRequest(accessForm);
      setShowAccessRequest(false);
      setAccessForm({
        projectId: 0,
        dataTypes: "",
        purpose: "",
        startDate: "",
        endDate: ""
      });
      loadData();
      alert("申请已提交");
    } catch (error) {
      console.error("申请失败:", error);
      alert("申请失败");
    }
  };

  const handleExport = async (projectId: number, dataTypes: string[]) => {
    try {
      const res = await researchAPI.exportData({ projectId, dataTypes });
      const blob = new Blob([JSON.stringify(res.data.data, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `research-data-${projectId}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      alert("数据导出成功");
    } catch (error) {
      console.error("导出失败:", error);
      alert("导出失败，请检查权限");
    }
  };

  const handleSignAgreement = async (agreementId: number, agreementText: string) => {
    if (!confirm("确认签署此数据使用协议？")) return;
    try {
      await researchAPI.signAgreement(agreementId, { agreementText });
      alert("协议签署成功");
      loadData();
    } catch (error) {
      console.error("签署失败:", error);
      alert("签署失败");
    }
  };

  const handleReviewRequest = async (requestId: number, approved: boolean) => {
    const comment = approved ? "" : prompt("请输入拒绝原因:");
    if (!approved && comment === null) return;
    try {
      await researchAPI.reviewAccessRequest(requestId, { approved, comment: comment || undefined });
      alert(approved ? "申请已批准" : "申请已拒绝");
      loadData();
    } catch (error) {
      console.error("审核失败:", error);
      alert("审核失败");
    }
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: "bg-yellow-100 text-yellow-800",
      APPROVED: "bg-green-100 text-green-800",
      REJECTED: "bg-red-100 text-red-800",
      SIGNED: "bg-green-100 text-green-800",
      TERMINATED: "bg-gray-100 text-gray-800",
      REVOKED: "bg-red-100 text-red-800",
      EXPIRED: "bg-gray-100 text-gray-800",
      ACTIVE: "bg-blue-100 text-blue-800",
      PAUSED: "bg-yellow-100 text-yellow-800",
      FINISHED: "bg-gray-100 text-gray-800"
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${colors[status] || "bg-gray-100"}`}>
        {status}
      </span>
    );
  };

  const tabs = [
    { key: "projects" as TabType, label: "研究项目" },
    { key: "requests" as TabType, label: "访问申请" },
    { key: "agreements" as TabType, label: "使用协议" },
    { key: "audit" as TabType, label: "审计日志" },
    { key: "export" as TabType, label: "数据导出" }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">科研与数据共享</h1>
          <p className="text-gray-600 mt-1">管理研究项目、数据访问申请和数据导出</p>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-6 py-4 text-sm font-medium border-b-2 ${
                    activeTab === tab.key
                      ? "border-blue-500 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="text-center py-8 text-gray-500">加载中...</div>
            ) : (
              <>
                {activeTab === "projects" && (
                  <div>
                    <div className="flex justify-between items-center mb-4">
                      <h2 className="text-lg font-medium">研究项目列表</h2>
                      <button
                        onClick={() => setShowCreateProject(true)}
                        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        创建项目
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              项目名称
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              研究机构
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              负责人
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              状态
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              操作
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {projects.map((project) => (
                            <tr key={project.id}>
                              <td className="px-6 py-4 whitespace-nowrap">{project.name}</td>
                              <td className="px-6 py-4 whitespace-nowrap">{project.institution}</td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {project.principalInvestigator}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {getStatusBadge(project.status)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <button
                                  onClick={() => {
                                    setSelectedProjectId(project.id);
                                    setAccessForm({ ...accessForm, projectId: project.id });
                                    setShowAccessRequest(true);
                                  }}
                                  className="text-blue-600 hover:text-blue-800 mr-3"
                                >
                                  申请访问
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === "requests" && (
                  <div>
                    <h2 className="text-lg font-medium mb-4">数据访问申请</h2>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              项目
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              申请人
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              数据类型
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              状态
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              申请时间
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              操作
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {requests.map((req) => (
                            <tr key={req.id}>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {req.project?.name || req.projectId}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {req.requester?.name || req.requesterId}
                              </td>
                              <td className="px-6 py-4">{req.dataTypes}</td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {getStatusBadge(req.status)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {new Date(req.createdAt).toLocaleDateString()}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {req.status === "PENDING" && (
                                  <>
                                    <button
                                      onClick={() => handleReviewRequest(req.id, true)}
                                      className="text-green-600 hover:text-green-800 mr-2"
                                    >
                                      批准
                                    </button>
                                    <button
                                      onClick={() => handleReviewRequest(req.id, false)}
                                      className="text-red-600 hover:text-red-800"
                                    >
                                      拒绝
                                    </button>
                                  </>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === "agreements" && (
                  <div>
                    <h2 className="text-lg font-medium mb-4">数据使用协议</h2>
                    <div className="space-y-4">
                      {agreements.map((agreement) => (
                        <div key={agreement.id} className="border rounded-lg p-4">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h3 className="font-medium">
                                {agreement.project?.name || `项目 ${agreement.projectId}`}
                              </h3>
                              <p className="text-sm text-gray-500">
                                创建于 {new Date(agreement.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            {getStatusBadge(agreement.status)}
                          </div>
                          {agreement.status === "PENDING" && (
                            <button
                              onClick={() => handleSignAgreement(agreement.id, agreement.agreementText)}
                              className="mt-2 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                            >
                              签署协议
                            </button>
                          )}
                          {agreement.status === "SIGNED" && (
                            <p className="text-sm text-green-600 mt-2">
                              已于 {new Date(agreement.signedAt!).toLocaleDateString()} 签署
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "audit" && (
                  <div>
                    <h2 className="text-lg font-medium mb-4">审计日志</h2>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              用户
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              操作
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              资源
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              详情
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              IP地址
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              时间
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {auditLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {log.user?.name || log.userId}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                                  {log.action}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">{log.resourceType}</td>
                              <td className="px-6 py-4 max-w-xs truncate">{log.details}</td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {log.ipAddress || "-"}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === "export" && (
                  <div>
                    <h2 className="text-lg font-medium mb-4">匿名化数据导出</h2>
                    <p className="text-gray-600 mb-4">
                      导出的数据已进行匿名化处理，符合HIPAA和GDPR要求。
                    </p>
                    <div className="space-y-4">
                      {projects
                        .filter((p) => p.status === "ACTIVE")
                        .map((project) => (
                          <div key={project.id} className="border rounded-lg p-4">
                            <h3 className="font-medium mb-2">{project.name}</h3>
                            <p className="text-sm text-gray-500 mb-3">{project.institution}</p>
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleExport(project.id, ["sleep_records"])}
                                className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                              >
                                导出睡眠记录
                              </button>
                              <button
                                onClick={() => handleExport(project.id, ["sleep_assessments"])}
                                className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                              >
                                导出评估数据
                              </button>
                              <button
                                onClick={() =>
                                  handleExport(project.id, ["sleep_records", "sleep_assessments"])
                                }
                                className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700"
                              >
                                导出全部
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {showCreateProject && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-lg">
              <h2 className="text-xl font-bold mb-4">创建研究项目</h2>
              <form onSubmit={handleCreateProject}>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">项目名称</label>
                    <input
                      type="text"
                      value={projectForm.name}
                      onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">项目描述</label>
                    <textarea
                      value={projectForm.description}
                      onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      rows={3}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">研究机构</label>
                    <input
                      type="text"
                      value={projectForm.institution}
                      onChange={(e) => setProjectForm({ ...projectForm, institution: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">负责人</label>
                    <input
                      type="text"
                      value={projectForm.principalInvestigator}
                      onChange={(e) => setProjectForm({ ...projectForm, principalInvestigator: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">联系邮箱</label>
                    <input
                      type="email"
                      value={projectForm.contactEmail}
                      onChange={(e) => setProjectForm({ ...projectForm, contactEmail: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">开始日期</label>
                      <input
                        type="date"
                        value={projectForm.startDate}
                        onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })}
                        className="w-full border rounded px-3 py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">结束日期</label>
                      <input
                        type="date"
                        value={projectForm.endDate}
                        onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value })}
                        className="w-full border rounded px-3 py-2"
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowCreateProject(false)}
                    className="px-4 py-2 border rounded hover:bg-gray-50"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    创建
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showAccessRequest && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-lg">
              <h2 className="text-xl font-bold mb-4">申请数据访问</h2>
              <form onSubmit={handleCreateAccessRequest}>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">数据类型</label>
                    <select
                      value={accessForm.dataTypes}
                      onChange={(e) => setAccessForm({ ...accessForm, dataTypes: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      required
                    >
                      <option value="">请选择</option>
                      <option value="sleep_records">睡眠记录</option>
                      <option value="sleep_assessments">睡眠评估</option>
                      <option value="sleep_records,sleep_assessments">全部数据</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">研究目的</label>
                    <textarea
                      value={accessForm.purpose}
                      onChange={(e) => setAccessForm({ ...accessForm, purpose: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                      rows={3}
                      placeholder="请详细描述研究目的和用途"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问开始日期</label>
                      <input
                        type="date"
                        value={accessForm.startDate}
                        onChange={(e) => setAccessForm({ ...accessForm, startDate: e.target.value })}
                        className="w-full border rounded px-3 py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问结束日期</label>
                      <input
                        type="date"
                        value={accessForm.endDate}
                        onChange={(e) => setAccessForm({ ...accessForm, endDate: e.target.value })}
                        className="w-full border rounded px-3 py-2"
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowAccessRequest(false)}
                    className="px-4 py-2 border rounded hover:bg-gray-50"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    提交申请
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
