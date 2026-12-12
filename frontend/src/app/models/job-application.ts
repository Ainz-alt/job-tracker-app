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
  /** e.g. "Technical interview" */
  nextStep?: string | null;
  /** ISO instant */
  nextStepAt?: string | null;
  /** yyyy-MM-dd reminder date */
  followUpOn?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** e.g. LinkedIn profile */
  contactUrl?: string | null;
  /** Which resume was sent, e.g. "Backend v3" */
  resumeVersion?: string | null;
  starred: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NewApplication {
  company: string;
  role: string;
  status: ApplicationStatus;
  jobUrl?: string;
  location?: string;
  salaryRange?: string;
  appliedOn?: string;
  notes?: string;
  nextStep?: string;
  nextStepAt?: string;
  followUpOn?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactUrl?: string;
  resumeVersion?: string;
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

/** An application found in a "you applied" email, waiting for Add or Dismiss. */
export interface DetectedApplication {
  id: number;
  company: string | null;
  role: string | null;
  site: string | null;
  appliedOn: string;
  subject: string | null;
  fromAddress: string | null;
  gmailUrl: string;
}

export interface EmailCheckResult {
  replies: number;
  applications: number;
}

/** POST /api/applications/bulk. GHOSTED = to Rejected, counted as "no reply" in stats. */
export type BulkAction = 'STATUS' | 'GHOSTED' | 'STAR' | 'UNSTAR' | 'DELETE';

export interface BulkRequest {
  ids: number[];
  action: BulkAction;
  status?: ApplicationStatus;
}

/** GET /api/stats */
export interface Stats {
  total: number;
  wishlist: number;
  applied: number;
  inProgress: number;
  responded: number;
  /** 0..1, null until something is applied */
  responseRate: number | null;
  avgDaysToResponse: number | null;
  interviews: number;
  offers: number;
  ghosted: number;
  funnel: { status: ApplicationStatus; count: number }[];
  weekly: { weekStart: string; count: number }[];
  /** Most used first; only applied jobs with a resume version. */
  byResume: { version: string; applied: number; responded: number }[];
}
