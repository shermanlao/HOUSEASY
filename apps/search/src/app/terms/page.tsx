import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "使用條款及免責聲明 | 香港物業整合搜尋",
  description:
    "houseasy.io 使用條款及免責聲明：服務性質、第三方資料、資料準確性、知識產權及使用者責任。",
};

const SECTIONS: { heading: string; paragraphs: string[]; bullets?: string[] }[] =
  [
    {
      heading: "1. 接受條款",
      paragraphs: [
        "你瀏覽或使用 houseasy.io（包括物業搜尋及租務相關頁面），即表示你已閱讀並同意本條款。如你不同意，請停止使用本網站。",
      ],
    },
    {
      heading: "2. 服務性質",
      paragraphs: [
        "2.1 Houseasy 是物業資訊搜尋及整理平台，方便使用者查閱公開的物業資訊，並經原站連結查看來源。",
        "2.2 Houseasy 並非地產代理，不提供地產代理服務，不代表買方、賣方、業主或租客，亦不參與、促成或擔保任何物業交易。",
        "2.3 本網站展示的資料不構成要約、邀請要約、估價、法律、財務或投資意見。",
      ],
    },
    {
      heading: "3. 第三方資料",
      paragraphs: [
        "3.1 本網站部分樓盤資料、相片、描述及代理聯絡資料整理自第三方網站，包括 28Hse 及 Squarefoot，並附有原站連結。樓市統計整理自中原地產 Open Data 或政府統計處等來源。",
        "3.2 Houseasy 不聲稱已獲任何第三方網站授權、認可、合作或贊助，亦不代表其立場。第三方網站的名稱及商標屬其權利人所有。",
        "3.3 第三方內容（包括相片、樓盤描述及聯絡資料）的權利屬原權利人所有。本網站保留來源標示及原站連結，方便使用者核對。",
        "3.4 使用者不得以人手或自動化方式大量擷取、複製、彙集或轉載本網站上的第三方內容，亦不得將該等內容用於建立外部資料庫、聯絡人名單或其他產品或服務。",
      ],
    },
    {
      heading: "4. 資料僅供參考",
      paragraphs: [
        "4.1 樓盤價錢、面積、房數、放售或放租狀態、代理資料及樓市統計可能有延誤、遺漏或誤差。",
        "4.2 請以原站刊登內容及有關方面最新公布為準。你在作出任何查詢、睇樓、出價或簽約之前，應自行核實。",
        "4.3 Houseasy 不保證資料準確、完整、最新，亦不保證任何樓盤仍然有效。",
      ],
    },
    {
      heading: "5. 知識產權及下架",
      paragraphs: [
        "5.1 本網站本身的版面、程式及原創內容屬 Houseasy 所有。第三方內容的權利不因在本網站展示而轉移。",
        "5.2 收到合理通知後，Houseasy 會盡快審閱，並可移除或停止顯示相關內容。",
      ],
    },
    {
      heading: "6. 使用者責任",
      paragraphs: ["你不得："],
      bullets: [
        "使用本網站作任何違法、欺詐或侵犯他人權利的用途；",
        "干擾、破壞或未經授權存取本網站、伺服器或帳戶；",
        "以自動化程式大量抓取本網站內容；",
        "冒用他人身份，或上載你無權使用的資料。",
      ],
    },
    {
      heading: "7. 責任限制",
      paragraphs: [
        "7.1 在法律容許的範圍內，Houseasy 不就以下情況承擔責任：你依賴本網站資料而作出的決定；資料延誤、錯誤或不完整；第三方網站的內容或行為；服務中斷。",
        "7.2 本條不排除或限制法律不容許排除或限制的責任，包括因疏忽引致的死亡或人身傷害，以及欺詐責任。",
        "7.3 任何責任限制均須符合《管制免責條款條例》（第71章）及其他適用法律。",
      ],
    },
    {
      heading: "8. 私隱",
      paragraphs: [
        "8.1 公開搜尋頁的到訪紀錄用於了解使用情況。紀錄不使用瀏覽器用戶端 cookie 儲存完整 IP；IP 會以雜湊方式保存。",
        "8.2 如日後提供用戶刊登帳戶，收集的電話、聯絡方法及刊登資料只用於帳戶驗證、刊登、審核、防止重複及處理投訴，並會在私隱政策列明。",
      ],
    },
    {
      heading: "9. 將來的用戶刊登及收費",
      paragraphs: [
        "9.1 如本網站開放用戶自行刊登樓盤，刊登者須同意《刊登條款》。",
        "9.2 現階段不向使用者收取刊登費用。日後如收費，Houseasy 會在收費前公布收費項目及條款。收費不會令第三方內容的使用自動獲得授權。",
      ],
    },
    {
      heading: "10. 條款修改",
      paragraphs: [
        "Houseasy 可修改本條款。修改後會在本頁更新「最後更新」日期。你在修改後繼續使用本網站，即表示接受修改後的條款。",
      ],
    },
    {
      heading: "11. 適用法律",
      paragraphs: [
        "本條款受香港特別行政區法律管轄。香港法院對因本條款或使用本網站引起的爭議有司法管轄權。",
      ],
    },
  ];

export default function TermsPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">使用條款及免責聲明</h1>
        <p className="mt-2 text-sm text-slate-500">最後更新：2026年12月10日</p>
      </div>

      <div className="space-y-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700">
        {SECTIONS.map((section) => (
          <section key={section.heading}>
            <h2 className="text-base font-semibold text-slate-900">
              {section.heading}
            </h2>
            {section.paragraphs.map((text) => (
              <p key={text} className="mt-3">
                {text}
              </p>
            ))}
            {section.bullets && (
              <ul className="mt-3 list-disc space-y-2 pl-5">
                {section.bullets.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <p className="text-sm text-slate-600">
        <Link href="/" className="text-blue-600 hover:underline">
          ← 返回首頁
        </Link>
      </p>
    </div>
  );
}