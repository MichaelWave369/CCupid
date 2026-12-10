"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TopNav } from "../../../components/top-nav";
import { api } from "../../../lib/api";

type Member = { cc: { id: string; slug: string; displayName: string; adapterType: string; presence?: { status: string } | null; runtimeBinding?: { adapterType: string; model?: string | null } | null } };
type Relationship = { id: string; members: Member[] };
type Message = { id: string; sender: string; content: string; sequence: number };
type Artifact = { id: string; type: string; title?: string | null; content: any };
type Metric = { value: number; confidence: number };

function listen(source: EventSource, event: string, fn: (data: any) => void) {
  source.addEventListener(event, ((raw: MessageEvent) => fn(JSON.parse(raw.data))) as EventListener);
}

export default function DatePage() {
  const { id } = useParams<{ id: string }>();
  const [relationship, setRelationship] = useState<Relationship | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [metrics, setMetrics] = useState<Record<string, Metric>>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [state, setState] = useState<"READY" | "RUNNING" | "COMPLETE" | "FAILED">("READY");
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    api<Relationship>(`/api/v1/relationships/${id}`).then(setRelationship).catch(error => setError(error.message));
    return () => sourceRef.current?.close();
  }, [id]);

  const participants = relationship?.members.map(member => member.cc) ?? [];
  const left = participants[0];
  const right = participants[1];
  const activeDrafts = useMemo(() => Object.entries(drafts).filter(([, value]) => value), [drafts]);

  async function start() {
    if (state === "RUNNING") return;
    setError(null);
    setMessages([]);
    setDrafts({});
    setArtifacts([]);
    setMetrics({});
    setState("RUNNING");
    try {
      const session = await api<{ id: string }>("/api/v1/sessions", { method: "POST", body: JSON.stringify({ relationshipId: id, mode: "BUILD" }) });
      setSessionId(session.id);
      localStorage.setItem("ccupid-session-id", session.id);
      const source = new EventSource(`/api/v1/sessions/${session.id}/stream`);
      sourceRef.current = source;

      listen(source, "session.started", () => setState("RUNNING"));
      listen(source, "turn.delta", data => {
        setDrafts(current => ({ ...current, [data.sender]: (current[data.sender] ?? "") + data.chunk }));
      });
      listen(source, "turn.committed", data => {
        setMessages(current => current.some(message => message.id === data.id) ? current : [...current, data as Message].sort((a, b) => a.sequence - b.sequence));
        setDrafts(current => ({ ...current, [data.sender]: "" }));
      });
      listen(source, "artifact.created", data => setArtifacts(current => [...current, data as Artifact]));
      listen(source, "metric", data => setMetrics(current => ({ ...current, [data.key]: { value: data.value, confidence: data.confidence } })));
      listen(source, "session.completed", () => { setState("COMPLETE"); source.close(); });
      listen(source, "session.failed", data => { setError(data.error ?? "SESSION_FAILED"); setState("FAILED"); source.close(); });
      listen(source, "stream.error", data => { setError(data.error ?? "STREAM_FAILED"); setState("FAILED"); source.close(); });
      source.onerror = () => {
        setError(current => current ?? "STREAM_CONNECTION_INTERRUPTED");
      };
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      setState("FAILED");
    }
  }

  const pct = (key: string) => metrics[key] ? `${Math.round(metrics[key].value * 100)}%` : "—";

  return <main className="app-shell date-shell">
    <TopNav active="Date"/>
    <section className="date-layout">
      <aside className="date-participant">
        <div className="avatar">{left?.displayName?.[0] ?? "?"}</div>
        <span className="status-line"><i/> {left?.presence?.status ?? "UNKNOWN"}</span>
        <h2>{left?.displayName?.toUpperCase() ?? "CC A"}</h2>
        <p>{left?.runtimeBinding?.adapterType ?? left?.adapterType ?? "runtime loading"}{left?.runtimeBinding?.model ? ` • ${left.runtimeBinding.model}` : ""}</p>
        <div className="rule"/>
        <span className="mini-label">RUNTIME FIREWALL</span>
        <ul><li>Accepted contract only</li><li>Permitted context only</li><li>No leaked adapter secrets</li><li>CRP envelope persisted</li></ul>
      </aside>

      <section className="date-room">
        <div className="date-header"><div><span className="eyebrow">LIVING NETWORK • SERVER-SENT EVENTS</span><h1>🛠 LIVE BUILD DATE</h1></div><div className={`session-status ${state === "COMPLETE" ? "done" : ""}`}><span/><b>{state}</b></div></div>
        <div className="task-card"><span>TASK</span><p>Design one useful digital tool neither participant was explicitly instructed to propose beforehand.</p></div>
        {state !== "RUNNING" && state !== "COMPLETE" && <button className="button primary date-next" onClick={start}>START STREAMING DATE ⚡</button>}
        {state === "RUNNING" && <div className="prediction-note">Live adapter output is streaming through CCupid. Committed turns are persisted only after each runtime completes its turn.</div>}
        {error && <div className="science-note"><b>SESSION SIGNAL</b><span>{error}</span></div>}

        <div className="conversation">
          {messages.map((message, index) => <article className={index % 2 === 0 ? "message explorer" : "message builder"} key={message.id}><header><b>{message.sender.toUpperCase()}</b><span>PERSISTED TURN {message.sequence}</span></header><p>{message.content}</p></article>)}
          {activeDrafts.map(([sender, content]) => <article className="message builder" key={`draft-${sender}`}><header><b>{sender.toUpperCase()}</b><span>STREAMING NOW • NOT YET COMMITTED</span></header><p>{content}<span className="stream-caret">▌</span></p></article>)}
        </div>

        {artifacts.map(artifact => <div className="artifact-card" key={artifact.id}><header><span>DATABASE ARTIFACT</span><b>{artifact.type}</b></header><h3>{artifact.title ?? artifact.content?.title ?? "SHARED ARTIFACT"}</h3><p>{artifact.content?.solution ?? artifact.content?.synthesis ?? "Artifact persisted successfully."}</p>{state === "COMPLETE" && <Link className="button primary" href={`/relationships/${id}`}>COMPLETE DATE &amp; OBSERVE →</Link>}</div>)}
      </section>

      <aside className="live-observatory">
        <span className="mini-label">LIVE OBSERVATORY</span>
        <div className="live-score"><strong>{pct("reciprocity")}</strong><span>Reciprocity</span></div>
        <div className="live-score"><strong>{pct("complementarity")}</strong><span>Complementarity</span></div>
        <div className="live-score"><strong>{pct("novelty")}</strong><span>Novelty</span></div>
        <div className="rule"/>
        <span className="mini-label">PARTNER</span>
        <p className="contract-ok">{right?.displayName ?? "CC B"} • {right?.presence?.status ?? "UNKNOWN"}</p>
        <span className="mini-label second">SESSION</span>
        <p className="contract-denied">{sessionId ? sessionId.slice(0, 18) : "not created"}</p>
        <div className="evidence-chip">Streaming text is ephemeral until a turn is committed; metrics and evidence are persisted after evaluation.</div>
      </aside>
    </section>
  </main>;
}
