# 文件索引

## 專案指南

- [README.md](./README.md) — 專案概覽與快速開始
- [docs/sync-modules.md](./docs/sync-modules.md) — 資料同步模組說明
- [docs/data-sources.md](./docs/data-sources.md) — 開放資料來源與標註規範
- [docs/listing-filters.md](./docs/listing-filters.md) — 28Hse 風格篩選與包含/排除
- [docs/prisma-database.md](./docs/prisma-database.md) — Prisma / SQLite 資料表與 Studio
- [docs/terms-page.md](./docs/terms-page.md) — 公開使用條款及免責聲明頁（`/terms`）
- [docs/listing-posts.md](./docs/listing-posts.md) — 用戶免費放盤、審核與舉報（`/post`、`/admin/listing-posts`）
- [docs/contact-messages.md](./docs/contact-messages.md) — 訪客「聯絡我們」留言（`/api/contact-messages`、`/admin/contact-messages`）
- [docs/listing-agent-whatsapp.md](./docs/listing-agent-whatsapp.md) — 詳情頁代理 WhatsApp（`wa.me`、枱面名片相中央裁切 OCR、Ricacorp 牌照頁、28Hse 公司名錄、`npm run backfill:agent-whatsapp`）
- Monorepo 總覽：[../../README.md](../../README.md)
- 生產部署：與 RentalEasy 共用 Hostinger VPS；本站為 `/`，租務為 `/rental`（見 [../../docs/DEPLOY-VPS-HOSTINGER.md](../../docs/DEPLOY-VPS-HOSTINGER.md)）
- 管理員搜尋控制台在租務 `/rental/admin/search`（見 [../rental/docs/SEARCH-ADMIN.md](../rental/docs/SEARCH-ADMIN.md)）；同步 API 需 `SEARCH_ADMIN_TOKEN`
- 公開訪客記錄由 middleware 轉發至租務 `POST /rental/api/visitor-ingest`（見 [../rental/docs/VISITOR-MONITOR.md](../rental/docs/VISITOR-MONITOR.md)）

## 模組對應

