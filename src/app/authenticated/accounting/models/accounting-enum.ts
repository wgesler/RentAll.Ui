//#region TransactionType
export enum TransactionType {
  ChargeProrate = 0,
  Payment = 1,
  Deposit = 2,
  SDW = 3,
  Expense = 4,
  CostOfGoodsSold = 5,
  Asset = 6,
  Liability = 7,
  Equity = 8,
  Income = 9,
  ChargeOneTime = 10,
  ChargeOwnerProrate = 11,
  ChargeOwnerOneTime = 12
 }

export const TransactionTypeLabels: { value: TransactionType, label: string }[] = [
  { value: TransactionType.ChargeProrate, label: 'Charge (Prorate)' },
  { value: TransactionType.ChargeOneTime, label: 'Charge (One-Time)' },
  { value: TransactionType.ChargeOwnerProrate, label: 'Charge Owner (Prorate)' },
  { value: TransactionType.ChargeOwnerOneTime, label: 'Charge Owner (One-Time)' },
  { value: TransactionType.Payment, label: 'Payment' },
  { value: TransactionType.Deposit, label: 'Security Deposit' },
  { value: TransactionType.SDW, label: 'SDW' },
  { value: TransactionType.Expense, label: 'Expense' },
  { value: TransactionType.CostOfGoodsSold, label: 'Cost Of Goods Sold' },
  { value: TransactionType.Asset, label: 'Asset' },
  { value: TransactionType.Liability, label: 'Liability' },
  { value: TransactionType.Equity, label: 'Equity' },
  { value: TransactionType.Income, label: 'Income' },
];

export function getTransactionType(transactionTypeId: number | undefined): string {
  if (transactionTypeId === undefined || transactionTypeId === null) return '';
  
  const typeMap: { [key: number]: string } = {
    [TransactionType.ChargeProrate]: 'Charge (Prorate)',
    [TransactionType.Payment]: 'Payment',
    [TransactionType.Deposit]: 'Security Deposit',
    [TransactionType.SDW]: 'SDW',
    [TransactionType.Expense]: 'Expense',
    [TransactionType.CostOfGoodsSold]: 'Cost Of Goods Sold',
    [TransactionType.Asset]: 'Asset',
    [TransactionType.Liability]: 'Liability',
    [TransactionType.Equity]: 'Equity',
    [TransactionType.Income]: 'Income',
    [TransactionType.ChargeOneTime]: 'Charge (One-Time)',
    [TransactionType.ChargeOwnerProrate]: 'Charge Owner (Prorate)',
    [TransactionType.ChargeOwnerOneTime]: 'Charge Owner (One-Time)',
   };
  
  return typeMap[transactionTypeId] || '';
}

export function getTransactionTypeLabel(transactionType: number, transactionTypes?: { value: number, label: string }[]): string {
  if (transactionTypes && transactionTypes.length > 0) {
    const found = transactionTypes.find(t => t.value === transactionType);
    return found?.label || getTransactionType(transactionType);
  }
  return getTransactionType(transactionType) || 'Unknown';
}
//#endregion

//#region SourceType
export enum SourceType {
  Check = 0,
  Deposit = 1,
  Invoice = 2,
  InvoicePayment = 3,
  InvoiceCredit = 4,
  Bill = 5,
  BillPayment = 6,
  BillCredit = 7,
  Receipt = 8,
  CreditMemo = 9,
  Journal = 10,
  Adjustment = 11,
  CreditCard = 12,
  CreditCardCredit = 13,
  CreditCardRefund = 14,
  SecurityDeposit = 15,
  OwnerDistribution = 16,
  Paycheck = 17,
  PayrollLiabilityCheck = 18,
  YtdAdjustment = 19,
  LiabilityAdjustment = 20,
  Transfer = 21,
  WorkOrder = 22,
  Reservation = 23,
  LinensAndTowels = 24,
  OwnerInbound = 25
}

