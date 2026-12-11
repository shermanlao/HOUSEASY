# 用戶免費放盤（刊登系統）

## 路徑

| 用途 | URL |
|------|-----|
| 公開投稿表單 | `/post` |
| 提交成功 | `/post/success?id=<postId>` |
| 管理員審核 | `/admin/listing-posts`（須 RentalEasy **ADMIN** 登入，cookie `rentaleasy_session` + 與租務相同的 `JWT_SECRET`） |
| 投稿 API | `POST /api/listing-posts` |
| 舉報 API | `POST /api/listing-reports` |

## 流程

1. 用戶在 `/post` 填寫放售或放租資料，並勾選同意 `/terms`。
2. 申請寫入 `listing_posts`，狀態為 `pending`。未配置短訊驗證，**不會即時公開**。
3. 管理員在 `/admin/listing-posts` 通過或拒絕。
4. 通過後建立或更新 `property_listings` 一筆記錄，`source_id = houseasy_user`，`external_id = listing_posts.id`，出現在搵樓搜尋與詳情頁。
5. 28Hse / Squarefoot 同步只 upsert 各自來源，**不會刪除或覆寫** `houseasy_user` 樓盤。

## 資料表（Prisma）

- `ListingPost` → `listing_posts`：審核隊列、聯絡人、預留收費欄位（`listing_tier`、`expires_at`、`free_quota_applied`、`payment_status`）。
- `ListingReport` → `listing_reports`：公開樓盤舉報。

部署後在搜尋 app 目錄執行：

```bash
cd apps/search
npm run db:generate
npm run db:push
npm run db:seed   # 確保 data_sources 含 houseasy_user
```

## 重複檢查

提交時比對：相同電話／相同屋苑+地區+價格的待審或已刊申請，以及已刊登的 `houseasy_user` 樓盤。結果寫入 `duplicate_hint` 供管理員參考，不阻擋提交。

## 收費（預留）

現階段 `listing_tier = free`、`payment_status = not_required`。日後收費可改用 tier／expiry／payment 欄位，無需改表名。

## 環境變數

與現有搜尋站相同：`DATABASE_URL`、`JWT_SECRET`（與租務一致以便管理員審核頁讀取 session）。無需額外 SMS 或付款變數。