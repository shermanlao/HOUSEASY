import { Converter } from "opencc-js";

let simplifiedToTraditionalHongKong: ((text: string) => string) | null = null;

/** Mainland simplified → Hong Kong/Taiwan traditional for address comparison. */
export function toTraditionalForAddressComparison(text: string): string {
  if (!text) return text;
  if (!simplifiedToTraditionalHongKong) {
    simplifiedToTraditionalHongKong = Converter({ from: "cn", to: "tw" });
  }
  return simplifiedToTraditionalHongKong(text);
}