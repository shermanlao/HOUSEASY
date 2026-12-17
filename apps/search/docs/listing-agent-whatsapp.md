# 樓盤詳情 — 代理 WhatsApp

## 行為

- 當 `metadata.agentContact` 存有可靠的香港流動電話（`whatsappPhone` 或 `phone`）時，詳情頁 **WhatsApp** 按鈕會開啟 `https://wa.me/852XXXXXXXX?text=…`，並保留 28Hse 的查詢文字（`whatsappText`）。
- **不會**再使用只有 `text=`、沒有號碼的 `api.whatsapp.com/send` 連結（該連結會令訪客在 WhatsApp 內選擇收件人）。

## 號碼來源

| 來源 | 欄位 |
|------|------|
| 28Hse 詳情頁 `tel:`／已解析電話 | `agentContact.phone` → 正規化為 `whatsappPhone` |
| 28Hse 詳情 HTML 內的利嘉閣公開代理頁連結 | 同步時抓取 `property.ricacorp.com/hk/agent/…` 頁面內 `AGENT.whatsapp`（不經 28Hse Turnstile 聯絡 API） |
| Houseasy 用戶刊登 | `contactPhone` → `whatsappPhone` |
| 28Hse 名片圖 URL | 存入 `nameCardImageUrl` 供追蹤；**不**對圖片做 OCR，亦不使用主管／分行固網／內地號碼 |

不確定或多個號碼時：**不**臆測；只採用符合香港流動電話規則（8 位、5/6/9 開首）的單一號碼。

## 沒有可靠號碼時

- 隱藏會打開「傳送至」的 WhatsApp 按鈕。
- 若有原站 `detailUrl`，顯示 **於原站聯絡 ↗**；否則顯示簡短說明，引導訪客使用頁底資料來源連結。

## 程式位置

- `src/lib/whatsapp-contact.ts` — 正規化與 `wa.me` 組裝
- `src/lib/h28-agent-whatsapp.ts` — 28Hse／Ricacorp 公開資料擷取
- `src/components/ListingContactPanel.tsx` — 詳情 UI

既有 DB 紀錄需經 28Hse 詳情重新同步（或 `npx tsx scripts/refresh-h28-listing.ts <externalId>`）方會寫入 `whatsappPhone`。