import { describe, expect, it } from "vitest";
import { btcVerdict, evmVerdict, solVerdict } from "../src/lib/verdict";
import type { BtcStats, EvmChainResult } from "../src/lib/lookup";
import { knownReveal } from "../src/lib/known-reveals";

const ZERO: BtcStats = { funded_txo_count: 0, funded_txo_sum: 0, spent_txo_count: 0, spent_txo_sum: 0, tx_count: 0 };
const stats = (s: Partial<BtcStats>): BtcStats => ({ ...ZERO, ...s });
const ADDR = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";

describe("btcVerdict", () => {
  it("never spent from: hidden", () => {
    const v = btcVerdict(ADDR, "p2wpkh", {
      chain_stats: stats({ funded_txo_count: 2, funded_txo_sum: 50_000_000, tx_count: 2 }),
      mempool_stats: ZERO,
    });
    expect(v.level).toBe("hidden");
    expect(v.headline).toBe("The public key is still hidden");
    expect(v.caveat).toMatch(/signed message/);
  });

  it("never used at all: hidden, says unused", () => {
    const v = btcVerdict(ADDR, "p2wpkh", { chain_stats: ZERO, mempool_stats: ZERO });
    expect(v.level).toBe("hidden");
    expect(v.headline).toMatch(/Unused/);
  });

  it("spent from with coins left: exposed with the balance at risk", () => {
    const v = btcVerdict(ADDR, "p2pkh", {
      chain_stats: stats({ funded_txo_count: 3, funded_txo_sum: 150_000_000, spent_txo_count: 1, spent_txo_sum: 100_000_000, tx_count: 4 }),
      mempool_stats: ZERO,
    });
    expect(v.level).toBe("exposed");
    expect(v.atRisk).toBe("0.5 BTC");
    expect(v.explanation).toMatch(/coins are still sitting here/);
    expect(v.advice[0]).toMatch(/fresh address/);
  });

  it("spent from and emptied: exposed, nothing at risk", () => {
    const v = btcVerdict(ADDR, "p2wpkh", {
      chain_stats: stats({ funded_txo_count: 1, funded_txo_sum: 1000, spent_txo_count: 1, spent_txo_sum: 1000, tx_count: 2 }),
      mempool_stats: ZERO,
    });
    expect(v.level).toBe("exposed");
    expect(v.atRisk).toBe("Nothing right now");
    expect(v.advice[0]).toMatch(/Don't send coins/);
  });

  it("first spend waiting in the mempool: exposed right now", () => {
    const v = btcVerdict(ADDR, "p2wpkh", {
      chain_stats: stats({ funded_txo_count: 1, funded_txo_sum: 1000, tx_count: 1 }),
      mempool_stats: stats({ spent_txo_count: 1, spent_txo_sum: 1000, tx_count: 1 }),
    });
    expect(v.level).toBe("exposed");
    expect(v.headline).toMatch(/right now/);
    expect(v.facts.find((f) => f.label === "Waiting to confirm")?.value).toBe("-0.00001 BTC");
  });

  it("script addresses talk about the script's keys", () => {
    const v = btcVerdict("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy", "p2sh", {
      chain_stats: stats({ funded_txo_count: 1, funded_txo_sum: 1000, tx_count: 1 }),
      mempool_stats: ZERO,
    });
    expect(v.level).toBe("hidden");
    expect(v.explanation).toMatch(/script/);
  });

  it("Taproot is exposed even when unused", () => {
    const v = btcVerdict("bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0", "p2tr", {
      chain_stats: ZERO,
      mempool_stats: ZERO,
    });
    expect(v.level).toBe("exposed");
    expect(v.headline).toMatch(/written into the address/);
  });

  it("the genesis address is exposed through block 0 even though it never spent", () => {
    const genesis = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
    const where = knownReveal(genesis);
    expect(where).toMatch(/genesis block/);
    const v = btcVerdict(
      genesis,
      "p2pkh",
      {
        chain_stats: stats({ funded_txo_count: 83599, funded_txo_sum: 5772252135, tx_count: 67622 }),
        mempool_stats: ZERO,
      },
      where,
    );
    expect(v.level).toBe("exposed");
    expect(v.explanation).toMatch(/never been spent from, but its public key appears in the genesis block/);
    expect(v.atRisk).toBe("57.72252135 BTC");
  });

  it("an undefined witness version is unknown", () => {
    expect(btcVerdict("bc1z…", "segwit-other", { chain_stats: ZERO, mempool_stats: ZERO }).level).toBe("unknown");
  });
});

const net = (network: string, over: Partial<{ nonce: bigint; balance: bigint; code: string }> = {}): EvmChainResult => ({
  network,
  symbol: network === "Polygon" ? "POL" : "ETH",
  ok: true,
  nonce: 0n,
  balance: 0n,
  code: "0x",
  ...over,
});
const down = (network: string): EvmChainResult => ({ network, symbol: "ETH", ok: false, error: "timeout" });
const EVM = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

describe("evmVerdict", () => {
  it("no transactions anywhere: hidden, with the off-chain caveat", () => {
    const v = evmVerdict(EVM, [net("Ethereum"), net("Base")]);
    expect(v.level).toBe("hidden");
    expect(v.caveat).toMatch(/permit/);
  });

  it("a transaction on one L2 exposes the account", () => {
    const v = evmVerdict(EVM, [
      net("Ethereum", { balance: 2_500_000_000_000_000_000n }),
      net("Base", { nonce: 3n }),
      net("Polygon", { balance: 10n ** 18n }),
    ]);
    expect(v.level).toBe("exposed");
    expect(v.explanation).toMatch(/on Base\./);
    expect(v.atRisk).toBe("2.5 ETH on Ethereum · 1 POL on Polygon, plus any tokens and NFTs");
  });

  it("an EIP-7702 delegated account is an ordinary, exposed account", () => {
    const v = evmVerdict(EVM, [net("Ethereum", { nonce: 1n, code: "0xef01005a7fc11397e9a8ad41bf10bf13f22b0a63f96f6d" })]);
    expect(v.level).toBe("exposed");
  });

  it("contract code means no private key", () => {
    const v = evmVerdict(EVM, [net("Ethereum", { nonce: 1n, code: "0x6080604052" }), net("Base")]);
    expect(v.level).toBe("no-key");
    expect(v.explanation).toMatch(/On Ethereum/);
  });

  it("all networks down: unknown", () => {
    expect(evmVerdict(EVM, [down("Ethereum"), down("Base")]).level).toBe("unknown");
  });

  it("some networks down: still answers, and says which were missed", () => {
    const v = evmVerdict(EVM, [net("Ethereum"), down("Base")]);
    expect(v.level).toBe("hidden");
    expect(v.caveat).toMatch(/couldn't reach Base/);
    expect(v.facts.find((f) => f.label === "Base")?.value).toBe("Couldn't check");
  });
});

describe("solVerdict", () => {
  it("a wallet is always exposed", () => {
    const v = solVerdict("addr", true, 1_500_000_000n);
    expect(v.level).toBe("exposed");
    expect(v.atRisk).toBe("1.5 SOL, plus any tokens it holds");
  });

  it("an empty wallet is still exposed", () => {
    expect(solVerdict("addr", true, 0n)).toMatchObject({ level: "exposed", atRisk: "No SOL right now (tokens not counted)" });
  });

  it("an unknown balance leaves the amount out", () => {
    const v = solVerdict("addr", true, null);
    expect(v.level).toBe("exposed");
    expect(v.atRisk).toBeNull();
    expect(v.facts.find((f) => f.label === "SOL balance")?.value).toBe("Couldn't load");
  });

  it("a program address has no key", () => {
    expect(solVerdict("addr", false, 0n).level).toBe("no-key");
  });
});
