# Quantum Check

Paste a Bitcoin, Ethereum or Solana address and see whether its **public key is already visible on-chain**, which is the thing a large quantum computer (running Shor's algorithm) would need to work out the private key.

It's a static Next.js page. There's no backend: lookups go from the visitor's browser straight to public APIs, and nothing is stored.

## What it checks

| Chain | Rule | How |
|---|---|---|
| Bitcoin | `1…`, `3…`, `bc1q…` hide the key until the first spend. `bc1p…` (Taproot) carries the key in the address. | mempool.space: has this address ever spent, or is a spend waiting to confirm? Plus a short list of keys published elsewhere (the genesis block). |
| Ethereum + EVM | Hidden until the account sends its first transaction, on **any** EVM network (same key everywhere). | publicnode.com: nonce, balance and code on Ethereum, Base, Arbitrum, Optimism, Polygon and BNB Chain. Contract code means no private key; EIP-7702 delegation counts as an ordinary, exposed account. |
| Solana | The address *is* the Ed25519 public key, so every wallet is exposed. | Off-curve addresses (PDAs) have no private key. SOL balance from publicnode.com. |

The page also has a signature-size section: it signs a test message in the browser with Schnorr (today's Bitcoin), ML-DSA-44 (FIPS 204) and SLH-DSA-SHA2-128s (FIPS 205) and shows the real sizes: 64 B, 2,420 B and 7,856 B.

## Safety rules built in

- Only parsed, checksum-valid addresses are ever sent to an API.
- Seed phrases, private keys (hex, WIF, Solana 64-byte) and xprvs are recognised the moment they're pasted: the box is cleared, a warning is shown, and nothing is sent.
- Share buttons post the verdict only, never the address or balance.
- Verdicts say "exposed" or "hidden for now", never "quantum-proof".

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (vitest)
npm run typecheck
npm run build
```

## Deploy

Live at **https://quantumcheck.me** (GitHub Pages, custom domain; DNS at Porkbun).

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml): tests, a static export (`next build` writes `out/`), then GitHub Pages. The workflow sets `PAGES_BASE_PATH` from the Pages site address: empty for the custom domain, `/quantum-check` if the domain is ever removed and the site falls back to `000kuin.github.io/quantum-check/`. Locally it's empty, so `npm run dev` serves at `/`.

DNS records for the custom domain:

| Type | Host | Answer |
|---|---|---|
| A | (root) | 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 |
| AAAA | (root) | 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153 |
| CNAME | www | 000kuin.github.io |

Any other static host works too: upload `out/`.

## Layout

- `src/lib/address.ts`: detects the chain and address type, validates checksums, catches pasted secrets
- `src/lib/lookup.ts`: the three public API lookups, with timeouts and response checks
- `src/lib/verdict.ts`: turns on-chain facts into a verdict, what's at risk, and advice
- `src/lib/known-reveals.ts`: public keys published outside their address's own spends
- `src/lib/signatures.ts`: the signature-size demo
- `src/components/`: the checker, result card and signature section
- `tests/`: unit tests, including real-signature size checks and the genesis-key derivation

## Ideas for next

- A share image per verdict (`next/og`) so posts show the result card
- ENS / SNS names (`vitalik.eth`)
- Token balances (ERC-20, SPL) in the "at risk" line
- More chains (Cardano, XRP, Litecoin)
