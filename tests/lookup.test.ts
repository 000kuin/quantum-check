import { afterEach, describe, expect, it, vi } from "vitest";
import { EVM_NETWORKS, LookupError, lookupBtc, lookupEvm, lookupSolBalance } from "../src/lib/lookup";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

const STATS = { funded_txo_count: 1, funded_txo_sum: 10, spent_txo_count: 0, spent_txo_sum: 0, tx_count: 1 };

describe("lookupBtc", () => {
  it("reads mempool.space stats", async () => {
    const fetch = vi.fn().mockResolvedValue(json({ address: "x", chain_stats: STATS, mempool_stats: STATS }));
    vi.stubGlobal("fetch", fetch);
    await expect(lookupBtc("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).resolves.toEqual({
      chain_stats: STATS,
      mempool_stats: STATS,
    });
    expect(fetch.mock.calls[0][0]).toBe("https://mempool.space/api/address/bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq");
  });

  it("rejects a malformed reply", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ chain_stats: { tx_count: "1" } })));
    await expect(lookupBtc("x")).rejects.toBeInstanceOf(LookupError);
  });

  it("explains rate limiting", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("slow down", { status: 429 })));
    await expect(lookupBtc("x")).rejects.toThrow(/Too many lookups/);
  });

  it("explains a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(lookupBtc("x")).rejects.toThrow(/didn't answer/);
  });
});

describe("lookupEvm", () => {
  it("queries every network and matches replies by id, in any order", async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("base")) throw new TypeError("Failed to fetch");
      return json([
        { jsonrpc: "2.0", id: 3, result: "0x" },
        { jsonrpc: "2.0", id: 1, result: "0x2a" },
        { jsonrpc: "2.0", id: 2, result: "0xde0b6b3a7640000" },
      ]);
    });
    vi.stubGlobal("fetch", fetch);
    const results = await lookupEvm("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
    expect(fetch).toHaveBeenCalledTimes(EVM_NETWORKS.length);
    expect(results[0]).toEqual({
      network: "Ethereum",
      symbol: "ETH",
      ok: true,
      nonce: 42n,
      balance: 10n ** 18n,
      code: "0x",
    });
    expect(results.find((r) => r.network === "Base")).toMatchObject({ ok: false });
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.map((c: { method: string }) => c.method)).toEqual([
      "eth_getTransactionCount",
      "eth_getBalance",
      "eth_getCode",
    ]);
  });

  it("marks a network failed when a reply is an error object", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json([{ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "nope" } }])),
    );
    const results = await lookupEvm("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
    expect(results.every((r) => !r.ok)).toBe(true);
  });
});

describe("lookupSolBalance", () => {
  it("reads the lamport balance", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ jsonrpc: "2.0", id: 1, result: { context: {}, value: 1937889364065 } })));
    await expect(lookupSolBalance("x")).resolves.toBe(1937889364065n);
  });

  it("rejects an error reply", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ jsonrpc: "2.0", id: 1, error: { code: 403 } })));
    await expect(lookupSolBalance("x")).rejects.toBeInstanceOf(LookupError);
  });
});
