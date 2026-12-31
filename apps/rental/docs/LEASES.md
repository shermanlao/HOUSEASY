# 租約（`/leases`）

新增與編輯租約表單共用 `LeaseJsonFields`、`AddLeaseForm`、`EditLeaseForm`。列印使用 `tenancy-agreement-html.tsx`（`/leases/[id]/print`）。

## 表單版面

- 卡片使用 `.lease-form-card`（約 56rem 寬），日期／租金等欄位為 `.lease-form-grid` 多欄排版。
- **新增租約**（`/leases/new`）：僅物業、房間、租客為必填；日期、租期、租金、按金、每月繳租日等可留空，儲存後列印可手寫填寫。提供「儲存並列印」按鈕。
- **列印**：空白欄位以底線留空（不用預設今日、房間月租或「—」）。附表一業主「名 Name」僅印物業業主帳戶**顯示姓名**（`User.name`），不用租約內中文／英文姓名。附表二銀行戶口以「銀行／戶口號碼／收款人」分行標示（各列 `lease-no-split`，下載 PDF 不切開該行）。附表二設備表格含表單預設全部項目（含抽氣扇、熱水爐、床架、床褥）；邏輯見 `tenancy-lease-print-helpers.ts`。每一頁頁腳（約 15mm 左右邊距）：**下載／列印 Print**：`#doc-content` 暫設 **180 mm** 寬後 html2canvas，再以 `getClientRects` 逐行 + `tr`／簽名欄／`lease-no-split` 做 **line-aware** 切片，每頁以 html2canvas 繪製雙語頁腳（`LEASE_PDF_FOOTER_RESERVE_MM` 預留，不壓扁）。**Ctrl+P**：`beforeprint` 以同樣切片邏輯建立 `#lease-print-sheets`（180 mm clone **不帶** `id="doc-content"`，避免 `@media print` 隱藏 sheet 內文），列印時只隱藏 `body > #doc-content`。租約列印頁「下載 Download」會將 `#doc-content` 依 A4 分頁輸出 PDF（約 15mm 邊距、全寬內容），並避免切開附表表格列與簽名欄；邏輯見 `pdf-download-script.ts` / `pdf-lease-pagination.ts`。租單與收據列印仍用 `print-chrome.ts`（`html2pdf.js`），不受影響。
- **印花稅／CR109**：可留空（不會存成 `not_started`）；選「未開始」才會顯示待處理／待提交提示。

## 業主資料自動帶入

- 選擇物業後，向 `GET /api/properties/[id]/landlord-defaults` 讀取該物業 **業主用戶** 的租約用資料（中文／英文姓名、聯絡地址、身份證/商業登記證號碼（HK ID / BR No.）、電話），帶入「業主（供租約文件使用）」；仍可於租約內覆寫。
- 業主帳戶欄位儲存於 `User`：`nameChinese`、`nameEnglish`、`landlordAddress`、`hkid`（香港身份證或商業登記證號碼）、`contact`（電話）。表單標籤與列印租約「身份證/商業登記證號碼 HK ID / BR No.」一致；共用常數見 `src/lib/identity-labels.ts`。業主於 `/account` 編輯；管理員於 `/admin/users` 編輯對話框維護。
- **業主收租之銀行戶口**：業主於 `/account` 預填 `Payment`（`bank`、`account`、`beneficiaryNameChinese`、`beneficiaryNameEnglish`），列印租約附表二該項會帶入；未填則留底線。租約內「業主」JSON 仍可逐份覆寫姓名／地址等，不影響其他租約。

## 錶數

- 預設不加入電費／水費列；可用「+ 新增項目」或「+ 從預設新增」。列印時空讀數列不顯示。

## 簽署確認：業主收到款項

- `schedule2.paymentReceipts` 為動態陣列（金額 + 可選支票號碼），不限兩筆。舊資料 `rentReceived1`／`rentReceived2` 仍會讀取並列印。

## 簽署確認：鎖匙／匙卡相片

- `schedule2.keysPhotos` 為伺服器儲存的相對路徑陣列；上傳 `POST /api/leases/attachments`（JPEG/PNG/WebP，≤2MB，最多 6 張）。
- 檔案目錄預設 `apps/rental/data/lease-uploads`（可設 `LEASE_UPLOAD_DIR`）。列印頁將縮圖嵌入租客簽名欄區塊。

## 租約文件

- 編輯租約頁底部「租約文件」：`POST /api/leases/[id]/documents`（JPEG/PNG/WebP/PDF，≤10MB）。元數據存於 `LeaseDocument`。
- 列表 `GET`、刪除 `DELETE /api/leases/[id]/documents/[documentId]`。查看／下載經 `GET /api/leases/attachments/...`（與鎖匙相片相同權限檢查）。
- 租約列表每行有「文件」連結（`#lease-documents`）。文件不會列印於租約。

## 部署

VPS 更新後於 RentalEasy 目錄執行：

```bash
cd apps/rental
npx prisma migrate deploy
npm run build
# 重啟 PM2 houseasy-rental
```

確保程序對 `data/lease-uploads` 有寫入權限。