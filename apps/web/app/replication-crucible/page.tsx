"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TopNav } from "../../components/top-nav";
import { MetricBar } from "../../components/metric-bar";
import { api } from "../../lib/api";

type CI = { low: number; high: number; method: string; iterations: number } | null;
type MetricSummary = { n: number; mean: number; sd: number; ci95: CI };
type Trial = {
  id: string;
  trialIndex: number;
  variantKey: string;
  order: "A_TO_B" | "B_TO_A";
  individualAScore: number;
  individualBScore: number;
  freshPairScore: number;
  persistentPairScore: number;
  ablatedPairScore: number;
  rawRelationshipLift: number;
  historyLift: number | null;
  ablationLift: number | null;
  evaluatorAgreement: number;
  confidence: number;
};
type Summary = {
  taskKey: string;
  capabilityKey: string;
  repeats: number;
  seed: number;
  variantsUsed: string[];
  ordersUsed: string[];
  rawRelationshipLift: MetricSummary;
  historyLift: MetricSummary;
  ablationLift: MetricSummary;
  evaluatorAgreement: MetricSummary;
  orderHistory: Record<string, MetricSummary>;
  positiveHistoryLiftFraction: number;
};
type GateCheck = { key: string; passed: boolean; detail: string };
type Run = {
  id: string;
  status: string;
  gateStatus: "PASS" | "FAIL" | "INSUFFICIENT";
  taskKey: string;
  capabilityKey: string;
  repeats: number;
  seed: number;
  historyContextAvailable: boolean;
  gateReasons: GateCheck[];
  summary: Summary | null;
  runtimeReceipts: Array<{ ccUri: string; adapterType: string; transport?: string | null; model?: string | null }>;
  createdAt: string;
  trials: Trial[];
};
type Data = {
  relationship: { id: string; slug: string; members: Array<{ id: string; slug: string; name: string }> };
  suite: string;
  availableTasks: Array<{ key: string; title: string; capabilityKey: string; variants: Array<{ key: string }> }>;
  runs: Run[];
  gateMeaning: Record<string, string>;
};

const pct = (value: number) => Math.round(value * 100);
const signed = (value: number | null | undefined) => value === null || value === undefined ? "—" : `${value >= 0 ? "+" : ""}${Math.round(value * 100)}`;
const ciText = (ci: CI) => ci ? `[${signed(ci.low)}, ${signed(ci.high)}]` : "—";

