export type ApplicationStatus =
  | 'WISHLIST' | 'APPLIED' | 'ASSESSMENT' | 'INTERVIEW' | 'OFFER' | 'REJECTED';

export interface JobApplication {
  id: number;
  company: string;
  role: string;
  jobUrl?: string;
  location?: string;
  salaryRange?: string;
  status: ApplicationStatus;
  appliedOn?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewApplication {
  company: string;
  role: string;
  status: ApplicationStatus;
  jobUrl?: string;
  location?: string;
  appliedOn?: string;
  notes?: string;
}

export interface StatusHistoryEntry {
  id: number;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  source: string;
  changedAt: string;
}

export interface EmailReply {
  id: number;
  fromAddress: string | null;
  subject: string | null;
  snippet: string | null;
  receivedAt: string;
  seen: boolean;
  gmailUrl: string;
}

export interface EmailStatus {
  configured: boolean;
  connected: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
}