| 模組 | 路徑 | 說明 |
|------|------|------|
| 管理員同步 API | `src/app/api/admin/status/route.ts`, `src/app/api/sync/route.ts` | 需 `SEARCH_ADMIN_TOKEN` |
| 頁首帳戶選單 | `src/components/SiteAuthLink.tsx`, `src/components/AccountMenu.tsx` | 個人圖示開啟選單：訪客登入；一般用戶租務／帳戶／放盤；管理員另含放盤審核、訪客留言、搜尋管理、訪客監察等 |
| 聯絡我們 | `src/components/ContactUsFooterLink.tsx`, `ContactUsDialog.tsx`, `POST /api/contact-messages` | 頁尾開啟留言對話框；不顯示官方 email／WhatsApp |
| 訪客留言收件匣 | `src/app/admin/contact-messages/page.tsx` | 管理員查閱與標記已讀 |
| 28Hse 同步 | `src/sync/h28.ts` | 樓盤列表同步 |
| Squarefoot 同步 | `src/sync/squarefoot.ts` | 樓盤同步與去重 |
| 中原 Open Data | `src/sync/centanet-opendata.ts` | 成交與庫存統計 |
| 樓盤查詢 | `src/lib/queries.ts`, `src/lib/listing-collapse.ts`, `src/lib/listing-collapse-cache.ts` | `property_ref_no` 輕量摺疊（按 key 分桶印證，避免全表掃描）、程序內 90s 公開 catalogue 快取；`scripts/bench-collapse-cpu.ts` 計時 |
| 已睇樓盤篩選 | `src/lib/listing-viewed-storage.ts`, `src/lib/listing-viewed-filter.ts`, `src/components/ListingsResults.tsx`, `src/components/ListingViewedMarker.tsx` | `localStorage` + `hideViewed=1` URL；詳情頁標記已睇 |
| 樓盤篩選 | `src/lib/listing-filters.ts` | URL 解析、Prisma where、排序 |
| 用戶刊登排序優先 | `src/lib/listing-user-source-rank.ts`, `compareListingsForSort` in `listing-filter-query.ts` | `houseasy_user` 在「最新」排序置前；其他排序僅於 tie-break 優先 |
| 呎價／面積可信度 | `src/lib/listing-psf.ts` | 售價÷面積、矛盾面積、排序與呎價篩選 |
| 港鐵步行 | `src/lib/listing-mtr-walk.ts` | 從 28Hse 配套 POI 取最短港鐵步行分鐘 |
| 樓齡提示 | `src/lib/listing-estate-age.ts` | 標題「N年屋苑」與儲存樓齡修正 |
| 價錢顯示 | `src/lib/listing-price-display.ts` | 價格未提供、零價處理 |
| 摺疊後篩選 | `src/lib/listing-post-collapse-filters.ts` | 呎價、港鐵步行、樓齡（含未明）、地區（讀取時推斷） |
| 讀取時地區 | `src/lib/listing-effective-location.ts`, `src/lib/listing-estate-index-cache.ts` | 未知地區推斷；屋苑 histogram 90s 快取 |
| 地區推斷／回填 | `src/lib/district-inference.ts`, `src/lib/estate-district-index.ts`, `src/lib/listing-backfill.ts`, `scripts/backfill-listing-fields.ts` | 屋苑 histogram（避開多區／通用名）、校網、標題 vs 地址；dry-run 報 `subDistrictFillsAmongUnknown`／`regionOnlyFillsAmongUnknown` |
| 推斷回歸測試 | `src/lib/listing-inference-regression.test.ts` | 預覽已知个案 fixture；`npm test` 一併執行（地區、呎價排序、面積矛盾、樓齡未明計數） |
| 重複盤分組 | `src/lib/listing-duplicate-key.ts`, `src/lib/listing-duplicate-corroboration.ts`, `src/lib/address-script-normalize.ts`, `src/lib/queries.ts` | 屋苑內摺疊；跨屋苑印證叢集；OpenCC 簡→繁地址；`duplicateGroupSize`＝叢集大小 |
| 關鍵字搜尋 | `src/lib/keyword-search.ts` | 多詞 AND、LIKE 轉義、英文地名 |
| 價錢修復 | `src/lib/listing-price.ts`, `src/lib/normalize.ts` | 售萬／租K 解析、`isWeakPriceForPsf`（呎價用） |
| 公開範圍 | `src/lib/listing-public-scope.ts` | 排除 seed 示範盤（不刪 DB） |
| 篩選 URL 共用 | `src/lib/listing-filters-shared.ts` | 參數序列化、`buildListingFilterHref` |
| 樓盤卡 | `src/components/PropertyCard.tsx` | 列表卡；標籤／地區／屋苑可點擊篩選 |
| 同步快取策略 | `src/lib/sync-policy.ts` | 本地 DB 快取有效期與是否需抓取 |
| 同步模式 | `src/lib/sync-mode.ts` | 全量 vs 增量（排程／dev-if-stale） |
| 同步排程 | `src/lib/sync-scheduler.ts` | node-cron 每小時 incremental |
| 排程容忍 | `src/lib/sync-cron-options.ts`, `src/lib/sync-cron-beat.ts` | `missedExecutionTolerance`；`planCronBeat` 單元測試對齊 node-cron 4.6 |
| 排程回歸測試 | `src/lib/sync-cron-schedule.test.ts` | 準時／數秒延遲／連續 missed（預設 1s vs 120s） |
| 同步執行鎖 | `src/lib/sync-runner.ts`, `src/lib/sync-run-context.ts` | in-process `isSyncing`；可選 `SYNC_MAX_DURATION_MS` cooperative abort |
| 建置 bundle 檢查 | `src/lib/built-tesseract-bundle.test.ts` | OCR 源變更時 rebuild；驗證 worker 路徑與 `Module._load` CJS 載入 |
| 建置伺服器 OCR 煙霧 | `src/lib/built-server-ocr-smoke.test.ts` | `next start` + `/api/internal/ocr-smoke`（`OCR_SMOKE_ROUTE=1`） |
| Tesseract CJS 載入 | `src/lib/tesseract-cjs-loader.ts` | `next start` bundle 下從 `node_modules` 載入 worker／createWorker |
| 同步進度輸出 | `src/lib/sync-progress.ts` | 終端機即時進度 log（列表頁、upsert 百分比） |
| OCR 路徑（Node） | `src/lib/tesseract-node-paths.ts` | `next start` 下 explicit `workerPath` |
| 非同步逾時 | `src/lib/async-timeout.ts` | OCR／同步 step 的 `promiseWithTimeout` |
| 同步鎖回歸測試 | `src/lib/sync-runner-lock.test.ts` | 排程路徑完成、逾時釋放鎖、重試 |
| 28Hse 篩選詞彙 | `src/lib/h28-filter-vocabulary.ts` | 篩選組與 canonical 標籤 |
| 28Hse 標籤擷取 | `src/lib/h28-tag-extraction.ts` | 同步時標籤正規化 |
| 相片連結 | `src/lib/image-urls.ts` | 同步只存 URL，不下載圖片 |
| 香港地區對應 | `src/lib/hk-regions.ts` | 大區 ↔ 地區映射；篩選 UI 以 `filterDistrictOptionsByRegion` 收窄地區下拉 |
| 篩選 UI | `src/components/ListingFilters.tsx`, `ListingFilterFields.tsx`, `FilterSidebarSection.tsx`, `ListingSortSelect.tsx` | 搵樓篩選：桌面左欄／手機工作表；三態包含/排除 |
| 範圍輸入 | `src/components/FilterRangeInput.tsx` | 售價以萬元輸入；URL 仍為港元 |
| 已選條件標籤 | `src/components/ActiveFilterPills.tsx` | 篩選區上方顯示可移除條件標籤 |
| 樓盤標題顯示 | `src/lib/listing-display.ts` | 標題修正、欄位解析、區塊顯示判斷 |
| 樓盤 metadata | `src/lib/listing-metadata.ts` | 代理、校網、屋苑、POI 結構 |
| 詳情頁 | `src/app/listings/[id]/page.tsx` | 極簡分組詳情版面 |
| 列表頁 | `src/app/listings/page.tsx` | 搵樓與篩選 |
| 列表分頁 | `src/components/ListingsPagination.tsx` | `?page=` 分頁列（上一頁／下一頁／頁碼） |
| 分頁頁碼計算 | `src/lib/listings-pagination.ts` | 省略號頁碼與超出範圍修正 |
| 樓盤圖片廊 | `src/components/ListingImageGallery.tsx` | 詳情頁相片瀏覽 |
| 詳情摘要 | `src/components/ListingSummary.tsx` | 標題、價格、標籤、圖片 |
| 詳情規格 | `src/components/ListingSpecsPanel.tsx` | 面積、房數、按揭估算 |
| 代理聯絡 | `src/components/ListingContactPanel.tsx`, `src/lib/whatsapp-contact.ts`, `src/lib/agent-company-name.ts` | 致電 / WhatsApp（`wa.me`）；公司名稱清理；見 [docs/listing-agent-whatsapp.md](./docs/listing-agent-whatsapp.md) |
| 過期放盤 WhatsApp | `src/lib/h28-agent-sibling-whatsapp.ts`, `src/lib/h28-listing-detail-validity.ts` | redirect 詳情保留 DB 代理；向同牌同姓有效放盤借名片 |
| 位置配套 | `src/components/LocationContextPanel.tsx` | Google 地圖及附近設施（可摺疊） |
| 附近 POI 分類 | `src/lib/nearby-poi.ts` | 28Hse 配套區塊解析；依名稱校正六大類；未能分類的錯存 `醫療` →「其他配套」 |
| Google 地圖 | `src/lib/google-maps.ts` | 地址/座標轉 Google Maps 連結 |
| 市場參考 | `src/components/MarketContextPanel.tsx` | 屋苑資料、成交、同屋苑放盤 |
| 詳情操作 | `src/components/ListingActions.tsx` | 收藏、分享、原站 |
| 樓市統計 | `src/app/market-data/page.tsx` | 成交與庫存展示 |
| 免費放盤表單 | `src/app/post/page.tsx`, `src/components/ListingPostForm.tsx` | 公開投稿；`POST /api/listing-posts` |
| 放盤審核 | `src/app/admin/listing-posts/page.tsx`, `src/actions/listing-post-admin.ts` | 管理員通過／拒絕／下架 |
| 刊登發佈 | `src/lib/listing-post-publish.ts` | 審核通過後寫入 `houseasy_user` 樓盤 |
| 重複檢查 | `src/lib/listing-post-duplicate.ts` | 提交時提示可能重複 |
| 舉報樓盤 | `src/components/ReportListingButton.tsx`, `POST /api/listing-reports` | 詳情頁舉報 |
| 樓盤相片 | `src/components/ListingPhoto.tsx` | 用戶刊登用原生 img；同步來源用 next/image |
| 放盤地區選項 | `src/lib/hk-regions.ts` `getPostingDistrictOptions` | 與篩選地區一致 |
