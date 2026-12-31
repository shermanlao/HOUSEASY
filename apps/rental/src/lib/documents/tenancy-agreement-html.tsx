import type { Lease, Room, Property, Tenant, Payment } from '@prisma/client';
import { roundCurrency } from '@/lib/format';
import { formatAddress } from './format-address';
import { getPdfDownloadScript } from './pdf-download-script';
import {
  FEE_ROWS,
  feePartyLabel,
  mergeFeeResponsibilities,
  parseInventoryFromEquipment,
  parseMeterReadings,
  parsePaymentReceipts,
  parseKeysPhotos,
} from './lease-document-utils';
import {
  buildApplianceTableRows,
  formatLeaseBankAccountsHtml,
  partitionInventoryForAppliances,
  resolveLandlordDisplayNameFromOwners,
} from './tenancy-lease-print-helpers';
import {
  ordinalDayEn,
  printHKDate,
  printMoney,
  printRentDueDay,
  printText,
  printYMDForFilename,
  PRINT_UNDERLINE_HTML,
} from './tenancy-print-format';
import { readLeaseUpload, mimeFromStorageKey } from '@/lib/lease-uploads';

function num(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'object' && n !== null && 'toString' in n)
    return parseFloat((n as { toString: () => string }).toString()) || 0;
  return 0;
}

function toHKDateFilled(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const [y, m, day] = date.toISOString().split('T')[0].split('-');
  return `${parseInt(day, 10)}/${parseInt(m, 10)}/${y}`;
}

type PaymentInfo = Pick<Payment, 'bank' | 'account' | 'beneficiaryNameChinese' | 'beneficiaryNameEnglish'>;
type OwnerWithPayments = { user: { contact: string | null; name: string; payments: PaymentInfo[] } };
type PropertyWithOwners = Property & { owners: { user: OwnerWithPayments['user'] }[] };

type LeaseWithRelations = Lease & {
  tenantRef: Tenant;
  room: Room & { property: PropertyWithOwners };
};

interface LandlordJson {
  nameChinese?: string;
  nameEnglish?: string;
  address?: string;
  hkid?: string;
  phone?: string;
}

interface TenantJson {
  address?: string;
  email?: string;
  hkid?: string;
  [key: string]: string | undefined;
}

interface Schedule2Json {
  rentReceived1?: number;
  rentReceived1CheckNo?: string;
  rentReceived2?: number;
  rentReceived2CheckNo?: string;
  keysCount?: number;
  keyCardsCount?: number;
  carParkIncluded?: boolean;
  carParkDetails?: string;
  rentFreeFrom?: string;
  rentFreeTo?: string;
  noticeMonths?: number;
  rentInLieuMonths?: number;
  noticeNotBeforeMonths?: number;
  rentDueDay?: number;
  feeResponsibilities?: Record<string, string>;
}

