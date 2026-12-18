import { sanitizeAgentCompanyName } from "@/lib/agent-company-name";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { buildListingWhatsAppLink } from "@/lib/whatsapp-contact";

interface ListingContactPanelProps {
  metadata: ListingMetadata;
  /** Original listing URL (e.g. 28Hse) for fallback when WhatsApp number is unknown. */
  sourceDetailUrl?: string | null;
}

export function ListingContactPanel({
  metadata,
  sourceDetailUrl,
}: ListingContactPanelProps) {
  const contact = metadata.agentContact;
  const company = metadata.agentCompany;

  if (!contact?.phone && !contact?.whatsappText && !contact?.whatsappPhone) {
    return null;
  }

  const whatsapp = buildListingWhatsAppLink(contact);
  const callPhone = contact.phone?.trim();
  const companyName = sanitizeAgentCompanyName(company?.name);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-slate-900">
            {contact.name ?? "放盤聯絡人"}
            {companyName ? ` · ${companyName}` : ""}
          </p>
          {company?.license && (
            <p className="mt-1 text-sm text-slate-500">
              公司牌照 {company.license}
              {contact.license ? ` · 代理牌照 ${contact.license}` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {callPhone && (
            <a href={`tel:${callPhone}`} className="btn-primary px-4 py-2">
              致電
            </a>
          )}
          {whatsapp.href ? (
            <a
              href={whatsapp.href}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2"
            >
              WhatsApp
            </a>
          ) : whatsapp.missingPhone && sourceDetailUrl ? (
            <a
              href={sourceDetailUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2"
            >
              於原站聯絡 ↗
            </a>
          ) : null}
        </div>
      </div>
      {whatsapp.missingPhone && !sourceDetailUrl && (
        <p className="mt-3 text-sm text-slate-500">
          此樓盤暫未能顯示代理 WhatsApp 號碼，請使用上方「資料來源」連結於原站聯絡。
        </p>
      )}
    </section>
  );
}