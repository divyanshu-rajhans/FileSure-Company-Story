"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChatResponse } from "./chat-response";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: { filingId: string; label: string; href: string }[];
}

export function CompanyChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages, busy, error]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  async function send() {
    const content = question.trim();
    if (!content || busy) return;
    const history: Message[] = [...messages, { role: "user", content }];
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-19).map(({ role, content }) => ({ role, content })) }),
        signal: AbortSignal.timeout(65000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chat is temporarily unavailable.");
      setMessages([...history, { role: "assistant", content: result.reply, sources: result.sources }]);
      setQuestion("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Chat is temporarily unavailable.");
    } finally { setBusy(false); }
  }

  return (
    <div className="relative col-span-full lg:ml-2">
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? "filesure-chat" : undefined} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-center rounded-lg bg-[#425e9e] px-4 text-sm font-semibold text-white hover:bg-[#354e88] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#425e9e]">
        Ask FileSure assistant
      </button>
      {open && (
        <section id="filesure-chat" aria-labelledby="chat-title" onKeyDown={(event) => { if (event.key === "Escape") close(); }} className="absolute top-full right-0 mt-2 flex max-h-[calc(100dvh-11rem)] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl sm:max-h-[calc(100dvh-8rem)] sm:w-[min(36rem,calc(100vw-4rem))] lg:max-h-[calc(100dvh-5rem)]">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-primary px-5 py-4 text-primary-foreground">
            <div>
              <h2 id="chat-title" className="font-semibold">FileSure assistant</h2>
              <p className="mt-0.5 text-xs text-white/75">Answers grounded in company filings</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-2.5 py-1.5 text-sm hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">Close</button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            {messages.length === 0 && <p className="text-sm text-muted-foreground">Ask about financial results, compare years, or explore filings and data quality.</p>}
            <div role="log" aria-live="polite" aria-relevant="additions" className="space-y-5">
              {messages.map((message, index) => (
                <div key={index} className={message.role === "user" ? "ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-muted/70 px-4 py-3" : "min-w-0 py-1"}>
                  <p className={`mb-2 text-xs font-semibold ${message.role === "user" ? "text-muted-foreground" : "text-primary"}`}>{message.role === "user" ? "You" : "FileSure"}</p>
                  {message.role === "assistant" ? <ChatResponse content={message.content} /> : <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{message.content}</p>}
                  {message.sources && message.sources.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <p className="text-xs font-medium text-muted-foreground">Source filings</p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {message.sources.map((source) => (
                          <li key={source.href}>
                            <Link href={source.href} prefetch={false} onClick={() => {
                              setOpen(false);
                              window.dispatchEvent(new CustomEvent("company-filing-source", { detail: source.href.split("#")[1] }));
                            }} className="inline-flex rounded-md border border-primary/15 bg-primary/[0.04] px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring">
                              {source.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {busy && <p role="status" className="mt-3 text-sm text-muted-foreground">Checking company filings…</p>}
            {error && <p role="alert" className="mt-3 text-sm text-amber-900">{error}</p>}
            <div ref={end} />
          </div>
          <form className="shrink-0 border-t border-border bg-background/60 p-4" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <label htmlFor="company-question" className="sr-only">Ask about the company</label>
            <div className="flex gap-2">
              <input id="company-question" ref={input} value={question} maxLength={4000} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about the company" className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
              <button disabled={busy || !question.trim()} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">Send</button>
            </div>
            <button type="button" disabled={busy} onClick={() => { setMessages([]); setError(""); setQuestion(""); }} className="mt-2 text-xs text-muted-foreground underline disabled:opacity-50">Clear conversation</button>
          </form>
        </section>
      )}
    </div>
  );
}
