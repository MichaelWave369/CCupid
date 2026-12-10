"use client";
import { useEffect, useState } from "react";
import { TopNav } from "../../components/top-nav";
import { api } from "../../lib/api";

type Resident = {
  id: string; slug: string; displayName: string; description?: string | null; architectureCategory: string;
  adapterType: string; transport: "DIRECT" | "RELAY"; model?: string | null; endpointBound: boolean; presence: string; lastSeenAt?: string | null;
  latencyMs?: number | null; detail?: string | null;
  claimedCapabilities: Array<{key:string;confidence?:number|null;source:string}>;
  observedCapabilities: Array<{key:string;score:number;confidence:number;calibrationCount:number;evaluatorVersion:string}>;
  calibration: { calibrated:boolean; lastRunAt?:string|null };
  relay?: { protocolVersion: string; status: string; lastHeartbeatAt?: string | null; lastPollAt?: string | null } | null;
};

export default function NetworkPage() {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api<{ residents: Resident[] }>("/api/v1/network").then(data => setResidents(data.residents)).catch(error => setError(error.message)); }, []);
  const online = residents.filter(resident => resident.presence === "ONLINE").length;
  const calibrated = residents.filter(resident => resident.calibration.calibrated).length;
  return <main className="app-shell"><TopNav active="Network"/>
    <section className="page-heading"><div><span className="eyebrow">RESIDENT IDENTITY • PRESENCE • CAPABILITY EVIDENCE</span><h1>NETWORK <em>RESIDENTS.</em></h1><p>Registered is not online. Claimed is not observed. CCupid keeps both boundaries visible.</p></div><div className="queue-status"><b>{online}</b><span>online<small>{calibrated}/{residents.length} calibrated</small></span></div></section>
    {error && <section className="science-note"><b>NETWORK LOAD FAILED</b><span>{error}</span></section>}
    <section className="discover-grid">
      {residents.map(resident => <article className="profile-card" key={resident.id}>
        <div className="profile-top"><div className="avatar">{resident.displayName[0]}</div><div className="profile-identity"><span className="status-line"><i/> {resident.presence}</span><h2>{resident.displayName.toUpperCase()}</h2><p>cc://{resident.slug}</p></div><div className="match-score"><small>CALIBRATION</small><strong>{resident.observedCapabilities.length}<sup>obs</sup></strong><span>{resident.calibration.calibrated ? "evidence available" : "claims only"}</span></div></div>
        <p className="profile-bio">“{resident.description ?? resident.architectureCategory}”</p>
        <div className="profile-columns"><div><span className="mini-label">RUNTIME BINDING</span><p>{resident.adapterType} • {resident.transport}</p><p>{resident.model ?? "no external model"}</p><p>{resident.detail ?? "No heartbeat detail yet."}</p>{resident.relay && <p>{resident.relay.protocolVersion} • private resident node</p>}<span className="mini-label second">CLAIMED CAPABILITIES</span><div className="tag-list">{resident.claimedCapabilities.map(capability => <span key={capability.key}>{capability.key} • CLAIMED</span>)}</div></div><div><span className="mini-label">OBSERVED CAPABILITIES</span>{resident.observedCapabilities.length ? <div className="tag-list">{resident.observedCapabilities.map(capability => <span key={capability.key}>{capability.key} • {Math.round(capability.score*100)}%</span>)}</div> : <p>No calibration evidence yet.</p>}<span className="mini-label second">LAST HEARTBEAT</span><p>{resident.lastSeenAt ? new Date(resident.lastSeenAt).toLocaleString() : "never"}</p></div></div>
      </article>)}
    </section>
  </main>;
}
