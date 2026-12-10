# Tenants (租客)

## Create (`/rental/tenants/new`, room detail inline form)

Required:

- **物業 / 房間** — `roomId` (from property + room selection on the new-tenant page)
- **電話** — `phone`
- **姓名** — at least one of `nameChinese` or `nameEnglish` (empty string is stored for the omitted field)

Optional on create (persisted via `POST /api/tenants`):

- `passportOrHkid` — passport, HKID, or business registration (BR) number; free text in column `passportOrHkid`. UI label: `護照/身份證/商業登記證號碼` (`TENANT_ID_NUMBER_LABEL` in `src/lib/identity-labels.ts`).
- `startDate`
- `monthlyRent` (number or cleared to `null`)
- `isWholeUnit` (`1` / `true` when checked)

Validation errors are field-specific (e.g. `請填寫電話`, `請填寫中文或英文姓名其中一項`) rather than a generic「請填寫必填欄位」for name rules.

Shared helpers: `src/lib/tenant-form.ts` (`normalizeTenantNames`, `validateTenantFormFields`, `parseTenantExtendedFields`).

## Edit

- `/rental/tenants/[id]/edit` — `PATCH /api/tenants` (same name rules as create)
- Extended fields on `PATCH /api/tenants/[id]` — `isWholeUnit`, `startDate`, `monthlyRent`

## Display

Lists and documents render `nameChinese` and `nameEnglish` together; either may be blank.