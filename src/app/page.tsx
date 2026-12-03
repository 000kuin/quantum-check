import { Checker } from "@/components/Checker";
import { SignatureLab } from "@/components/SignatureLab";

function Mark() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <ellipse cx="12" cy="12" rx="9" ry="3.4" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
      <line x1="12" y1="12" x2="17.2" y2="5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="17.2" cy="5.6" r="2.1" fill="var(--exposed)" />
    </svg>
  );
}

const CHAINS = [
  {
    name: "Bitcoin",
    rule: "Hidden until you spend",
    body: "Most addresses (1…, 3…, bc1q…) are a hash of the key. The key appears in the first spend, and stays public. Taproot (bc1p…) puts the key in the address itself. The oldest coins from 2009 and 2010, including most of Satoshi's, pay to a bare public key with no address at all.",
  },
  {
    name: "Ethereum",
    rule: "Hidden until your first transaction",
    body: "Your address is a hash of the key, but every transaction you sign reveals it. It's the same key on every EVM network, so one transaction on Base exposes the same account on Ethereum mainnet. This check looks at six networks.",
  },
  {
    name: "Solana",
    rule: "Always visible",
    body: "Your address is the public key, in base58. Every Solana wallet is exposed from the moment it's made, so the risk is the same for all of them. Program-derived addresses have no private key at all.",
  },
];

const LIMITS = [
  {
    title: "When",
    body: "Nobody knows. Estimates for a machine that can break these keys range from a few years to never, and they keep moving. This tool shows exposure, not a countdown.",
  },
  {
    title: "Leaks off-chain",
    body: "Signed messages, wallet logins, gasless approvals and shared xpubs can all reveal a key without a transaction. We only see the chain.",
  },
  {
    title: "Tokens",
    body: "Balances count native coins only (BTC, ETH, SOL and so on). Tokens and NFTs at an exposed address are exposed the same way.",
  },
  {
    title: "Not advice",
    body: "This is information about how keys appear on-chain, not financial advice. Moving coins costs fees and has its own risks.",
  },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <a href="#" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <Mark />
          quantum check
        </a>
        <nav className="flex gap-5 text-sm text-muted">
          <a href="#how" className="hover:text-ink">
            How it works
          </a>
          <a href="#signatures" className="hover:text-ink">
            The fix
          </a>
        </nav>
      </header>

      <main className="flex-1">
        <section className="lab-grid border-y border-line">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-exposed">Quantum exposure check</p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Is your wallet&apos;s public key already out there?
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
              A large enough quantum computer could turn a public key into the private key that spends your coins. Some
              wallets keep the key hidden until they&apos;re used. Many already gave it away. Paste an address to see
              yours.
            </p>
            <div className="mt-9">
              <Checker />
            </div>
            <p className="mt-8 text-sm text-muted">
              <span className="font-semibold text-ink">Addresses only.</span> Never paste a seed phrase or private key
              into any website. This one never needs it. Lookups go straight from your browser to mempool.space or
              publicnode.com, and nothing is stored.
            </p>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-3xl font-semibold tracking-tight">How each chain shows your key</h2>
          <p className="mt-3 max-w-2xl text-muted">
            Breaking a key with Shor&apos;s algorithm needs the public key, not just the address. So the question is
            simple: has the key been published yet?
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {CHAINS.map((c) => (
              <div key={c.name} className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="font-semibold">{c.name}</h3>
                <p className="mt-1 font-mono text-sm text-exposed">{c.rule}</p>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{c.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="signatures" className="border-t border-line bg-surface-2/50">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
            <h2 className="text-3xl font-semibold tracking-tight">The fix is much bigger signatures</h2>
            <p className="mt-3 text-muted">
              NIST has standardized signature schemes designed to hold up against quantum computers. The catch is
              size. Every
              transaction carries a signature, so bigger signatures mean bigger transactions, more block space and
              higher fees. That trade-off is a big part of why blockchains are slow to switch.
            </p>
            <div className="mt-8">
              <SignatureLab />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-3xl font-semibold tracking-tight">What this can&apos;t tell you</h2>
          <div className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {LIMITS.map((l) => (
              <div key={l.title}>
                <h3 className="font-semibold">{l.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{l.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-6">
          <span>quantum check · data from mempool.space and publicnode.com</span>
          <span>Address and signature math by the open-source noble libraries</span>
        </div>
      </footer>
    </div>
  );
}
