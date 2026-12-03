import { describe, expect, it } from "vitest";
import { hexToBytes } from "@noble/hashes/utils.js";
import { formatUnits, listJoin, shortAddress } from "../src/lib/format";
import { compressKey, knownReveal, p2pkhAddress } from "../src/lib/known-reveals";

describe("formatUnits", () => {
  it.each([
    [0n, 8, "0"],
    [1n, 8, "0.00000001"],
    [1n, 18, "<0.000001"],
    [50_000_000n, 8, "0.5"],
    [5_772_252_135n, 8, "57.72252135"],
    [1_234_567_800_000_000n, 8, "12,345,678"],
    [1_234_567_890_123_456_789n, 18, "1.234567"],
  ])("%s with %i decimals is %s", (value, decimals, expected) => {
    expect(formatUnits(value, decimals, decimals === 18 ? 6 : 8)).toBe(expected);
  });

  it("handles negative amounts", () => {
    expect(formatUnits(-1000n, 8)).toBe("-0.00001");
  });
});

describe("helpers", () => {
  it("shortens long addresses", () => {
    expect(shortAddress("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).toBe("bc1qar0s…wf5mdq");
    expect(shortAddress("short")).toBe("short");
  });
  it("joins lists in English", () => {
    expect(listJoin(["A"])).toBe("A");
    expect(listJoin(["A", "B"])).toBe("A and B");
    expect(listJoin(["A", "B", "C"])).toBe("A, B and C");
  });
});

describe("known reveals", () => {
  const genesisKey = hexToBytes(
    "04678afdb0fe5548271967f1a67130b7105cd6a828e03909a67962e0ea1f61deb649f6bc3f4cef38c4f35504e51ec112de5c384df7ba0b8d578a4c702b6bf11d5f",
  );

  it("the genesis public key hashes to the famous genesis address", () => {
    expect(p2pkhAddress(genesisKey)).toBe("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
  });

  it("also flags the compressed-key address forms", () => {
    expect(knownReveal(p2pkhAddress(compressKey(genesisKey)))).toMatch(/genesis/);
  });

  it("doesn't flag other addresses", () => {
    expect(knownReveal("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).toBeUndefined();
    expect(knownReveal("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy")).toBeUndefined();
  });
});
