const COLORS: Record<string, string> = {
  completed: "green",
  qualified: "green",
  fit: "green",
  processing: "blue",
  importing: "blue",
  paused: "amber",
  failed: "red",
  no_fit: "red",
};

const LABELS: Record<string, string> = {
  no_fit: "No fit",
  fit: "Fit",
  blank_email: "Blank email",
  malformed_email: "Malformed email",
  duplicate_email: "Duplicate email",
  company_no_fit: "Company no fit",
  title_no_fit: "Title no fit",
  personal_email: "Personal email",
  domain_mismatch: "Domain mismatch",
};

export function StatusBadge({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="muted">—</span>;
  const label = LABELS[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
  return <span className={`badge ${COLORS[value] ?? ""}`}>{label}</span>;
}
