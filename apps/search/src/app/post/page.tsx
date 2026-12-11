import Link from "next/link";
import { ListingPostForm } from "@/components/ListingPostForm";
import { getPostingDistrictOptions } from "@/lib/hk-regions";
import { getDistinctDistricts } from "@/lib/queries";

export default async function PostListingPage() {
  const districtOptions = getPostingDistrictOptions(await getDistinctDistricts());
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/listings" className="text-sm text-blue-600 hover:underline">
          ← 返回搵樓
        </Link>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">免費放盤</h1>
        <p className="mt-2 text-slate-600">
          在 Houseasy 提交放售或放租資料。現階段不收費；刊登須同意{" "}
          <Link href="/terms" className="text-blue-600 hover:underline">
            使用條款及免責聲明
          </Link>
          ，並經人工審核後才會出現在公開搜尋。
        </p>
      </div>
      <ListingPostForm districtOptions={districtOptions} />
    </div>
  );
}