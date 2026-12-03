import { bech32, createBase58check } from "@scure/base";
import { sha256 } from "@noble/hashes/sha2.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { hexToBytes } from "@noble/hashes/utils.js";

/**
 * Public keys we know were published somewhere other than the address's own
 * spends. Addresses are derived from the key at load time, never typed in,
 * so a wrong entry can only fail to match — it can't mislabel another address.
 */
const KNOWN_REVEALS: { publicKey: string; where: string }[] = [
  {
    // Output 0 of the genesis coinbase transaction pays straight to this key.
    publicKey:
      "04678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5f",
    where: "the genesis block (block 0), mined by Satoshi Nakamoto in January 2009",
  },
];

const base58check = createBase58check(sha256);

export function hash160(bytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(bytes));
}

export function p2pkhAddress(publicKey: Uint8Array): string {
  const payload = new Uint8Array(21);
  payload.set(hash160(publicKey), 1);
  return base58check.encode(payload);
}

export function p2wpkhAddress(compressedKey: Uint8Array): string {
  return bech32.encode("bc", [0, ...bech32.toWords(hash160(compressedKey))]);
}

export function compressKey(uncompressed: Uint8Array): Uint8Array {
  if (uncompressed.length !== 65 || uncompressed[0] !== 0x04) throw new Error("not an uncompressed key");
  const out = new Uint8Array(33);
  out[0] = uncompressed[64] % 2 === 0 ? 0x02 : 0x03;
  out.set(uncompressed.subarray(1, 33), 1);
  return out;
}

let index: Map<string, string> | null = null;

function buildIndex(): Map<string, string> {
  const map = new Map<string, string>();
  for (const { publicKey, where } of KNOWN_REVEALS) {
    const full = hexToBytes(publicKey);
    const compressed = compressKey(full);
    map.set(p2pkhAddress(full), where);
    map.set(p2pkhAddress(compressed), where);
    map.set(p2wpkhAddress(compressed), where);
  }
  return map;
}

/** Where this address's public key was published, if we know of a place. */
export function knownReveal(address: string): string | undefined {
  index ??= buildIndex();
  return index.get(address);
}
