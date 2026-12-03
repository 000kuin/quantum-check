import { describe, expect, it } from "vitest";
import { SCHEMES, runSignatureDemo } from "../src/lib/signatures";

describe("signature demo", () => {
  it("the sizes shown on the page match real signatures, and each one verifies", async () => {
    const measured = await runSignatureDemo("test message");
    expect(measured.map((m) => m.id)).toEqual(SCHEMES.map((s) => s.id));
    for (const scheme of SCHEMES) {
      const m = measured.find((x) => x.id === scheme.id)!;
      expect(m.signatureBytes, scheme.name).toBe(scheme.signatureBytes);
      expect(m.publicKeyBytes, scheme.name).toBe(scheme.publicKeyBytes);
      expect(m.verified, scheme.name).toBe(true);
    }
  }, 60_000);
});
