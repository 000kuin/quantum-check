import { describe, expect, it } from "vitest";
import { base58, bech32, bech32m } from "@scure/base";
import { sha256 } from "@noble/hashes/sha2.js";
import { ed25519 } from "@noble/curves/ed25519.js";
import { isOnCurve, parseInput } from "../src/lib/address";

describe("Bitcoin addresses", () => {
  it.each([
    ["1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", "p2pkh"],
    ["3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy", "p2sh"],
    ["bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", "p2wpkh"],
    ["bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3", "p2wsh"],
    ["bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0", "p2tr"],
  ])("%s is %s", (address, type) => {
    expect(parseInput(address)).toEqual({ kind: "btc", address, type });
  });

  it("accepts upper-case bech32 and returns it lower-cased", () => {
    expect(parseInput("BC1QAR0SRRR7XFKVY5L643LYDNW9RE59GTZZWF5MDQ")).toEqual({
      kind: "btc",
      address: "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
      type: "p2wpkh",
    });
  });

  it("trims surrounding whitespace", () => {
    expect(parseInput("  bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq \n")).toMatchObject({ kind: "btc" });
  });

  it("rejects a bad checksum", () => {
    expect(parseInput("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdp").kind).toBe("invalid");
    expect(parseInput("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb").kind).toBe("invalid");
  });

  it("rejects witness v1 encoded with bech32 instead of bech32m (BIP-350)", () => {
    const program = sha256(new Uint8Array([1]));
    const wrong = bech32.encode("bc", [1, ...bech32.toWords(program)]);
    const right = bech32m.encode("bc", [1, ...bech32m.toWords(program)]);
    expect(parseInput(wrong).kind).toBe("invalid");
    expect(parseInput(right)).toMatchObject({ kind: "btc", type: "p2tr" });
  });

  it("rejects witness v0 encoded with bech32m", () => {
    const program = sha256(new Uint8Array([2])).slice(0, 20);
    expect(parseInput(bech32m.encode("bc", [0, ...bech32m.toWords(program)])).kind).toBe("invalid");
  });

  it("labels other witness versions as not yet defined", () => {
    const program = sha256(new Uint8Array([3]));
    expect(parseInput(bech32m.encode("bc", [2, ...bech32m.toWords(program)]))).toMatchObject({
      kind: "btc",
      type: "segwit-other",
    });
  });

  it("explains testnet addresses", () => {
    const r = parseInput("tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx");
    expect(r).toMatchObject({ kind: "invalid" });
    expect((r as { reason: string }).reason).toMatch(/testnet/);
  });
});

describe("Ethereum addresses", () => {
  it.each([
    "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
    "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359",
    "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB",
    "0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb",
  ])("accepts EIP-55 vector %s", (address) => {
    expect(parseInput(address)).toEqual({ kind: "evm", address });
  });

  it("checksums an all-lower-case address", () => {
    expect(parseInput("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed")).toEqual({
      kind: "evm",
      address: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
    });
  });

  it("rejects a mixed-case address with a wrong checksum", () => {
    expect(parseInput("0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed").kind).toBe("invalid");
  });
});

describe("Solana addresses", () => {
  it("treats an Ed25519 public key as an on-curve wallet", () => {
    const pk = ed25519.getPublicKey(ed25519.utils.randomSecretKey());
    const address = base58.encode(pk);
    expect(parseInput(address)).toEqual({ kind: "sol", address, onCurve: true });
  });

  it("treats an off-curve address as a program address", () => {
    let bytes: Uint8Array | null = null;
    for (let i = 0; i < 64 && !bytes; i++) {
      const candidate = sha256(new Uint8Array([i]));
      if (!isOnCurve(candidate)) bytes = candidate;
    }
    expect(bytes).not.toBeNull();
    const address = base58.encode(bytes!);
    expect(parseInput(address)).toEqual({ kind: "sol", address, onCurve: false });
  });
});

describe("secrets are recognised and never treated as addresses", () => {
  it.each([
    ["abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about", "seed phrase"],
    ["0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318", "private key"],
    ["4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318", "private key"],
    ["5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ", "Bitcoin private key"],
    [
      "xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi",
      "extended private key",
    ],
  ])("%s", (input, what) => {
    expect(parseInput(input)).toEqual({ kind: "secret", what });
  });

  it("recognises a Solana secret key", () => {
    const secret = new Uint8Array(64).map((_, i) => (i * 37 + 11) % 256);
    expect(parseInput(base58.encode(secret))).toEqual({ kind: "secret", what: "Solana private key" });
  });

  it("recognises an xpub", () => {
    expect(
      parseInput(
        "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8",
      ),
    ).toEqual({ kind: "xpub" });
  });
});

describe("other input", () => {
  it.each(["", "   ", "hello", "0x1234", "vitalik.eth"])("%j is invalid", (input) => {
    expect(parseInput(input).kind).toBe("invalid");
  });
});