export const SourceTypeCodes: Record<SourceType, string> = {
  [SourceType.Check]: 'CK',
  [SourceType.Deposit]: 'DEP',
  [SourceType.Invoice]: 'INV',
  [SourceType.InvoicePayment]: 'PAY',
  [SourceType.InvoiceCredit]: 'PAY',
  [SourceType.Bill]: 'BILL',
  [SourceType.BillPayment]: 'BPAY',
  [SourceType.BillCredit]: 'BCRD',
  [SourceType.Receipt]: 'REC',
  [SourceType.CreditMemo]: 'CMEM',
  [SourceType.Journal]: 'JRN',
  [SourceType.Adjustment]: 'ADJ',
  [SourceType.CreditCard]: 'CC',
  [SourceType.CreditCardCredit]: 'CCC',
  [SourceType.CreditCardRefund]: 'CCRF',
  [SourceType.SecurityDeposit]: 'SDEP',
  [SourceType.OwnerDistribution]: 'ODIS',
  [SourceType.Paycheck]: 'PAY',
  [SourceType.PayrollLiabilityCheck]: 'PLB',
  [SourceType.YtdAdjustment]: 'YADJ',
  [SourceType.LiabilityAdjustment]: 'LADJ',
  [SourceType.Transfer]: 'TRAN',
  [SourceType.WorkOrder]: 'WO',
  [SourceType.Reservation]: 'RES',
  [SourceType.LinensAndTowels]: 'LIN',
  [SourceType.OwnerInbound]: 'OIN',
};

export const SourceTypeLabels: { value: SourceType, label: string }[] = [
  { value: SourceType.Check, label: 'Check' },
  { value: SourceType.Deposit, label: 'Deposit' },
  { value: SourceType.Invoice, label: 'Invoice' },
  { value: SourceType.InvoicePayment, label: 'Invoice Payment' },
  { value: SourceType.InvoiceCredit, label: 'Invoice Credit' },
  { value: SourceType.Bill, label: 'Bill' },
  { value: SourceType.BillPayment, label: 'Bill Payment' },
  { value: SourceType.BillCredit, label: 'Bill Credit' },
  { value: SourceType.Receipt, label: 'Sales Receipt' },
  { value: SourceType.CreditMemo, label: 'Credit Memo' },
  { value: SourceType.Journal, label: 'Journal' },
  { value: SourceType.Adjustment, label: 'Adjustment' },
  { value: SourceType.CreditCard, label: 'Credit Card' },
  { value: SourceType.CreditCardCredit, label: 'Credit Card Credit' },
  { value: SourceType.CreditCardRefund, label: 'Credit Card Refund' },
  { value: SourceType.SecurityDeposit, label: 'Security Deposit' },
  { value: SourceType.OwnerDistribution, label: 'Owner Distribution' },
  { value: SourceType.Paycheck, label: 'Paycheck' },
  { value: SourceType.PayrollLiabilityCheck, label: 'Payroll Liability Check' },
  { value: SourceType.YtdAdjustment, label: 'YTD Adjustment' },
  { value: SourceType.LiabilityAdjustment, label: 'Liability Adjustment' },
  { value: SourceType.Transfer, label: 'Transfer' },
  { value: SourceType.WorkOrder, label: 'Work Order' },
  { value: SourceType.Reservation, label: 'Reservation' },
  { value: SourceType.LinensAndTowels, label: 'Linens & Towels' },
  { value: SourceType.OwnerInbound, label: 'Owner Inbound' },
];

export function getSourceTypeCode(sourceTypeId: number | undefined | null): string {
  if (sourceTypeId === undefined || sourceTypeId === null) {
    return '';
  }

  return SourceTypeCodes[sourceTypeId as SourceType] ?? '';
}

export function isJournalEntrySourceNavigable(sourceTypeId: number | undefined | null): boolean {
  if (sourceTypeId == null) {
    return false;
  }

  return [
    SourceType.Invoice,
    SourceType.InvoicePayment,
    SourceType.Bill,
    SourceType.BillPayment,
    SourceType.Receipt
  ].includes(sourceTypeId);
}

export function getSourceTypeLabel(sourceTypeId: number | undefined | null, sourceTypes?: { value: number, label: string }[]): string {
  if (sourceTypeId === undefined || sourceTypeId === null) {
    return '';
  }

  const options = sourceTypes?.length ? sourceTypes : SourceTypeLabels;
  return options.find(type => type.value === sourceTypeId)?.label ?? '';
}
//#endregion

//#region AccountType
export enum AccountType {
  Bank = 0,
  AccountsReceivable = 1,
  OtherCurrentAsset = 2,
  FixedAsset = 3,
  OtherAsset = 4,
  AccountsPayable = 5,
  CreditCard = 6,
  OtherCurrentLiability = 7,
  LongTermLiability = 8,
  Equity = 9,
  Income = 10,
  CostOfGoodsSold = 11,
  Expense = 12,
  OtherIncome = 13,
  OtherExpense = 14,
  Taxes = 15
}

