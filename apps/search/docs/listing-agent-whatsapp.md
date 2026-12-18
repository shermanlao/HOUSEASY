# 樓盤詳情 — 代理 WhatsApp

## 行為

- 當 `metadata.agentContact` 存有可靠的香港流動電話（`whatsappPhone`）時，詳情頁 **WhatsApp** 開啟 `https://wa.me/852XXXXXXXX?text=…`（保留 `whatsappText`）。
- 不使用無號碼的 `api.whatsapp.com/send?text=…`（會變成 WhatsApp「傳送至」）。

## 號碼來源（優先次序）

1. 已儲存欄位／`tel:` 解析的香港流動（5/6/9 開首 8 位）
2. 28Hse HTML 內 `property.ricacorp.com/hk/agent/rc.*`（逐個嘗試，**不用**頁面第一個連結代替顯示聯絡人）**且**公開代理頁與放盤聯絡人一致（**牌照**如 `S-719748`／小寫 `s-535375` 會正規化，或中／英文姓名）
3. 名片圖（**僅限**與 Houseasy 顯示聯絡人相符的 `nameCardBtn`；多代理放盤依牌照／姓名配對 `h28-agent-blocks.ts`，配不到則不沿用其他同事卡片）：
   - 下載公開 CDN 圖（`Referer: https://www.28hse.com/`；`Accept` 含 **jpeg/png** 但不含 **webp**，避免 CDN 回 WebP 令 tesseract.js 讀不到號碼）
   - 若為「枱面拍攝」整張相片，額外 **中央裁切**（含 2× 放大、`eng+chi_tra`）+ 底部裁切；生產環境僅 **tesseract.js**（無系統 `tesseract`）亦須可讀；**服務熱線**不入選，**手提／提電話**（含 OCR 空格／錯字）優先
   - 若有 Ricacorp **代理** QR → 同上，**僅在身份相符時**採用該頁 `AGENT.whatsapp`（避免「我的商店」QR 指向其他同事，例如 Ivy 卡片 QR → 趙君陽）
   - 否則 **OCR**（`tesseract.js` 全圖 + 底部約 18% 裁切；系統 OCR 僅用 `/usr/bin/tesseract` 或 `TESSERACT_PATH`，**不用** `PATH` 上的 `tesseract`）讀取 WhatsApp／手提／Mobile Phone；Tel/Fax 行不用全圖單次結果，靠裁切／系統 OCR 共識；**排除**主管、傳真、直線（當同時有 Mobile Phone）、「Walk」誤判 WhatsApp；永不採用主管票；無共識則不寫入
4. 仍無號碼且無已配對名片：公開 **`property.ricacorp.com/hk/agent/{s-牌照}`**（例 `s-543155`）讀取 `AGENT.mobile`／`whatsapp`，須與顯示聯絡人牌照一致（**不用**取代名片已讀到的號碼，例 Jackie S-504895）
5. 仍無號碼時：放盤詳情連結的 **28Hse 公司代理名錄** `www.28hse.com/agent/{id}`，按牌照或姓名配對列上的 `Tel:`（僅香港流動 5/6/9）

不經 28Hse Turnstile 聯絡 API。Backfill／詳情 refresh **不會**以不同號碼覆寫已儲存可靠的 `whatsappPhone`。

## 既有 28Hse 紀錄如何寫入 `whatsappPhone`

| 方式 | 說明 |
|------|------|
| `npx tsx scripts/refresh-h28-listing.ts <externalId>` | 單筆重抓詳情並 enrich |
| `npm run backfill:agent-whatsapp` | 最多 500 筆尚無 `whatsappPhone` 的 28Hse 樓盤 |
| `npm run backfill:agent-whatsapp -- 4144305 4144242` | 指定 `externalId` |
| （過期詳情 redirect） | 保留 DB 內代理姓名／牌照；**不**寫入 redirect 頁的 `phone`（避免錯誤「致電」）；**不**採 Ricacorp 牌照頁號碼；優先同代理有效放盤名片 `whatsappPhone` |
| `npm run backfill:agent-whatsapp -- --all` | 全部 28Hse（慎用，請求多） |
| `npm run sync:h28` | 僅在 `shouldRefreshDetail` 為真時重抓詳情（預設約 7 日，`H28_DETAIL_REFRESH_HOURS`）；**增量列表**在整頁 externalId 皆已存在時會停，不會逐頁重 enrich 舊盤 |

部署新程式後須執行上述其中一項，SQLite 才會有 `whatsappPhone`。

## 聯絡面板公司名稱

28Hse 詳情頁的公司 `h4` 有時含 `<style>` 節點，舊版同步會把 CSS 與牌照標籤（「營業名稱（營業詳情說明書上所載）」或省略「上」的變體）一併寫入 `metadata.agentCompany.name`；部份盤的牌照行不帶「有限公司」，會與連結上的分行括號重複。**詳情頁顯示**會用 `sanitizeAgentCompanyName` 清理；**新同步**改由 `extractH28CompanyName` 讀取牌照／連結並去重。既有 SQLite 可不必即時 backfill，下次 `sync:h28` 重抓詳情時會寫入乾淨名稱。

- `src/lib/agent-company-name.ts` — 擷取與清理
- `src/components/ListingContactPanel.tsx` — 顯示層清理

## 程式與測試

- `src/lib/whatsapp-contact.ts` — `wa.me`
- `src/lib/h28-agent-blocks.ts` — 多代理區塊、`h4`／牌照／`nameCardBtn` 配對
- `src/lib/h28-company-agent-directory.ts` — 28Hse 公司 `/agent/{id}` 名錄
- `src/lib/h28-agent-whatsapp.ts` — 名片、QR、流程
- `src/lib/ricacorp-agent.ts` — 代理頁身份比對
- `src/lib/name-card-ocr.ts` — 名片 OCR 與選號規則
- `scripts/backfill-h28-agent-whatsapp.ts` — 批量補寫

Fixtures：Cherrie（4144305）、Ivy（4144242）、多聯絡人 4144222（黃華標）、4144247（胡勇）名片圖與 HTML。

## 參考樓盤（手動驗證）

| 卡片 | 預期結果 |
|------|----------|
| 蔡卓怡 Cherrie `202608171002133236911` | QR `rc.061315` 身份一致 → **85262821601** |
| 朱少鋒 Ivy `202610191623196419472` | QR `rc.063568` 為趙君陽 **S-587038** → 捨棄；OCR → **85268492883** |
| 萬穎心 Jackie（無 QR） | OCR 單一 mobile → **85293447680**（若 OCR 讀到） |
| 翁嘉慧 HKP | 9136 3448，排除主管 9222 2585 |
| 嚴義晨 Midland / 中原雙線 | 若 OCR 無單一 WhatsApp 或「直線+香港」兩號 → 不寫入 |
| 黃華標 Billy（4144222，末位顯示聯絡人） | 自己的名片 OCR → **85290839592**（非首位 翁嘉慧 91363448） |
| 胡勇 Vincent（4144247，末位顯示聯絡人） | 自己的名片 OCR → **85298373482**（非 68884855／錯讀 3432） |
| 刁佩儀 Chloe（4144559，無名片） | Ricacorp `s-543155` 或名錄 **85252869896** |
| 吳家希 Benny（4144540 等，枱面名片相） | OCR 中央裁切 → **85260872576**（非分行熱線 68216615） |
| 陳曉生 Paul（4142969） | 名片 Mobile 或名錄（牌照 `S-129646` 可含空格）→ **85294240580** |