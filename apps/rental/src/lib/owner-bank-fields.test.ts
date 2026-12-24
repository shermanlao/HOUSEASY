import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ownerBankFieldsFromInput,
  ownerBankFieldsHaveContent,
} from '@/lib/owner-bank-fields';

describe('owner bank fields', () => {
  it('trims and nulls empty strings', () => {
    const fields = ownerBankFieldsFromInput({
      bank: '  HSBC ',
      account: '',
      beneficiaryNameChinese: ' 陳 ',
      beneficiaryNameEnglish: undefined,
    });
    assert.equal(fields.bank, 'HSBC');
    assert.equal(fields.account, null);
    assert.equal(fields.beneficiaryNameChinese, '陳');
    assert.equal(fields.beneficiaryNameEnglish, null);
    assert.equal(ownerBankFieldsHaveContent(fields), true);
  });

  it('reports empty when all fields blank', () => {
    const fields = ownerBankFieldsFromInput({
      bank: '   ',
      account: null,
    });
    assert.equal(ownerBankFieldsHaveContent(fields), false);
  });
});