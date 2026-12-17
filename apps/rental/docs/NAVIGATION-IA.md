# 導覽與資訊架構（IA）

## 頂部導覽

### 第一列（與搜尋站相同）

全寬白底標頭：**香港物業整合搜尋**、搵樓、樓市統計、**免費放盤**、右側帳戶圖示。連結指向搜尋站根路徑（見 [SITE-SHELL.md](SITE-SHELL.md)）。

### 第二列（租務）

| 連結 | 路徑 | 說明 |
|------|------|------|
| 首頁 | `/rental/` | 租務儀表板入口（Next `Link` + `basePath`，同 PR #27 前 `AppNav`） |
| 物業 | `/rental/properties` | 物業列表；房間以物業為中心 |
| 租客 | `/rental/tenants` | 租客列表 |
| 租約 | `/rental/leases` | 租約與列印租賃合約 |
| 租單 | `/rental/statements` | 全站租單列表（`/tenancy` 舊路徑同 UI） |
| 用戶 | `/rental/account` 或 `/rental/admin/users` | 業主帳戶／管理員用戶 |

帳戶圖示在第一列標頭；下拉選單含租務管理、帳戶設定、免費放盤、登出；**管理員**另含放盤審核、搜尋管理、訪客監察、用戶管理、版本管理。

**沒有**頂層「房間」分頁。`/rooms` 會重新導向至 `/properties` 或 `/properties/[id]/rooms`。

管理員工具（搜尋管理、訪客監察、版本管理、放盤審核）不在第二列文字連結，僅在帳戶選單內。

## 出租範圍

- `src/lib/rental-scope.ts` — `rentalScopeLabel`、`isWholePropertyRoom`
- HOUSEASY 以 `Tenant.isWholeUnit` 及房間名稱「全單位」辨識成個物業出租

## 租約 → 租單

1. 先建立租約（`/leases/new`）
2. 建立租單時 API 與表單強制 `leaseId`（與 `roomId` 一致）

## 舊路徑（`/tenancy`）

導覽與書籤以 `/statements` 為準。`src/app/tenancy/**` **重新匯出** 對應的 `/statements` 頁面（同一 UI，不做 `redirect()`），以免瀏覽器曾快取舊版 `next.config.js` 的 **308**（`/statements` → `/tenancy`）時再被導回 `/statements` 而循環。**勿**在 `next.config.js` 將 `/statements` 導回 `/tenancy`。

| 舊路徑 | 行為 |
|--------|------|
| `/tenancy` | 同 `/statements` 列表 |
| `/tenancy/[id]`、`/edit`、`/receipts`、`/print` | 同 `/statements/[id]/…` |
| `/tenancy/new` | 有 `propertyId` 時導向物業內新增租單；否則導向 `/tenancy` 列表 |

## 相關

- [PRINT.md](PRINT.md) — 租單、收據、租賃合約列印