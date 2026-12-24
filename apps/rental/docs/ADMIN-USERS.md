# Admin user management

Owner page: `/rental/account` (owner only). The nav **用戶管理** links here for owners. The page shows the account form directly (email, display name, lease landlord fields, bank account for rent, optional new password). Role stays 業主 (read-only on the form). Owners cannot create or delete users. Save goes through `PATCH /api/account` and refreshes the session cookie. `/rental/account/edit` redirects to `/account`.

Admin page: `/rental/admin/users` (admin only).

- **新增用戶** — primary button opens the same dialog as edit; create via `POST /api/admin/users` (JSON body, same fields as patch except password is required)
- **用戶列表** — click a row to open an edit dialog; save via `PATCH /api/admin/users`
- **刪除** — button on each row; `DELETE /api/admin/users`. The signed-in account and the last remaining admin cannot be deleted. Property-owner links for that user are removed with the account.

Editable fields: email, name, role (`ADMIN` | `OWNER`), 租約文件用業主資料（中文/英文姓名、聯絡地址、身份證/商業登記證號碼（HK ID / BR No.）、電話）、password (required on create; optional on edit), and **簽署**. The `hkid` column stores either an HKID or a BR number (free text; no format validation).

## 簽署

The list **簽署** column shows `已設定` or `—` (the PNG bytes are not loaded in the list).

In the edit dialog:

- **上傳圖片** — PNG / JPEG / WebP, converted to PNG
- **上傳 PDF** — browser renders page 1 only (`pdfjs-dist` from CDN); the PDF file is not stored
- **畫板** — draw on screen; **重畫** clears the pad
- **清除簽署** — removes the stored signature

Save sends optional `signaturePng` (base64 PNG) or `clearSignature: true`. Preview uses `GET /api/admin/users?id=` (`image/png`). Max size about 1.5MB. Stored as `User.signaturePng`. Owner signatures print on that owner's property 租單 PDFs.