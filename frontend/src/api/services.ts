import type { AuthResponse, DashboardOverview, InterventionPlan, SleepAssessment, SleepRecord, UserProfile, ResearchProject, DataAccessRequest, DataUseAgreement, AuditLog, AnonymizedSleepRecord, AnonymizedAssessment, PaginatedResponse, APIKey, DataExportResponse } from "../types/models";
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

export const researchAPI = {
  getProjects: (params?: { status?: string; page?: number; limit?: number }) =>
    http.get<{ projects: ResearchProject[]; pagination: { page: number; limit: number; total: number; pages: number } }>("/research/projects", { params }),

  getProject: (id: number) => http.get<ResearchProject>(`/research/projects/${id}`),

  createProject: (data: {
    name: string;
    description: string;
    institution: string;
    principalInvestigator: string;
    contactEmail: string;
    startDate: string;
    endDate: string;
  }) => http.post<{ message: string; project: ResearchProject }>("/research/projects", data),

  updateProject: (id: number, data: Partial<{
    name: string;
    description: string;
    institution: string;
    principalInvestigator: string;
    contactEmail: string;
    startDate: string;
    endDate: string;
    status: string;
  }>) => http.put<{ message: string; project: ResearchProject }>(`/research/projects/${id}`, data),

  getAccessRequests: (params?: { status?: string; page?: number; limit?: number }) =>
    http.get<{ requests: DataAccessRequest[]; pagination: { page: number; limit: number; total: number; pages: number } }>("/research/access-requests", { params }),

  createAccessRequest: (data: {
    projectId: number;
    dataTypes: string;
    purpose: string;
    startDate: string;
    endDate: string;
  }) => http.post<{ message: string; accessRequest: DataAccessRequest }>("/research/access-requests", data),

  reviewAccessRequest: (id: number, data: { approved: boolean; comment?: string }) =>
    http.put<{ message: string; accessRequest: DataAccessRequest }>(
      `/research/access-requests/${id}/review`,
      data
    ),

  getAgreements: (params?: { status?: string; page?: number; limit?: number }) =>
    http.get<{ agreements: DataUseAgreement[]; pagination: { page: number; limit: number; total: number; pages: number } }>("/research/agreements", { params }),

  signAgreement: (id: number, data: { agreementText: string }) =>
    http.post<{ message: string; agreement: DataUseAgreement }>(
      `/research/agreements/${id}/sign`,
      data
    ),

  getAuditLogs: (params?: {
    projectId?: number;
    userId?: number;
    action?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) => http.get<{ logs: AuditLog[]; pagination: { page: number; limit: number; total: number; pages: number } }>("/research/audit-logs", { params }),

  exportData: (data: { projectId: number; dataTypes: string[] }) =>
    http.post<DataExportResponse>("/research/export", data),

  createAPIKey: (data: {
    projectId: number;
    name: string;
    permissions: string[];
    rateLimit?: number;
    expiresAt?: string;
  }) => http.post<{ message: string; apiKey: APIKey }>("/research/api-keys", data),

  getAPIKeys: (projectId?: number) =>
    http.get<{ keys: APIKey[] }>("/research/api-keys", { params: { projectId } }),

  revokeAPIKey: (id: number) =>
    http.delete<{ message: string }>(`/research/api-keys/${id}`)
};

export const externalAPI = {
  getSleepRecords: (params?: {
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }, apiKey: string) =>
    http.get<{ data: AnonymizedSleepRecord[]; meta: { count: number; offset: number; limit: number } }>(
      "/api/v1/sleep-records",
      { params, headers: { "X-API-Key": apiKey } }
    ),

  getAssessments: (params?: {
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }, apiKey: string) =>
    http.get<{ data: AnonymizedAssessment[]; meta: { count: number; offset: number; limit: number } }>(
      "/api/v1/assessments",
      { params, headers: { "X-API-Key": apiKey } }
    ),

  getStatistics: (apiKey: string) =>
    http.get<{
      totalRecords: number;
      totalAssessments: number;
      averageDurationHours: number | null;
      averageQualityScore: number | null;
      riskDistribution: Record<string, number>;
    }>("/api/v1/statistics", { headers: { "X-API-Key": apiKey } }),

  checkHealth: () => http.get<{ status: string; timestamp: string }>("/api/v1/health")
};
