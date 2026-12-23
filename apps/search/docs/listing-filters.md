# 樓盤篩選（28Hse 風格 + 包含/排除）

## 資料修復腳本

針對歷史 `未知地區`、錯價、錯標籤等，於伺服器先乾跑再寫入：

```bash
cd apps/search
npm run backfill:listings              # dry-run（統計 + sample）
npm run backfill:listings -- --district-only
npm run backfill:listings -- --apply   # 寫入 SQLite
```

不需 schema migration；不刪除 listing。公開搜尋會排除 `seed-*` 示範盤（`src/lib/listing-public-scope.ts`）。

## 概覽

搵樓頁（`/listings`）提供與 [28Hse 買樓篩選](https://www.28hse.com/buy/apartment) 對齊的進階篩選，並支援獨有的 **包含 / 排除** 三態標籤：

- **第一次點擊**：包含（綠色 `+`）
- **第二次點擊**：排除（紅色 `−`，例如排除 `唐樓`）
- **第三次點擊**：清除

## URL 參數

| 參數 | 說明 | 範例 |
|------|------|------|
| `include` | 包含標籤（逗號分隔） | `include=私人屋苑,望海景` |
| `exclude` | 排除標籤 | `exclude=唐樓,公屋` |
| `region` | 大區 | `九龍` |
| `district` | 地區（DB 實際值） | `沙田` |

進階篩選 **地區** 下拉會依草稿中的 **大區** 即時收窄：有選大區時只顯示 `hk-regions.ts` 映射內、且資料庫曾出現的該區地區；大區為「不限」時顯示全部地區。若更改大區後現有地區不屬新大區，草稿會自動清掉地區（無須等到按「套用」）。
| `estate` | 屋苑名稱（contains） | `綠怡居` |
| `type` | `sale` / `rent` | `sale` |
| `source` | 資料來源 | `28hse` |
| `minPrice` / `maxPrice` | 售價（**港元**；URL／查詢仍用 HKD） | `maxPrice=4000000` |
| `minPsf` / `maxPsf` | 呎價範圍（港元／平方呎；售價÷可信面積） | `minPsf=8000&maxPsf=12000` |
| `psfAreaType` | 呎價篩選用 `saleable`（預設）/ `gross` | `psfAreaType=gross` |
| `maxMtrWalk` | 港鐵／地鐵站最長步行（分鐘；來自 28Hse 配套文字，無資料則不入結果） | `maxMtrWalk=5` |
| `areaType` | `saleable`（預設）/ `gross` | `saleable` |
| `minArea` / `maxArea` | 面積（呎） | `minArea=500` |
| `rooms` | 房間晶片（`studio`, `1`–`5+`） | `rooms=2,3` |
| `minRooms` / `maxRooms` | 自訂房間數範圍 | `minRooms=2&maxRooms=3` |
| `orientation` | 座向 | `東南` |
| `floor` | 樓層 | `高層` |
| `minAge` / `maxAge` | 樓齡範圍（年）；**樓齡未明**的盤仍會顯示，列表會註明筆數 | `minAge=5&maxAge=20` |
| `q` | 關鍵字 | `愉景灣` |
| `sort` | 排序（預設 `latest` = 最新放盤，按 `postedAt` 刊登時間） | `price_asc` |
| `page` | 頁碼（預設 `1`；超出範圍會自動調整到最後一頁） | `2` |
| `pageSize` | 每頁筆數（預設 `12`，上限 `100`） | `12` |
| `schoolNet` | 校網標籤（contains） | `74校網` |

分頁由 [`getListings`](../src/lib/queries.ts) 先以 [`listing-collapse.ts`](../src/lib/listing-collapse.ts) 輕量欄位做全結果集摺疊與排序，再只 `findMany` 當頁完整列；`total` 為摺疊後筆數。首頁統計 [`getHomePageListingData`](../src/lib/queries.ts) 用同一摺疊規則。

**隱藏已睇樓盤**（`hideViewed=1`）：瀏覽器 `localStorage` 鍵 `houseasy:viewed-v1` 記錄已開詳情頁的 listing id 及重複盤 group key；套用後經 `POST /api/listings` 在摺疊結果上排除，結果列顯示「已隱藏 N 個已睇樓盤」。見 [`listing-viewed-storage.ts`](../src/lib/listing-viewed-storage.ts)、[`ListingsResults.tsx`](../src/components/ListingsResults.tsx)。

列表 UI 見 [`ListingsPagination`](../src/components/ListingsPagination.tsx)。

若同一標籤同時出現在 `include` 與 `exclude`，**排除優先**。

## 查詢語意

```
跨篩選組 → AND（須同時符合類別、標籤、價格等）
同組內多選 → OR（包含 居屋 或 私人屋苑）
排除標籤 → AND NOT（排除 唐樓 且 排除 公屋）
```

範例：`include=私人屋苑,望海景&exclude=唐樓` → 私人屋苑或望海景，但絕不含唐樓。

## 排序（與 28Hse 一致）

| `sort` 值 | 28Hse 標籤 | 排序欄位 |
|-----------|-----------|----------|
| `latest`（預設） | 最新放盤 | `postedAt` ↓ → `sourceUpdatedAt` ↓ → `fetchedAt` ↓ |
| `price_asc` / `price_desc` | 價錢 | `price` |
| `area_gross_*` | 面積建築 | `grossArea` |
| `area_saleable_*` | 面積實用 | `saleableArea` |
| `psf_gross_*` | 呎價建築 | 售價÷可信建築面積（[`listing-psf.ts`](../src/lib/listing-psf.ts)） |
| `psf_saleable_*` | 呎價實用 | 售價÷可信實用面積 |

列表先**摺疊**同單位重複盤：先以屋苑欄＋物業編號＋面積合併；**可靠而非佔位**編號且地址／呎租售價／建築面積等互相印證者，再跨不同屋苑文案合併（如 `CZG809`、`B007218`；[`listing-duplicate-key.ts`](../src/lib/listing-duplicate-key.ts)、[`listing-duplicate-corroboration.ts`](../src/lib/listing-duplicate-corroboration.ts)）。佔位編號（如 `W123456`、≤6 位以 0 開頭的純數字 `003558`）僅在**同一屋苑文案**內摺疊；印證不符者不會合併。保留各印證叢集中最新一則放盤作為卡片資料，再依上表**排序**。跨屋苑合併以**互相印證叢集**（非僅與最新一則比對）；地址以 OpenCC 簡體→香港繁體（`cn`→`hk`）正規化後比較，避免台灣用字（如 溼/濕）令同一地址分裂（[`address-script-normalize.ts`](../src/lib/address-script-normalize.ts)）。「同一單位 N 個放盤」為該卡片所屬叢集大小（佔位編號仍限同屋苑文案計數）。關鍵字搜尋若只命中單一 listing id，仍可顯示該盤本身。面積矛盾、議價／租盤價錯配售盤、租$1 等無效價時不顯示呎價，亦不參與呎價排序與呎價範圍篩選（[`listing-psf.ts`](../src/lib/listing-psf.ts)、[`listing-price.ts`](../src/lib/listing-price.ts)）。

儲存為 `未知地區` 的樓盤會在**讀取時**以標題、地址、屋苑欄位及屋苑 histogram 推斷地區（[`listing-effective-location.ts`](../src/lib/listing-effective-location.ts)）；代理文案、巴士路線表及通勤宣傳句中的地名不會採用（[`district-inference.ts`](../src/lib/district-inference.ts)）。推斷結果用於卡片顯示及地區篩選，無需改寫 DB。

`district=某區` 時會快取「未知 → 推斷地區」對照（[`listing-unknown-district-cache.ts`](../src/lib/listing-unknown-district-cache.ts)），SQL 只載入該區的已知列與推斷命中的 id，避免每次列表請求摺疊全部未知地區列。伺服器啟動時會預熱此快取並在到期前背景重建，令冷啟動後的 `district=` API 延遲接近溫快取。路名中借用他區地名者（太子道東、銅鑼灣山路、大埔道／大埔公路、天后廟道、啟德道、元朗青山公路等）不當地區；同區道路（康城路、荔枝角道、灣仔道等）仍保留。地址街名提示與校網錨定後，模板盤標題（如「筍價兩房」）不得覆寫。物業自有描述或「全○○同類」標題連描述屋苑時可補回地區。伺服器 `register` 會等待未知地區對照快取預熱；另會把對照表寫入 `.next/cache` 並在重啟時先載入，令重啟後首個 `district=` 請求無需等待全量重算。`singleDistrictMention` 按欄位合併標題、屋苑、地址與物業描述；描述內提及須通過 description-context 過濾（巴士路線、校網括號、太子站／分行、主要代理區域、樓市評論等），且不得與地址／標題地區矛盾。標題如 leading「銅鑼灣套房」「銅鑼灣(禮賢大厦)洋樓」「旺角One Soho」為租盤產品名，非地址；「主人套房」「一房一廳靓套房」內的套房不觸發。德輔道西、廣東道按門牌分段（廣東道無門牌或中間段不硬編地區）。巴域街僅 One Soho／朗豪坊→旺角；荷李活道→上環；庄士敦道→灣仔；太子站不作太子區；描述內「太子道西」不作太子區；模板「區名+兩房」不因「歡迎合作」誤判。實用＞建築時不顯示呎價且不參與呎價篩選。回歸見 `listing-inference-regression.test.ts`。`district=未知地區` 會先 SQL 限縮儲存值，再排除已推斷出地區的 id。儲存地區未知時會載入屋苑 histogram（含已知名稱屋苑）。

預設不再按 `fetchedAt`（同步批次時間）排序，避免同一輪 sync 的樓盤順序錯亂。同步時會從列表卡「N 分鐘前 刊登」解析更精確的 `postedAt`。

## 標籤正規化

28Hse 同步時，[`h28-tag-extraction.ts`](../src/lib/h28-tag-extraction.ts) 從列表卡及詳情頁擷取標籤，並與 [`h28-filter-vocabulary.ts`](../src/lib/h28-filter-vocabulary.ts) 中的 canonical 字串對齊，包括：

- 類別：私人屋苑、居屋、唐樓、公屋…
- 景觀、裝修、車位、單位特色
- 座向、業主/代理、樓層、廚房、發展商
- 校網（動態，如 `88校網(沙田區)`）
- 大學/大專（從文字或附近 POI 推斷）

標籤儲存於 `PropertyListing.tags`（JSON 陣列字串），篩選以 SQLite `contains` 比對 `"標籤"` 引號包裹的 JSON token。

## 售價篩選單位（萬）

搵樓頁售價輸入（主篩選與進階「自訂售價」）以 **萬元** 顯示與輸入（例如輸入 `200` = $2,000,000）。[`FilterRangeInput`](../src/components/FilterRangeInput.tsx) 的 `unit="wan"` 在 UI 與 HKD 之間換算；URL 參數與 Prisma 查詢仍為港元整數，不變。面積／樓齡等其他範圍輸入維持 `unit="raw"`。

## 已選條件標籤列

搵樓頁篩選區**上方**顯示 [`ActiveFilterPills`](../src/components/ActiveFilterPills.tsx)：所有**已套用**（URL／列表結果）的條件（類型、來源、大區、地區、屋苑、關鍵字、售價／面積／樓齡範圍、房間、座向、樓層、包含／排除標籤）皆以可移除標籤呈現。點 × 會立即更新 URL；「清除全部」重設為無篩選並導向 `/listings`。

篩選表單內的變更先寫入**草稿狀態**，與此列及下方列表一致，直至使用者按 **「套用」**（單次 `router.push`，`scroll: false`）。表單旁 ↺ 只重設草稿，不導航。

由樓盤卡點入的條件（如 `type=sale`、`district=屯門`、`estate=綠怡居`、`include=私人屋苑`）也會出現在此列。

## 樓盤卡可點擊篩選

[`PropertyCard`](../src/components/PropertyCard.tsx) 上的標籤／地區／屋苑可點擊，導向已套用對應條件的搵樓頁（單一篩選，不保留當前其他條件）：

| 點擊項目 | URL 參數 | 範例 |
|----------|----------|------|
| 售盤 / 租盤 | `type` | `/listings?type=sale` |
| 屋苑標題（如綠怡居） | `estate` | `/listings?estate=綠怡居` |
| 地區（如屯門） | `district` | `/listings?district=屯門` |
| 大區（如新界） | `region` | `/listings?region=新界` |
| 特色標籤（如私人屋苑） | `include` | `/listings?include=私人屋苑` |

副標題列若同時出現地區與屋苑名稱，亦會分別變成可點連結。連結由 `buildListingFilterHref`（`listing-filters-shared.ts`）產生。

## 套用與捲動

篩選晶片、下拉、範圍輸入等**不會**在每次點擊時導航；須按 **「套用」** 才將草稿寫入 URL 並重新載入列表（頁碼重設為 `1`）。桌面版左側篩選欄與手機版底部篩選工作表底部皆固定 **重設**／**套用**。

已套用與草稿相同時，桌面版「套用」按鈕會停用。**排序**改為獨立下拉，變更後即時寫入 URL（無須按套用）。關鍵字旁的 **搜尋** 會套用目前草稿（含其他篩選）。

## 版面（搵樓 `/listings`）

- **桌面（`lg` 以上）**：約 300px 左欄放全部篩選；右欄上方為結果數與排序，列表以兩欄卡片顯示。
- **手機**：頂部關鍵字搜尋；其下為「篩選」（顯示已套用條件數）與排序；已選條件晶片；底部工作表開啟後與左欄相同控件。

篩選條件透過 Next.js App Router 更新 `/listings` 的 query string（`router.push`）。預設會捲動至頁首；`ListingFilters` 使用 `{ scroll: false }`，讓使用者在進階篩選區操作時維持目前捲動位置。

## 相關模組

| 模組 | 路徑 |
|------|------|
| 篩選詞彙 | `src/lib/h28-filter-vocabulary.ts` |
| 標籤擷取 | `src/lib/h28-tag-extraction.ts` |
| 篩選引擎 | `src/lib/listing-filters.ts` |
| 篩選 URL 共用 | `src/lib/listing-filters-shared.ts`（含 `buildListingFilterHref`） |
| 地區對應 | `src/lib/hk-regions.ts` |
| 篩選 UI（版面與狀態） | `src/components/ListingFilters.tsx` |
| 篩選欄位內容 | `src/components/ListingFilterFields.tsx` |
| 左欄摺疊區塊 | `src/components/FilterSidebarSection.tsx` |
| 排序下拉 | `src/components/ListingSortSelect.tsx` |
| 範圍輸入 | `src/components/FilterRangeInput.tsx`（售價 `unit="wan"`） |
| 三態標籤 | `src/components/TriStateFilterChip.tsx` |
| 已選條件標籤 | `src/components/ActiveFilterPills.tsx` |
| 樓盤卡 | `src/components/PropertyCard.tsx` |

## 回填標籤

既有 28Hse 樓盤需執行：

```bash
npx tsx scripts/backfill-h28-listings.ts
```

以從詳情頁重新擷取完整標籤。
