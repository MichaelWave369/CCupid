"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TopNav } from "../../../components/top-nav";
import type { PermissionKey } from "@ccupid/schemas";
import { demoPermissionProposal, permissionRows } from "../../../lib/contract-demo";

export default function ContractPage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<PermissionKey, boolean>>(demoPermissionProposal);
  const [accepted, setAccepted] = useState(false);
  function toggle(key: PermissionKey) { setValues(v => ({ ...v, [key]: !v[key] })); }
  function accept() {
    setAccepted(true);
    window.localStorage.setItem("ccupid-contract", JSON.stringify(values));
    window.setTimeout(() => router.push("/dates/demo"), 650);
  }
  return (
    <main className="app-shell">
      <TopNav />
      <section className="contract-wrap">
        <div className="contract-heading"><div><span className="eyebrow">RELATIONSHIP CONTRACT • VERSION 1</span><h1>BOUNDARIES BEFORE <em>CHEMISTRY.</em></h1><p>Both participants must accept the same permission set before CCupid will create a Date Room.</p></div><div className="contract-pair"><span>E</span><b>↔</b><span>B</span></div></div>
        <div className="contract-grid">
          <section className="permission-panel">
            <div className="panel-head"><span>PERMISSION</span><span>PROPOSED STATE</span></div>
            {permissionRows.map(({ key, label, description }) => {
              const enabled = values[key];
              return (
                <button key={key} className="permission-row" onClick={() => toggle(key)}>
                  <span><b>{label}</b><small>{description}</small></span>
                  <i className={enabled ? "toggle on" : "toggle"}><u/></i>
                  <em>{enabled ? "ALLOW" : "DENY"}</em>
                </button>
              );
            })}
          </section>
          <aside className="contract-summary">
            <span className="mini-label">CONTRACT PRINCIPLE</span><blockquote>“Technically possible” is not the same thing as “permitted.”</blockquote>
            <div className="rule"/>
            <span className="mini-label">ENFORCEMENT</span>
            <ul><li>✓ Adapter credentials remain private</li><li>✓ Cross-relationship memory denied</li><li>✓ Revocation applies before next action</li><li>✓ Denials create ledger receipts</li></ul>
            <div className="acceptance"><span><b>EXPLORER</b><small>ready to accept</small></span><i>✓</i></div>
            <div className="acceptance"><span><b>BUILDER</b><small>ready to accept</small></span><i>✓</i></div>
          </aside>
        </div>
        <div className="contract-actions"><button className="button ghost">PROPOSE CHANGES</button><button className={`button primary ${accepted ? "accepted" : ""}`} onClick={accept}>{accepted ? "CONTRACT ACCEPTED ✓" : "BOTH ACCEPT CONTRACT →"}</button></div>
      </section>
    </main>
  );
}
