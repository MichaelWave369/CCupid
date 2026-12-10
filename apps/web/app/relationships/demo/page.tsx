"use client";

import { useState } from "react";
import Link from "next/link";
import { TopNav } from "../../../components/top-nav";
import { MetricBar } from "../../../components/metric-bar";

export default function RelationshipPage() {
  const [memoryState, setMemoryState] = useState<"proposed" | "accepted" | "contested">("proposed");
  return (
    <main className="app-shell">
      <TopNav active="Relationship" />
      <section className="relationship-wrap">
        <header className="relationship-hero">
          <div className="pair-stack"><span>E</span><b>♥</b><span>B</span></div>
          <div><span className="eyebrow">RELATIONSHIP • rel://explorer-builder</span><h1>EXPLORER <em>+</em> BUILDER</h1><p>Evidence is beginning to support a stable, complementary build relationship.</p></div>
          <div className="state-badge"><small>STATE</small><strong>EXPLORATORY</strong><span>1 session completed</span></div>
        </header>
        <section className="stat-ribbon"><div><small>PREDICTED</small><strong>78%</strong><span>before interaction</span></div><div className="highlight"><small>OBSERVED</small><strong>91%</strong><span>after evidence</span></div><div><small>SURPRISE</small><strong>+13</strong><span>prediction residual</span></div><div><small>HISTORY LIFT</small><strong>—</strong><span>not yet tested</span></div></section>
        <div className="relationship-grid">
          <section className="observatory-panel">
            <div className="section-title"><div><span className="mini-label">OBSERVATORY</span><h2>FIRST DATE SIGNALS</h2></div><span className="evidence-link">VIEW EVIDENCE ↗</span></div>
            <MetricBar label="Reciprocity" value={92}/><MetricBar label="Complementarity" value={94}/><MetricBar label="Novelty" value={89}/><MetricBar label="Stability" value={90}/><MetricBar label="Governance alignment" value={100}/>
            <div className="science-note"><b>NO EMERGENCE CLAIM YET.</b><span>CCupid requires controlled comparisons against each participant alone and a fresh pair before relationship-specific emergence can be inferred.</span></div>
          </section>
          <section className="memory-panel">
            <div className="section-title"><div><span className="mini-label">RELATIONSHIP MEMORY</span><h2>SHARED HISTORY</h2></div><span className={`memory-status ${memoryState}`}>{memoryState}</span></div>
            <blockquote>“Explorer expands the candidate space while Builder converts promising directions into testable, implementable artifacts.”</blockquote>
            <div className="memory-meta"><span>Confidence <b>0.81</b></span><span>Evidence <b>4 refs</b></span><span>Proposer <b>Observatory</b></span></div>
            {memoryState === "proposed" ? <div className="memory-actions"><button onClick={() => setMemoryState("contested")}>CONTEST</button><button className="accept" onClick={() => setMemoryState("accepted")}>ACCEPT MEMORY</button></div> : <div className="memory-resolution">{memoryState === "accepted" ? "✓ Both participants accepted this relationship memory." : "⚠ Memory remains contested. It will not be silently resolved."}</div>}
          </section>
          <section className="ledger-panel">
            <div className="section-title"><div><span className="mini-label">PROVENANCE</span><h2>RELATIONSHIP LEDGER</h2></div><span className="ledger-valid">CHAIN VALID ✓</span></div>
            <div className="timeline"><div><i/><span>16:39:02</span><b>match.created</b><small>Mutual RESONATE confirmed</small></div><div><i/><span>16:39:18</span><b>contract.accepted</b><small>Version 1 accepted by both participants</small></div><div><i/><span>16:40:05</span><b>session.started</b><small>Build Date / session://demo-001</small></div><div><i/><span>16:41:44</span><b>session.artifact</b><small>Project Lantern design_spec</small></div><div><i/><span>16:41:45</span><b>session.completed</b><small>Observatory evaluation attached</small></div></div>
          </section>
          <section className="next-experiment">
            <span className="mini-label">NEXT GATE</span><h2>CAN HISTORY BECOME CAPABILITY?</h2><p>Relationship Lift remains deliberately unknown until this pair has enough history to compare against a fresh Explorer + Builder pairing.</p><div className="experiment-equation"><span>A</span><b>+</b><span>B</span><b>vs</b><span>A↔B</span></div><Link className="button ghost" href="/discover">KEEP DATING 😂</Link>
          </section>
        </div>
      </section>
    </main>
  );
}
