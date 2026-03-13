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

// ==================== 科研数据共享模块类型 ====================

export type ResearcherApplicationStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type DataAccessLevel = "NONE" | "BASIC" | "ANONYMOUS" | "FULL";
export type AnonymizationLevel = "NONE" | "STANDARD" | "STRICT";

export interface ResearcherApplication {
  id: number;
  userId: number;
  institution: string;
  researchField: string;
  researchPurpose: string;
  credentials?: string;
  status: ResearcherApplicationStatus;
  reviewedBy?: number;
  reviewedAt?: string;
  rejectionReason?: string;
  accessLevel: DataAccessLevel;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
  dataAgreements?: DataUseAgreement[];
}

export interface DataUseAgreement {
  id: number;
  applicationId: number;
  version: string;
  agreementText: string;
  signedAt: string;
  expiresAt: string;
  dataUsageScope: string;
  dataRetentionDays: number;
  allowThirdParty: boolean;
  allowPublication: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface DataExport {
  id: number;
  applicationId: number;
  exportType: string;
  filters?: string;
  anonymizationLevel: AnonymizationLevel;
  recordCount: number;
  fileUrl?: string;
  fileSize?: number;
  checksum?: string;
  expiresAt: string;
  downloadedAt?: string;
  downloadCount: number;
  status: "PROCESSING" | "COMPLETED" | "FAILED" | "EXPIRED";
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface AuditLog {
  id: number;
  applicationId: number;
  actionType: string;
  actionDetails?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  resourceType?: string;
  resourceId?: string;
  success: boolean;
  errorMessage?: string;
  createdAt: string;
}

export interface ResearchProject {
  id: number;
  name: string;
  description: string;
  principalInvestigator: number;
  participatingCenters: string;
  startDate: string;
  endDate?: string;
  status: string;
  dataSharingAgreement: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchApiKey {
  id: number;
  applicationId: number;
  keyHash: string;
  name: string;
  permissions: string;
  rateLimit: number;
  lastUsedAt?: string;
  expiresAt?: string;
  isActive: boolean;
  revokedAt?: string;
  revokedReason?: string;
  createdAt: string;
}