export const AccountTypeLabels: { value: AccountType; label: string }[] = [
  { value: AccountType.Bank, label: 'Bank' },
  { value: AccountType.AccountsReceivable, label: 'Accounts Receivable' },
  { value: AccountType.OtherCurrentAsset, label: 'Other Current Asset' },
  { value: AccountType.FixedAsset, label: 'Fixed Asset' },
  { value: AccountType.OtherAsset, label: 'Other Asset' },
  { value: AccountType.AccountsPayable, label: 'Accounts Payable' },
  { value: AccountType.CreditCard, label: 'Credit Card' },
  { value: AccountType.OtherCurrentLiability, label: 'Other Current Liability' },
  { value: AccountType.LongTermLiability, label: 'Long Term Liability' },
  { value: AccountType.Equity, label: 'Equity' },
  { value: AccountType.Income, label: 'Income' },
  { value: AccountType.CostOfGoodsSold, label: 'Cost of Goods Sold' },
  { value: AccountType.Expense, label: 'Expense' },
  { value: AccountType.OtherIncome, label: 'Other Income' },
  { value: AccountType.OtherExpense, label: 'Other Expense' },
  { value: AccountType.Taxes, label: 'Taxes' },
];

export function isCreditNormalAccountType(accountTypeId: number | undefined | null): boolean {
  if (accountTypeId === undefined || accountTypeId === null) {
    return false;
  }

  return accountTypeId === AccountType.AccountsPayable
    || accountTypeId === AccountType.CreditCard
    || accountTypeId === AccountType.OtherCurrentLiability
    || accountTypeId === AccountType.LongTermLiability
    || accountTypeId === AccountType.Equity
    || accountTypeId === AccountType.Income
    || accountTypeId === AccountType.OtherIncome;
}

export function getAccountType(accountTypeId: number | undefined | null): string {
  if (accountTypeId === undefined || accountTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [AccountType.Bank]: 'Bank',
    [AccountType.AccountsReceivable]: 'Accounts Receivable',
    [AccountType.OtherCurrentAsset]: 'Other Current Asset',
    [AccountType.FixedAsset]: 'Fixed Asset',
    [AccountType.OtherAsset]: 'Other Asset',
    [AccountType.AccountsPayable]: 'Accounts Payable',
    [AccountType.CreditCard]: 'Credit Card',
    [AccountType.OtherCurrentLiability]: 'Other Current Liability',
    [AccountType.LongTermLiability]: 'Long Term Liability',
    [AccountType.Equity]: 'Equity',
    [AccountType.Income]: 'Income',
    [AccountType.CostOfGoodsSold]: 'Cost of Goods Sold',
    [AccountType.Expense]: 'Expense',
    [AccountType.OtherIncome]: 'Other Income',
    [AccountType.OtherExpense]: 'Other Expense',
    [AccountType.Taxes]: 'Taxes',
  };

  return typeMap[accountTypeId] || '';
}

export function getAccountTypes(): { value: number; label: string }[] {
  return AccountTypeLabels.map(({ value, label }) => ({ value, label }));
}

export function getAccountTypeLabel(accountTypeId: number, accountTypes?: { value: number; label: string }[]): string {
  if (accountTypes && accountTypes.length > 0) {
    const found = accountTypes.find(t => t.value === accountTypeId);
    return found?.label || getAccountType(accountTypeId);
  }
  return getAccountType(accountTypeId) || 'Unknown';
}
//#endregion

//#region PaymentIntegrationType
export enum PaymentIntegrationType {
  None = 0,
  Number = 1,
  Stripe = 2
}

export const PaymentIntegrationTypeLabels: { value: PaymentIntegrationType; label: string }[] = [
  { value: PaymentIntegrationType.None, label: 'None' },
  { value: PaymentIntegrationType.Number, label: 'Number' },
  { value: PaymentIntegrationType.Stripe, label: 'Stripe' }
];
//#endregion

//#region InvoiceMethod
export enum InvoiceMethod {
  Create = 0,
  Download = 1,
  Email = 2,
  Print = 3
}

export const InvoiceMethodLabels: { value: InvoiceMethod; label: string }[] = [
  { value: InvoiceMethod.Create, label: 'Create' },
  { value: InvoiceMethod.Download, label: 'Download' },
  { value: InvoiceMethod.Email, label: 'Email' },
  { value: InvoiceMethod.Print, label: 'Print' }
];

