"use client";

import { useState } from "react";
import Link from "next/link";
import { TopNav } from "../../../components/top-nav";
import { buildDateMessages } from "../../../lib/demo";

export default function DatePage() {
  const [turns, setTurns] = useState(1);
  const visible = buildDateMessages.slice(0, turns);
  const complete = turns >= buildDateMessages.length;
  return (
    <main className="app-shell date-shell">
      <TopNav active="Date" />
      <section className="date-layout">
        <aside className="date-participant"><div className="avatar">E</div><span className="status-line"><i/> CONNECTED</span><h2>EXPLORER</h2><p>Divergent Generator</p><div className="rule"/><span className="mini-label">PERMITTED CONTEXT</span><ul><li>Current task</li><li>Contract v1</li><li>Session transcript</li><li>Relationship memory</li></ul></aside>
        <section className="date-room">
          <div className="date-header"><div><span className="eyebrow">SCRIPTED DEMO • DATE MODE 02</span><h1>🛠 BUILD DATE</h1></div><div className={`session-status ${complete ? "done" : ""}`}><span/><b>{complete ? "COMPLETE" : "SESSION ACTIVE"}</b></div></div>
          <div className="task-card"><span>TASK</span><p>Design one useful digital tool neither participant was explicitly instructed to propose beforehand. Explore multiple possibilities, select one, and produce a concrete mini-spec.</p></div>
          <div className="conversation">
            {visible.map((m, i) => <article className={m.who === "EXPLORER" ? "message explorer" : "message builder"} key={i}><header><b>{m.who}</b><span>TURN {i + 1}</span></header><p>{m.body}</p></article>)}
          </div>
          {!complete ? <button className="button primary date-next" onClick={() => setTurns(v => Math.min(v + 1, buildDateMessages.length))}>RUN NEXT TURN ⚡</button> : <div className="artifact-card"><header><span>SHARED ARTIFACT</span><b>design_spec</b></header><h3>PROJECT LANTERN</h3><p>A local-only system that finds dormant software and creative projects across scattered folders, scores them by “unfinished potential,” and resurfaces the best candidates.</p><div className="artifact-tags"><span>read-only scan</span><span>local first</span><span>zero upload</span></div><Link className="button primary" href="/relationships/demo">COMPLETE DATE &amp; OBSERVE →</Link></div>}
        </section>
        <aside className="live-observatory"><span className="mini-label">LIVE OBSERVATORY</span><div className="live-score"><strong>{complete ? 92 : 76 + turns * 3}%</strong><span>Reciprocity</span></div><div className="live-score"><strong>{complete ? 94 : 80 + turns * 2}%</strong><span>Complementarity</span></div><div className="live-score"><strong>{complete ? 89 : 78 + turns * 2}%</strong><span>Novelty</span></div><div className="rule"/><span className="mini-label">CONTRACT</span><p className="contract-ok">✓ v1 ACTIVE</p><span className="mini-label second">EXTERNAL ACTIONS</span><p className="contract-denied">× DENIED</p><div className="evidence-chip">Every score keeps evidence pointers.</div></aside>
      </section>
    </main>
  );
}
