import type { CampaignStats } from "@/lib/stats";

export type Campaign = {
  id: string;
  name: string;
  status: "importing" | "processing" | "paused" | "completed" | "failed";
  stage: "import" | "clean" | "prompts" | "company_fit" | "title_fit" | "finalize" | "done";
  csv_filename: string | null;
  icp_filename: string | null;
  icp_text: string | null;
  company_prompt: string | null;
  title_prompt: string | null;
  used_company_prompt: string | null;
  used_title_prompt: string | null;
  last_error: string | null;
  fail_count: number;
  created_at: string;
  completed_at: string | null;
  stats: CampaignStats;
};
