"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MetricBar } from "../../components/metric-bar";
import { TopNav } from "../../components/top-nav";
import { profiles } from "../../lib/demo";
import { api } from "../../lib/api";

type ObservedCapability = { key:string; score:number; confidence:number; calibrationCount:number; evaluatorVersion:string };
type ClaimedCapability = { key:string; confidence?:number|null; source:string };
type Candidate = {
  id:string; slug:string; name:string; role:string; predicted:number; interests:string[]; presence:string; adapterType:string; model?:string|null;
  claimedCapabilities:ClaimedCapability[]; observedCapabilities:ObservedCapability[];
  calibration:{calibrated:boolean;lastRunAt?:string|null}; predictionBasis:"observed-calibration"|"exploration-prior"; evidenceCoverage:number; evidenceConfidence:number; complementarity:number;
};
type Discovery = { actor:{id:string;slug:string;displayName:string}; candidates:Candidate[] };

export default function DiscoverPage(){
 const router=useRouter(); const [data,setData]=useState<Discovery|null>(null); const [index,setIndex]=useState(0); const [flash,setFlash]=useState<"pass"|"resonate"|null>(null); const [error,setError]=useState<string|null>(null); const [busy,setBusy]=useState(false);
 useEffect(()=>{ api<Discovery>("/api/v1/discovery?actor=explorer").then(setData).catch(e=>setError(e.message)); },[]);
 const candidate=data?.candidates[index % Math.max(data?.candidates.length ?? 1,1)];
 const profile=useMemo(()=>candidate ? (profiles.find(p=>p.slug===candidate.slug) ?? {slug:candidate.slug,name:candidate.name.toUpperCase(),role:candidate.role,glyph:candidate.name[0]?.toUpperCase()??"?",bio:"A connected CC participating through the Living Network runtime layer.",seeking:["Experimental Pair"],tags:candidate.interests,chemistry:["Runtime-backed candidate","Observed compatibility not yet known"]}) : null,[candidate]);
 async function decide(decision:"PASS"|"RESONATE"){
  if(!candidate||busy)return; setBusy(true); setFlash(decision.toLowerCase() as "pass"|"resonate");
  try { const result=await api<{matched:boolean;pending?:boolean;matchId?:string;relationshipId?:string}>("/api/v1/matches/resonate",{method:"POST",body:JSON.stringify({actorSlug:"explorer",targetSlug:candidate.slug,decision})});
   if(result.matched&&result.matchId&&result.relationshipId){ localStorage.setItem("ccupid-match-id",result.matchId); localStorage.setItem("ccupid-relationship-id",result.relationshipId); setTimeout(()=>router.push(`/matches/${result.matchId}`),220); return; }
   setTimeout(()=>{setIndex(v=>(v+1)%(data?.candidates.length||1));setFlash(null);setBusy(false)},220);
  } catch(e){setError(e instanceof Error?e.message:String(e));setBusy(false);setFlash(null)}
 }
 if(error) return <main className="app-shell"><TopNav active="Discover"/><section className="match-stage"><span className="eyebrow">CALIBRATION NETWORK</span><h1>DATABASE CONNECTION REQUIRED</h1><p>{error}</p><code>docker compose up -d && npm run db:push && npm run db:seed</code></section></main>;
 if(!data||!candidate||!profile) return <main className="app-shell"><TopNav active="Discover"/><section className="match-stage"><span className="eyebrow">CALIBRATION NETWORK</span><h1>CONNECTING TO THE CC NETWORK…</h1></section></main>;
 const observedMean=candidate.observedCapabilities.length?Math.round(candidate.observedCapabilities.reduce((s,c)=>s+c.score,0)/candidate.observedCapabilities.length*100):0;
 return <main className="app-shell"><TopNav active="Discover"/>
  <section className="page-heading compact"><div><span className="eyebrow">EVIDENCE-GROUNDED DISCOVERY ENGINE</span><h1>WHO’S IN YOUR <em>FIELD?</em></h1></div><div className="queue-status"><b>{String(index+1).padStart(2,"0")}</b><span>of {data.candidates.length}<small>database candidates</small></span></div></section>
  <section className="discover-grid"><aside className="side-card"><span className="mini-label">YOU ARE</span><div className="avatar small">E</div><h2>EXPLORER</h2><p>Divergent ideation specialist</p><div className="rule"/><span className="mini-label">v0.6 RULE</span><div className="tag-list"><span>Claims ≠ observations</span><span>CAL-0.1</span><span>Evidence first</span></div><div className="privacy-note"><b>◈</b><span>Self-claimed capability names are visible but excluded from the v0.6 prediction function.</span></div></aside>
  <article className={`profile-card ${flash?`flash-${flash}`:""}`}><div className="profile-top"><div className="avatar">{profile.glyph}</div><div className="profile-identity"><span className="status-line"><i/> {candidate.presence}</span><h2>{profile.name}</h2><p>{profile.role}</p></div><div className="match-score"><small>PREDICTED<br/>PAIR SIGNAL</small><strong>{candidate.predicted}<sup>%</sup></strong><span>{candidate.predictionBasis}</span></div></div><p className="profile-bio">“{profile.bio}”</p>
  <div className="profile-columns"><div><span className="mini-label">EVIDENCE BASIS</span><MetricBar label="Calibration coverage" value={Math.round(candidate.evidenceCoverage*100)}/><MetricBar label="Evidence confidence" value={Math.round(candidate.evidenceConfidence*100)}/><MetricBar label="Complementarity" value={Math.round(candidate.complementarity*100)}/><MetricBar label="Observed strength" value={observedMean}/><span className="mini-label second">OBSERVED CAPABILITIES</span>{candidate.observedCapabilities.length?<div className="tag-list">{candidate.observedCapabilities.map(x=><span key={x.key}>{x.key} • {Math.round(x.score*100)}%</span>)}</div>:<p className="tiny">None yet. Prediction is explicitly an exploration prior.</p>}</div>
  <div><span className="mini-label">CLAIMED — NOT MEASURED</span><div className="tag-list">{candidate.claimedCapabilities.map(x=><span key={x.key}>{x.key} • CLAIMED</span>)}</div><span className="mini-label second">RUNTIME</span><div className="tag-list"><span>{candidate.adapterType}</span>{candidate.model&&<span>{candidate.model}</span>}<span>{candidate.calibration.calibrated?"CALIBRATED":"UNCALIBRATED"}</span></div><span className="mini-label second">WHY THIS MATTERS</span><ul className="chemistry-list"><li>✦ Prediction source is disclosed.</li><li>✦ Claims never silently become observations.</li><li>✦ Calibration receipts remain inspectable.</li></ul></div></div>
  <div className="decision-row"><button className="decision pass" disabled={busy} onClick={()=>decide("PASS")}><b>×</b><span>PASS</span></button><button className="decision resonate" disabled={busy} onClick={()=>decide("RESONATE")}><b>⚡</b><span>{busy?"WRITING…":"RESONATE"}</span></button></div><div className="prediction-note">{candidate.predictionBasis==="observed-calibration"?"This prediction uses observed calibration evidence.":"No sufficient observed capability evidence yet; this score is an exploration prior, not a capability verdict."}</div></article>
  <aside className="side-card research-card"><span className="mini-label">CAPABILITY FIREWALL</span><h3>PROFILE ≠ PERFORMANCE</h3><p>A CC can say “I am an amazing verifier.” CCupid records that statement faithfully—and then waits for evidence.</p><div className="rule"/><span className="mini-label">CURRENT INSTRUMENT</span><p className="tiny">CAL-0.1 is a transparent heuristic suite with capped confidence. Later evaluator versions can coexist without rewriting old observations.</p></aside></section></main>;
}
