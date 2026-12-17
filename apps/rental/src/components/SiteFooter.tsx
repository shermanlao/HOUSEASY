import { ContactUsFooterLink } from '@/components/ContactUsFooterLink';
import { DATA_SOURCES } from '@/lib/data-sources';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
      <p className="mx-auto max-w-6xl leading-relaxed">
        Houseasy 是物業資訊搜尋平台，樓盤資料整理自 28Hse、Squarefoot
        等第三方網站，並附原站連結；樓市統計整理自中原地產 Open Data
        及政府統計處。所有資料僅供參考，可能有延誤或誤差，請以原站刊登內容及有關方面最新公布為準。Houseasy
        並非地產代理，不提供地產代理服務，亦不代表或獲任何資料來源網站授權或認可。
      </p>
      <div className="mx-auto mt-3 flex max-w-6xl flex-wrap items-center gap-4">
        <a href="/terms" className="text-blue-600 hover:underline">
          使用條款及免責聲明
        </a>
        <ContactUsFooterLink />
        {Object.values(DATA_SOURCES).map((source) => (
          <a
            key={source.id}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline"
          >
            {source.nameZh}
          </a>
        ))}
      </div>
    </footer>
  );
}