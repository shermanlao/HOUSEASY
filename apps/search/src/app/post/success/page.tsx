import Link from "next/link";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PostSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const idRaw = params.id;
  const postId = Array.isArray(idRaw) ? idRaw[0] : idRaw;

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-2xl border border-slate-200 bg-white p-8 text-center">
      <h1 className="text-2xl font-bold text-slate-900">申請已收到</h1>
      <p className="text-slate-600 leading-relaxed">
        感謝您提交放盤。我們會在人工審核後處理；通過後方會顯示於搵樓搜尋。現階段未提供短訊驗證，故不會即時刊登。
      </p>
      {postId && (
        <p className="text-xs text-slate-500">
          參考編號：<span className="font-mono">{postId}</span>
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link href="/post" className="btn-secondary">
          再提交另一個放盤
        </Link>
        <Link href="/listings" className="btn-primary">
          返回搵樓
        </Link>
      </div>
    </div>
  );
}