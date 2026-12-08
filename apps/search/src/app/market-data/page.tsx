import { CoverageNotice } from "@/components/CoverageNotice";
import { DataSourceBadge } from "@/components/DataSourceBadge";
import { formatPrice, formatSqft } from "@/lib/constants";
import { getMarketStats } from "@/lib/queries";

interface PageProps {
  searchParams: Promise<{ estate?: string }>;
}

export default async function MarketDataPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const stats = await getMarketStats();
  const transactions = params.estate
    ? stats.transactions.filter((tx) => tx.estate.includes(params.estate!))
    : stats.transactions;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">樓市統計</h1>
        <p className="mt-2 text-slate-600">
          資料來自中原地產 Open Data（hkdata.centanet.com）
          {params.estate ? ` · 篩選：${params.estate}` : ""}
        </p>
      </div>

      <CoverageNotice />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">成交記錄</p>
          <p className="mt-1 text-2xl font-bold">{stats.transactionCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">屋苑庫存</p>
          <p className="mt-1 text-2xl font-bold">{stats.stockCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">平均呎價</p>
          <p className="mt-1 text-2xl font-bold">
            ${stats.avgPricePerSqft?.toLocaleString() ?? "—"}
          </p>
        </div>
      </div>

      <section>
        <h2 className="mb-4 text-xl font-bold">地區成交概況</h2>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">地區</th>
                <th className="px-4 py-3">成交宗數</th>
                <th className="px-4 py-3">總成交額</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(stats.districtStats).map(([district, data]) => (
                <tr key={district} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{district}</td>
                  <td className="px-4 py-3">{data.count}</td>
                  <td className="px-4 py-3">
                    {formatPrice(data.totalPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">最新成交記錄</h2>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">屋苑</th>
                <th className="px-4 py-3">地區</th>
                <th className="px-4 py-3">成交價</th>
                <th className="px-4 py-3">實用面積</th>
                <th className="px-4 py-3">呎價</th>
                <th className="px-4 py-3">日期</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{tx.estate}</td>
                  <td className="px-4 py-3">{tx.district}</td>
                  <td className="px-4 py-3">{formatPrice(tx.price)}</td>
                  <td className="px-4 py-3">{formatSqft(tx.saleableArea)}</td>
                  <td className="px-4 py-3">
                    {tx.pricePerSqft
                      ? `$${tx.pricePerSqft.toLocaleString()}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {tx.transactionDate.toLocaleDateString("zh-HK")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <DataSourceBadge sourceId="centanet_opendata" />
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">屋苑庫存</h2>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">屋苑</th>
                <th className="px-4 py-3">地區</th>
                <th className="px-4 py-3">單位總數</th>
                <th className="px-4 py-3">轉手率 (%)</th>
              </tr>
            </thead>
            <tbody>
              {stats.stocks.map((stock) => (
                <tr key={stock.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{stock.estate}</td>
                  <td className="px-4 py-3">{stock.district}</td>
                  <td className="px-4 py-3">
                    {stock.totalUnits.toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    {stock.turnoverRate?.toFixed(1) ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
