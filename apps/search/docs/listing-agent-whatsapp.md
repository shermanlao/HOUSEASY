# 樓盤詳情 — 代理 WhatsApp

## 行為

- 當 `metadata.agentContact` 存有可靠的香港流動電話（`whatsappPhone` 或 `phone`）時，詳情頁 **WhatsApp** 按鈕會開啟 `https://wa.me/852XXXXXXXX?text=…`，並保留 28Hse 的查詢文字（`whatsappText`）。
- **不會**再使用只有 `text=`、沒有號碼的 `api.whatsapp.com/send` 連結（該連結會令訪客在 WhatsApp 內選擇收件人）。

## 號碼來源（優先次序）

| 來源 | 說明 |
|------|------|
| 已儲存的 `whatsappPhone` ／ `tel:` 解析的 `phone` | 僅接受香港流動（8 位、5/6/9 開首） |
| 28Hse 詳情 HTML 內的 `property.ricacorp.com/hk/agent/rc.*` 連結 | 抓取公開代理頁 `AGENT.whatsapp` |
| **28Hse 名片圖** | `class="nameCardBtn"` 的 **`attr`**（常見）或 `<img src>`；下載公開 CDN 圖片 → 讀取 QR → 若為 Ricacorp 代理頁則同上取得 `whatsapp` |
| Houseasy 用戶刊登 | `contactPhone` → `whatsappPhone` |

不經 28Hse Turnstile 聯絡 API。名片上雖然印有 WhatsApp 字樣及多個電話，實作以 **QR 指向的公開代理頁** 為準（該頁提供單一 agent `whatsapp`），**不**做名片 OCR，亦不把主管、分行固網、傳真或內地號碼當成 WhatsApp。

若 QR 無法解讀、非 Ricacorp 代理頁、或代理頁無可靠流動號碼：**不**臆測號碼。

## 沒有可靠號碼時

- 隱藏會打開「傳送至」的 WhatsApp 按鈕。
- 若有原站 `detailUrl`，顯示 **於原站聯絡 ↗**；否則顯示簡短說明。

## 既有樓盤資料

`whatsappPhone` 在 **28Hse 詳情同步**時寫入 SQLite `metadata`。已上架紀錄不會自動補號，需：

- 單筆：`npx tsx scripts/refresh-h28-listing.ts 4144305`（`externalId`）
- 批量：`npm run sync:h28` 或排程增量同步（詳情過期時重抓）

部署新程式後仍需其中一次刷新，詳情頁按鈕才會用到新欄位。

## 程式與測試

- `src/lib/whatsapp-contact.ts` — 正規化與 `wa.me` 組裝
- `src/lib/h28-agent-whatsapp.ts` — 名片 `attr`、QR、`jimp` + `jsqr`
- `src/lib/h28-namecard-btn.fixture.html` — 蔡卓怡／property-4144305 類型 markup 測試
- `src/components/ListingContactPanel.tsx` — 詳情 UI