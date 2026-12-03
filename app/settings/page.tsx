import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

async function dbStatus() {
  try {
    await queryOne("select 1 from campaigns limit 1");
    return "Connected";
  } catch (err) {
    return `Not available (${(err as Error).message})`;
  }
}

export default async function Settings() {
  const provider = process.env.LLM_PROVIDER === "mock" ? "Mock (offline rules)" : "Anthropic";
  const rows: [string, string][] = [
    ["Database", await dbStatus()],
    ["LLM provider", provider],
    ["Model", process.env.LLM_MODEL || "claude-opus-5-5"],
    ["Effort", process.env.LLM_EFFORT || "low"],
    ["API key", process.env.ANTHROPIC_API_KEY ? "Configured" : "Missing"],
  ];
  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      <div className="card">
        <h3>Environment</h3>
        <table className="breakdown">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small" style={{ marginTop: 12 }}>
          These values come from environment variables. See <code>.env.example</code> in the repository.
        </p>
      </div>
    </>
  );
}
