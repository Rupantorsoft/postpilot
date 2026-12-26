"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveStudioDraftAction } from "./actions";
import { Icon } from "@/components/icons";
import { PageAvatar } from "@/components/page-avatar";
import { TokenBar, formatReset, formatTokens } from "@/components/token-meter";
import { STUDIO_LIMITS, type DraftInput, type StudioEvent } from "@/lib/studio";
import { toBengaliDigits } from "@/lib/time";
import { withBase } from "@/lib/base-path";

type Page = { id: string; name: string; picture: string | null };
type ChatLine = { id: string; role: "user" | "assistant"; text: string; drafts?: number; error?: boolean };
type Draft = { key: string; caption: string; pageId: string; time: string; savedId?: string; saving?: boolean; error?: string };
type Budget = { available: boolean; used: number; limit: number; remaining: number; resetsAt: string };
type Saved = { lines: ChatLine[]; history: unknown[]; drafts: Draft[] };

const SUGGESTIONS = [
  "আগামী ৭ দিনের জন্য শীতের অফারের পোস্ট লিখে দাও",
  "নতুন কালেকশন লঞ্চের জন্য ৩টি পোস্ট",
  "১৬ ডিসেম্বর বিজয় দিবসের একটি শুভেচ্ছা পোস্ট",
  "কাস্টমার রিভিউ শেয়ার করার একটি পোস্ট",
];