export function renderTenancyAgreementHTML(lease: LeaseWithRelations): string {
  const rent = lease.rent != null ? num(lease.rent) : null;
  const deposit = lease.deposit != null ? num(lease.deposit) : null;
  const { addressChinese, addressEnglish } = formatAddress(
    lease.room.property.addressChinese,
    lease.room.property.addressEnglish,
    lease.room.name,
    lease.tenantRef.isWholeUnit
  );

  const landlordData = (lease.landlord as LandlordJson | null) ?? {};
  const landlordAddress = printText(landlordData.address);
  const landlordHkid = printText(landlordData.hkid);
  const landlordPhone = printText(landlordData.phone);

  const tenantData = (lease.tenant as TenantJson | null) ?? {};
  const tenantAddress = printText(tenantData.address ?? tenantData.聯絡地址);
  const tenantEmail = printText(tenantData.email ?? tenantData.Email);
  const tenantHkid = printText(
    lease.tenantRef.passportOrHkid ?? tenantData.hkid ?? tenantData.身份證
  );
  const tenantPhone = printText(lease.tenantRef.phone);

  const owners = lease.room.property.owners ?? [];
  const landlordDisplayName = printText(resolveLandlordDisplayNameFromOwners(owners));
  const allPayments = owners.flatMap((o) =>
    (o.user.payments ?? []).filter(
      (p) => p.bank || p.account || p.beneficiaryNameChinese || p.beneficiaryNameEnglish
    )
  );
  const bankRow = formatLeaseBankAccountsHtml(allPayments);

  const inventory = parseInventoryFromEquipment(lease.equipment);
  const { applianceCounts, otherInventory } = partitionInventoryForAppliances(inventory);
  const applianceTableRows = buildApplianceTableRows(applianceCounts);
  const hasApplianceContent =
    applianceTableRows.some((r) => r.count > 0) || otherInventory.length > 0;

  const meterRows = parseMeterReadings(lease.reading);
  const handoverDefault =
    lease.startDate != null
      ? printHKDate(lease.startDate)
      : lease.signDate != null
        ? printHKDate(lease.signDate)
        : PRINT_UNDERLINE_HTML;

  const agreementDate =
    lease.signDate != null
      ? printHKDate(lease.signDate)
      : lease.issueDate != null
        ? printHKDate(lease.issueDate)
        : PRINT_UNDERLINE_HTML;
  const termFrom = printHKDate(lease.startDate);
  const termTo = printHKDate(lease.endDate);

  const s2 = (lease.schedule2 as Schedule2Json | null) ?? {};
  const rentDueDay =
    lease.rentDueDay != null ? lease.rentDueDay : s2.rentDueDay != null ? s2.rentDueDay : null;
  const rentDueDayPrint = printRentDueDay(rentDueDay);
  const rentDueOrdinal = ordinalDayEn(rentDueDay);

  const paymentReceipts = parsePaymentReceipts(s2);
  const carParkIncluded = s2.carParkIncluded === true;
  const carParkText = carParkIncluded ? s2.carParkDetails?.trim() || '有 Yes' : '';
  const keysCount = s2.keysCount ?? 0;
  const keyCardsCount = s2.keyCardsCount ?? 0;
  const keysPhotoKeys = parseKeysPhotos(s2);
  const hasRentFree = Boolean(s2.rentFreeFrom?.trim() && s2.rentFreeTo?.trim());
  const rentFreeFrom = hasRentFree ? toHKDateFilled(s2.rentFreeFrom!) : '';
  const rentFreeTo = hasRentFree ? toHKDateFilled(s2.rentFreeTo!) : '';
  const noticeMonths = s2.noticeMonths ?? 1;
  const rentInLieuMonths = s2.rentInLieuMonths ?? 1;
  const noticeNotBeforeMonths = s2.noticeNotBeforeMonths ?? 11;
  const remarksText = lease.remarks?.trim() ?? '';

  const fees = mergeFeeResponsibilities(s2 as Record<string, unknown>);
  const feeTableRows = FEE_ROWS.map((row) => {
    const party = fees[row.key];
    const lab = feePartyLabel(party);
    return `<tr>
      <td>${row.zh}<br>${row.en}</td>
      <td>${lab.zh}<br>${lab.en}</td>
    </tr>`;
  }).join('');

  const receiptBlocks = paymentReceipts
    .map((row) => {
      const amt = roundCurrency(row.amount);
      return `
      <p style="margin-top:8px;">業主確認收到租客款項，港幣 <strong>${amt.toLocaleString()}</strong><br>
      Landlord confirms receipt from Tenant, HKD ${amt.toLocaleString()}</p>
      ${
        row.checkNo?.trim()
          ? `<p>支票號碼(如有) Check #(If Any) ${row.checkNo.trim()}</p>`
          : ''
      }
`;
    })
    .join('');
  const keysPhotoImgs = keysPhotoKeys
    .map((storageKey) => {
      const buf = readLeaseUpload(storageKey);
      if (!buf) return '';
      const mime = mimeFromStorageKey(storageKey);
      const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
      return `<img src="${dataUrl}" alt="Keys" style="max-height:72px;max-width:120px;object-fit:cover;border:1px solid #ccc;margin:4px 6px 0 0;border-radius:4px;" />`;
    })
    .filter(Boolean)
    .join('');
  const keysBlock =
    keysCount > 0 || keyCardsCount > 0 || keysPhotoImgs
      ? `
      <p style="margin-top:8px;">租客確認接收到業主所交屬該物業的鎖匙及匙卡<br>
      Tenant confirms receipt of keys and key cards for the Premises</p>
      ${
        keysCount > 0 || keyCardsCount > 0
          ? `<p><strong>${keysCount}</strong> 條鎖匙/key(s) 及/And <strong>${keyCardsCount}</strong> 匙卡/key card(s)</p>`
          : ''
      }
      ${keysPhotoImgs ? `<div style="margin-top:6px;">${keysPhotoImgs}</div>` : ''}
`
      : '';

  const carParkRow = carParkIncluded
    ? `<tr><th>包括車位<br>Included Car park Space</th><td>${carParkText}</td></tr>`
    : '';

  const applianceSection = hasApplianceContent
    ? `
  <p><strong>3.</strong> 業主提供以下電器予租客使用 Landlord provides the following appliances for Tenant to use:</p>
  ${
    applianceTableRows.some((r) => r.count > 0)
      ? `<table>
    <thead>
      <tr>
        <th>抽油煙機 Range Hood</th>
        <th>煮食爐 Cooking Stove</th>
        <th>微波爐 Microwave</th>
        <th>窗口式冷氣機 Window AC</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${applianceTableRows[0]?.count ?? 0} 部</td>
        <td>${applianceTableRows[1]?.count ?? 0} 部</td>
        <td>${applianceTableRows[2]?.count ?? 0} 部</td>
        <td>${applianceTableRows[3]?.count ?? 0} 部</td>
      </tr>
    </tbody>
    <thead>
      <tr>
        <th>雪櫃 Refrigerator</th>
        <th>洗衣機 Washing Machine</th>
        <th>電視機 Television</th>
        <th>分體式冷氣機 Split AC</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${applianceTableRows[4]?.count ?? 0} 部</td>
        <td>${applianceTableRows[5]?.count ?? 0} 部</td>
        <td>${applianceTableRows[6]?.count ?? 0} 部</td>
        <td>${applianceTableRows[7]?.count ?? 0} 部</td>
      </tr>
    </tbody>
    <thead>
      <tr>
        <th>熱水爐 Water Heater</th>
        <th>抽氣扇 Exhaust Fan</th>
        <th>床架 Bed Frame</th>
        <th>床褥 Mattress</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${applianceTableRows[8]?.count ?? 0} 部</td>
        <td>${applianceTableRows[9]?.count ?? 0} 部</td>
        <td>${applianceTableRows[10]?.count ?? 0} 部</td>
        <td>${applianceTableRows[11]?.count ?? 0} 部</td>
      </tr>
    </tbody>
  </table>`
      : ''
  }
  ${
    otherInventory.length > 0
      ? `<p><strong>其他電器或家俬 Other appliances or furniture:</strong><br>${otherInventory
          .map((i) => {
            const parts = [i.name];
            if ((i.quantity ?? 1) > 1) parts.push(`×${i.quantity}`);
            if (i.condition) parts.push(`(${i.condition})`);
            return parts.join(' ');
          })
          .join('，')}</p>`
      : ''
  }
`
    : '';

  let schedule2ItemNum = hasApplianceContent ? 4 : 3;
  const rentFreeSection = hasRentFree
    ? `
  <p><strong>${schedule2ItemNum}.</strong> 租客可享有免租期由 ${rentFreeFrom} 至 ${rentFreeTo} 包括首尾兩天，但租客仍需負責繳付免租期内水費、電費、煤氣費、電話費及其他一切雜費支出。<br>
  The Tenant shall be entitled to a rent free period from ${rentFreeFrom} to ${rentFreeTo} (both days inclusive), provided that the tenant shall be responsible for the charges of water, electricity, gas, telephone and other outgoings payable in respect of the Premises during such rent free period.</p>
`
    : '';
  if (hasRentFree) schedule2ItemNum += 1;

  const earlyTermSection = `
  <p><strong>${schedule2ItemNum}.</strong> 儘管與前文不符，業主或租客可給予另一方不少於 ${noticeMonths} 個月的書面通知或 ${rentInLieuMonths} 個月租金作代通知金提早解除此租約；唯該書面通知書不得早於由租期起計之 ${noticeNotBeforeMonths} 個月內發出。<br>
  Notwithstanding anything to the contrary hereinbefore contained, either party shall be entitled to terminate this Agreement earlier than as herein provided by serving not less than ${noticeMonths} months' written notice or by paying ${rentInLieuMonths} months' Rent in lieu to the other party provided that the said written notice shall not be served before the expiration of the ${noticeNotBeforeMonths} months of the Term of Tenancy.</p>`;
  schedule2ItemNum += 1;

  const bankSection = `
  <p><strong>${schedule2ItemNum}.</strong> 業主收租之銀行戶口 Landlord's bank account for receiving rent payment:</p>
  <div>${bankRow}</div>`;
  schedule2ItemNum += 1;

  const remarksSection = remarksText
    ? `
  <p><strong>${schedule2ItemNum}.</strong> 其他 Others:</p>
  <p>${remarksText}</p>`
    : '';

  const schedule3Rows: string[] = [];
  for (const item of inventory) {
    const handover = item.handoverDate ? printHKDate(item.handoverDate) : handoverDefault;
    schedule3Rows.push(
      `<tr>
        <td>${item.name}</td>
        <td>${item.quantity ?? 1}</td>
        <td>${item.condition?.trim() || '—'}</td>
        <td>${handover}</td>
      </tr>`
    );
  }
  for (const m of meterRows) {
    schedule3Rows.push(
      `<tr>
        <td>${m.name}（錶數 Meter）</td>
        <td>—</td>
        <td>讀數 Reading: ${m.value}</td>
        <td>${handoverDefault}</td>
      </tr>`
    );
  }
  const schedule3Section =
    schedule3Rows.length > 0
      ? `
  <h2>附表三 Schedule III</h2>
  <p>物品清單及移交狀態 Inventory and handover condition</p>
  <table>
    <thead>
      <tr>
        <th>項目 Item</th>
        <th>數量 Qty</th>
        <th>狀況 Condition</th>
        <th>移交日期 Handover date</th>
      </tr>
    </thead>
    <tbody>${schedule3Rows.join('')}</tbody>
  </table>`
      : '';

  const leaseNo = lease.id.slice(0, 8).toUpperCase();

  return `
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8">
  <title>住宅租約 Residential Tenancy Agreement</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Microsoft JhengHei', 'PingFang TC', Arial, sans-serif; padding: 24px 24px 48px; max-width: 800px; margin: 0 auto; font-size: 13px; line-height: 1.5; }
    h1 { text-align: center; margin-bottom: 8px; font-size: 1.4rem; }
    h2 { font-size: 1.1rem; margin: 16px 0 8px; }
    p { margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 12px; }
    th, td { border: 1px solid #333; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f0f0f0; font-weight: 600; }
    table.schedule-i th { width: 120px; }
    .section-title { font-weight: 600; margin: 12px 0 6px; }
    .sign-row { display: flex; gap: 16px; margin-top: 24px; align-items: stretch; }
    .sign-block { flex: 1; padding: 12px; border: 1px solid #ccc; min-height: 200px; }
    .print-footer-screen {
      margin-top: 24px;
      padding-top: 8px;
      border-top: 1px solid #ccc;
      font-size: 11px;
      color: #444;
      display: flex;
      justify-content: space-between;
      max-width: 800px;
      margin-left: auto;
      margin-right: auto;
    }
    .lease-print-sheets {
      position: absolute;
      left: -12000px;
      top: 0;
      width: 180mm;
      pointer-events: none;
    }
    @media print {
      @page { size: A4 portrait; margin: 12mm 15mm 12mm 15mm; }
      html, body { margin: 0; padding: 0; }
      #pdf-toolbar, body > #doc-content, .print-footer-screen { display: none !important; }
      .lease-print-doc-clone { display: block !important; visibility: visible !important; }
      .lease-print-sheets {
        position: static;
        visibility: visible;
        pointer-events: auto;
        width: 180mm;
        margin: 0 auto;
        font-family: 'Microsoft JhengHei', 'PingFang TC', Arial, sans-serif;
        font-size: 13px;
        line-height: 1.5;
      }
      .lease-print-sheet { page-break-after: always; break-after: page; width: 180mm; }
      .lease-print-sheet:last-child { page-break-after: auto; break-after: auto; }
      .lease-print-sheet-clip { overflow: hidden; width: 180mm; }
      .lease-print-sheet-inner { width: 180mm; }
      .lease-print-sheet-footer {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        font-size: 11px;
        color: #444;
        border-top: 1px solid #ccc;
        padding-top: 4px;
        min-height: 12mm;
        width: 180mm;
      }
    }
  </style>
</head>
<body data-lease-no="${leaseNo}">
${getPdfDownloadScript(`住宅租約-${lease.tenantRef.nameChinese}-${printYMDForFilename(lease.startDate)}.pdf`, leaseNo)}
<div id="doc-content" data-lease-no="${leaseNo}">
  <h1>住宅租約</h1>
  <h1 style="font-size:1.1rem;font-weight:normal;">Residential Tenancy Agreement</h1>

  <p style="margin-top:16px;">
    本合約訂於 <strong>${agreementDate}</strong> 由業主及租客訂立，雙方資料詳列於附表一。<br>
    This Agreement is made on <strong>${agreementDate}</strong> Between the Landlord and the Tenant as more particularly described in Schedule I.
  </p>

  <p>
    業主及租客雙方以詳列於附表一的租期及租金分別租出及租入詳列於附表一的物業，並同意遵守及履行下列條款：-<br>
    The Landlord shall let and the Tenant shall take the Premises for the Term and at the Rent as more particularly described in Schedule I and both parties agree to observe and perform the terms and conditions as follows:-
  </p>

  <div class="section-title">1.</div>
  <p>
    租客須在租期內每個月份的 ${rentDueDayPrint} 號或以前繳付指定的租金予業主。倘租客於應繳租金之日的七天內仍未清付該租金，則業主有權採取適當行動追討租客所欠的租金，而由此而引起的一切費用及開支將構成租客所欠業主的債項，業主將有權向租客一併追討所欠款項全數。<br>
    The Tenant shall pay to the Landlord the Rent in advance on or before ${rentDueOrdinal} of each and every calendar month during the Term. If the Tenant shall fail to pay the Rent within 7 days from the due date, the Landlord shall have the right to institute appropriate action to recover the Rent and all costs, expenses and other outgoings so incurred by the Landlord in relation to such action shall be a debt owed by the Tenant to the Landlord and shall be recoverable in full by the Landlord.
  </p>

  <div class="section-title">2.</div>
  <p>
    租客在沒有業主書面同意前，不得對該物業作任何改動及/或加建。<br>
    The Tenant shall not make any alteration and / or additions to the Premises without prior written consent of the Landlord.
  </p>

  <div class="section-title">3.</div>
  <p>
    租客不得轉讓、轉租或分租該物業或其他任何部份或將該物業或其他任何部份的佔用權讓予任何其他人等。此租約權益為租客個人擁有。<br>
    The Tenant shall not assign, transfer, sublet or part with the possession of the Premises or any part thereof to any other person. This tenancy shall be personal to the Tenant named therein.
  </p>

  <div class="section-title">4.</div>
  <p>
    租客須遵守香港一切法律條例和規則及該物業所屬的大廈有關的公契內的條款。租客亦不可違反屬該物業地段內的官批地契上的任何制約性條款。<br>
    The Tenant shall comply with all ordinances, regulations and rules of Hong Kong and shall observe and perform the covenants, terms and conditions of the Deed of Mutual Covenant and Sub-Deed of Mutual Covenant (if any) relating to the Premises. The Tenant shall not contravene any negative or restrictive covenants contained in the Government Lease(s) under which the Premises are held from the Government.
  </p>

  <div class="section-title">5.</div>
  <p>
    租客須在租約期內清繳有關物業的水費、電費、煤氣費、電話費及其他類似的雜費。<br>
    The Tenant shall during the Term pay and discharge all charges in respect of water, electricity, gas and telephone and other similar charges payable in respect of the Premises.
  </p>

  <div class="section-title">6.</div>
  <p>
    租客須在租約期內保持物業內部的維修狀態良好(自然損耗及因固有的缺陷所產生的損壞除外)並須於租約期滿或終止時將物業在同樣維修狀態下交吉回業主。<br>
    The Tenant shall during the Term keep the interior of the Premises in good and tenantable repair and condition (fair wear and tear and damage caused by inherent defects excepted) and shall deliver up vacant possession of the Premises in the same repair and condition on the expiration or sooner determination of this Agreement.
  </p>

  <div class="section-title">7.</div>
  <p>
    租客須交予業主保證金(金額如附表一所列)作為保證物業租客遵守及履行此租約上租客所需遵守的條款的按金。若租客在租期内並無干犯此合約內任何條款，則業主須於收回交吉的物業或一切租客欠款後(以較遲者作準)三十天內無息退還該保證金予租客。但若租客拖欠根據此合約需要支付的租金及/或其他款項超過七天(無論有否以法律行動追討)或若租客違反此合約內任何條款，業主可合法收回該物業而此租約將立被終止；業主可從保證金內扣除因租客違約而令業主所受的損失，而此項權利將不會影響業主因租客違約而可採取的其他合法行動的權利。<br>
    The Tenant shall pay to the Landlord the Security Deposit set out in Schedule I for the due observance and performance of the terms and conditions herein contained and on his part to be observed and performed. Provided that there is no antecedent breach of any of the terms and conditions herein contained, the Landlord shall refund the Security Deposit to the Tenant without interest within 30 days from the date of delivery of vacant possession of the Premises to the Landlord or settlement of any outstanding payment owed by the Tenant to the Landlord, whichever is later. If the Rent and/or any charges payable by the Tenant hereunder or any part thereof shall be unpaid for seven (7) days after the same shall become payable (whether legally demanded or not) or if the Tenant shall commit a breach of any of the terms and conditions herein contained, it shall be lawful for the Landlord at any time thereafter to re-enter the Premises whereupon this Agreement shall absolutely determine and the Landlord may deduct any loss or damage suffered by the Landlord as a result of the Tenant's breach from the Security Deposit without prejudice to any other right of action or any remedy of the Landlord in respect of such breach of the Tenant.
  </p>

  <div class="section-title">8.</div>
  <p>
    若租客按時清繳租金和雜費及沒有干犯此合約內任何條款，則業主不得在租約期內干擾租客享用該物業。<br>
    Provided the Tenant shall have paid the Rent and other outgoings on the days and in the manner herein provided and observed and perform the terms and conditions herein contained and on the Tenant's part to be observed and performed, the Tenant shall peacefully hold and enjoy the Premises during the Term without any interruption by the Landlord.
  </p>

  <div class="section-title">9.</div>
  <p>
    業主提供家電或家俬(如附表二所列)予租客使用，租客須於租約期滿或終止時將家電或家俬在良好狀態下交回業主(自然損耗及因固有的缺陷所產生的損壞除外)。<br>
    The Landlord shall provide the appliance(s) and furniture(s) set out in Schedule II for the Tenant to use, the Tenant shall maintain the appliance(s) and furniture(s) in good condition on the expiration or sooner determination of this Agreement (fair wear and tear and damage caused by inherent defects excepted).
  </p>

  <div class="section-title">10.</div>
  <p>
    業主須保養及適當維修物業內各主要結構部份(包括主要的排污渠、喉管和電線)。唯業主須在收到租客的書面要求後才會有責任在合理時限內將有關損壞維修妥當。<br>
    The Landlord shall keep and maintain the structural parts of the Premises including the main drains, pipes and cables in proper state of repair provided that the Landlord's liability shall not be incurred unless and until written notice of any defect or want of repair has been given by the Tenant to the Landlord and the Landlord shall have failed to take reasonable steps to repair and remedy the same after the lapse of a reasonable time from the date of service of such notice.
  </p>

  <div class="section-title">11.</div>
  <p>業主負責繳付有關該物業的物業稅。<br>The Landlord shall pay the Property Tax payable in respect of the Premises.</p>

  <div class="section-title">12.</div>
  <p>業主及租客各負責屬此合約一式兩份的印花稅一半費用。<br>The Stamp Duty payable on this Agreement in duplicate shall be borne by the Landlord and the Tenant in equal shares.</p>

  <div class="section-title">13.</div>
  <p>業主及租客雙方同意遵守附表二的附加條件(如有)。<br>The Landlord and the Tenant agree to be bound by the additional terms and conditions in Schedule II (if any).</p>

  <div class="section-title">14.</div>
  <p>此合約內的英文本與中文本存有差異時，將以英文本為準。<br>If there is any conflict between the English version and the Chinese version in this Agreement, the English version shall prevail.</p>

  <h2>附表一 Schedule I</h2>
  <table class="schedule-i">
    <tr><th>物業地址<br>Premises Address</th><td>${addressChinese}<br>${addressEnglish}</td></tr>
    ${carParkRow}
    <tr>
      <th>業主 Landlord</th>
      <td>
        <strong>名 Name</strong> ${landlordDisplayName}<br>
        <strong>聯絡地址 Address</strong> ${landlordAddress}<br>
        <strong>身份證/商業登記證號碼 HK ID / BR No.</strong> ${landlordHkid}<br>
        <strong>電話 Phone</strong> ${landlordPhone}
      </td>
    </tr>
    <tr>
      <th>租客 Tenant</th>
      <td>
        <strong>名 Name</strong> ${lease.tenantRef.nameChinese} ${lease.tenantRef.nameEnglish}<br>
        <strong>聯絡地址 Address</strong> ${tenantAddress}<br>
        <strong>身份證/商業登記證號碼 HK ID / BR No.</strong> ${tenantHkid}<br>
        <strong>電話 Phone</strong> ${tenantPhone}<br>
        <strong>Email</strong> ${tenantEmail}
      </td>
    </tr>
    <tr>
      <th>租期 Term</th>
      <td>
        由 From ${termFrom} 至 To ${termTo} (包括首尾兩天) (both days inclusive)
      </td>
    </tr>
    <tr>
      <th>每月租金 Rent<br>保證金 Deposit</th>
      <td>
        每月租金,港幣 Rent Per Month, HKD ${printMoney(rent)}<br>
        保證金,港幣 Security Deposit, HKD ${printMoney(deposit)}
      </td>
    </tr>
  </table>

  <h2>附表二 Schedule II</h2>
  <p><strong>1.</strong> 租客除將該物業作住宅用途外，不可將物業或其任何部份作其他用途。<br>The Tenant shall not use or permit to be used the Premises or any part thereof for any purpose other than for RESIDENTIAL purpose only.</p>

  <p><strong>2.</strong> 各項費用由何方負責 Responsibility for charges:</p>
  <table>
    <thead>
      <tr><th>項目 Item</th><th>負責 Responsible party</th></tr>
    </thead>
    <tbody>${feeTableRows}</tbody>
  </table>

  ${applianceSection}
  ${rentFreeSection}
  ${earlyTermSection}
  ${bankSection}
  ${remarksSection}

  ${schedule3Section}

  <div class="sign-row">
    <div class="sign-block">
      <p><strong>業主確認接受這合約內所有條款的約束：</strong><br>Confirmed and accepted all the terms and conditions herein by the Landlord:</p>
      ${receiptBlocks}
      <p style="margin-top:24px;">簽署 Signed by the Landlord: _________________________</p>
      <p><strong>身份證/商業登記證號碼 HK ID / BR No.</strong> ${landlordHkid}</p>
      <p style="margin-top:12px;">日期 Date: _________________________</p>
    </div>
    <div class="sign-block">
      <p><strong>租客確認接受這合約內所有條款的約束：</strong><br>Confirmed and accepted all the terms and conditions herein by the Tenant:</p>
      ${keysBlock}
      <p style="margin-top:24px;">簽署 Signed by the Tenant: _________________________</p>
      <p><strong>身份證/商業登記證號碼 HK ID / BR No.</strong> ${tenantHkid}</p>
      <p style="margin-top:12px;">日期 Date: _________________________</p>
    </div>
  </div>

</div>
<div id="lease-print-sheets" class="lease-print-sheets" aria-hidden="true"></div>
<div class="print-footer-screen" aria-hidden="true">
  <span>租約編號 Lease No.: ${leaseNo}</span>
  <span>頁 Page（列印時自動編號）</span>
</div>
</body>
</html>`;
}