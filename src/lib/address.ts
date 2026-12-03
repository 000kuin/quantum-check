import { base58, bech32, bech32m, createBase58check } from "@scure/base";
import { sha256 } from "@noble/hashes/sha2.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ed25519 } from "@noble/curves/ed25519.js";

const base58check = createBase58check(sha256);

export type BtcType = "p2pkh" | "p2sh" | "p2wpkh" | "p2wsh" | "p2tr" | "segwit-other";

export type Parsed =
  | { kind: "btc"; address: string; type: BtcType }
  | { kind: "evm"; address: string }
  | { kind: "sol"; address: string; onCurve: boolean }
  /** Something secret was pasted. It is never sent anywhere. */
  | { kind: "secret"; what: string }
  | { kind: "xpub" }
  | { kind: "invalid"; reason: string };

/**
 * Work out what the pasted text is. Only `btc`, `evm` and `sol` results are
 * ever looked up on the network; everything else stays in the browser.
 */
export function parseInput(raw: string): Parsed {
  const input = raw.trim();
  if (!input) return { kind: "invalid", reason: "Paste an address first." };

  const secret = detectSecret(input);
  if (secret) return { kind: "secret", what: secret };

  if (/^[xyzYZtuv]pub[1-9A-HJ-NP-Za-km-z]{100,}$/.test(input)) return { kind: "xpub" };

  if (/^0x[0-9a-fA-F]{40}$/.test(input)) return parseEvm(input);

  const lower = input.toLowerCase();
  if (lower.startsWith("bc1")) return parseBech32(input);
  if (lower.startsWith("tb1") || lower.startsWith("bcrt1")) {
    return { kind: "invalid", reason: "That's a Bitcoin testnet address. This checks mainnet only." };
  }

  if (/^[1-9A-HJ-NP-Za-km-z]{25,44}$/.test(input)) return parseBase58(input);

  return {
    kind: "invalid",
    reason: "That doesn't look like a Bitcoin, Ethereum or Solana address.",
  };
}

function detectSecret(input: string): string | null {
  const words = input.split(/\s+/);
  if (words.length >= 12 && words.length <= 24 && words.every((w) => /^[a-zA-Z]{3,8}$/.test(w))) {
    return "seed phrase";
  }
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(input)) return "private key";
  if (/^[xyzYZtuv]prv[1-9A-HJ-NP-Za-km-z]{100,}$/.test(input)) return "extended private key";
  if (/^[1-9A-HJ-NP-Za-km-z]{50,90}$/.test(input)) {
    try {
      const wif = base58check.decode(input);
      if ((wif[0] === 0x80 || wif[0] === 0xef) && (wif.length === 33 || wif.length === 34)) {
        return "Bitcoin private key";
      }
    } catch {
      // not base58check
    }
    try {
      if (base58.decode(input).length === 64) return "Solana private key";
    } catch {
      // not base58
    }
  }
  return null;
}

function parseEvm(input: string): Parsed {
  const hex = input.slice(2);
  const mixedCase = hex !== hex.toLowerCase() && hex !== hex.toUpperCase();
  if (mixedCase && toChecksumAddress(input) !== input) {
    return { kind: "invalid", reason: "That Ethereum address has a typo (its capital letters don't match its checksum)." };
  }
  return { kind: "evm", address: toChecksumAddress(input) };
}

/** EIP-55 mixed-case checksum. */
export function toChecksumAddress(address: string): string {
  const hex = address.slice(2).toLowerCase();
  const hash = bytesToHex(keccak_256(new TextEncoder().encode(hex)));
  let out = "0x";
  for (let i = 0; i < hex.length; i++) {
    out += parseInt(hash[i], 16) >= 8 ? hex[i].toUpperCase() : hex[i];
  }
  return out;
}

function parseBech32(input: string): Parsed {
  const bad: Parsed = { kind: "invalid", reason: "That Bitcoin address has a typo (its checksum doesn't match)." };
  const str = input as `${string}1${string}`;
  let decoded: { prefix: string; words: number[] } | null = null;
  let encoding: "bech32" | "bech32m" | null = null;
  try {
    decoded = bech32.decode(str);
    encoding = "bech32";
  } catch {
    try {
      decoded = bech32m.decode(str);
      encoding = "bech32m";
    } catch {
      return bad;
    }
  }
  if (decoded.prefix !== "bc" || decoded.words.length < 1) return bad;
  const version = decoded.words[0];
  let program: Uint8Array;
  try {
    program = bech32.fromWords(decoded.words.slice(1));
  } catch {
    return bad;
  }
  // BIP-350: version 0 uses bech32, versions 1-16 use bech32m.
  if (version > 16 || (version === 0) !== (encoding === "bech32")) return bad;
  if (program.length < 2 || program.length > 40) return bad;

  const address = input.toLowerCase();
  if (version === 0) {
    if (program.length === 20) return { kind: "btc", address, type: "p2wpkh" };
    if (program.length === 32) return { kind: "btc", address, type: "p2wsh" };
    return bad;
  }
  if (version === 1 && program.length === 32) return { kind: "btc", address, type: "p2tr" };
  return { kind: "btc", address, type: "segwit-other" };
}

function parseBase58(input: string): Parsed {
  let bytes: Uint8Array;
  try {
    bytes = base58.decode(input);
  } catch {
    return { kind: "invalid", reason: "That doesn't look like a Bitcoin, Ethereum or Solana address." };
  }

  if (bytes.length === 25) {
    let payload: Uint8Array;
    try {
      payload = base58check.decode(input);
    } catch {
      return { kind: "invalid", reason: "That Bitcoin address has a typo (its checksum doesn't match)." };
    }
    if (payload[0] === 0x00) return { kind: "btc", address: input, type: "p2pkh" };
    if (payload[0] === 0x05) return { kind: "btc", address: input, type: "p2sh" };
    if (payload[0] === 0x6f || payload[0] === 0xc4) {
      return { kind: "invalid", reason: "That's a Bitcoin testnet address. This checks mainnet only." };
    }
    return { kind: "invalid", reason: "That isn't a Bitcoin mainnet address." };
  }

  if (bytes.length === 32) {
    return { kind: "sol", address: input, onCurve: isOnCurve(bytes) };
  }

  return { kind: "invalid", reason: "That doesn't look like a Bitcoin, Ethereum or Solana address." };
}

/**
 * Wallet addresses on Solana are points on the Ed25519 curve. Program-derived
 * addresses (PDAs) are deliberately off the curve, so no private key exists.
 * Mirrors @solana/web3.js `PublicKey.isOnCurve` (ZIP-215 decoding).
 */
export function isOnCurve(bytes: Uint8Array): boolean {
  try {
    ed25519.Point.fromBytes(bytes, true);
    return true;
  } catch {
    return false;
  }
}
