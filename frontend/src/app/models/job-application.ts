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