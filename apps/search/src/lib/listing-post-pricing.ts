/** 售價表單以「萬元」輸入，資料庫仍以港元儲存 */
export function parseSalePriceFromWanInput(raw: string): {
  price: number | null;
  priceDisplay: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { price: null, priceDisplay: "售價面議", error: "請輸入售價（萬元）或選擇面議" };
  }
  if (trimmed === "面議" || trimmed === "議") {
    return { price: null, priceDisplay: "售價面議" };
  }
  const wan = Number(trimmed.replace(/,/g, ""));
  if (!Number.isFinite(wan) || wan <= 0) {
    return { price: null, priceDisplay: "", error: "售價格式不正確" };
  }
  const price = Math.round(wan * 10000);
  const displayWan = wan >= 100 ? wan.toFixed(0) : wan.toLocaleString("zh-HK");
  return { price, priceDisplay: `售 $${displayWan} 萬元` };
}

export function parseRentPriceFromMonthlyInput(raw: string): {
  price: number | null;
  priceDisplay: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { price: null, priceDisplay: "租金面議", error: "請輸入每月租金" };
  }
  if (trimmed === "面議" || trimmed === "議") {
    return { price: null, priceDisplay: "租金面議" };
  }
  const monthly = Number(trimmed.replace(/,/g, ""));
  if (!Number.isFinite(monthly) || monthly <= 0) {
    return { price: null, priceDisplay: "", error: "租金格式不正確" };
  }
  const price = Math.round(monthly);
  return {
    price,
    priceDisplay: `租 $${price.toLocaleString("zh-HK")} 元`,
  };
}