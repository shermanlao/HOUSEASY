import { RentalSiteAuthLink } from '@/components/RentalSiteAuthLink';

export function SiteHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <a href="/" className="text-xl font-bold text-slate-900 no-underline hover:no-underline">
          香港物業整合搜尋
        </a>
        <div className="flex flex-wrap items-center gap-4">
          <nav className="flex flex-wrap gap-4 text-sm font-medium text-slate-700">
            <a href="/listings" className="no-underline hover:text-slate-900">
              搵樓
            </a>
            <a href="/market-data" className="no-underline hover:text-slate-900">
              樓市統計
            </a>
            <a
              href="/post"
              className="font-semibold text-slate-900 no-underline hover:underline"
            >
              免費放盤
            </a>
          </nav>
          <RentalSiteAuthLink />
        </div>
      </div>
    </header>
  );
}