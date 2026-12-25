# Property Searching

香港物業買賣/租賃整合網站，僅使用合規開放資料來源。

## 資料來源

| 來源 | 用途 | 標註 |
|------|------|------|
| 28Hse | 樓盤列表 | 資料來源：28Hse |
| Squarefoot | 樓盤列表 | 資料來源：Squarefoot |
| 中原地產 Open Data | 成交、庫存統計 | 資料來源：政府統計處及中原地圖 |

## 生產部署（本 PR）

**必須先**在已停機或舊版仍可用的窗口執行 `npm run db:push`（新增可為空的 `property_ref_no` 欄），**再**啟動包含本 PR 的 build。否則 `/`、`/listings` 及詳情頁會因 Prisma 查詢缺少欄位而 500。

## 快速開始

```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

瀏覽本地資料庫（Prisma Studio）：

```bash
npm run db:studio    # http://localhost:5555
npm run db:status    # 終端機顯示各表筆數
```

開啟 http://localhost:3000

## 同步資料

手動強制從外部來源抓取並**寫入本地 SQLite**：

```bash
npm run sync:h28
npm run sync:squarefoot
npm run sync:centanet
npm run sync:all
```

或管理員在 `/rental/admin/search` 觸發同步。`POST /api/sync` 與 `GET /api/admin/status` 需帶 `Authorization: Bearer <SEARCH_ADMIN_TOKEN>`；body 可為 `{ "source": "all" | "h28" | "squarefoot" | "centanet" }`。

網站所有頁面（搵樓、詳情、首頁）**只讀本地資料庫**，不會在每次瀏覽時請求 28Hse。

## 自動同步與本地快取

外部資料抓取後經 Prisma **upsert 存入 SQLite**（`PropertyListing`、`MarketTransaction` 等）。之後在快取有效期內，伺服器直接讀 DB，不再請求外部網站。

- **`npm run dev`**：啟動時檢查本地快取；僅在資料庫為空或已過期時才背景抓取
- **定時排程**：預設每 **小時**檢查一次（僅在過期時抓取）；排程與 dev-if-stale 使用 **增量同步**（只掃最新列表頁直至無新 ID）
- **全量同步**：`npm run sync:all`、管理員 `POST /api/sync`（列表分頁掃至上限／末頁）

| 環境變數 | 預設 | 說明 |
|----------|------|------|
| `SYNC_MIN_INTERVAL_MINUTES` | `60` | 快取有效期（分鐘）；未過期則跳過抓取 |
| `SYNC_CRON` | `0 * * * *` | 背景排程 cron 表達式 |
| `SYNC_CRON_TIMEZONE` | `Asia/Hong_Kong` | node-cron 時區（VPS 建議保持 HKT） |
| `SYNC_CRON_MISSED_TOLERANCE_MS` | `120000` | node-cron 允許的排程延遲（毫秒）；預設較 node-cron 內建 1s 大，避免 Next 伺服器在整點事件迴圈忙碌時整點 incremental 被標為 missed 而不執行 |
| `SYNC_ON_DEV_START` | `true` | 設 `false` 關閉 dev 啟動檢查 |
| `SYNC_FORCE_ON_DEV_START` | `false` | 設 `true` 強制 dev 啟動時抓取（仍為 incremental if stale path） |
| `SYNC_SCHEDULER_ENABLED` | `true` | 設 `false` 關閉定時排程 |
| `SYNC_MAX_DURATION_MS` | `0`（關閉） | 可選整次同步時長上限（毫秒）；設為正數時會 cooperative abort，且**仍會等到本次 run promise 結束才釋放鎖**，避免 SQLite 重疊寫入 |
| `TESSERACT_WORKER_PATH` | （自動） | 覆寫 `node_modules/tesseract.js/.../worker-script/node/index.js` |
| `H28_AGENT_ENRICH_TIMEOUT_MS` | `120000` | 單筆詳情代理 enrichment 逾時 |
| `TESSERACT_JS_OCR_TIMEOUT_MS` | `45000` | 單次名片 `tesseract.js` OCR 逾時 |
| `SEARCH_ADMIN_TOKEN` | （必填才開放同步 API） | 與 RentalEasy 共用，保護狀態／同步 API |
| `JWT_SECRET` | （與租務相同） | 租務登入 cookie。頁首帳戶圖示選單依角色顯示租務／管理項目 |

日誌範例：

```text
[sync] Using cached database (97 listings) — fresh — last sync 45 min ago
[sync-scheduler] Dev startup: skipped — fresh — last sync 45 min ago
```

強制重新抓取：執行 `npm run sync:all`，或由管理員在租務「搜尋管理」觸發。

## 技術棧

- Next.js 15 (App Router)
- Prisma + SQLite
- Tailwind CSS
- Cheerio（28Hse / Squarefoot 同步）

## 文件

見 [markdown_index.md](./markdown_index.md)

## 部署（houseasy.io）

此專案作為 **http://houseasy.io/** 公開站（PM2 `houseasy-search`，port 3001）。  
租務系統在 **/rental**（RentalEasy）。詳見 RentalEasy 的 `docs/DEPLOY-VPS-HOSTINGER.md`。

頂部「登入」連到 `/rental/login`。