export function getInvoiceMethod(invoiceMethodId: number | undefined | null): string {
  if (invoiceMethodId === undefined || invoiceMethodId === null) {
    return '';
  }

  const typeMap: Record<number, string> = {
    [InvoiceMethod.Create]: 'Create',
    [InvoiceMethod.Download]: 'Download',
    [InvoiceMethod.Email]: 'Email',
    [InvoiceMethod.Print]: 'Print'
  };

  return typeMap[invoiceMethodId] || '';
}

export function getInvoiceMethods(): { value: number; label: string }[] {
  return InvoiceMethodLabels.map(({ value, label }) => ({ value, label }));
}

export function normalizeInvoiceMethodId(invoiceMethodId: number | null | undefined): InvoiceMethod {
  if (invoiceMethodId === null || invoiceMethodId === undefined || Number.isNaN(invoiceMethodId)) {
    return InvoiceMethod.Create;
  }

  return invoiceMethodId as InvoiceMethod;
}
//#endregion

//#region Currency
export enum Currency {
  Usd = 0,
  Cad = 1,
  Eur = 2,
  Gbp = 3,
  Mxn = 4,
  Aud = 5
}

export const CurrencyLabels: { value: Currency; label: string }[] = [
  { value: Currency.Usd, label: 'USD - US Dollar' },
  { value: Currency.Cad, label: 'CAD - Canadian Dollar' },
  { value: Currency.Eur, label: 'EUR - Euro' },
  { value: Currency.Gbp, label: 'GBP - British Pound' },
  { value: Currency.Mxn, label: 'MXN - Mexican Peso' },
  { value: Currency.Aud, label: 'AUD - Australian Dollar' }
];

export function getCurrency(currencyId: number | undefined | null): string {
  if (currencyId === undefined || currencyId === null) {
    return '';
  }

  const typeMap: Record<number, string> = {
    [Currency.Usd]: 'USD - US Dollar',
    [Currency.Cad]: 'CAD - Canadian Dollar',
    [Currency.Eur]: 'EUR - Euro',
    [Currency.Gbp]: 'GBP - British Pound',
    [Currency.Mxn]: 'MXN - Mexican Peso',
    [Currency.Aud]: 'AUD - Australian Dollar'
  };

  return typeMap[currencyId] || '';
}

export function getCurrencies(): { value: number; label: string }[] {
  return CurrencyLabels.map(({ value, label }) => ({ value, label }));
}

/** The symbol printed before an amount in the given currency (US dollars when unknown). */
export function getCurrencySymbol(currencyId: number | undefined | null): string {
  const symbolMap: Record<number, string> = {
    [Currency.Usd]: '$',
    [Currency.Cad]: 'CA$',
    [Currency.Eur]: '€',
    [Currency.Gbp]: '£',
    [Currency.Mxn]: 'MX$',
    [Currency.Aud]: 'A$'
  };

  return currencyId == null ? '$' : (symbolMap[currencyId] || '$');
}
//#endregion

//#region Perspective
/** Matches Maintenance.ReceiptType / WorkOrderType for Tenant, Owner, Company. System is internal-only. */
export enum Perspective {
  Tenant = 0,
  Owner = 1,
  Company = 2,
  System = 3
}

export const PerspectiveLabels: { value: Perspective; label: string }[] = [
  { value: Perspective.Tenant, label: 'Tenant' },
  { value: Perspective.Owner, label: 'Owner' },
  { value: Perspective.Company, label: 'Company' },
];

export function getPerspective(perspectiveId: number | undefined | null): string {
  if (perspectiveId === undefined || perspectiveId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [Perspective.Tenant]: 'Tenant',
    [Perspective.Owner]: 'Owner',
    [Perspective.Company]: 'Company',
    [Perspective.System]: 'System',
  };

  return typeMap[perspectiveId] || '';
}

export function getPerspectives(): { value: number; label: string }[] {
  return PerspectiveLabels.map(({ value, label }) => ({ value, label }));
}

export function getPerspectiveLabel(
  perspectiveId: number | undefined | null,
  perspectives?: { value: number; label: string }[]
): string {
  if (perspectiveId === undefined || perspectiveId === null) {
    return '';
  }

  if (perspectives && perspectives.length > 0) {
    const found = perspectives.find(p => p.value === perspectiveId);
    return found?.label || getPerspective(perspectiveId);
  }

  return getPerspective(perspectiveId);
}
//#endregion