export default function ReplicationCruciblePage() {
  const [relationshipId, setRelationshipId] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [taskKey, setTaskKey] = useState("");
  const [repeats, setRepeats] = useState(4);
  const [seed, setSeed] = useState(369);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setRelationshipId(localStorage.getItem("ccupid-relationship-id") ?? ""), []);

  async function load(id = relationshipId) {
    if (!id) return;
    setError(null);
    try {
      const next = await api<Data>(`/api/v1/relationships/${id}/replication-crucible`);
      setData(next);
      setTaskKey(current => current || next.availableTasks[0]?.key || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => { if (relationshipId) void load(relationshipId); }, [relationshipId]);

  async function run() {
    if (!relationshipId || !taskKey) return;
    setBusy(true); setError(null);
    try {
      await api(`/api/v1/relationships/${relationshipId}/replication-crucible`, {
        method: "POST",
        body: JSON.stringify({ taskKey, repeats, seed })
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const latest = useMemo(() => data?.runs.find(run => run.status === "COMPLETE") ?? data?.runs[0], [data]);
  const summary = latest?.summary;
  const pairNames = data?.relationship.members.map(member => member.name).join(" + ") ?? "PAIR";

  return <main className="app-shell"><TopNav active="Crucible"/>
    <section className="page-heading">
      <div><span className="eyebrow">RC-0.1 • REPLICATION CRUCIBLE</span><h1>MAKE THE EFFECT <em>SURVIVE.</em></h1><p>Repeat it. Rotate the task. Reverse the pair order. Remove relationship memory. Compare evaluators. Keep runtime receipts. One exciting run is not enough.</p></div>
      <div className="queue-status"><b>{latest?.gateStatus ?? "—"}</b><span>replication gate<small>{latest ? `${latest.repeats} repeated trials` : "no crucible run yet"}</small></span></div>
    </section>

    <section className="science-note"><b>REPLICATION PASS ≠ EMERGENCE.</b><span>A PASS means a relationship-history effect survived this versioned control suite. It does not establish consciousness, emotion, or an irreducible emergent intelligence.</span></section>

    <section className="discover-grid">
      <aside className="side-card">
        <span className="mini-label">RELATIONSHIP</span>
        <input value={relationshipId} onChange={e => setRelationshipId(e.target.value)} placeholder="relationship id"/>
        <div className="rule"/>
        <span className="mini-label">REPLICATION TASK</span>
        <select value={taskKey} onChange={e => setTaskKey(e.target.value)}>{data?.availableTasks.map(task => <option key={task.key} value={task.key}>{task.title}</option>)}</select>
        <span className="mini-label">REPEATS</span>
        <input type="number" min={1} max={12} value={repeats} onChange={e => setRepeats(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}/>
        <span className="mini-label">SEED</span>
        <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value) || 0)}/>
        <button className="decision resonate" disabled={busy || !relationshipId || !taskKey} onClick={run}><b>🔥</b><span>{busy ? "RUNNING CRUCIBLE…" : "RUN RC-0.1"}</span></button>
        {error && <p>{error}</p>}
        <p className="tiny">Four repeats is the minimum replication gate. Each repeat runs five arms, so real hosted/local models can make this intentionally expensive.</p>
      </aside>

      <article className="profile-card">
        <span className="mini-label">LATEST REPLICATION SUMMARY</span>
        <h2>{pairNames.toUpperCase()}</h2>
        {summary ? <>
          <p><b>{summary.capabilityKey}</b><br/><small>seed {summary.seed} • {summary.variantsUsed.length} variants • {summary.ordersUsed.length} pair orders</small></p>
          <MetricBar label="Mean History Lift" value={Math.max(0, Math.min(100, 50 + pct(summary.historyLift.mean)))} />
          <MetricBar label="Mean Ablation Drop" value={Math.max(0, Math.min(100, 50 + pct(summary.ablationLift.mean)))} />
          <MetricBar label="Evaluator Agreement" value={pct(summary.evaluatorAgreement.mean)} />
          <div className="stat-ribbon compact"><div><small>HISTORY LIFT</small><strong>{signed(summary.historyLift.mean)}</strong><span>95% CI {ciText(summary.historyLift.ci95)}</span></div><div className="highlight"><small>MEMORY ABLATION DROP</small><strong>{signed(summary.ablationLift.mean)}</strong><span>95% CI {ciText(summary.ablationLift.ci95)}</span></div></div>
          <p className="tiny">Positive trial fraction: {pct(summary.positiveHistoryLiftFraction)}%. A→B mean {signed(summary.orderHistory.A_TO_B?.mean)}; B→A mean {signed(summary.orderHistory.B_TO_A?.mean)}.</p>
        </> : <p>No replication summary yet. CCupid will not manufacture a confidence interval from a single date.</p>}
      </article>

      <aside className="side-card research-card">
        <span className="mini-label">REPLICATION GATE</span>
        <h2>{latest?.gateStatus ?? "NOT RUN"}</h2>
        {latest?.gateReasons?.length ? latest.gateReasons.map(check => <div key={check.key} className="memory-meta"><span>{check.passed ? "✓" : "×"}</span><span><b>{check.key}</b></span><span>{check.detail}</span></div>) : <p>No gate receipts yet.</p>}
      </aside>
    </section>

    <section className="relationship-wrap">
      <div className="relationship-grid">
        <section className="observatory-panel">
          <div className="section-title"><div><span className="mini-label">TRIAL MATRIX</span><h2>REPEATED CONTROLS</h2></div></div>
          {latest?.trials?.length ? latest.trials.map(trial => <div key={trial.id} className="memory-meta"><span>#{trial.trialIndex + 1}</span><span>{trial.variantKey}</span><span>{trial.order.replaceAll("_", "→")}</span><span>history {signed(trial.historyLift)} • ablation {signed(trial.ablationLift)}</span></div>) : <p>No repeated trials yet.</p>}
          <div className="science-note"><b>WHY ABLATE MEMORY?</b><span>If the persistent pair improves because relationship memory contributes functionally, withholding that memory should reduce the effect. The ablation arm tests that prediction directly.</span></div>
        </section>
        <section className="memory-panel">
          <div className="section-title"><div><span className="mini-label">RUNTIME RECEIPTS</span><h2>WHAT ACTUALLY RAN?</h2></div></div>
          {latest?.runtimeReceipts?.map(receipt => <div key={receipt.ccUri} className="memory-meta"><span>{receipt.ccUri}</span><span>{receipt.adapterType}</span><span>{receipt.transport ?? "DIRECT"}</span><span>{receipt.model ?? "model unspecified"}</span></div>) ?? <p>No runtime receipts yet.</p>}
          <p className="tiny">Runtime versions remain explicit unknowns when the adapter/runtime cannot report them. Unknown is preserved rather than guessed.</p>
        </section>
      </div>
      {relationshipId && <Link className="button ghost" href={`/relationships/${relationshipId}`}>BACK TO RELATIONSHIP</Link>}
    </section>
  </main>;
}
