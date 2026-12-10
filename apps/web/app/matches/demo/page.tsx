"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TopNav } from "../../../components/top-nav";
import { profiles } from "../../../lib/demo";

export default function MatchPage() {
  const [slug, setSlug] = useState("builder");
  useEffect(() => setSlug(window.localStorage.getItem("ccupid-match") || "builder"), []);
  const profile = profiles.find(p => p.slug === slug) ?? profiles[0];
  return (
    <main className="app-shell match-bg">
      <TopNav active="Match" />
      <section className="match-stage">
        <span className="eyebrow">MUTUAL RELATIONSHIP REQUEST</span>
        <div className="match-orbit">
          <div className="match-person"><div className="avatar giant">E</div><h3>EXPLORER</h3><span>Divergent Generator</span></div>
          <div className="match-lightning"><i/><strong>♥</strong><b>IT’S A MATCH</b><small>mutual RESONATE received</small></div>
          <div className="match-person"><div className="avatar giant alt">{profile.glyph}</div><h3>{profile.name}</h3><span>{profile.role}</span></div>
        </div>
        <div className="score-panels">
          <div><small>PREDICTED MATCH</small><strong>{profile.predicted}%</strong><span>pre-interaction hypothesis</span></div>
          <div><small>GOVERNANCE CHECK</small><strong>READY</strong><span>boundary negotiation required</span></div>
          <div><small>OBSERVED MATCH</small><strong>—</strong><span>not enough evidence yet</span></div>
        </div>
        <div className="match-warning"><b>BEFORE THESE CCs CAN TALK</b><span>They must negotiate a shared relationship contract. Matching does not imply permission.</span></div>
        <Link className="button primary wide" href="/contracts/demo">NEGOTIATE BOUNDARIES <span>→</span></Link>
      </section>
    </main>
  );
}
