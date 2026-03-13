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

export type DataAccessStatus = "PENDING" | "APPROVED" | "REJECTED" | "REVOKED" | "EXPIRED";
export type AgreementStatus = "PENDING" | "SIGNED" | "REJECTED" | "TERMINATED";
export type AuditAction =
  | "LOGIN"
  | "LOGOUT"
  | "VIEW_DATA"
  | "EXPORT_DATA"
  | "CREATE_PROJECT"
  | "UPDATE_PROJECT"
  | "DELETE_PROJECT"
  | "APPLY_ACCESS"
  | "APPROVE_ACCESS"
  | "REJECT_ACCESS"
  | "REVOKE_ACCESS"
  | "SIGN_AGREEMENT"
  | "TERMINATE_AGREEMENT"
  | "API_ACCESS";

export interface ResearchProject {
  id: number;
  name: string;
  description: string;
  institution: string;
  principalInvestigator: string;
  contactEmail: string;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "PAUSED" | "FINISHED";
  createdBy: {
    id: number;
    name: string;
    email: string;
  };
  _count?: {
    dataAccesses: number;
    agreements: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DataAccessRequest {
  id: number;
  projectId: number;
  requesterId: number;
  dataTypes: string;
  purpose: string;
  startDate: string;
  endDate: string;
  status: DataAccessStatus;
  reviewedById?: number;
  reviewedAt?: string;
  reviewComment?: string;
  project?: {
    id: number;
    name: string;
    institution: string;
  };
  requester?: {
    id: number;
    name: string;
    email: string;
  };
  reviewedBy?: {
    id: number;
    name: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DataUseAgreement {
  id: number;
  accessRequestId: number;
  projectId: number;
  signerId: number;
  agreementText: string;
  signedAt?: string;
  status: AgreementStatus;
  ipAddress?: string;
  userAgent?: string;
  terminatedAt?: string;
  terminatedById?: number;
  terminateReason?: string;
  project?: {
    id: number;
    name: string;
    institution: string;
  };
  signer?: {
    id: number;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: number;
  userId: number;
  projectId?: number;
  action: AuditAction;
  resourceType: string;
  resourceId?: number;
  details?: string;
  ipAddress?: string;
  userAgent?: string;
  user?: {
    id: number;
    name: string;
    email: string;
    role: Role;
  };
  project?: {
    id: number;
    name: string;
  };
  createdAt: string;
}

export interface AnonymizedSleepRecord {
  anonymousId: string;
  ageGroup: string;
  gender: string;
  sleepStartHour: number;
  sleepEndHour: number;
  durationHours: number;
  qualityScore: number;
  noiseLevel: number | null;
  temperature: number | null;
  humidity: number | null;
  lightLevel: number | null;
  caffeineIntake: number | null;
  alcoholIntake: number | null;
  exerciseMinutes: number | null;
  createdAt: string;
}

export interface AnonymizedAssessment {
  anonymousId: string;
  ageGroup: string;
  gender: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
  totalScore: number;
  riskLevel: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface APIKey {
  id: number;
  projectId: number;
  key: string;
  name: string;
  permissions: string[];
  rateLimit: number;
  isActive: boolean;
  expiresAt?: string;
  lastUsedAt?: string;
  createdAt: string;
}

export interface DataExportResponse {
  message: string;
  exportId: number;
  expiresAt: string;
  data: {
    sleepRecords?: AnonymizedSleepRecord[];
    assessments?: AnonymizedAssessment[];
  };
}
