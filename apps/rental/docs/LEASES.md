# 租約（`/leases`）

新增與編輯租約表單共用 `LeaseJsonFields`、`AddLeaseForm`、`EditLeaseForm`。列印使用 `tenancy-agreement-html.tsx`（`/leases/[id]/print`）。

## 表單版面

- 卡片使用 `.lease-form-card`（約 56rem 寬），日期／租金等欄位為 `.lease-form-grid` 多欄排版。

## 業主資料自動帶入

- 選擇物業後，向 `GET /api/properties/[id]/landlord-defaults` 讀取該物業 **業主用戶** 的租約用資料（中文／英文姓名、聯絡地址、身份證/商業登記證號碼（HK ID / BR No.）、電話），帶入「業主（供租約文件使用）」；仍可於租約內覆寫。
- 業主帳戶欄位儲存於 `User`：`nameChinese`、`nameEnglish`、`landlordAddress`、`hkid`（香港身份證或商業登記證號碼）、`contact`（電話）。表單標籤與列印租約「身份證/商業登記證號碼 HK ID / BR No.」一致；共用常數見 `src/lib/identity-labels.ts`。業主於 `/account/edit` 編輯；管理員於 `/admin/users` 編輯對話框維護。

## 錶數

- 預設不加入電費／水費列；可用「+ 新增項目」或「+ 從預設新增」。列印時空讀數列不顯示。

## 簽署確認：業主收到款項

- `schedule2.paymentReceipts` 為動態陣列（金額 + 可選支票號碼），不限兩筆。舊資料 `rentReceived1`／`rentReceived2` 仍會讀取並列印。

## 簽署確認：鎖匙／匙卡相片

- `schedule2.keysPhotos` 為伺服器儲存的相對路徑陣列；上傳 `POST /api/leases/attachments`（JPEG/PNG/WebP，≤2MB，最多 6 張）。
- 檔案目錄預設 `apps/rental/data/lease-uploads`（可設 `LEASE_UPLOAD_DIR`）。列印頁將縮圖嵌入租客簽名欄區塊。

## 部署

VPS 更新後於 RentalEasy 目錄執行：

```bash
cd apps/rental
npx prisma migrate deploy
npm run build
# 重啟 PM2 houseasy-rental
```

確保程序對 `data/lease-uploads` 有寫入權限。