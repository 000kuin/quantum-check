import type { BtcType } from "./address";
import type { BtcAddressInfo, EvmChainResult } from "./lookup";
import { formatUnits, listJoin, plural } from "./format";

export type Level = "exposed" | "hidden" | "no-key" | "unknown";

export interface Verdict {
  level: Level;
  chain: "Bitcoin" | "Ethereum" | "Solana";
  address: string;
  headline: string;
  explanation: string;
  /** What a key-breaking attacker could take today, or null if we couldn't tell. */
  atRisk: string | null;
  facts: { label: string; value: string }[];
  advice: string[];
  caveat?: string;
}

// ---------- Bitcoin ----------

const BTC_TYPE_LABEL: Record<BtcType, string> = {
  p2pkh: "Legacy (1…)",
  p2sh: "Script (3…)",
  p2wpkh: "Native SegWit (bc1q…)",
  p2wsh: "SegWit script (bc1q…, long)",
  p2tr: "Taproot (bc1p…)",
  "segwit-other": "Unassigned SegWit version",
};

const BTC_CAVEAT =
  "This checks the address's own history. A key can also leak elsewhere: the same key used in another address type, a signed message, or an xpub you shared with a service. And even a careful spend shows the key for the minutes the transaction waits to confirm.";

export function btcVerdict(
  address: string,
  type: BtcType,
  info: BtcAddressInfo,
  knownWhere?: string,
): Verdict {
  const c = info.chain_stats;
  const m = info.mempool_stats;
  const balance = BigInt(c.funded_txo_sum) - BigInt(c.spent_txo_sum);
  const pending = BigInt(m.funded_txo_sum) - BigInt(m.spent_txo_sum);
  const btc = (sats: bigint) => `${formatUnits(sats, 8)} BTC`;
  const atRiskText = balance > 0n ? btc(balance) : "Nothing right now";

  const facts: Verdict["facts"] = [
    { label: "Address type", value: BTC_TYPE_LABEL[type] },
    { label: "Balance", value: btc(balance) },
    { label: "Transactions", value: plural(c.tx_count, "transaction") },
    { label: "Times spent from", value: c.spent_txo_count.toLocaleString("en-US") },
  ];
  if (m.tx_count > 0) {
    facts.push({ label: "Waiting to confirm", value: `${pending >= 0n ? "+" : ""}${btc(pending)}` });
  }

  const base = { chain: "Bitcoin" as const, address, facts };

  if (type === "segwit-other") {
    return {
      ...base,
      level: "unknown",
      headline: "An address type Bitcoin hasn't defined yet",
      explanation:
        "This is a valid SegWit address for a version Bitcoin doesn't use yet, so there's no rule for how its key would be revealed.",
      atRisk: null,
      advice: ["Coins sent to an undefined address type may be unspendable or spendable by anyone. Avoid it."],
    };
  }

  if (type === "p2tr") {
    return {
      ...base,
      level: "exposed",
      headline: "The public key is written into the address",
      explanation:
        "Taproot addresses are made from the public key itself, not from a hash of it. Anyone can read the key straight out of the address, no transaction needed.",
      atRisk: atRiskText,
      advice:
        balance > 0n
          ? [
              "If quantum risk worries you, a fresh Native SegWit (bc1q…) address keeps its key hidden until you spend from it. Most wallets can make one.",
              "Never reuse an address after you've spent from it.",
            ]
          : ["Taproot keys are visible by design. For long-term savings, a fresh bc1q… address hides its key until you spend."],
    };
  }

  const isScript = type === "p2sh" || type === "p2wsh";
  const spentBefore = c.spent_txo_count > 0;
  const spendingNow = m.spent_txo_count > 0;

  if (!knownWhere && !spentBefore && !spendingNow) {
    const used = c.funded_txo_count + m.funded_txo_count > 0;
    return {
      ...base,
      level: "hidden",
      headline: used ? "The public key is still hidden" : "Unused address, key hidden",
      explanation: isScript
        ? "Only a hash of this address's script is on-chain. The keys inside it show up the first time coins are spent from it."
        : "Only a hash of the public key is on-chain. The key itself shows up the first time you spend from this address.",
      atRisk: "Nothing, until you spend",
      advice: [
        "When you spend, most wallets send the change to a fresh address automatically. Keep it that way.",
        "Don't sign messages with this address or share its xpub unless you need to. Both reveal the key.",
      ],
      caveat: BTC_CAVEAT,
    };
  }

  let headline: string;
  let explanation: string;
  if (knownWhere) {
    headline = "The public key was published elsewhere";
    explanation = `${spentBefore ? "This address has spent coins, and its" : "This address has never been spent from, but its"} public key appears in ${knownWhere}.`;
  } else if (!spentBefore) {
    headline = "The public key is being revealed right now";
    explanation =
      "A spend from this address is waiting to confirm. Its signature carries the public key, so the key is public from this moment on.";
  } else {
    headline = "The public key is visible on-chain";
    explanation = `This address has been spent from ${c.spent_txo_count === 1 ? "once" : plural(c.spent_txo_count, "time")}. Every spend publishes the ${isScript ? "script and its keys" : "public key"}, so ${isScript ? "they're" : "it's"} on-chain for good${balance > 0n ? ", and coins are still sitting here" : ""}.`;
  }

  return {
    ...base,
    level: "exposed",
    headline,
    explanation,
    atRisk: atRiskText,
    advice:
      balance > 0n
        ? [
            "Move the coins to a fresh address you've never spent from, like a new receive address in your wallet. Its key stays hidden until you spend again.",
            "After that, never send to this address again.",
          ]
        : ["Don't send coins to this address again. Use a fresh address for every payment you receive."],
  };
}

