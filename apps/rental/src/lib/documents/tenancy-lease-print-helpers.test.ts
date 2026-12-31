import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildApplianceTableRows,
  formatLeaseBankAccountsHtml,
  partitionInventoryForAppliances,
  resolveLandlordDisplayNameFromOwners,
} from './tenancy-lease-print-helpers';
import { PRINT_UNDERLINE_HTML } from './tenancy-print-format';

describe('tenancy lease print helpers', () => {
  it('uses property owner display name only for Schedule I', () => {
    const name = resolveLandlordDisplayNameFromOwners([
      {
        userId: 'b',
        user: { name: '4 TECH ILLUMINATION LIMITED' },
      },
    ]);
    assert.equal(name, '4 TECH ILLUMINATION LIMITED');
  });

  it('formats bank details on labeled lines', () => {
    const html = formatLeaseBankAccountsHtml([
      {
        bank: 'The Hongkong and Shanghai Banking Corporation Limited',
        account: '656655941833',
        beneficiaryNameChinese: '李業主',
        beneficiaryNameEnglish: '4 TECH ILLUMINATION LIMITED',
      },
    ]);
    assert.ok(html.includes('銀行 Bank：'));
    assert.ok(html.includes('戶口號碼 Account No.：'));
    assert.ok(html.includes('收款人 Payee：'));
    assert.ok(html.includes('lease-no-split'));
    assert.ok(html.includes('656655941833'));
    assert.ok(html.includes('李業主'));
    assert.ok(html.includes('4 TECH ILLUMINATION LIMITED'));
    assert.ok(!html.match(/656655941833 4 TECH/), 'must not join fields on one line');
  });

  it('shows underline when bank details empty', () => {
    assert.equal(formatLeaseBankAccountsHtml([]), PRINT_UNDERLINE_HTML);
  });

  it('includes preset appliances 抽氣扇 and 熱水爐 in table rows when saved', () => {
    const { applianceCounts } = partitionInventoryForAppliances([
      { name: '抽氣扇', quantity: 2 },
      { name: '熱水爐', quantity: 1 },
      { name: '自訂茶几', quantity: 1 },
    ]);
    const rows = buildApplianceTableRows(applianceCounts);
    const exhaust = rows.find((r) => r.zh === '抽氣扇');
    const heater = rows.find((r) => r.zh === '熱水爐');
    assert.equal(exhaust?.count, 2);
    assert.equal(heater?.count, 1);
    const { otherInventory } = partitionInventoryForAppliances([
      { name: '抽氣扇', quantity: 2 },
      { name: '自訂茶几', quantity: 1 },
    ]);
    assert.equal(otherInventory.length, 1);
    assert.equal(otherInventory[0]?.name, '自訂茶几');
  });
});