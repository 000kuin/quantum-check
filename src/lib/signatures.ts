/**
 * Signature sizes for today's Bitcoin signatures versus the NIST post-quantum
 * standards. The numbers are fixed by the standards; tests/signatures.test.ts
 * checks them against real signatures from the libraries.
 */
export interface Scheme {
  id: "schnorr" | "ml-dsa-44" | "slh-dsa-128s";
  name: string;
  family: string;
  standard: string;
  signatureBytes: number;
  publicKeyBytes: number;
  quantumSafe: boolean;
}

export const SCHEMES: Scheme[] = [
  {
    id: "schnorr",
    name: "Schnorr (secp256k1)",
    family: "Elliptic curve",
    standard: "What Bitcoin Taproot uses today",
    signatureBytes: 64,
    publicKeyBytes: 32,
    quantumSafe: false,
  },
  {
    id: "ml-dsa-44",
    name: "ML-DSA-44",
    family: "Lattice",
    standard: "NIST FIPS 204",
    signatureBytes: 2420,
    publicKeyBytes: 1312,
    quantumSafe: true,
  },
  {
    id: "slh-dsa-128s",
    name: "SLH-DSA-SHA2-128s",
    family: "Hash-based",
    standard: "NIST FIPS 205",
    signatureBytes: 7856,
    publicKeyBytes: 32,
    quantumSafe: true,
  },
];

export interface Measured {
  id: Scheme["id"];
  signatureBytes: number;
  publicKeyBytes: number;
  verified: boolean;
  ms: number;
}

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Make a fresh key pair for each scheme, sign `message`, and verify it.
 * The libraries load only when this runs, so they stay out of the page bundle.
 */
export async function runSignatureDemo(
  message: string,
  onResult?: (m: Measured) => void,
): Promise<Measured[]> {
  const [{ schnorr }, { ml_dsa44 }, { slh_dsa_sha2_128s }] = await Promise.all([
    import("@noble/curves/secp256k1.js"),
    import("@noble/post-quantum/ml-dsa.js"),
    import("@noble/post-quantum/slh-dsa.js"),
  ]);
  const msg = new TextEncoder().encode(message);
  const results: Measured[] = [];

  const run = async (id: Scheme["id"], fn: () => { sig: Uint8Array; pk: Uint8Array; ok: boolean }) => {
    await nextFrame();
    const start = performance.now();
    const { sig, pk, ok } = fn();
    const m: Measured = {
      id,
      signatureBytes: sig.length,
      publicKeyBytes: pk.length,
      verified: ok,
      ms: performance.now() - start,
    };
    results.push(m);
    onResult?.(m);
  };

  await run("schnorr", () => {
    const sk = schnorr.utils.randomSecretKey();
    const pk = schnorr.getPublicKey(sk);
    const sig = schnorr.sign(msg, sk);
    return { sig, pk, ok: schnorr.verify(sig, msg, pk) };
  });
  await run("ml-dsa-44", () => {
    const { publicKey, secretKey } = ml_dsa44.keygen();
    const sig = ml_dsa44.sign(msg, secretKey);
    return { sig, pk: publicKey, ok: ml_dsa44.verify(sig, msg, publicKey) };
  });
  await run("slh-dsa-128s", () => {
    const { publicKey, secretKey } = slh_dsa_sha2_128s.keygen();
    const sig = slh_dsa_sha2_128s.sign(msg, secretKey);
    return { sig, pk: publicKey, ok: slh_dsa_sha2_128s.verify(sig, msg, publicKey) };
  });

  return results;
}