//#region JournalEntryKind
export enum JournalEntryKind {
  Manual = 0,
  OpeningBalanceSheet = 1,
  RetainedEarnings = 2,
  Charge = 11,
  OwnerExpected = 12,
  Payment = 13,
  PrePaymentReceive = 14,
  PrePaymentApply = 15,
  OwnerActual = 16,
  SecurityDepositActual = 17,
  SecurityDepositWaiverActual = 18,
  FeesActual = 19,
  Bill = 20,
  BillPayment = 21,
  Receipt = 22,
  OwnerUtility = 23,
  CrossOfficeCreditCard = 24,
  Deposit = 30,
  Transfer = 40,
  Expense = 50,
  OwnerTransfer = 51,
  DepartureFee = 60,
  SecurityDepositReturn = 61,
  SecurityDepositTransfer = 62,
  LinenTowelFee = 70,
  LinenTowelUnusedReversal = 71
}

export const JournalEntryKindLabels: { value: JournalEntryKind; label: string }[] = [
  { value: JournalEntryKind.Manual, label: 'Manual' },
  { value: JournalEntryKind.OpeningBalanceSheet, label: 'Opening Balance Sheet' },
  { value: JournalEntryKind.RetainedEarnings, label: 'Retained Earnings' },
  { value: JournalEntryKind.Charge, label: 'Invoice Charge' },
  { value: JournalEntryKind.OwnerExpected, label: 'Owner Expected' },
  { value: JournalEntryKind.Payment, label: 'Invoice Payment' },
  { value: JournalEntryKind.PrePaymentReceive, label: 'Pre-Payment Receive' },
  { value: JournalEntryKind.PrePaymentApply, label: 'Pre-Payment Apply' },
  { value: JournalEntryKind.OwnerActual, label: 'Owner Actual' },
  { value: JournalEntryKind.SecurityDepositActual, label: 'Security Deposit Actual' },
  { value: JournalEntryKind.SecurityDepositWaiverActual, label: 'Security Deposit Waiver Actual' },
  { value: JournalEntryKind.FeesActual, label: 'Fees Actual' },
  { value: JournalEntryKind.Bill, label: 'Bill' },
  { value: JournalEntryKind.BillPayment, label: 'Bill Payment' },
  { value: JournalEntryKind.Receipt, label: 'Receipt' },
  { value: JournalEntryKind.OwnerUtility, label: 'Owner Utility' },
  { value: JournalEntryKind.CrossOfficeCreditCard, label: 'Cross-Office Credit Card' },
  { value: JournalEntryKind.Expense, label: 'Work Order Expense' },
  { value: JournalEntryKind.OwnerTransfer, label: 'Owner Transfer' },
  { value: JournalEntryKind.Deposit, label: 'Deposit' },
  { value: JournalEntryKind.Transfer, label: 'Transfer' },
  { value: JournalEntryKind.DepartureFee, label: 'Departure Fee' },
  { value: JournalEntryKind.SecurityDepositReturn, label: 'Security Deposit Return' },
  { value: JournalEntryKind.SecurityDepositTransfer, label: 'Security Deposit Transfer' },
  { value: JournalEntryKind.LinenTowelFee, label: 'Linen & Towel Fee' },
  { value: JournalEntryKind.LinenTowelUnusedReversal, label: 'Linen & Towel Unused Reversal' },
];

export function getJournalEntryKind(journalEntryKindId: number | undefined | null): string {
  if (journalEntryKindId === undefined || journalEntryKindId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [JournalEntryKind.Manual]: 'Manual',
    [JournalEntryKind.OpeningBalanceSheet]: 'Opening Balance Sheet',
    [JournalEntryKind.RetainedEarnings]: 'Retained Earnings',
    [JournalEntryKind.Charge]: 'Invoice Charge',
    [JournalEntryKind.OwnerExpected]: 'Owner Expected',
    [JournalEntryKind.Payment]: 'Invoice Payment',
    [JournalEntryKind.PrePaymentReceive]: 'Pre-Payment Receive',
    [JournalEntryKind.PrePaymentApply]: 'Pre-Payment Apply',
    [JournalEntryKind.OwnerActual]: 'Owner Actual',
    [JournalEntryKind.SecurityDepositActual]: 'Security Deposit Actual',
    [JournalEntryKind.SecurityDepositWaiverActual]: 'Security Deposit Waiver Actual',
    [JournalEntryKind.FeesActual]: 'Fees Actual',
    [JournalEntryKind.Bill]: 'Bill',
    [JournalEntryKind.BillPayment]: 'Bill Payment',
    [JournalEntryKind.Receipt]: 'Receipt',
    [JournalEntryKind.OwnerUtility]: 'Owner Utility',
    [JournalEntryKind.CrossOfficeCreditCard]: 'Cross-Office Credit Card',
    [JournalEntryKind.Expense]: 'Work Order Expense',
    [JournalEntryKind.OwnerTransfer]: 'Owner Transfer',
    [JournalEntryKind.Deposit]: 'Deposit',
    [JournalEntryKind.Transfer]: 'Transfer',
    [JournalEntryKind.DepartureFee]: 'Departure Fee',
    [JournalEntryKind.SecurityDepositReturn]: 'Security Deposit Return',
    [JournalEntryKind.SecurityDepositTransfer]: 'Security Deposit Transfer',
    [JournalEntryKind.LinenTowelFee]: 'Linen & Towel Fee',
    [JournalEntryKind.LinenTowelUnusedReversal]: 'Linen & Towel Unused Reversal',
  };

  return typeMap[journalEntryKindId] || '';
}

