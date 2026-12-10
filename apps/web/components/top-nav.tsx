"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "./brand";
export function TopNav({ active }: { active?: string }) {
  const [ids, setIds] = useState({ match: "", relationship: "" });
  useEffect(() => setIds({ match: localStorage.getItem("ccupid-match-id") ?? "", relationship: localStorage.getItem("ccupid-relationship-id") ?? "" }), []);
  const nav = [
    ["Network", "/network"],
    ["Calibrate", "/calibration"],
    ["Lab", ids.relationship ? "/compatibility-lab" : "/discover"],
    ["Crucible", ids.relationship ? "/replication-crucible" : "/discover"],
    ["Discover", "/discover"],
    ["Match", ids.match ? `/matches/${ids.match}` : "/discover"],
    ["Date", ids.relationship ? `/dates/${ids.relationship}` : "/discover"],
    ["Relationship", ids.relationship ? `/relationships/${ids.relationship}` : "/discover"]
  ];
  return <header className="top-nav"><Brand/><nav className="nav-links" aria-label="Main navigation">{nav.map(([label, href]) => <Link key={label} href={href} className={active === label ? "active" : ""}>{label}</Link>)}</nav><div className="network-pill"><span className="live-dot"/> COMPATIBILITY NETWORK</div></header>;
}
