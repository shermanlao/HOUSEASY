/** Owner bank account fields stored on Payment (one row per owner account UI). */

export type OwnerBankFields = {
  bank: string | null;
  account: string | null;
  beneficiaryNameChinese: string | null;
  beneficiaryNameEnglish: string | null;
};

export function ownerBankFieldsFromInput(data: {
  bank?: string | null;
  account?: string | null;
  beneficiaryNameChinese?: string | null;
  beneficiaryNameEnglish?: string | null;
}): OwnerBankFields {
  const trim = (v: string | null | undefined) => {
    const t = (v ?? '').trim();
    return t || null;
  };
  return {
    bank: trim(data.bank),
    account: trim(data.account),
    beneficiaryNameChinese: trim(data.beneficiaryNameChinese),
    beneficiaryNameEnglish: trim(data.beneficiaryNameEnglish),
  };
}

export function ownerBankFieldsHaveContent(fields: OwnerBankFields): boolean {
  return Boolean(fields.bank || fields.account || fields.beneficiaryNameChinese || fields.beneficiaryNameEnglish);
}