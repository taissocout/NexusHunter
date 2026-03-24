export type WorkModel = 'remoto' | 'híbrido' | 'presencial' | 'desconhecido';
export type JobType = 'estágio' | 'CLT' | 'PJ' | 'desconhecido';
export type JobSource = 'linkedin' | 'google-dork' | 'gupy' | 'greenhouse' | 'lever';
export type DateFilter = 'past24Hours' | 'pastWeek' | 'past2Weeks' | 'pastMonth' | 'past3Months' | 'anytime';

export interface JobListing {
  url: string;
  title: string;
  company: string;
  location: string;
  workModel: WorkModel;
  jobType: JobType;
  publishedAt: string;
  publishedDate?: Date;
  description: string;
  hasEasyApply: boolean;
  mentionsEnglish: boolean;
  requiredEnglishLevel?: string;
  salaryRange?: string;
  applicantCount?: string;
  source?: JobSource;
}

export interface SearchFilters {
  query: string;
  location?: string;
  datePosted?: DateFilter;
  workModel?: string[];
  jobType?: string[];
  easyApplyOnly?: boolean;
}
