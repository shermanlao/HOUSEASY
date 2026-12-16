# 訪客「聯絡我們」留言

## 概述

公開物業搜尋站（`apps/search`）頁尾提供 **聯絡我們**，開啟對話框讓訪客留言。畫面上 **不顯示** Houseasy 官方電郵或 WhatsApp；由內部管理員於收件匣查閱（不自動回覆或發送電郵予訪客）。

## 資料儲存

| 項目 | 說明 |
|------|------|
| 應用 | `apps/search`（PropertySearching） |
| 引擎 | SQLite（與樓盤／放盤資料同一 DB） |
| Prisma model | `ContactMessage` |
| SQLite 表 | `contact_messages` |

### 欄位

| 欄位 | 說明 |
|------|------|
| `visitor_name` | 稱呼（選填） |
| `topic` | 主題（必填） |
| `message` | 訊息正文（必填） |
| `visitor_contact` | 訪客方便回覆的聯絡方式（選填） |
| `client_ip` | 提交時 IP（限速／稽核；管理頁不強調展示） |
| `user_agent` | 精簡後的 User-Agent |
| `read_at` / `read_by` | 管理員標記已讀 |
| `created_at` | 提交時間 |

## 路由

| 用途 | 路徑 |
|------|------|
| 公開提交 | `POST /api/contact-messages` |
| 管理收件匣 | `/admin/contact-messages`（需 `rentaleasy_session` 且 `role === ADMIN`） |

管理員入口：頁首帳戶選單 **訪客留言**（搜尋站與租務站選單皆連至搜尋站路徑）。

## 濫用防護

- 隱藏 **honeypot** 欄位 `company`：若填寫則回傳成功但不寫入資料庫。
- 同一 IP 在 15 分鐘內最多 5 次有效提交（程序內記憶體 + SQLite 計數）。
- 長度上限見 `src/lib/contact-message.ts`。

## 生產部署遷移

上線前於搜尋站目錄執行（與其他 schema 變更相同）：

```bash
cd /var/www/houseasy-search   # 或 monorepo 的 apps/search
npm run db:generate && npm run db:push
# 然後重啟 houseasy-search（PM2）
```

新增 `contact_messages` 表；無需改動租務 PostgreSQL。

## 相關檔案

- `src/components/ContactUsFooterLink.tsx`、`ContactUsDialog.tsx` — 頁尾與對話框
- `src/app/api/contact-messages/route.ts` — 公開 API
- `src/app/admin/contact-messages/page.tsx` — 管理收件匣
- `src/actions/contact-message-admin.ts` — 標記已讀