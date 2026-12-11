# 導覽與資訊架構（IA）

## 頂部導覽

| 連結 | 路徑（`basePath` 下） | 說明 |
|------|----------------------|------|
| 首頁 | `/` | 儀表板 |
| 物業 | `/properties` | 物業列表；房間以物業為中心 |
| 租客 | `/tenants` | 租客列表 |
| 租約 | `/leases` | 租約與列印租賃合約 |
| 租單 | `/statements` | 全站租單列表 |
| 用戶 | `/account` 或 `/admin/users` | 業主帳戶／管理員用戶 |

**沒有**頂層「房間」分頁。`/rooms` 會重新導向至 `/properties` 或 `/properties/[id]/rooms`。

管理員另保留 **版本管理**（`/admin/deploy`）、**搜尋管理**（`/admin/search`）。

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