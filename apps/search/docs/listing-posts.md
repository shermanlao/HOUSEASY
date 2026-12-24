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

## 搜尋排序

公開列表在摺疊重複盤後，以 `compareListingsForSort`（`listing-filter-query.ts`）排序：

- **預設「最新」**：所有已刊登 `houseasy_user` 樓盤排在同步來源（28Hse、Squarefoot 等）之前；各組內再按刊登／更新時間。
- **價錢、面積、呎價等排序**：仍以該欄位為主序，避免較貴的用戶盤排在較平的同步盤之前；僅在同值（或同組 tie-break）時，`houseasy_user` 優先於同步盤。

`pending` 申請只存於 `listing_posts`，不會進入公開搜尋。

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

## 地區

放盤表單地區選項來自 `getPostingDistrictOptions`（`hk-regions` 細分地區 + 資料庫現有標籤，如元朗、沙田、灣仔），與搵樓「地區」篩選一致；刊登時會寫入 `metadata.region` 以支援大區篩選。

## 相片（現況）

1. **投稿表單**（`/post`）：使用者於文字框貼上相片 **https 連結**（每行一個，最多 12 張）；`POST /api/listing-posts` 以 `parseImageUrlLines` 驗證並存成 JSON 陣列於 `listing_posts.image_urls`。
2. **審核通過**：`publishListingPost` 把同一 JSON 字串寫入 `property_listings.image_urls`（政策見 `image-urls.ts`：**只存連結、不下載圖片**）。
3. **顯示**：列表與詳情以 `parseImageUrlLinks` 解析；`houseasy_user` 用原生 `<img>`（`ListingPhoto`），不經 Next.js Image 遠端優化，以免非 28Hse/Squarefoot 網域導致頁面錯誤。

### 日後上載相片（未實作 — 建議）

最小改動路線：

| 項目 | 建議 |
|------|------|
| 儲存 | VPS 本機目錄，例如 `/var/www/houseasy-uploads/listing-posts/<postId>/`（或與搜尋 app 同機 `public` 以外的靜態 alias），資料庫仍存 **JSON URL 陣列**（改為 `https://houseasy.io/uploads/...` 絕對路徑），與現有 `image_urls` 欄位相容。 |
| API | 新路由 `POST /api/listing-posts/images`（multipart），伺服器驗證 MIME（jpeg/png/webp）、單檔大小（例如 ≤ 5MB）、總數 ≤ 12；回傳已上載 URL 列表；表單提交時改送 URL 陣列（可混合上載與手貼連結）。 |
| 表單 UI | 將文字框改為「拖放／選擇檔案」+ 縮圖預覽 + 保留「進階：貼上連結」摺疊區；上載完成前 disable 提交。 |
| 審核 | 無需改 schema；管理員仍審文字與圖片 URL。可選：初次上載時產生 Web 友善尺寸（sharp），仍只存檔案路徑 URL。 |
| 限制 | 與現行 12 張上限一致；惡意檔需拒絕非圖片副檔名；rate limit 與 pending 電話上限並用。 |

此 PR **不**實作上載，僅記錄方案。顯示層仍用原生 `<img>`（`ListingPhoto`），不經 Next.js Image 遠端優化，以免非 28Hse/Squarefoot 網域導致頁面錯誤。

## 待審數量上限

同一聯絡電話最多 **5** 個 `pending` 申請；超過則 API 回傳 429。

## 舉報

管理員於 `/admin/listing-posts` 頂部檢視近期 `listing_reports`。

## 登入返回

未登入訪問審核頁會前往 `/rental/login?next=/admin/listing-posts`；租務 `LoginForm` 於登入成功後會導向安全的站內相對 `next`（含搜尋站 `/admin/listing-posts`）。

## 收費（預留）

現階段 `listing_tier = free`、`payment_status = not_required`。日後收費可改用 tier／expiry／payment 欄位，無需改表名。

## 環境變數

與現有搜尋站相同：`DATABASE_URL`、`JWT_SECRET`（與租務一致以便管理員審核頁讀取 session）。無需額外 SMS 或付款變數。