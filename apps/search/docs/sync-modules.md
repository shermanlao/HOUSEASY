# 資料同步模組

## 概述

本專案僅同步合規開放資料來源，所有模組位於 `src/sync/`。

## 模組列表

### base.ts

共用工具：請求延遲（≥1 秒）、合規 User-Agent、重試邏輯。

### h28.ts

- 來源：https://www.28hse.com
- robots.txt：`Allow: /`
- 同步售盤、租盤列表頁（`.item.property_item` 卡片解析）
- **分頁抓取（全量）**：預設最多 `H28_MAX_LIST_PAGES`（100）頁 × 每頁約 15 筆 ≈ 1,500 筆/類型；28Hse 網站共有約 3.9 萬售盤，本專案不會一次抓全站（合規延遲與儲存考量）
- **分頁抓取（增量）**：由較新列表頁開始，當某一頁上所有 `externalId` 皆已在 DB 時停止（不再掃完整個上限）；仍會 upsert 該頁已知樓盤的列表卡欄位（價錢等），但不重置 `fetchedAt`
- 詳情頁：新樓盤必抓；已存在且 7 日內更新過的跳過（`H28_DETAIL_REFRESH_HOURS`）
- 每筆樓盤會再抓取詳情頁，補齊：
  - 基本資料：屋苑、地區、面積、房/浴室、座向、樓層、樓齡、地址、呎價
  - **相片連結**：只從 JSON-LD 擷取 `https://…` URL 存入 `image_urls`（**不下載圖片檔**）；詳情頁由 Next.js Image 直接載入原站 CDN
  - 代理：公司、聯絡人、電話、WhatsApp 查詢文字、可靠 WhatsApp 號碼（公開代理頁／`tel:`；存入 `metadata`；見 [listing-agent-whatsapp.md](./listing-agent-whatsapp.md)）
  - 配套：座標、附近 POI（`src/lib/nearby-poi.ts` — 鎖定配套區塊；依設施名稱對應交通／商場／餐飲／學校／銀行／醫療）、校網、屋苑簡介
  - 市場：同頁成交參考表 → `MarketTransaction`
  - **篩選標籤**：列表卡及詳情頁文字經 `h28-tag-extraction.ts` 正規化為 canonical 標籤（類別、景觀、裝修、發展商、校網等），存入 `tags` JSON；大區存入 `metadata.region`
- 執行：`npm run sync:h28`
- 單筆更新：`npx tsx scripts/refresh-h28-listing.ts <externalId>`
- 全量補齊詳情：`npx tsx scripts/backfill-h28-listings.ts`
- 補寫代理 WhatsApp（既有盤）：`npm run backfill:agent-whatsapp`（見 [listing-agent-whatsapp.md](./listing-agent-whatsapp.md)）

### squarefoot.ts

- 來源：https://www.squarefoot.com.hk（售盤列表現為 `/buy/apartment/housetype-apartment`）
- 與 28Hse 同集團
- 同步後與 28Hse 以屋苑與價格去重
- Hostinger VPS IP 會被 Cloudflare 擋（403）；全量同步會略過 Squarefoot 並繼續 28Hse／中原
- **增量**：仍抓現有列表 URL，只 upsert DB 中尚未存在的 Squarefoot `externalId`
- 執行：`npm run sync:squarefoot`（全量）

### centanet-opendata.ts

- 來源：https://hkdata.centanet.com
- 同步成交記錄、屋苑庫存
- 頁面須標註：「資料來源：政府統計處及中原地圖」
- 執行：`npm run sync:centanet`

## 資料流

```text
28Hse / Squarefoot / 中原 Open Data
        ↓  sync（僅在快取過期或手動觸發）
    SQLite（Prisma）
        ↓  getListings() / getListingById()
    網頁（搵樓、詳情、API）
```

- 同步模組使用 `prisma.propertyListing.upsert()` 等寫入本地庫
- 頁面請求**永不**直接 scrape 外部網站
- 快取策略：`src/lib/sync-policy.ts`（預設 60 分鐘內不重複抓取）
- 同步模式：`src/lib/sync-mode.ts` — `full`（腳本／管理員 API）vs `incremental`（cron／dev-if-stale）

## API

- `POST /api/sync` — **強制全量**同步（`full` 模式，忽略快取間隔；仍會尊重 `H28_DETAIL_REFRESH_HOURS` 略過新鮮詳情）
- `GET /api/listings` — 樓盤列表 API（讀本地 DB）
- `GET /api/market-data` — 樓市統計 API（讀本地 DB）