export function getJournalEntryKinds(): { value: number; label: string }[] {
  return JournalEntryKindLabels.map(({ value, label }) => ({ value, label }));
}

export function getJournalEntryKindLabel(
  journalEntryKindId: number | undefined | null,
  journalEntryKinds?: { value: number; label: string }[]
): string {
  if (journalEntryKindId === undefined || journalEntryKindId === null) {
    return '';
  }

  if (journalEntryKinds && journalEntryKinds.length > 0) {
    const found = journalEntryKinds.find(kind => kind.value === journalEntryKindId);
    return found?.label || getJournalEntryKind(journalEntryKindId);
  }

  return getJournalEntryKind(journalEntryKindId);
}

export function isManualJournalEntry(
  sourceTypeId: number | undefined | null,
  journalEntryKindId: number | undefined | null
): boolean {
  return sourceTypeId === SourceType.Journal
    && Number(journalEntryKindId ?? JournalEntryKind.Manual) === JournalEntryKind.Manual;
}

/** GL-editable journal entries: Manual, Opening Balance Sheet, and Retained Earnings (Source = Journal). */
export function isUserEditableJournalEntry(
  sourceTypeId: number | undefined | null,
  journalEntryKindId: number | undefined | null
): boolean {
  if (sourceTypeId !== SourceType.Journal) {
    return false;
  }

  const kind = Number(journalEntryKindId ?? JournalEntryKind.Manual);
  return kind === JournalEntryKind.Manual
    || kind === JournalEntryKind.OpeningBalanceSheet
    || kind === JournalEntryKind.RetainedEarnings;
}

export function getUserEditableJournalEntryKinds(): { value: number; label: string }[] {
  return JournalEntryKindLabels
    .filter(({ value }) => isUserEditableJournalEntry(SourceType.Journal, value))
    .map(({ value, label }) => ({ value, label }));
}

export function isDeletableManualJournalEntry(
  sourceTypeId: number | undefined | null,
  journalEntryKindId: number | undefined | null,
  postingStatusId: number | undefined | null
): boolean {
  return isManualJournalEntry(sourceTypeId, journalEntryKindId)
    && Number(postingStatusId ?? PostingStatus.Open) === PostingStatus.Open;
}
//#endregion

//#region PostingStatus
export enum PostingStatus {
  Open = 0,
  Posted = 1,
  SoftClosed = 2,
  HardClosed = 3
}

export const PostingStatusLabels: { value: PostingStatus; label: string }[] = [
  { value: PostingStatus.Open, label: 'Open' },
  { value: PostingStatus.Posted, label: 'Posted' },
  { value: PostingStatus.SoftClosed, label: 'Soft Closed' },
  { value: PostingStatus.HardClosed, label: 'Hard Closed' },
];

export function getPostingStatus(postingStatusId: number | undefined | null): string {
  if (postingStatusId === undefined || postingStatusId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [PostingStatus.Open]: 'Open',
    [PostingStatus.Posted]: 'Posted',
    [PostingStatus.SoftClosed]: 'Soft Closed',
    [PostingStatus.HardClosed]: 'Hard Closed',
  };

  return typeMap[postingStatusId] || '';
}

export function getPostingStatuses(): { value: number; label: string }[] {
  return PostingStatusLabels.map(({ value, label }) => ({ value, label }));
}

export function getPostingStatusLabel(
  postingStatusId: number | undefined | null,
  postingStatuses?: { value: number; label: string }[]
): string {
  if (postingStatusId === undefined || postingStatusId === null) {
    return '';
  }

  if (postingStatuses && postingStatuses.length > 0) {
    const found = postingStatuses.find(t => t.value === postingStatusId);
    return found?.label || getPostingStatus(postingStatusId);
  }

  return getPostingStatus(postingStatusId) || 'Unknown';
}

