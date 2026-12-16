# Prisma 資料庫

## 概述

本專案使用 **Prisma + SQLite** 儲存同步後的樓盤與市場資料。Schema 定義於 `prisma/schema.prisma`，實際檔案為 `prisma/dev.db`。

## 資料表

| Prisma model | SQLite 表 | 內容 |
|--------------|-----------|------|
| `DataSource` | `data_sources` | 28Hse、Squarefoot、中原等來源與最後同步時間 |
| `PropertyListing` | `property_listings` | 樓盤（售/租、價格、地區、標籤、相片 URL 等）；`property_ref_no` 為物業編號扁平欄（列表摺疊用，與 `metadata.propertyRefNo` 同步） |
| `MarketTransaction` | `market_transactions` | 屋苑成交參考 |
| `EstateStock` | `estate_stocks` | 屋苑庫存統計 |
| `SyncLog` | `sync_logs` | 每次同步結果與筆數 |
| `ListingPost` | `listing_posts` | 用戶免費放盤申請（審核前） |
| `ListingReport` | `listing_reports` | 樓盤舉報 |
| `ContactMessage` | `contact_messages` | 訪客「聯絡我們」留言 |

## 部署順序（`property_ref_no`）

列表摺疊查詢會讀取 `property_ref_no`。在 VPS 上請 **先** `npm run db:generate && npm run db:push`，**再**重啟 Next 進程；順序反轉會令首頁與搵樓列表 500。

## 常用指令

```bash
# 產生 Prisma Client（改 schema 後要跑）
npm run db:generate

# 將 schema 套用到 SQLite
npm run db:push

# 寫入初始 data_sources 種子資料
npm run db:seed

# 終端機查看各表筆數與最後同步時間
npm run db:status

# 開啟 Prisma Studio 圖形介面瀏覽/編輯資料
npm run db:studio
```

Prisma Studio 預設網址：**http://localhost:5555**

## 同步進行中

`npm run sync:all` 執行時可同時：

1. 另開終端執行 `npm run db:status` — 看 `property_listings` 筆數是否增加
2. 執行 `npm run db:studio` — 在瀏覽器即時刷新 `PropertyListing` 表

SQLite 支援並發讀取；同步寫入時 Studio 偶爾需手動重新整理。

## 環境變數

```env
DATABASE_URL="file:./dev.db"
```

路徑相對於 `prisma/` 目錄。

## 應用程式讀取

- `src/lib/db.ts` — Prisma Client 單例
- `src/lib/queries.ts` — 樓盤列表與詳情查詢
- 頁面與 API **只讀本地 DB**，不直接請求 28Hse