## 自動排程

- 透過 `src/instrumentation.ts` 在伺服器啟動時註冊
- **`npm run dev`**：啟動時 `runAllSyncsIfStale()` — 有快取則跳過；過期則 **incremental**
- 定時：`SYNC_CRON`（預設每小時 `0 * * * *`）、`SYNC_CRON_TIMEZONE`（預設 `Asia/Hong_Kong`），僅在過期時 incremental 抓取
- 實作：`src/lib/sync-scheduler.ts` + `src/lib/sync-policy.ts` + `src/lib/sync-cron-options.ts` + `node-cron`
- `SYNC_CRON_MISSED_TOLERANCE_MS`（預設 120000）：node-cron 4.x 預設僅 1s；事件迴圈若在整點晚幾秒醒來會記 `missed execution` 且不跑 callback — 排程檢查須放大此容忍值
- **全量**：`npm run sync:all` 或管理員 `POST /api/sync`

## 同步進度輸出

`npm run sync:all` 與各來源同步腳本會在終端機即時輸出進度（`src/lib/sync-progress.ts`）：

| 階段 | 輸出內容 |
|------|----------|
| 全量 | `[sync] 1/3 — 28Hse…` → `2/3 Squarefoot` → `3/3 Centaline` |
| 28Hse 列表 | 每頁：`售 list page 5/100 — 75 total (+15 new)` |
| 28Hse 詳情 | 每 N 筆：`125/1500 (8%) — 42 detail fetches, 83 cache hits` |
| Squarefoot | 每頁筆數、去重後 upsert 數 |
| Centaline | 成交與庫存筆數 |

環境變數：

- `H28_SYNC_PROGRESS_EVERY` — 詳情/upsert 階段每隔幾筆 log 一次（預設 `25`）
- `H28_MAX_LIST_PAGES` — 列表分頁上限（預設 `100`）
- `H28_AGENT_ENRICH_TIMEOUT_MS` — 單筆詳情代理 WhatsApp／名片 enrichment 上限（預設 `120000`）；逾時則保留列表／既有 DB 聯絡資料，不阻塞整次同步
- `SYNC_MAX_DURATION_MS` — 可選整次 in-process 同步上限（預設 `0`＝不截斷）；實際增量可跑數小時。若設為正數，會發 abort signal 並在 run **結束後** 才釋放鎖（避免兩次同步同時寫 SQLite）
- `TESSERACT_JS_OCR_TIMEOUT_MS` — 單次 `tesseract.js` OCR 上限（預設 `45000`）；逾時會 `worker.terminate()`
- `TESSERACT_WORKER_PATH` — 覆寫 Node worker 腳本絕對路徑（預設從 `process.cwd()/node_modules/...` 解析）

## Next.js 內建排程與 OCR

`next start` 會打包應用程式碼。勿用 `createRequire(import.meta.url)` 解析 worker（bundler 會變成 `path.dirname(<moduleId>)` 而失效）。`tesseract.js` 本體仍應保持 external。

緩解：

- `next.config.ts` — `serverExternalPackages` 含 `tesseract.js`、`tesseract.js-core`、`jimp`
- `src/lib/tesseract-node-paths.ts` — 以 `process.cwd()`／向上搜尋 `node_modules` 解析 worker；**永遠**傳入 `workerPath`，不回落到空 options
- `src/lib/tesseract-cjs-loader.ts` — 以 `Module._load` 從磁碟載入 `tesseract.js` CJS（勿用 `createRequire`，bundler 會 stub 成無法解析的 module id）
- `src/lib/tesseract-worker-tracker.ts` — 經 CJS loader 追蹤 `spawnWorker` 並在 OCR 逾時時 `terminate()`（含 createWorker 未 resolve 的啟動掛起）
- `src/app/api/internal/ocr-smoke/route.ts` — `OCR_SMOKE_ROUTE=1` 時對內 OCR 煙霧測試（Cherrie fixture）
- `built-tesseract-bundle.test.ts` — OCR／tracker 相關源碼變更時強制 rebuild；檢查 chunks 使用 `_load` 而非 webpack subpath require
- `built-server-ocr-smoke.test.ts` — `next start` 對 production bundle 實際跑名片 OCR，失敗則測試掛掉

首次全量同步可能需 45–90 分鐘；進度 log 可確認程序仍在運行。