export function isJournalEntryPosted(postingStatusId: number | undefined | null): boolean {
  return postingStatusId === PostingStatus.Posted;
}

export function isJournalEntrySoftClosed(postingStatusId: number | undefined | null): boolean {
  return postingStatusId === PostingStatus.SoftClosed;
}

export function isJournalEntryHardClosed(postingStatusId: number | undefined | null): boolean {
  return postingStatusId === PostingStatus.HardClosed;
}

export type JournalEntryPostingStatusVisual = 'open' | 'posted' | 'softClosed' | 'hardClosed';

export function getJournalEntryPostingStatusVisual(
  postingStatusId: number | undefined | null
): JournalEntryPostingStatusVisual {
  if (isJournalEntryHardClosed(postingStatusId)) {
    return 'hardClosed';
  }

  if (isJournalEntrySoftClosed(postingStatusId)) {
    return 'softClosed';
  }

  if (isJournalEntryPosted(postingStatusId)) {
    return 'posted';
  }

  return 'open';
}
//#endregion

//#region PaymentType
export enum PaymentType {
  Check = 0,
  Ach = 1,
  Eft = 2,
  OnlineBanking = 3,
  WireTransfer = 4,
  CreditCard = 5,
  CreditCardRefund = 6,
  SecurityDeposit = 7
}

export const PaymentTypeLabels: { value: PaymentType; label: string }[] = [
  { value: PaymentType.Check, label: 'Check' },
  { value: PaymentType.Ach, label: 'ACH' },
  { value: PaymentType.Eft, label: 'EFT' },
  { value: PaymentType.OnlineBanking, label: 'Online banking' },
  { value: PaymentType.WireTransfer, label: 'Wire transfer' },
  { value: PaymentType.CreditCard, label: 'Credit Card' },
  { value: PaymentType.CreditCardRefund, label: 'Credit Card Refund' },
  { value: PaymentType.SecurityDeposit, label: 'Security Deposit' },
];

export function getPaymentType(paymentTypeId: number | undefined | null): string {
  if (paymentTypeId === undefined || paymentTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [PaymentType.Check]: 'Check',
    [PaymentType.Ach]: 'ACH',
    [PaymentType.Eft]: 'EFT',
    [PaymentType.OnlineBanking]: 'Online banking',
    [PaymentType.WireTransfer]: 'Wire transfer',
    [PaymentType.CreditCard]: 'Credit Card',
    [PaymentType.CreditCardRefund]: 'Credit Card Refund',
    [PaymentType.SecurityDeposit]: 'Security Deposit',
  };

  return typeMap[paymentTypeId] || '';
}

export function getPaymentTypes(): { value: number; label: string }[] {
  return PaymentTypeLabels.map(({ value, label }) => ({ value, label }));
}

export function getPaymentTypeLabel(
  paymentTypeId: number | undefined | null,
  paymentTypes?: { value: number; label: string }[]
): string {
  if (paymentTypeId === undefined || paymentTypeId === null) {
    return '';
  }

  const options = paymentTypes?.length ? paymentTypes : PaymentTypeLabels;
  return options.find(type => type.value === paymentTypeId)?.label ?? getPaymentType(paymentTypeId);
}
//#endregion

//#region PaymentKind
export enum PaymentKind {
  Invoice = 0,
  Bill = 1,
  OwnerOutbound = 2,
  OwnerInbound = 3
}

export const PaymentKindLabels: { value: PaymentKind; label: string }[] = [
  { value: PaymentKind.Invoice, label: 'Invoice' },
  { value: PaymentKind.Bill, label: 'Bill' },
  { value: PaymentKind.OwnerOutbound, label: 'Owner Outbound' },
  { value: PaymentKind.OwnerInbound, label: 'Owner Inbound' },
];

export function getPaymentKind(paymentKindId: number | undefined | null): string {
  if (paymentKindId === undefined || paymentKindId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [PaymentKind.Invoice]: 'Invoice',
    [PaymentKind.Bill]: 'Bill',
    [PaymentKind.OwnerOutbound]: 'Owner Outbound',
    [PaymentKind.OwnerInbound]: 'Owner Inbound',
  };

  return typeMap[paymentKindId] || '';
}
//#endregion

//#region Class
export enum Class {
  TotalOnly = 0,
  Month = 1,
  Quarter = 2,
  Year = 3,
  Customer = 4,
  Vendor = 5,
  Employee = 6,
  OtherName = 7,
  Class = 8,
  Item = 9,
  CustomerJob = 10,
  Account = 11
}

