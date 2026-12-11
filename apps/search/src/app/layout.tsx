import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooterAttribution } from "@/components/DataSourceBadge";
import { SiteAuthLink } from "@/components/SiteAuthLink";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "香港物業整合搜尋 | Property Searching",
  description:
    "香港物業資訊搜尋平台，樓盤資料整理自第三方網站並附原站連結。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-HK">
      <body className="flex min-h-screen flex-col">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <Link href="/" className="text-xl font-bold text-slate-900">
              香港物業整合搜尋
            </Link>
            <div className="flex items-center gap-4">
              <nav className="flex gap-4 text-sm font-medium text-slate-700">
                <Link href="/listings" className="hover:text-slate-900">
                  搵樓
                </Link>
                <Link href="/market-data" className="hover:text-slate-900">
                  樓市統計
                </Link>
                <Link href="/post" className="font-semibold text-slate-900 hover:underline">
                  免費放盤
                </Link>
              </nav>
              <SiteAuthLink />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
          {children}
        </main>
        <SiteFooterAttribution />
      </body>
    </html>
  );
}
