"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { H28_REGIONS, type H28Region } from "@/lib/h28-filter-vocabulary";
import { getRegionForDistrict } from "@/lib/hk-regions";

type ListingType = "sale" | "rent";

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500";

interface ListingPostFormProps {
  districtOptions: string[];
}

export function ListingPostForm({ districtOptions }: ListingPostFormProps) {
  const router = useRouter();
  const [type, setType] = useState<ListingType>("sale");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const form = event.currentTarget;
    const data = new FormData(form);
    const agreeTerms = data.get("agreeTerms") === "on";

    const payload = {
      type,
      title: data.get("title"),
      district: data.get("district"),
      estate: data.get("estate"),
      price: data.get("price"),
      saleableArea: data.get("saleableArea"),
      grossArea: data.get("grossArea"),
      rooms: data.get("rooms"),
      bathrooms: data.get("bathrooms"),
      description: data.get("description"),
      imageUrls: data.get("imageUrls"),
      contactName: data.get("contactName"),
      contactPhone: data.get("contactPhone"),
      contactEmail: data.get("contactEmail"),
      contactWhatsapp: data.get("contactWhatsapp"),
      agreeTerms,
    };

    try {
      const res = await fetch("/api/listing-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        postId?: string;
      };
      if (!res.ok || !json.success || !json.postId) {
        setError(json.error ?? "提交失敗，請稍後再試");
        return;
      }
      router.push(`/post/success?id=${encodeURIComponent(json.postId)}`);
    } catch {
      setError("網絡錯誤，請稍後再試");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <p className="font-medium">免費放盤 · 人工審核</p>
        <p className="mt-1 leading-relaxed">
          現階段不收刊登費。提交後會進入審核隊列，通過後方會出現在搵樓搜尋；我們未連接短訊驗證，故不會即時公開刊登。
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-slate-900">放盤類型</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["sale", "放售"],
              ["rent", "放租"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-lg border px-4 py-2 text-sm ${
                type === value
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <input
                type="radio"
                name="typeChoice"
                className="sr-only"
                checked={type === value}
                onChange={() => setType(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="text-sm font-medium text-slate-900">物業資料</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="標題" required>
          <input
            name="title"
            required
            minLength={4}
            className={inputClass}
            placeholder="例如：太古城 2房 高層海景"
          />
        </Field>
        <Field label="地區" required>
          <select name="district" required className={inputClass} defaultValue="">
            <option value="" disabled>
              請選擇
            </option>
            {(H28_REGIONS as readonly H28Region[]).map((region) => {
              const options = districtOptions.filter(
                (d) => getRegionForDistrict(d) === region
              );
              if (options.length === 0) return null;
              return (
                <optgroup key={region} label={region}>
                  {options.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </optgroup>
              );
            })}
            {districtOptions
              .filter((d) => !getRegionForDistrict(d))
              .map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
          </select>
        </Field>
        <Field label="屋苑／物業名稱" required>
          <input name="estate" required className={inputClass} placeholder="屋苑或街道名稱" />
        </Field>
        <Field label={type === "sale" ? "售價（萬元）" : "每月租金（港元）"} required>
          <input
            name="price"
            required
            className={inputClass}
            placeholder={
              type === "sale" ? "例如：680 或填「面議」" : "例如：18000 或填「面議」"
            }
          />
        </Field>
        <Field label="實用面積（呎）">
          <input name="saleableArea" type="number" min={1} className={inputClass} />
        </Field>
        <Field label="建築面積（呎）">
          <input name="grossArea" type="number" min={1} className={inputClass} />
        </Field>
        <Field label="房間數目">
          <input name="rooms" type="number" min={0} max={20} className={inputClass} />
        </Field>
        <Field label="浴室數目">
          <input name="bathrooms" type="number" min={0} max={20} className={inputClass} />
        </Field>
      </div>

      <Field label="放盤描述">
        <textarea
          name="description"
          rows={4}
          className={inputClass}
          placeholder="補充特色、樓層、裝修、可約睇樓時間等"
        />
      </Field>

      <Field label="相片連結（每行一個 https 網址，最多 12 張）">
        <textarea name="imageUrls" rows={3} className={inputClass} placeholder="https://..." />
        <p className="mt-1 text-xs text-slate-500">
          請提供您有權使用的相片連結；我們不會代為下載第三方圖片。
        </p>
      </Field>

      <p className="text-sm font-medium text-slate-900">聯絡方式</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="聯絡人" required>
          <input name="contactName" required className={inputClass} />
        </Field>
        <Field label="電話" required>
          <input name="contactPhone" required className={inputClass} placeholder="8 位或以上" />
        </Field>
        <Field label="電郵（選填）">
          <input name="contactEmail" type="email" className={inputClass} />
        </Field>
        <Field label="WhatsApp（選填）">
          <input
            name="contactWhatsapp"
            className={inputClass}
            placeholder="可填寫預設訊息或留空"
          />
        </Field>
      </div>

      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input name="agreeTerms" type="checkbox" required className="mt-1" />
        <span>
          本人已閱讀並同意{" "}
          <Link href="/terms" target="_blank" className="text-blue-600 hover:underline">
            使用條款及免責聲明
          </Link>
          ，並確認所提供資料真實合法，且對刊登內容負責。
        </span>
      </label>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <button type="submit" disabled={submitting} className="btn-primary w-full py-3 disabled:opacity-60">
        {submitting ? "提交中…" : "提交放盤（免費 · 待審核）"}
      </button>
    </form>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm text-slate-700">
      <span>
        {label}
        {required ? <span className="text-red-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}