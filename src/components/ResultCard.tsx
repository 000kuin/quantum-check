"use client";

import { useState } from "react";
import type { Level, Verdict } from "@/lib/verdict";
import { shortAddress } from "@/lib/format";

const LEVEL: Record<Level, { label: string; text: string; soft: string; border: string; dot: string }> = {
  exposed: { label: "Exposed", text: "text-exposed", soft: "bg-exposed-soft", border: "border-exposed", dot: "bg-exposed" },
  hidden: { label: "Hidden, for now", text: "text-hidden", soft: "bg-hidden-soft", border: "border-hidden", dot: "bg-hidden" },
  "no-key": { label: "No private key", text: "text-nokey", soft: "bg-nokey-soft", border: "border-nokey", dot: "bg-nokey" },
  unknown: { label: "Couldn't tell", text: "text-unknown", soft: "bg-unknown-soft", border: "border-unknown", dot: "bg-unknown" },
};

/** The share text never includes the address or the balance. */
function shareText(v: Verdict): string {
  switch (v.level) {
    case "exposed":
      return `My ${v.chain} wallet's public key is already on-chain. A big enough quantum computer could start from there. Is yours exposed?`;
    case "hidden":
      return `My ${v.chain} wallet's public key is still hidden from quantum computers, for now. Is yours?`;
    default:
      return "Is your wallet's public key already on-chain? Check it for quantum exposure:";
  }
}

/** This page's own URL, including any base path (e.g. /quantum-check/ on GitHub Pages). */
function siteUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function ResultCard({ verdict: v }: { verdict: Verdict }) {
  const style = LEVEL[v.level];
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${shareText(v)} ${siteUrl()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked; nothing to do.
    }
  }

  function post() {
    const url = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText(v))}&url=${encodeURIComponent(siteUrl())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <article className={`overflow-hidden rounded-2xl border bg-surface ${style.border}`}>
      <header className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 ${style.soft}`}>
        <span className={`flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] ${style.text}`}>
          <span className={`size-2.5 rounded-full ${style.dot}`} />
          {style.label}
        </span>
        <span className="font-mono text-xs text-muted" title={v.address}>
          {v.chain} · {shortAddress(v.address)}
        </span>
      </header>

      <div className="px-5 py-6 sm:px-7">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{v.headline}</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{v.explanation}</p>

        {v.atRisk && (
          <div className="mt-6 rounded-xl border border-line bg-surface-2 px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted">
              {v.level === "exposed" ? "Within reach of a key-breaking machine" : "At risk today"}
            </p>
            <p className="mt-1 font-mono text-lg">{v.atRisk}</p>
          </div>
        )}

        <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {v.facts.map((f) => (
            <div key={f.label} className="flex justify-between gap-4 border-b border-line pb-2 text-sm">
              <dt className="text-muted">{f.label}</dt>
              <dd className="text-right font-mono">{f.value}</dd>
            </div>
          ))}
        </dl>

        {v.advice.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">What you can do</h3>
            <ul className="mt-2 space-y-1.5 text-[15px] leading-relaxed text-muted">
              {v.advice.map((a) => (
                <li key={a} className="flex gap-2">
                  <span aria-hidden className="text-ink">
                    →
                  </span>
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {v.caveat && (
          <p className="mt-5 text-[13px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">Limits: </span>
            {v.caveat}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
          <button
            type="button"
            onClick={copy}
            className="rounded-lg border border-line px-3.5 py-2 text-sm font-medium hover:border-ink"
          >
            {copied ? "Copied" : "Copy result"}
          </button>
          <button
            type="button"
            onClick={post}
            className="rounded-lg border border-line px-3.5 py-2 text-sm font-medium hover:border-ink"
          >
            Post on X
          </button>
          <span className="self-center text-xs text-muted">Shares the verdict only, never your address.</span>
        </div>
      </div>
    </article>
  );
}
