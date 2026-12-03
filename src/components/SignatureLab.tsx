"use client";

import { useState } from "react";
import { SCHEMES, runSignatureDemo, type Measured } from "@/lib/signatures";

const BLOCK = 64; // bytes per square: one Bitcoin signature

export function SignatureLab() {
  const [measured, setMeasured] = useState<Record<string, Measured>>({});
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    setRunning(true);
    setFailed(false);
    setMeasured({});
    try {
      await runSignatureDemo("Is my key already out there?", (m) =>
        setMeasured((prev) => ({ ...prev, [m.id]: m })),
      );
    } catch {
      setFailed(true);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      <div className="space-y-4">
        {SCHEMES.map((s) => {
          const squares = Math.ceil(s.signatureBytes / BLOCK);
          const m = measured[s.id];
          return (
            <div key={s.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div>
                  <h3 className="font-semibold">{s.name}</h3>
                  <p className="text-sm text-muted">
                    {s.family} · {s.standard}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold uppercase tracking-[0.12em] ${s.quantumSafe ? "text-hidden" : "text-exposed"}`}
                >
                  {s.quantumSafe ? "Quantum-safe" : "Broken by Shor's algorithm"}
                </span>
              </div>

              <div
                className="mt-4 flex flex-wrap gap-[3px]"
                role="img"
                aria-label={`${s.signatureBytes.toLocaleString("en-US")} byte signature, ${squares} times the size of a Bitcoin signature`}
              >
                {Array.from({ length: squares }, (_, i) => (
                  <span
                    key={i}
                    className={`size-2.5 rounded-[2px] ${s.quantumSafe ? "bg-ink/75" : "bg-exposed"}`}
                  />
                ))}
              </div>

              <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 font-mono text-sm">
                <div>
                  <dt className="inline text-muted">signature </dt>
                  <dd className="inline">{s.signatureBytes.toLocaleString("en-US")} B</dd>
                </div>
                <div>
                  <dt className="inline text-muted">public key </dt>
                  <dd className="inline">{s.publicKeyBytes.toLocaleString("en-US")} B</dd>
                </div>
                {squares > 1 && (
                  <div>
                    <dt className="inline text-muted">vs today </dt>
                    <dd className="inline">{(s.signatureBytes / BLOCK).toFixed(0)}×</dd>
                  </div>
                )}
              </dl>

              {m && (
                <p className="mt-3 text-sm text-muted">
                  <span className={m.verified ? "text-hidden" : "text-exposed"}>
                    {m.verified ? "✓ Signed and verified" : "✗ Verification failed"}
                  </span>{" "}
                  in your browser: {m.signatureBytes.toLocaleString("en-US")} B signature,{" "}
                  {m.publicKeyBytes.toLocaleString("en-US")} B key, {m.ms < 10 ? m.ms.toFixed(1) : Math.round(m.ms)} ms
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="rounded-xl bg-ink px-5 py-3 text-[15px] font-semibold text-bg hover:opacity-90 disabled:opacity-60"
        >
          {running ? "Signing…" : "Sign a test message with all three"}
        </button>
        <p className="text-sm text-muted">
          Each square is {BLOCK} bytes. Runs entirely in your browser. SLH-DSA takes a second or two, which is part of
          the point.
        </p>
      </div>
      {failed && <p className="mt-3 text-sm text-exposed">The demo couldn&apos;t run in this browser.</p>}
    </div>
  );
}
