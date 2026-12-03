import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export type Verdict = "fit" | "no_fit";
export type Classification = { id: string; verdict: Verdict; reason: string };

const MODEL = process.env.LLM_MODEL || "claude-opus-5-5";
const EFFORT = (process.env.LLM_EFFORT || "low") as "low" | "medium" | "high";
const useMock = () => process.env.LLM_PROVIDER === "mock";

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic({ maxRetries: 3, timeout: 90_000 });
  return client;
}

async function structured<T extends z.ZodType>(system: string, user: string, schema: T, maxTokens: number) {
  const res = await anthropic().messages.parse({
    model: MODEL,
    max_tokens: maxTokens,
    system,
    output_config: { effort: EFFORT, format: zodOutputFormat(schema) },
    messages: [{ role: "user", content: user }],
  });
  if (res.stop_reason === "refusal") throw new Error("Model declined the request");
  if (res.stop_reason === "max_tokens") throw new Error("Model output was cut off (max_tokens)");
  if (!res.parsed_output) throw new Error("Model returned output that did not match the schema");
  return res.parsed_output as z.infer<T>;
}

// ------------------------------------------------------------------ prompt generation

const PromptsSchema = z.object({
  company_fit_prompt: z.string(),
  title_fit_prompt: z.string(),
});

const GENERATOR_SYSTEM = `You write classification instructions for a B2B lead qualification pipeline.
You will be given the text of an Ideal Customer Profile (ICP) document. Write two prompts:

1. company_fit_prompt - instructions a model will follow to decide whether ONE company is a fit for this ICP.
   It is applied to company records containing name, industry, industry tags, description, products,
   employee count / range, location and similar fields. Spell out concretely:
   - which segments / industries / niches count as a fit (list them, with examples of matching industry labels)
   - the headcount range(s) and how to treat borderline or missing headcount
   - the target geographies
   - any disqualifying signals from the ICP
   - what to do when data is missing or too thin to judge (default to no_fit)
2. title_fit_prompt - instructions to decide whether ONE person's job title makes them a relevant
   decision maker for this ICP. List the primary and secondary buyer titles, the functions and seniority levels
   that count, close variants that should also be accepted (e.g. regional / senior versions), and titles that
   should be rejected (wrong function, too junior, assistants, interns, etc.).

Write both prompts as plain, direct instructions addressed to the classifier, in English, using short bullet lists.
Base everything on the ICP text; do not invent criteria it does not support. Do not describe an output format -
the pipeline adds that itself.`;

export async function generatePrompts(icpText: string) {
  if (useMock()) return mockPrompts(icpText);
  return structured(GENERATOR_SYSTEM, `ICP document:\n\n${icpText}`, PromptsSchema, 8000);
}

// ------------------------------------------------------------------ batch classification

const BatchSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      verdict: z.enum(["fit", "no_fit"]),
      reason: z.string(),
    }),
  ),
});

const OUTPUT_RULES = `You will receive a numbered list of records. Return exactly one result per record, using its id.
verdict must be "fit" or "no_fit". reason is one short sentence (max ~20 words) explaining the decision.`;

async function classify(
  instructions: string,
  items: { id: string; text: string }[],
  mock: (text: string) => Omit<Classification, "id">,
): Promise<Classification[]> {
  if (useMock()) {
    return items.map((it) => ({ id: it.id, ...mock(it.text) }));
  }
  const body = items.map((it) => `### id: ${it.id}\n${it.text}`).join("\n\n");
  const out = await structured(`${instructions}\n\n${OUTPUT_RULES}`, body, BatchSchema, 16000);
  const wanted = new Set(items.map((i) => i.id));
  return out.results.filter((r) => wanted.has(r.id));
}

export function classifyCompanies(prompt: string, items: { id: string; text: string }[]) {
  return classify(prompt, items, mockCompany);
}

export function classifyTitles(prompt: string, items: { id: string; text: string }[]) {
  return classify(prompt, items, mockTitle);
}

// ------------------------------------------------------------------ offline mock (LLM_PROVIDER=mock)
// Very rough keyword rules so the whole pipeline can be exercised without an API key.

function mockPrompts(icpText: string) {
  const snippet = icpText.slice(0, 1500);
  return {
    company_fit_prompt: `Decide whether the company matches this ICP. Use industry, description, headcount and location.\n\nICP:\n${snippet}`,
    title_fit_prompt: `Decide whether the job title is a buyer / decision maker named in this ICP (sales, marketing and strategy leadership).\n\nICP:\n${snippet}`,
  };
}

function mockCompany(text: string): Omit<Classification, "id"> {
  const t = text.toLowerCase();
  const size = t.match(/employees: ([\d,+-]+)/)?.[1];
  const sizeOk = !!size && ["11-50", "51-200", "201-500"].includes(size);
  const geoOk = /(united states|canada|europe|united kingdom|germany|france|netherlands|ireland)/.test(t);
  if (t.includes("no firmographic data")) return { verdict: "no_fit", reason: "Not enough company data to judge" };
  if (!sizeOk) return { verdict: "no_fit", reason: `Headcount ${size ?? "unknown"} is outside the target range` };
  if (!geoOk) return { verdict: "no_fit", reason: "Located outside North America / Europe" };
  return { verdict: "fit", reason: `Headcount ${size} in a target region` };
}

function mockTitle(text: string): Omit<Classification, "id"> {
  const t = text.toLowerCase();
  const fn = /(sales|marketing|strategy|revenue|business development)/.test(t);
  const level = /(chief|vp|vice president|director|head|manager|cmo|cro)/.test(t);
  if (!fn) return { verdict: "no_fit", reason: "Not a sales, marketing or strategy role" };
  if (!level) return { verdict: "no_fit", reason: "Not a decision-making level" };
  return { verdict: "fit", reason: "Sales / marketing / strategy leadership role" };
}
