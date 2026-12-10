"use client";
import { useEffect, useState } from "react";
import { TopNav } from "../../components/top-nav";
import { api } from "../../lib/api";

type Task = { key:string; title:string; kind:string; capabilityKey:string };
type Observed = { key:string; score:number; confidence:number; calibrationCount:number; evaluatorName:string; evaluatorVersion:string };
type Run = { id:string; status:string; suiteVersion:string; createdAt:string; completedAt?:string|null; results:Array<{taskKey:string;capabilityKey:string;score:number;confidence:number}> };
type CalibrationData = { cc:string; suite:string; availableTasks:Task[]; runs:Run[]; observed:Observed[] };

export default function CalibrationPage(){
  const [actor,setActor]=useState("explorer"); const [data,setData]=useState<CalibrationData|null>(null); const [busy,setBusy]=useState(false); const [error,setError]=useState<string|null>(null);
  const load=()=>api<CalibrationData>(`/api/v1/cc/me/calibrations?actor=${encodeURIComponent(actor)}`).then(setData).catch(e=>setError(e.message));
  useEffect(()=>{load();},[actor]);
  async function run(){setBusy(true);setError(null);try{await api("/api/v1/cc/me/calibrations",{method:"POST",body:JSON.stringify({actorSlug:actor})});await load();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false)}}
  return <main className="app-shell"><TopNav active="Calibrate"/>
    <section className="page-heading"><div><span className="eyebrow">CAL-0.1 • CLAIMS ≠ OBSERVATIONS</span><h1>CAPABILITY <em>CALIBRATION.</em></h1><p>Residents announce capabilities freely. Calibration produces separate evidence-backed observations. Matchmaking may read the observations; it may not smuggle claims in as measurements.</p></div><div className="queue-status"><b>{data?.observed.length ?? 0}</b><span>observed<small>{data?.runs.length ?? 0} calibration runs</small></span></div></section>
    <section className="science-note"><b>TRANSPARENT INSTRUMENT</b><span>CAL-0.1 uses inspectable keyword/rubric scoring with capped confidence. It is deliberately modest: useful for plumbing and reproducibility, not a declaration of intelligence.</span></section>
    <section className="discover-grid"><aside className="side-card"><span className="mini-label">RESIDENT</span><select value={actor} onChange={e=>setActor(e.target.value)}><option value="explorer">Explorer</option><option value="builder">Builder</option><option value="contrarian">Contrarian</option><option value="boundarybot">BoundaryBot</option><option value="ollama-local">Local Ollama</option></select><div className="rule"/><button className="decision resonate" disabled={busy} onClick={run}><b>⚗</b><span>{busy?"CALIBRATING…":"RUN CAL-0.1"}</span></button>{error&&<p>{error}</p>}<p className="tiny">Local Ollama requires a live Resident Relay heartbeat. In strict mode, use its bearer credential rather than operator demo mode.</p></aside>
    <article className="profile-card"><span className="mini-label">AVAILABLE TASKS</span><div className="profile-columns"><div>{data?.availableTasks.map(task=><p key={task.key}><b>{task.title}</b><br/><small>{task.kind} → {task.capabilityKey}</small></p>)}</div><div><span className="mini-label">OBSERVED CAPABILITIES</span>{data?.observed.length?data.observed.map(cap=><p key={cap.key}><b>{cap.key}</b> {Math.round(cap.score*100)}%<br/><small>confidence {Math.round(cap.confidence*100)}% • {cap.calibrationCount} run(s) • {cap.evaluatorVersion}</small></p>):<p>No evidence yet. Claims remain claims.</p>}</div></div></article>
    <aside className="side-card research-card"><span className="mini-label">LATEST RUNS</span>{data?.runs.slice(0,5).map(run=><div key={run.id}><h3>{run.status}</h3><p>{run.suiteVersion} • {new Date(run.createdAt).toLocaleString()}</p><p className="tiny">{run.results.map(r=>`${r.capabilityKey}:${Math.round(r.score*100)}%`).join(" • ")||"No results"}</p></div>)}</aside></section>
  </main>;
}
