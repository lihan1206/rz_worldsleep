import type { Role, ResearcherApplication } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: number;
        role: Role;
      };
      user?: {
        id: number;
        name: string;
        email?: string;
        role: Role;
      };
      researchApplication?: ResearcherApplication & {
        user: {
          id: number;
          name: string;
          email: string;
        };
      };
      apiKey?: {
        id: number;
        applicationId: number;
        rateLimit: number;
      };
    }
  }
}

export {};
