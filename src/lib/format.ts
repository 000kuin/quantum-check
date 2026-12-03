/** Format an integer amount in base units (sats, wei, lamports) as a decimal string. */
export function formatUnits(value: bigint, decimals: number, maxFraction = 8): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fractionDigits = (abs % base).toString().padStart(decimals, "0").slice(0, maxFraction);
  const fraction = fractionDigits.replace(/0+$/, "");
  if (whole === 0n && !fraction && abs > 0n) {
    return `${negative ? "-" : ""}<0.${"0".repeat(maxFraction - 1)}1`;
  }
  const wholeText = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${wholeText}${fraction ? `.${fraction}` : ""}`;
}

export function shortAddress(address: string): string {
  return address.length > 16 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
}

export function plural(n: number | bigint, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 || n === 1n ? one : many}`;
}

export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