// ---------- Ethereum and EVM networks ----------

/** EIP-7702: an ordinary account that has delegated to smart-wallet code. */
const DELEGATION_PREFIX = "0xef0100";

export function evmVerdict(address: string, results: EvmChainResult[]): Verdict {
  const ok = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok).map((r) => r.network);

  const facts: Verdict["facts"] = results.map((r) => ({
    label: r.network,
    value: r.ok
      ? `${plural(r.nonce, "tx", "txs")} sent · ${formatUnits(r.balance, 18, 6)} ${r.symbol}`
      : "Couldn't check",
  }));
  const base = { chain: "Ethereum" as const, address, facts };

  if (ok.length === 0) {
    return {
      ...base,
      level: "unknown",
      headline: "Couldn't reach any network",
      explanation: "None of the networks answered. Try again in a minute.",
      atRisk: null,
      advice: [],
    };
  }

  const contracts = ok.filter((r) => r.code !== "0x" && !r.code.startsWith(DELEGATION_PREFIX));
  if (contracts.length > 0) {
    return {
      ...base,
      level: "no-key",
      headline: "A smart contract, not a key",
      explanation: `On ${listJoin(contracts.map((r) => r.network))}, this address holds contract code: a multisig like Safe, a smart wallet, or an app. It has no private key of its own. What matters is the keys that control it, so check those addresses too.`,
      atRisk: null,
      advice: ["Look up each owner or signer address of the contract."],
    };
  }

  const sentOn = ok.filter((r) => r.nonce > 0n || r.code.startsWith(DELEGATION_PREFIX));
  const held = ok.filter((r) => r.balance > 0n).map((r) => `${formatUnits(r.balance, 18, 6)} ${r.symbol} on ${r.network}`);
  const checkedText = failed.length
    ? ` We couldn't reach ${listJoin(failed)}.`
    : "";

  if (sentOn.length > 0) {
    return {
      ...base,
      level: "exposed",
      headline: "The public key is visible on-chain",
      explanation: `This account has sent transactions on ${listJoin(sentOn.map((r) => r.network))}. Every Ethereum-style signature reveals the public key, and it's the same key on every EVM network.`,
      atRisk: held.length ? `${held.join(" · ")}, plus any tokens and NFTs` : "No native coins right now (tokens and NFTs not counted)",
      advice: [
        "Ethereum has no address type that hides the key after use. A new account is hidden only until it sends its first transaction.",
        "The real fix is a network upgrade to quantum-safe accounts, which Ethereum researchers are working on. Watch for wallet support.",
      ],
      caveat: failed.length ? `We couldn't reach ${listJoin(failed)}.` : undefined,
    };
  }

  return {
    ...base,
    level: "hidden",
    headline: "No outgoing transactions found",
    explanation: `This account hasn't sent a transaction on any of the ${ok.length} networks we checked, so its public key isn't on-chain yet.`,
    atRisk: "Nothing, until it sends a transaction",
    advice: ["This lasts only until the first transaction you send from it, on any EVM network."],
    caveat: `Signing in with your wallet or signing a gasless approval (a "permit") also reveals the key, off-chain. We can't see those. We checked ${listJoin(results.map((r) => r.network))}.${checkedText}`,
  };
}

// ---------- Solana ----------

export function solVerdict(
  address: string,
  onCurve: boolean,
  lamports: bigint | null,
): Verdict {
  const balanceText = lamports === null ? "Couldn't load" : `${formatUnits(lamports, 9, 6)} SOL`;
  const facts: Verdict["facts"] = [
    { label: "Address type", value: onCurve ? "Wallet (Ed25519 public key)" : "Program address (off-curve)" },
    { label: "SOL balance", value: balanceText },
  ];
  const base = { chain: "Solana" as const, address, facts };

  if (!onCurve) {
    return {
      ...base,
      level: "no-key",
      headline: "A program address, with no private key",
      explanation:
        "This address is off the Ed25519 curve, which means a program derived it (a PDA). No private key exists for it, quantum computer or not. If it's a token account, look up the wallet that owns it instead.",
      atRisk: null,
      advice: ["Check the wallet address that controls this account."],
    };
  }

  return {
    ...base,
    level: "exposed",
    headline: "The address is the public key",
    explanation:
      "On Solana, your address is your public key, written in base58. There's no hash in between, so every Solana wallet is exposed from the moment it's created.",
    atRisk:
      lamports === null
        ? null
        : lamports > 0n
          ? `${balanceText}, plus any tokens it holds`
          : "No SOL right now (tokens not counted)",
    advice: [
      "There's nothing to fix at the address level: every new Solana wallet is exposed the same way.",
      "Protection has to come from Solana itself, or from programs that use quantum-safe signatures. Hash-based vaults are one early approach.",
    ],
  };
}
