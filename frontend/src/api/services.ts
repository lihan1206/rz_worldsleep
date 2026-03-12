import type { AuthResponse, DashboardOverview, InterventionPlan, SleepAssessment, SleepRecord, UserProfile } from "../types/models";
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
