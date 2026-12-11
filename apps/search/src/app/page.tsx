import Link from "next/link";
import { CoverageNotice } from "@/components/CoverageNotice";
import { PropertyCard } from "@/components/PropertyCard";
import { getListingCounts, getListings } from "@/lib/queries";

export default async function HomePage() {
  const [counts, featured] = await Promise.all([
    getListingCounts(),
    getListings({ pageSize: 6 }),
  ]);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 px-6 py-10 text-white">
        <h1 className="text-3xl font-bold md:text-4xl">
          香港物業整合搜尋平台
        </h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          香港物業資訊搜尋平台。樓盤資料整理自 28Hse、Squarefoot
          等第三方網站，並附原站連結；樓市統計整理自中原地產 Open Data
          及政府統計處。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/listings"
            className="rounded-lg bg-white px-5 py-2.5 font-semibold text-slate-900 hover:bg-slate-100"
          >
            開始搵樓
          </Link>
          <Link
            href="/market-data"
            className="rounded-lg border border-white/40 px-5 py-2.5 font-semibold hover:bg-white/10"
          >
            查看樓市統計
          </Link>
        </div>
      </section>

      <CoverageNotice />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "售盤", value: counts.sale },
          { label: "租盤", value: counts.rent },
          { label: "28Hse", value: counts.h28 },
          { label: "Squarefoot", value: counts.squarefoot },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold">{stat.value}</p>
          </div>
        ))}
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">最新樓盤</h2>
          <Link href="/listings" className="text-sm text-blue-600 hover:underline">
            查看全部 →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.items.map((listing) => (
            <PropertyCard key={listing.id} {...listing} />
          ))}
        </div>
      </section>
    </div>
  );
}