export const ClassLabels: { value: Class; label: string }[] = [
  { value: Class.TotalOnly, label: 'Total Only' },
  { value: Class.Month, label: 'Month' },
  { value: Class.Quarter, label: 'Quarter' },
  { value: Class.Year, label: 'Year' },
  { value: Class.Class, label: 'Property' },
  { value: Class.CustomerJob, label: 'Reservation' },
  { value: Class.Customer, label: 'Customer' },
  { value: Class.Vendor, label: 'Vendor' },
  { value: Class.Employee, label: 'Employee' },
  { value: Class.Account, label: 'Account' },
];

export function getClass(classId: number | undefined | null): string {
  if (classId === undefined || classId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [Class.TotalOnly]: 'Total Only',
    [Class.Month]: 'Month',
    [Class.Quarter]: 'Quarter',
    [Class.Year]: 'Year',
    [Class.Customer]: 'Customer',
    [Class.Vendor]: 'Vendor',
    [Class.Employee]: 'Employee',
    [Class.OtherName]: 'Other Name',
    [Class.Class]: 'Property',
    [Class.Item]: 'Item',
    [Class.CustomerJob]: 'Reservation',
    [Class.Account]: 'Account',
  };

  return typeMap[classId] || '';
}

export function getClasses(): { value: number; label: string }[] {
  return ClassLabels.map(({ value, label }) => ({ value, label }));
}

export function getClassLabel(
  classId: number | undefined | null,
  classes?: { value: number; label: string }[]
): string {
  if (classId === undefined || classId === null) {
    return '';
  }

  const options = classes?.length ? classes : ClassLabels;
  return options.find(type => type.value === classId)?.label ?? getClass(classId);
}
//#endregion

//#region LedgerLineUnit
/** What an invoice line's Quantity counts (Accounting.LedgerLineUnit). None is a flat line: Quantity 1 × Rate. */
export enum LedgerLineUnit {
  None = 0,
  Night = 1,
  Day = 2,
  Week = 3,
  EveryOtherWeek = 4,
  Month = 5,
  Quarter = 6,
  HalfYear = 7,
  Year = 8,
  Visit = 9,
  /** Days out of a 30-day month: Rate is the monthly rate, Amount = Rate × Quantity ÷ 30. */
  ProratedDay = 10
}

export const LedgerLineUnitLabels: { value: LedgerLineUnit; label: string }[] = [
  { value: LedgerLineUnit.None, label: 'None' },
  { value: LedgerLineUnit.Night, label: 'Night' },
  { value: LedgerLineUnit.Day, label: 'Day' },
  { value: LedgerLineUnit.Week, label: 'Week' },
  { value: LedgerLineUnit.EveryOtherWeek, label: 'Every Other Week' },
  { value: LedgerLineUnit.Month, label: 'Month' },
  { value: LedgerLineUnit.Quarter, label: 'Quarter' },
  { value: LedgerLineUnit.HalfYear, label: 'Half Year' },
  { value: LedgerLineUnit.Year, label: 'Year' },
  { value: LedgerLineUnit.Visit, label: 'Visit' },
  { value: LedgerLineUnit.ProratedDay, label: 'Prorated Day' }
];

export function getLedgerLineUnit(unitId: number | undefined | null): string {
  return LedgerLineUnitLabels.find(item => item.value === unitId)?.label ?? '';
}

export function getLedgerLineUnits(): { value: number; label: string }[] {
  return LedgerLineUnitLabels.map(({ value, label }) => ({ value, label }));
}
//#endregion

//#region ChargeGrouping
/** How a client's charges are grouped when billed (Accounting.ChargeGrouping). */
export enum ChargeGrouping {
  Invoice = 0,
  Reservation = 1,
  Client = 2
}

export const ChargeGroupingLabels: { value: ChargeGrouping; label: string }[] = [
  { value: ChargeGrouping.Invoice, label: 'Invoice' },
  { value: ChargeGrouping.Reservation, label: 'Reservation' },
  { value: ChargeGrouping.Client, label: 'Client' }
];

export function getChargeGrouping(chargeGroupingId: number | undefined | null): string {
  return ChargeGroupingLabels.find(item => item.value === chargeGroupingId)?.label ?? '';
}

export function getChargeGroupings(): { value: number; label: string }[] {
  return ChargeGroupingLabels.map(({ value, label }) => ({ value, label }));
}
//#endregion
