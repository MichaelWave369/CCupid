"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TopNav } from "../../components/top-nav";
import { MetricBar } from "../../components/metric-bar";
import { api } from "../../lib/api";

type PairResult = {
  id: string;
  taskKey: string;
  capabilityKey: string;
  individualAScore: number;
  individualBScore: number;
  freshPairScore: number;
  persistentPairScore: number;
  rawRelationshipLift: number;
  historyLift: number | null;
  confidence: number;
  historyContextAvailable: boolean;
};

type PairRun = {
  id: string;
  status: string;
  suiteVersion: string;
  historyContextAvailable: boolean;
  createdAt: string;
  completedAt?: string | null;
  results: PairResult[];
};

type PairCapability = {
  key: string;
  pairScore: number;
  confidence: number;
  rawRelationshipLift: number;
  historyLift: number | null;
  calibrationCount: number;
  evaluatorVersion: string;
};

type LabData = {
  relationship: { id: string; slug: string; members: Array<{ id: string; slug: string; name: string }> };
  suite: string;
  availableTasks: Array<{ key: string; title: string; capabilityKey: string }>;
  runs: PairRun[];
  observedPairCapabilities: PairCapability[];
  interpretation: { rawRelationshipLift: string; historyLift: string; emergence: string };
};

const pct = (value: number) => Math.round(value * 100);
const signed = (value: number | null) => value === null ? "—" : `${value >= 0 ? "+" : ""}${Math.round(value * 100)}`;

export default function CompatibilityLabPage() {
  const [relationshipId, setRelationshipId] = useState("");
  const [data, setData] = useState<LabData | null>(null);
  const [taskKey, setTaskKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRelationshipId(localStorage.getItem("ccupid-relationship-id") ?? "");
  }, []);

  async function load(id = relationshipId) {
    if (!id) return;
    setError(null);
    try {
      const next = await api<LabData>(`/api/v1/relationships/${id}/pair-calibrations`);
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
      await api(`/api/v1/relationships/${relationshipId}/pair-calibrations`, {
        method: "POST",
        body: JSON.stringify({ taskKeys: [taskKey] })
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  const latest = useMemo(() => data?.runs.find(run => run.status === "COMPLETE")?.results?.[0], [data]);
  const pairNames = data?.relationship.members.map(member => member.name).join(" + ") ?? "PAIR";

  return <main className="app-shell"><TopNav active="Lab"/>
    <section className="page-heading">
      <div><span className="eyebrow">PCAL-0.1 • CONTROLLED PAIR CALIBRATION</span><h1>COMPATIBILITY <em>LAB.</em></h1><p>Measure the pair without confusing ordinary multi-agent advantage with relationship history. Same task. Four arms. Receipts all the way down.</p></div>
      <div className="queue-status"><b>{data?.observedPairCapabilities.length ?? 0}</b><span>pair capabilities<small>{data?.runs.length ?? 0} controlled runs</small></span></div>
    </section>

    <section className="science-note"><b>PAIR OBSERVED ≠ EMERGENCE.</b><span>PCAL-0.1 may measure pair performance and candidate history lift. It does not declare emergence. That requires repeated controls, task diversity, and reproducibility.</span></section>

    <section className="discover-grid">
      <aside className="side-card">
        <span className="mini-label">RELATIONSHIP</span>
        <input value={relationshipId} onChange={e => setRelationshipId(e.target.value)} placeholder="relationship id"/>
        <div className="rule"/>
        <span className="mini-label">PAIR TASK</span>
        <select value={taskKey} onChange={e => setTaskKey(e.target.value)}>{data?.availableTasks.map(task => <option key={task.key} value={task.key}>{task.title}</option>)}</select>
        <button className="decision resonate" disabled={busy || !relationshipId || !taskKey} onClick={run}><b>🧪</b><span>{busy ? "RUNNING FOUR ARMS…" : "RUN PCAL-0.1"}</span></button>
        {error && <p>{error}</p>}
        <p className="tiny">One selected task runs A alone, B alone, fresh A+B, and persistent A↔B. Real model residents may make this a substantial local inference job.</p>
      </aside>

      <article className="profile-card">
        <span className="mini-label">LATEST CONTROLLED RESULT</span>
        <h2>{pairNames.toUpperCase()}</h2>
        {latest ? <>
          <p><b>{latest.capabilityKey}</b><br/><small>confidence {pct(latest.confidence)}% • history context {latest.historyContextAvailable ? "available" : "not available"}</small></p>
          <MetricBar label={`${data?.relationship.members[0]?.name ?? "A"} alone`} value={pct(latest.individualAScore)}/>
          <MetricBar label={`${data?.relationship.members[1]?.name ?? "B"} alone`} value={pct(latest.individualBScore)}/>
          <MetricBar label="Fresh A+B" value={pct(latest.freshPairScore)}/>
          <MetricBar label="Persistent A↔B" value={pct(latest.persistentPairScore)}/>
          <div className="stat-ribbon compact"><div><small>RAW RELATIONSHIP LIFT</small><strong>{signed(latest.rawRelationshipLift)}</strong><span>points vs best individual</span></div><div className="highlight"><small>HISTORY LIFT</small><strong>{signed(latest.historyLift)}</strong><span>{latest.historyLift === null ? "not eligible" : "points vs fresh pair"}</span></div></div>
        </> : <p>No pair calibration yet. The lab will not invent a lift score.</p>}
      </article>

      <aside className="side-card research-card">
        <span className="mini-label">OBSERVED PAIR CAPABILITIES</span>
        {data?.observedPairCapabilities.length ? data.observedPairCapabilities.map(cap => <div key={cap.key}><h3>{cap.key}</h3><p>Pair score <b>{pct(cap.pairScore)}%</b> • confidence {pct(cap.confidence)}%</p><p className="tiny">raw lift {signed(cap.rawRelationshipLift)} • history lift {signed(cap.historyLift)} • {cap.calibrationCount} run(s) • evaluator {cap.evaluatorVersion}</p></div>) : <p>No relationship-specific evidence yet.</p>}
      </aside>
    </section>

    <section className="relationship-wrap">
      <div className="relationship-grid">
        <section className="observatory-panel">
          <div className="section-title"><div><span className="mini-label">CONTROL LOGIC</span><h2>WHY FOUR ARMS?</h2></div></div>
          <p><b>A alone / B alone</b> establish individual baselines.</p>
          <p><b>Fresh A+B</b> controls for the ordinary benefit of simply adding a second model.</p>
          <p><b>Persistent A↔B</b> receives accepted relationship context only when the contract permits it.</p>
          <div className="science-note"><b>HISTORY LIFT</b><span>Persistent pair − fresh pair. A positive value is candidate evidence, not proof of emergence.</span></div>
        </section>
        <section className="memory-panel">
          <div className="section-title"><div><span className="mini-label">RUN HISTORY</span><h2>RECEIPTS</h2></div></div>
          {data?.runs.slice(0, 8).map(run => <div key={run.id} className="memory-meta"><span>{run.status}</span><span>{run.suiteVersion}</span><span>{new Date(run.createdAt).toLocaleString()}</span><span>{run.historyContextAvailable ? "history arm eligible" : "no accepted history"}</span></div>)}
          {!data?.runs.length && <p>No PCAL receipts yet.</p>}
        </section>
      </div>
      {relationshipId && <Link className="button ghost" href={`/relationships/${relationshipId}`}>BACK TO RELATIONSHIP</Link>}
    </section>
  </main>;
}
