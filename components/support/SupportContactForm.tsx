"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {CONTACT_TYPES,CONTACT_LABELS,type ContactType} from "@/lib/klin-contact-form";

export default function SupportContactForm({initialType,backHref}:{initialType:ContactType;backHref:string}) {
  const [type,setType]=useState(initialType);
  const pending=useRef(false);
  const retry=useRef<{payload:string;id:string}|null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current=true;
    setBusy(true); setError(""); setNotice("");
    try {
      const payload=JSON.stringify({type,name,email,subject,message,website});
      if(retry.current?.payload!==payload)retry.current={payload,id:crypto.randomUUID()};
      const response = await fetch("/api/support/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({type,name,email,subject,message,website,requestId:retry.current.id}),
      });
      const result = await response.json() as { sent?: boolean; error?: string; message?: string };
      if (!response.ok || result.sent!==true) throw new Error(result.error || "Your message could not be sent.");
      setNotice(result.message || "Message accepted for delivery.");
      retry.current=null;
      setName(""); setEmail(""); setSubject(""); setMessage(""); setWebsite("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your message could not be sent.");
    } finally { pending.current=false;setBusy(false); }
  }

  return <main className="public-support-page">
    <header className="public-support-header">
      <Link href="/" className="public-support-brand"><img src="/klin-logo.svg" alt="Klin" /> <span>Klin</span></Link>
      <Link href={backHref} className="public-support-login">{backHref==="/chat"?"Back to Klin":backHref==="/signup"?"Back to sign up":"Back to sign in"}</Link>
    </header>
    <section className="public-support-card">
      <p className="public-support-kicker">KLIN CUSTOMER SUPPORT</p>
      <h1>{CONTACT_LABELS[type]}</h1>
      <p className="public-support-intro">Send your message directly from Klin. You do not need to open an email app or sign in. The team can reply to the email address you provide.</p>
      <form onSubmit={submit} className="public-support-form">
        <label htmlFor="support-type">What is your message about?</label>
        <select id="support-type" value={type} onChange={e=>setType(e.target.value as ContactType)} disabled={busy} style={{minHeight:44,padding:12,borderRadius:10,background:"var(--klin-surface,#14243a)",color:"var(--klin-text,#f1f5ff)",border:"1px solid var(--klin-border,#45617e)",fontSize:16}}>{CONTACT_TYPES.map(t=><option key={t} value={t}>{CONTACT_LABELS[t]}</option>)}</select>
        <label htmlFor="support-name">Your name</label>
        <input disabled={busy} id="support-name" required maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" />
        <label htmlFor="support-email">Email address for our reply</label>
        <input disabled={busy} id="support-email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        <label htmlFor="support-subject">Subject</label>
        <input disabled={busy} id="support-subject" required minLength={3} maxLength={140} value={subject} onChange={e => setSubject(e.target.value)} placeholder="What do you need help with?" />
        <label htmlFor="support-message">Message</label>
        <textarea disabled={busy} id="support-message" required minLength={10} maxLength={5000} rows={7} value={message} onChange={e => setMessage(e.target.value)} placeholder={type==="partnership"?"Tell us about your organization and partnership idea…":type==="report"?"What happened? Tell us which feature and how to reproduce the problem…":"Describe what happened or what you need help with…"} />
        <div className="support-honeypot" aria-hidden="true"><label htmlFor="support-website">Website</label><input id="support-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></div>
        {error && <p className="public-support-error" role="alert">{error}</p>}
        {notice && <p className="public-support-success" role="status">{notice}</p>}
        <button type="submit" disabled={busy}>{busy ? <><span className="support-button-spinner" /> Sending message…</> : "Send message"}</button>
      </form>
      <p className="public-support-footnote">Please do not include passwords, verification codes, or payment card details.</p>
    </section>
    <footer className="public-support-footer">Klin Support · <Link href={backHref}>Return to Klin</Link></footer>
  </main>;
}
