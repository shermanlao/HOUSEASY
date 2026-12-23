import { Converter } from "opencc-js";

let simplifiedToTraditionalHongKong: ((text: string) => string) | null = null;

/** Mainland simplified → Hong Kong traditional (avoids Taiwan forms e.g. 溼 vs 濕). */
export function toTraditionalForAddressComparison(text: string): string {
  if (!text) return text;
  if (!simplifiedToTraditionalHongKong) {
    simplifiedToTraditionalHongKong = Converter({ from: "cn", to: "hk" });
  }
  return simplifiedToTraditionalHongKong(text);
}