const uid = () => Math.random().toString(36).slice(2, 10);
const TIME_FMT = new Intl.DateTimeFormat("bn-BD", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

/** "YYYY-MM-DDTHH:mm" (already Dhaka wall time) → Bangla label. Formatted as UTC so the wall time is not shifted. */
function timeLabel(local: string) {
  const d = new Date(`${local}:00Z`);
  return Number.isNaN(d.getTime()) ? "" : TIME_FMT.format(d);
}

function toDraft(input: DraftInput, pages: Page[]): Draft {
  const match = input.page ? pages.find((p) => p.name.trim().toLowerCase() === input.page!.trim().toLowerCase()) : undefined;
  return { key: uid(), caption: input.caption, pageId: (match ?? pages[0])?.id ?? "", time: input.time ?? "" };
}

export function Studio(props: { workspaceId: string; workspaceName: string; firstName: string; pages: Page[]; aiReady: boolean; canSave: boolean; budget: Budget }) {
  const { workspaceId, pages } = props;
  const storageKey = `pp-studio:v2:${workspaceId}`;
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [history, setHistory] = useState<unknown[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"chat" | "canvas">("chat");
  const [restored, setRestored] = useState(false);
  const [budget, setBudget] = useState(props.budget);
  const abortRef = useRef<AbortController | null>(null);

  // Keep the session across navigation (per workspace, this browser tab only).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Saved;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from browser storage after hydration
        setLines(saved.lines ?? []);
        setHistory(saved.history ?? []);
        setDrafts((saved.drafts ?? []).map((d) => ({ ...d, saving: false })));
      }
    } catch {}
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored || busy) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ lines, history, drafts } satisfies Saved));
    } catch {}
  }, [restored, busy, lines, history, drafts, storageKey]);

  const patchLine = (id: string, fn: (l: ChatLine) => ChatLine) => setLines((ls) => ls.map((l) => (l.id === id ? fn(l) : l)));

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      const asstId = uid();
      setLines((ls) => [...ls, { id: uid(), role: "user", text: message }, { id: asstId, role: "assistant", text: "" }]);
      setBusy(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const fail = (msg: string) => patchLine(asstId, (l) => ({ ...l, text: l.text || msg, error: !l.text }));
      try {
        const res = await fetch(withBase("/api/studio/chat"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: message, history }),
          signal: ctrl.signal,
        });
        if (res.status === 402) {
          setBudget((b) => ({ ...b, used: b.limit, remaining: 0 }));
          fail(`এই মাসের AI টোকেন শেষ। ${formatReset(budget.resetsAt)} থেকে আবার পাবেন।`);
          return;
        }
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          fail(
            body?.error === "metering_unavailable"
              ? "টোকেনের হিসাব এখনো চালু হয়নি, তাই AI বন্ধ আছে। অ্যাডমিনকে জানান।"
              : res.status === 503
                ? "AI স্টুডিও এখনো চালু হয়নি।"
                : res.status === 401
                ? "সেশন শেষ হয়ে গেছে। আবার লগইন করুন।"
                : res.status === 413
                  ? "চ্যাটটি অনেক লম্বা হয়ে গেছে। “নতুন চ্যাট” শুরু করুন।"
                  : "পাঠানো যায়নি। আবার চেষ্টা করুন।",
          );
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const raw = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (!raw) continue;
            const event = JSON.parse(raw) as StudioEvent;
            if (event.type === "text") patchLine(asstId, (l) => ({ ...l, text: l.text + event.text }));
            else if (event.type === "drafts") {
              setDrafts((ds) => [...event.drafts.map((d) => toDraft(d, pages)), ...ds]);
              patchLine(asstId, (l) => ({ ...l, drafts: (l.drafts ?? 0) + event.drafts.length }));
            } else if (event.type === "done") setHistory(event.history);
            else if (event.type === "usage") setBudget((b) => ({ ...b, used: event.used, limit: event.limit, remaining: event.remaining }));
            else if (event.type === "error") patchLine(asstId, (l) => ({ ...l, text: l.text ? `${l.text}\n\n${event.message}` : event.message, error: true }));
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") fail("সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করুন।");
        else patchLine(asstId, (l) => ({ ...l, text: l.text || "থামানো হয়েছে।" }));
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, history, pages, budget.resetsAt],
  );

  const reset = () => {
    abortRef.current?.abort();
    setLines([]);
    setHistory([]);
  };

  const unsaved = drafts.filter((d) => !d.savedId).length;

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-8.75rem)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg">AI স্টুডিও</h1>
          <p className="mt-1 text-fg-4">
            চ্যাটে বলুন কী চান — পোস্ট তৈরি হবে ক্যানভাসে। <span className="text-fg-3">{props.workspaceName}</span>
          </p>
        </div>
        {/* Mobile / tablet: one pane at a time. */}
        <div role="tablist" aria-label="স্টুডিও ভিউ" className="grid w-full grid-cols-2 gap-1 rounded-xl border border-fg/[0.07] bg-fg/[0.03] p-1 lg:hidden">
          {(["chat", "canvas"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${tab === t ? "bg-surface text-fg shadow-sm ring-1 ring-fg/10" : "text-fg-3"}`}
            >
              {t === "chat" ? "চ্যাট" : `ক্যানভাস${drafts.length ? ` (${toBengaliDigits(drafts.length)})` : ""}`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(340px,400px)_1fr] xl:grid-cols-[420px_1fr]">
        <ChatPanel
          hidden={tab !== "chat"}
          lines={lines}
          busy={busy}
          aiReady={props.aiReady && budget.available && budget.remaining > 0}
          budget={budget}
          firstName={props.firstName}
          onSend={send}
          onStop={() => abortRef.current?.abort()}
          onReset={reset}
          onShowCanvas={() => setTab("canvas")}
        />
        <Canvas
          hidden={tab !== "canvas"}
          drafts={drafts}
          pages={pages}
          canSave={props.canSave}
          unsaved={unsaved}
          setDrafts={setDrafts}
        />
      </div>
    </div>
  );
}

function ChatPanel(props: {
  hidden: boolean;
  lines: ChatLine[];
  busy: boolean;
  aiReady: boolean;
  budget: Budget;
  firstName: string;
  onSend: (text: string) => void;
  onStop: () => void;
  onReset: () => void;
  onShowCanvas: () => void;
}) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const { lines, busy } = props;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const submit = () => {
    if (!text.trim() || busy || !props.aiReady) return;
    props.onSend(text);
    setText("");
  };

  return (
    <section aria-label="AI চ্যাট" className={`panel min-h-[70dvh] flex-col overflow-hidden lg:flex lg:min-h-0 ${props.hidden ? "hidden" : "flex"}`}>
      <header className="flex items-center gap-3 border-b border-fg/[0.06] px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-iris-500 text-white">
          <Icon name="spark" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">AI সহকারী</p>
          <p className="text-xs text-fg-4">{busy ? "লিখছে…" : props.aiReady ? "প্রস্তুত" : props.budget.available && props.budget.remaining <= 0 ? "এই মাসের টোকেন শেষ" : "শীঘ্রই চালু হবে"}</p>
        </div>
        {lines.length > 0 && (
          <button type="button" onClick={props.onReset} className="chip hover:text-fg" title="নতুন চ্যাট">
            <Icon name="refresh" className="h-3.5 w-3.5" /> নতুন চ্যাট
          </button>
        )}
      </header>
      {props.budget.available && (
        <div className="border-b border-fg/[0.06] px-4 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="text-fg-4">AI টোকেন</span>
            <span className={props.budget.remaining <= 0 ? "font-semibold text-danger" : "text-fg-3"}>
              <span className="font-semibold text-fg-2">{formatTokens(props.budget.remaining)}</span> / {formatTokens(props.budget.limit)} বাকি
            </span>
          </div>
          <TokenBar used={props.budget.used} limit={props.budget.limit} />
        </div>
      )}

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
        {lines.length === 0 ? (
          <div className="flex h-full flex-col justify-end">
            <p className="font-display text-xl font-semibold text-fg">হ্যালো {props.firstName}, আজ কী পোস্ট করবেন?</p>
            <p className="mt-1 text-sm text-fg-4">বাংলা, Banglish বা English — যেভাবে সুবিধা লিখুন।</p>
            {props.budget.available && props.budget.remaining <= 0 ? (
              <p className="notice-error mt-4">এই মাসের AI টোকেন শেষ। {formatReset(props.budget.resetsAt)} থেকে আবার পাবেন। ততক্ষণ ক্যানভাসে নিজে ড্রাফট লিখতে পারবেন।{" "}
              <Link href="/plan" className="font-semibold underline">
                প্ল্যান দেখুন →
              </Link>
            </p>
            ) : !props.aiReady && (
              <p className="notice-info mt-4">
                AI চ্যাট এখনো চালু হয়নি। সার্ভারে <code className="font-display">GEMINI_API_KEY</code> যোগ করলেই চালু হবে। ততক্ষণ ক্যানভাসে নিজে ড্রাফট লিখতে পারবেন।
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!props.aiReady}
                  onClick={() => props.onSend(s)}
                  className="rounded-xl border border-fg/[0.08] bg-fg/[0.02] px-3.5 py-2.5 text-left text-sm text-fg-2 transition hover:border-brand-400/40 hover:bg-brand-400/[0.05] hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          lines.map((l) =>
            l.role === "user" ? (
              <div key={l.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-400/15 px-3.5 py-2.5 text-sm whitespace-pre-wrap text-fg" dir="auto">
                  {l.text}
                </p>
              </div>
            ) : (
              <div key={l.id} className="max-w-[92%]">
                {l.text ? (
                  <p className={`text-sm leading-6 whitespace-pre-wrap ${l.error ? "text-danger" : "text-fg-2"}`} dir="auto">
                    {l.text}
                  </p>
                ) : (
                  <span className="inline-flex gap-1 py-2" aria-label="লিখছে">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-fg-4" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </span>
                )}
                {l.drafts ? (
                  <button
                    type="button"
                    onClick={props.onShowCanvas}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-brand-400/25 bg-brand-400/[0.07] px-2.5 py-1 text-xs font-medium text-accent lg:pointer-events-none"
                  >
                    <Icon name="check" className="h-3.5 w-3.5" /> ক্যানভাসে {toBengaliDigits(l.drafts)}টি পোস্ট যোগ হয়েছে
                  </button>
                ) : null}
              </div>
            ),
          )
        )}
      </div>

      <form
        className="border-t border-fg/[0.06] p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-end gap-2 rounded-2xl border border-fg/[0.08] bg-fg/[0.03] p-2 transition focus-within:border-brand-400/60">
          <label htmlFor="studio-input" className="sr-only">
            বার্তা
          </label>
          <textarea
            id="studio-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={STUDIO_LIMITS.messageChars}
            disabled={!props.aiReady}
            placeholder={props.aiReady ? "যেমন: ঈদের জন্য ৫টি পোস্ট লিখে দাও…" : props.budget.available && props.budget.remaining <= 0 ? "এই মাসের AI টোকেন শেষ" : "AI শীঘ্রই চালু হবে"}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-fg outline-none [field-sizing:content] placeholder:text-fg-4 disabled:cursor-not-allowed"
            dir="auto"
          />
          {busy ? (
            <button type="button" onClick={props.onStop} className="icon-chip h-9 w-9 text-fg-2 hover:text-fg" aria-label="থামান">
              <span className="h-3 w-3 rounded-sm bg-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!text.trim() || !props.aiReady}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-400 text-ink-950 transition hover:brightness-110 disabled:opacity-40"
              aria-label="পাঠান"
            >
              <Icon name="arrow-up" className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-fg-5">Enter পাঠাতে · Shift+Enter নতুন লাইন · কিছুই নিজে থেকে পাবলিশ হয় না</p>
      </form>
    </section>
  );
}

function Canvas(props: {
  hidden: boolean;
  drafts: Draft[];
  pages: Page[];
  canSave: boolean;
  unsaved: number;
  setDrafts: React.Dispatch<React.SetStateAction<Draft[]>>;
}) {
  const { drafts, setDrafts, pages } = props;
  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));

  const save = async (d: Draft) => {
    patch(d.key, { saving: true, error: undefined });
    const res = await saveStudioDraftAction({ caption: d.caption, socialAccountId: d.pageId || undefined, scheduledLocal: d.time || undefined }).catch(
      () => ({ ok: false as const, message: "সংযোগে সমস্যা হয়েছে। আবার সেভ করুন।" }),
    );
    patch(d.key, res.ok ? { saving: false, savedId: res.id } : { saving: false, error: res.message });
  };
  const saveAll = async () => {
    for (const d of drafts.filter((x) => !x.savedId && x.caption.trim())) await save(d);
  };

  return (
    <section aria-label="ক্যানভাস" className={`panel min-h-[70dvh] flex-col overflow-hidden lg:flex lg:min-h-0 ${props.hidden ? "hidden" : "flex"}`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-fg/[0.06] px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">ক্যানভাস</p>
          <p className="text-xs text-fg-4">{drafts.length ? `${toBengaliDigits(drafts.length)}টি পোস্ট · ${toBengaliDigits(props.unsaved)}টি সেভ বাকি` : "এডিট করুন, তারপর ড্রাফট হিসেবে সেভ করুন"}</p>
        </div>
        <button
          type="button"
          onClick={() => setDrafts((ds) => [{ key: uid(), caption: "", pageId: pages[0]?.id ?? "", time: "" }, ...ds])}
          className="chip hover:text-fg"
        >
          <Icon name="plus" className="h-3.5 w-3.5" /> খালি পোস্ট
        </button>
        {props.canSave && props.unsaved > 1 && (
          <button type="button" onClick={saveAll} className="btn-primary btn-sm rounded-lg">
            সব সেভ করুন
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        {drafts.length === 0 ? (
          <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-fg/10 p-8 text-center">
            <span className="icon-chip text-fg-4">
              <Icon name="panel" />
            </span>
            <p className="mt-4 font-medium text-fg-2">এখানে আপনার পোস্টগুলো আসবে</p>
            <p className="mt-1 max-w-sm text-sm text-fg-4">চ্যাটে যা চাইবেন, AI সেই পোস্ট এখানে রাখবে। দেখে-শুনে এডিট করে ড্রাফট হিসেবে সেভ করুন — তারপর ক্যালেন্ডার থেকে শিডিউল।</p>
          </div>
        ) : (
          <ul className="grid gap-4 2xl:grid-cols-2">
            {drafts.map((d) => (
              <DraftCard key={d.key} draft={d} pages={pages} canSave={props.canSave} onChange={(p) => patch(d.key, p)} onSave={() => save(d)} onRemove={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function DraftCard({
  draft,
  pages,
  canSave,
  onChange,
  onSave,
  onRemove,
}: {
  draft: Draft;
  pages: Page[];
  canSave: boolean;
  onChange: (p: Partial<Draft>) => void;
  onSave: () => void;
  onRemove: () => void;
}) {
  const page = pages.find((p) => p.id === draft.pageId);
  const [copied, setCopied] = useState(false);
  const locked = Boolean(draft.savedId);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <li className={`flex flex-col rounded-2xl border bg-surface transition ${locked ? "border-emerald-400/25" : "border-fg/[0.08] focus-within:border-brand-400/40"}`}>
      {/* Facebook-style header */}
      <div className="flex items-center gap-3 px-4 pt-4">
        <PageAvatar name={page?.name ?? "P"} url={page?.picture ?? null} size={38} />
        <div className="min-w-0 flex-1">
          {pages.length > 1 && !locked ? (
            <select
              aria-label="Facebook পেজ"
              value={draft.pageId}
              onChange={(e) => onChange({ pageId: e.target.value })}
              className="-ml-1 max-w-full truncate rounded-md bg-transparent px-1 text-sm font-semibold text-fg outline-none hover:bg-fg/[0.05] focus-visible:bg-fg/[0.05]"
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-sm font-semibold text-fg">{page?.name ?? "পেজ কানেক্ট করা নেই"}</p>
          )}
          <p className="text-xs text-fg-4">{draft.time ? timeLabel(draft.time) : "ড্রাফট"} · 🌐</p>
        </div>
        {!locked && (
          <button type="button" onClick={onRemove} className="rounded-lg p-1.5 text-fg-4 hover:bg-fg/[0.05] hover:text-fg" aria-label="পোস্টটি সরান">
            <Icon name="x" className="h-4 w-4" />
          </button>
        )}
      </div>

      <label className="sr-only" htmlFor={`cap-${draft.key}`}>
        ক্যাপশন
      </label>
      <textarea
        id={`cap-${draft.key}`}
        value={draft.caption}
        readOnly={locked}
        onChange={(e) => onChange({ caption: e.target.value })}
        placeholder="পোস্টের লেখা…"
        maxLength={5000}
        dir="auto"
        className="mx-4 mt-3 min-h-32 resize-none bg-transparent text-[15px] leading-7 text-fg outline-none [field-sizing:content] placeholder:text-fg-5"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-fg/[0.06] px-4 py-3">
        {!locked && (
          <label className="chip cursor-pointer gap-1.5 focus-within:border-brand-400/50">
            <Icon name="clock" className="h-3.5 w-3.5" />
            <span className="sr-only">পোস্টের সময় (BST)</span>
            <input
              type="datetime-local"
              value={draft.time}
              onChange={(e) => onChange({ time: e.target.value })}
              className="w-[11.5rem] bg-transparent text-xs text-fg-2 outline-none [color-scheme:inherit]"
            />
          </label>
        )}
        <span className="text-xs text-fg-5">{toBengaliDigits(draft.caption.length)} অক্ষর</span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={copy} className="rounded-lg p-2 text-fg-4 hover:bg-fg/[0.05] hover:text-fg" aria-label="লেখা কপি করুন" title="কপি">
            <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
          </button>
          {locked ? (
            <Link href={`/compose?id=${draft.savedId}`} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-success hover:bg-emerald-400/10">
              <Icon name="check" className="h-4 w-4" /> সেভ হয়েছে · শিডিউল করুন
            </Link>
          ) : (
            canSave && (
              <button type="button" onClick={onSave} disabled={draft.saving || !draft.caption.trim()} className="btn-primary btn-sm rounded-lg">
                {draft.saving ? "সেভ হচ্ছে…" : "ড্রাফট সেভ"}
              </button>
            )
          )}
        </span>
        {draft.error && (
          <p className="w-full text-xs text-danger" role="alert">
            {draft.error}
          </p>
        )}
      </div>
    </li>
  );
}
