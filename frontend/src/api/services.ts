import type {
  AuthResponse,
  DashboardOverview,
  InterventionPlan,
  SleepAssessment,
  SleepRecord,
  UserProfile,
  ResearcherApplication,
  DataUseAgreement,
  DataExport,
  AuditLog,
  ResearchProject,
} from "../types/models";
import { http } from "./http";

export async function register(data: {
  name: string;
  phone: string;
  email?: string;
  password: string;
  age?: number;
  gender?: string;
}) {
  const response = await http.post<AuthResponse>("/auth/register", data);
  return response.data;
}

export async function login(data: { account: string; password: string }) {
  const response = await http.post<AuthResponse>("/auth/login", data);
  return response.data;
}

export async function getProfile() {
  const response = await http.get<UserProfile>("/users/me");
  return response.data;
}

export async function updateProfile(data: Partial<UserProfile>) {
  const response = await http.put<{ message: string; user: UserProfile }>("/users/me", data);
  return response.data;
}

export async function getDashboard() {
  const response = await http.get<DashboardOverview>("/dashboard/me");
  return response.data;
}

export async function getAssessments() {
  const response = await http.get<SleepAssessment[]>("/assessments/me");
  return response.data;
}

export async function submitAssessment(data: {
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
}) {
  const response = await http.post<{ message: string }>('/assessments', data);
  return response.data;
}

export async function getSleepRecords() {
  const response = await http.get<SleepRecord[]>('/sleep-records/me');
  return response.data;
}

export async function createSleepRecord(data: {
  sleepStart: string;
  sleepEnd: string;
  qualityScore: number;
  noiseLevel?: number;
  temperature?: number;
  humidity?: number;
  lightLevel?: number;
  caffeineIntake?: number;
  alcoholIntake?: number;
  exerciseMinutes?: number;
}) {
  const response = await http.post<{ message: string }>('/sleep-records', data);
  return response.data;
}

export async function deleteSleepRecord(id: number) {
  const response = await http.delete<{ message: string }>(`/sleep-records/${id}`);
  return response.data;
}

export async function getPlans() {
  const response = await http.get<InterventionPlan[]>('/plans/me');
  return response.data;
}

export async function updateTaskStatus(taskId: number, completed: boolean) {
  const response = await http.patch<{ message: string }>(`/plans/tasks/${taskId}`, { completed });
  return response.data;
}

export async function getPatients(keyword?: string) {
  const response = await http.get<Array<{ id: number; name: string; phone?: string; age?: number; gender?: string }>>('/users/patients', {
    params: { keyword }
  });
  return response.data;
}

export async function createPlan(data: {
  userId: number;
  title: string;
  description: string;
  startDate: string;
  endDate?: string;
  tasks: Array<{ title: string; taskType: string; dueDate?: string }>;
}) {
  const response = await http.post<{ message: string }>('/plans', data);
  return response.data;
}

// ==================== 科研数据共享模块 API ====================

// 研究者申请
export async function applyForResearcher(data: {
  institution: string;
  researchField: string;
  researchPurpose: string;
  credentials?: string;
}) {
  const response = await http.post<{ message: string; application: ResearcherApplication }>("/research/apply", data);
  return response.data;
}

export async function getMyResearchApplication() {
  const response = await http.get<{ application: ResearcherApplication }>("/research/application");
  return response.data;
}

export async function getAllResearchApplications(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const response = await http.get<{
    applications: ResearcherApplication[];
    pagination: {
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    };
  }>("/research/applications", { params });
  return response.data;
}

export async function reviewApplication(
  id: number,
  data: {
    status: "APPROVED" | "REJECTED";
    accessLevel?: "BASIC" | "ANONYMOUS" | "FULL";
    rejectionReason?: string;
  }
) {
  const response = await http.post<{ message: string; application: ResearcherApplication }>(
    `/research/applications/${id}/review`,
    data
  );
  return response.data;
}

// 数据使用协议
export async function signDataAgreement(data: {
  version: string;
  dataUsageScope: string;
  dataRetentionDays: number;
  allowThirdParty?: boolean;
  allowPublication?: boolean;
}) {
  const response = await http.post<{ message: string; agreement: DataUseAgreement }>("/research/agreement", data);
  return response.data;
}

export async function getCurrentAgreement() {
  const response = await http.get<{ agreement: DataUseAgreement }>("/research/agreement/current");
  return response.data;
}

// 数据导出
export async function requestDataExport(data: {
  exportType: "SLEEP_RECORDS" | "ASSESSMENTS" | "BOTH";
  filters?: Record<string, any>;
  anonymizationLevel?: "NONE" | "STANDARD" | "STRICT";
}) {
  const response = await http.post<{
    message: string;
    exportId: number;
    status: string;
  }>("/research/export", data);
  return response.data;
}

export async function getDataExports() {
  const response = await http.get<{ exports: DataExport[] }>("/research/exports");
  return response.data;
}

export async function downloadExport(id: number) {
  const response = await http.get<{
    downloadUrl: string;
    checksum: string;
    expiresAt: string;
  }>(`/research/exports/${id}/download`);
  return response.data;
}

// 审计日志
export async function getAuditLogs(params?: {
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}) {
  const response = await http.get<{
    logs: AuditLog[];
    total: number;
    page: number;
    pageSize: number;
  }>("/research/audit-logs", { params });
  return response.data;
}

// 多中心研究项目
export async function getResearchProjects() {
  const response = await http.get<{ projects: ResearchProject[] }>("/research/projects");
  return response.data;
}

export async function createResearchProject(data: {
  name: string;
  description: string;
  participatingCenters: string[];
  startDate: string;
  endDate?: string;
  dataSharingAgreement: string;
}) {
  const response = await http.post<{ project: ResearchProject }>("/research/projects", data);
  return response.data;
}
