export type Role = "USER" | "DOCTOR" | "ADMIN" | "RESEARCHER";

export interface UserProfile {
  id: number;
  name: string;
  phone?: string;
  email?: string;
  age?: number;
  gender?: string;
  role: Role;
  medicalHistory?: string;
  allergyHistory?: string;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  message: string;
}

export interface DashboardOverview {
  role: Role;
  overview: Record<string, number | string | null>;
}

export interface SleepAssessment {
  id: number;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
  totalScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  suggestion: string;
  createdAt: string;
}

export interface SleepRecord {
  id: number;
  sleepStart: string;
  sleepEnd: string;
  durationHours: number;
  qualityScore: number;
  noiseLevel?: number;
  temperature?: number;
  humidity?: number;
  lightLevel?: number;
  caffeineIntake?: number;
  alcoholIntake?: number;
  exerciseMinutes?: number;
  createdAt: string;
}

export interface InterventionTask {
  id: number;
  title: string;
  taskType: string;
  completed: boolean;
  dueDate?: string;
  notes?: string;
}

export interface InterventionPlan {
  id: number;
  title: string;
  description: string;
  status: "ACTIVE" | "PAUSED" | "FINISHED";
  startDate: string;
  endDate?: string;
  tasks: InterventionTask[];
  createdBy: {
    id: number;
    name: string;
    role: Role;
  };
}
