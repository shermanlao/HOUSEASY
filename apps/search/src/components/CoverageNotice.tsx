export function CoverageNotice() {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-medium">資料覆蓋範圍說明</p>
      <p className="mt-1">
        本網站展示的樓盤整理自 28Hse 及 Squarefoot 等第三方網站，樓市統計整理自中原地產
        Open Data，並非全港所有盤源。數量會隨更新而改變，少於原站全站總數屬正常。資料僅供參考，請以原站刊登內容為準。
      </p>
    </div>
  );
}
