export function CoverageNotice() {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-medium">資料覆蓋範圍說明</p>
      <p className="mt-1">
        本網站僅整合合規開放來源（28Hse、Squarefoot、中原地產 Open
        Data），預估覆蓋約 50–65% 二手售租盤及 80–90%
        樓市統計資料，並非全港 100% 盤源。28Hse
        同步會分頁抓取最新放盤（預設約 1,500 筆/類型），數量會隨同步設定逐步增加，少於
        28Hse 全站總數屬正常。
      </p>
    </div>
  );
}
