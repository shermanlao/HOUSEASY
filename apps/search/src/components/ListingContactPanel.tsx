import type { ListingMetadata } from "@/lib/listing-metadata";

interface ListingContactPanelProps {
  metadata: ListingMetadata;
}

export function ListingContactPanel({ metadata }: ListingContactPanelProps) {
  const contact = metadata.agentContact;
  const company = metadata.agentCompany;

  if (!contact?.phone && !contact?.whatsappText) return null;

  const whatsappUrl = contact.whatsappText
    ? `https://api.whatsapp.com/send?text=${encodeURIComponent(contact.whatsappText)}`
    : null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-slate-900">
            {contact.name ?? "放盤聯絡人"}
            {company?.name ? ` · ${company.name}` : ""}
          </p>
          {company?.license && (
            <p className="mt-1 text-sm text-slate-500">
              公司牌照 {company.license}
              {contact.license ? ` · 代理牌照 ${contact.license}` : ""}
            </p>
          )}
        </div>

        <div className="flex gap-2">
          {contact.phone && (
            <a href={`tel:${contact.phone}`} className="btn-primary px-4 py-2">
              致電
            </a>
          )}
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2"
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
