/**
 * Network lookups. They run in the visitor's browser and go straight to the
 * public APIs below; nothing passes through or is stored by this site.
 * Only addresses that parseInput() accepted are ever sent.
 */

const TIMEOUT_MS = 12_000;

export class LookupError extends Error {}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new LookupError("The network didn't answer in time.");
  }
  if (res.status === 429) throw new LookupError("Too many lookups right now. Try again in a minute.");
  if (res.status === 400) throw new LookupError("The network didn't accept that address.");
  if (!res.ok) throw new LookupError(`The network answered with an error (${res.status}).`);
  try {
    return await res.json();
  } catch {
    throw new LookupError("The network sent back something unreadable.");
  }
}

// ---------- Bitcoin (mempool.space) ----------

export interface BtcStats {
  funded_txo_count: number;
  funded_txo_sum: number;
  spent_txo_count: number;
  spent_txo_sum: number;
  tx_count: number;
}

export interface BtcAddressInfo {
  chain_stats: BtcStats;
  mempool_stats: BtcStats;
}

function isStats(value: unknown): value is BtcStats {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return ["funded_txo_count", "funded_txo_sum", "spent_txo_count", "spent_txo_sum", "tx_count"].every(
    (k) => typeof v[k] === "number" && Number.isSafeInteger(v[k]) && (v[k] as number) >= 0,
  );
}

export async function lookupBtc(address: string): Promise<BtcAddressInfo> {
  const data = (await getJson(`https://mempool.space/api/address/${encodeURIComponent(address)}`)) as Record<
    string,
    unknown
  >;
  if (!data || !isStats(data.chain_stats) || !isStats(data.mempool_stats)) {
    throw new LookupError("mempool.space sent back something unexpected.");
  }
  return { chain_stats: data.chain_stats, mempool_stats: data.mempool_stats };
}

// ---------- Ethereum and other EVM networks (publicnode.com) ----------

export const EVM_NETWORKS = [
  { name: "Ethereum", symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com" },
  { name: "Base", symbol: "ETH", rpc: "https://base-rpc.publicnode.com" },
  { name: "Arbitrum", symbol: "ETH", rpc: "https://arbitrum-one-rpc.publicnode.com" },
  { name: "Optimism", symbol: "ETH", rpc: "https://optimism-rpc.publicnode.com" },
  { name: "Polygon", symbol: "POL", rpc: "https://polygon-bor-rpc.publicnode.com" },
  { name: "BNB Chain", symbol: "BNB", rpc: "https://bsc-rpc.publicnode.com" },
] as const;

export type EvmChainResult =
  | { network: string; symbol: string; ok: true; nonce: bigint; balance: bigint; code: string }
  | { network: string; symbol: string; ok: false; error: string };

const HEX = /^0x[0-9a-fA-F]*$/;

function hexQuantity(value: unknown): bigint {
  if (typeof value !== "string" || !HEX.test(value) || value === "0x") throw new LookupError("bad number");
  return BigInt(value);
}

async function lookupEvmNetwork(
  network: (typeof EVM_NETWORKS)[number],
  address: string,
): Promise<EvmChainResult> {
  const calls = ["eth_getTransactionCount", "eth_getBalance", "eth_getCode"].map((method, i) => ({
    jsonrpc: "2.0",
    id: i + 1,
    method,
    params: [address, "latest"],
  }));
  try {
    const data = await getJson(network.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(calls),
    });
    if (!Array.isArray(data)) throw new LookupError("unexpected reply");
    const byId = new Map<number, unknown>();
    for (const item of data as { id?: unknown; result?: unknown }[]) {
      if (item && typeof item.id === "number") byId.set(item.id, item.result);
    }
    const code = byId.get(3);
    if (typeof code !== "string" || !HEX.test(code)) throw new LookupError("unexpected reply");
    return {
      network: network.name,
      symbol: network.symbol,
      ok: true,
      nonce: hexQuantity(byId.get(1)),
      balance: hexQuantity(byId.get(2)),
      code: code.toLowerCase(),
    };
  } catch (err) {
    return {
      network: network.name,
      symbol: network.symbol,
      ok: false,
      error: err instanceof LookupError ? err.message : "lookup failed",
    };
  }
}

export function lookupEvm(address: string): Promise<EvmChainResult[]> {
  return Promise.all(EVM_NETWORKS.map((n) => lookupEvmNetwork(n, address)));
}

// ---------- Solana (publicnode.com) ----------

/** SOL balance in lamports. */
export async function lookupSolBalance(address: string): Promise<bigint> {
  const data = (await getJson("https://solana-rpc.publicnode.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [address] }),
  })) as { result?: { value?: unknown } };
  const value = data?.result?.value;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new LookupError("Solana's RPC sent back something unexpected.");
  }
  return BigInt(Math.round(value));
}
