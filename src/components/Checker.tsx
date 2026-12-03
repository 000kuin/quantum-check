"use client";

import { useRef, useState, type FormEvent } from "react";
import { parseInput, type Parsed } from "@/lib/address";
import { knownReveal } from "@/lib/known-reveals";
import { LookupError, lookupBtc, lookupEvm, lookupSolBalance } from "@/lib/lookup";
import { btcVerdict, evmVerdict, solVerdict, type Verdict } from "@/lib/verdict";
import { ResultCard } from "./ResultCard";

const GENESIS_ADDRESS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";

type Notice = { tone: "warn" | "info" | "error"; title: string; body?: string };

type State =
  | { status: "idle" }
  | { status: "checking"; chain: string }
  | { status: "done"; verdict: Verdict }
  | { status: "notice"; notice: Notice };

const CHAIN_NAME = { btc: "Bitcoin", evm: "Ethereum and 5 other networks", sol: "Solana" } as const;

type Lookupable = Extract<Parsed, { kind: "btc" | "evm" | "sol" }>;

async function verdictFor(parsed: Lookupable): Promise<Verdict> {
  switch (parsed.kind) {
    case "btc": {
      const info = await lookupBtc(parsed.address);
      return btcVerdict(parsed.address, parsed.type, info, knownReveal(parsed.address));
    }
    case "evm":
      return evmVerdict(parsed.address, await lookupEvm(parsed.address));
    case "sol": {
      let lamports: bigint | null = null;
      try {
        lamports = await lookupSolBalance(parsed.address);
      } catch {
        // The verdict doesn't depend on the balance; show it as unknown.
      }
      return solVerdict(parsed.address, parsed.onCurve, lamports);
    }
  }
}

function secretNotice(what: string): Notice {
  return {
    tone: "warn",
    title: `That looks like a ${what}.`,
    body: "Never paste it into any website, this one included. It wasn't sent anywhere and the box has been cleared. This check only ever needs a public address.",
  };
}

export function Checker() {
  const [input, setInput] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const runId = useRef(0);

  async function check(value: string) {
    const id = ++runId.current;
    const parsed = parseInput(value);

    if (parsed.kind === "secret") {
      setInput("");
      setState({ status: "notice", notice: secretNotice(parsed.what) });
      return;
    }
    if (parsed.kind === "xpub") {
      setState({
        status: "notice",
        notice: {
          tone: "info",
          title: "That's an extended public key (xpub).",
          body: "An xpub holds the public keys of every address in a wallet, so anyone you've given it to can already see them. Paste a single address to check it.",
        },
      });
      return;
    }
    if (parsed.kind === "invalid") {
      setState({ status: "notice", notice: { tone: "error", title: parsed.reason } });
      return;
    }

    setState({ status: "checking", chain: CHAIN_NAME[parsed.kind] });
    try {
      const verdict = await verdictFor(parsed);
      if (id === runId.current) setState({ status: "done", verdict });
    } catch (err) {
      if (id !== runId.current) return;
      setState({
        status: "notice",
        notice: {
          tone: "error",
          title: "Couldn't finish the check.",
          body: err instanceof LookupError ? err.message : "Something went wrong. Try again.",
        },
      });
    }
  }

  function onChange(value: string) {
    // Catch a pasted secret straight away, before anything else happens.
    const parsed = parseInput(value);
    if (parsed.kind === "secret") {
      runId.current++;
      setInput("");
      setState({ status: "notice", notice: secretNotice(parsed.what) });
      return;
    }
    setInput(value);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Keep the secret warning up if they press Enter on the cleared box.
    if (!input.trim() && state.status === "notice" && state.notice.tone === "warn") return;
    void check(input);
  }

  const checking = state.status === "checking";

  return (
    <div className="w-full">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="address" className="sr-only">
          Wallet address
        </label>
        <input
          id="address"
          name="address"
          value={input}
          onChange={(e) => onChange(e.target.value)}
          placeholder="bc1q…, 0x…, or a Solana address"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 py-3.5 font-mono text-[15px] text-ink outline-none placeholder:text-muted/70 focus:border-ink"
        />
        <button
          type="submit"
          disabled={checking}
          className="rounded-xl bg-ink px-6 py-3.5 text-[15px] font-semibold text-bg transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {checking ? "Checking…" : "Check"}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>Try:</span>
        <button
          type="button"
          onClick={() => {
            setInput(GENESIS_ADDRESS);
            void check(GENESIS_ADDRESS);
          }}
          className="underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink"
        >
          Satoshi&apos;s genesis address
        </button>
      </div>

      <div aria-live="polite" className="mt-8">
        {state.status === "checking" && (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-6 text-muted">
            <span className="size-2.5 animate-pulse rounded-full bg-ink" />
            Looking up the address on {state.chain}…
          </div>
        )}
        {state.status === "notice" && <NoticeBox notice={state.notice} />}
        {state.status === "done" && <ResultCard verdict={state.verdict} />}
      </div>
    </div>
  );
}

const NOTICE_STYLE = {
  warn: "border-exposed bg-exposed-soft",
  info: "border-nokey bg-nokey-soft",
  error: "border-line bg-surface",
} as const;

function NoticeBox({ notice }: { notice: Notice }) {
  return (
    <div className={`rounded-2xl border px-5 py-5 ${NOTICE_STYLE[notice.tone]}`} role={notice.tone === "warn" ? "alert" : undefined}>
      <p className="font-semibold">{notice.title}</p>
      {notice.body && <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{notice.body}</p>}
    </div>
  );
}
