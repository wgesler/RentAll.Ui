/** Accounting > Reports > Number: what Number (EasyPay) processed for an office, read live from Number. */
export type NumberReportKind = 'numberTransactions' | 'numberAchReturns' | 'numberSettlements';

export const NumberReportKinds: { kind: NumberReportKind; label: string }[] = [
  { kind: 'numberTransactions', label: 'Transactions' },
  { kind: 'numberAchReturns', label: 'ACH Returns' },
  { kind: 'numberSettlements', label: 'Settlements' }
];

export function isNumberReportKind(kind: string | null | undefined): kind is NumberReportKind {
  return NumberReportKinds.some(option => option.kind === kind);
}

/** Number's transaction status codes (query variable B). */
export const NumberTransactionStatusOptions: { value: number; label: string }[] = [
  { value: -1, label: 'All' },
  { value: 1, label: 'Open' },
  { value: 2, label: 'Settled' },
  { value: 3, label: 'Failed' },
  { value: 4, label: 'Returned' },
  { value: 5, label: 'Void' }
];

export type NumberTransactionKindFilter = 'All' | 'Card' | 'ACH';

export const NumberTransactionKindOptions: { value: NumberTransactionKindFilter; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Card', label: 'Card' },
  { value: 'ACH', label: 'ACH' }
];

/** The reports read Number live: keep a run to 31 days. */
export const NumberReportMaxDays = 31;

export interface NumberReportRequest {
  officeId: number;
  startDate: string;
  endDate: string;
  status?: number;
  kind?: NumberTransactionKindFilter;
}

export interface NumberTransactionReportRowResponse {
  txId: number;
  kind: string;
  txType: string | null;
  status: string | null;
  createdOn: string | null;
  settledOn: string | null;
  resolvedOn: string | null;
  amount: number;
  surcharge: number;
  isPartialApproval: boolean;
  authorizedAmount: number | null;
  accountHolder: string | null;
  accountLast4: string | null;
  cardType: string | null;
  approvalCode: string | null;
  consentId: number;
  batchNo: number;
  origin: string | null;
  refId: string | null;
  returnReason: string | null;
  paymentId: string | null;
  paymentCode: string | null;
  paymentDate: string | null;
  paymentAmount: number | null;
  paymentIsActive: boolean | null;
  invoiceCodes: string | null;
}

export interface NumberSettlementReportRowResponse {
  id: number;
  batchNo: number;
  amount: number;
  records: number;
  code: string | null;
  settleResponse: string | null;
  batchOpen: string | null;
  batchClose: string | null;
  createdOn: string | null;
  finishedOn: string | null;
  createdBy: string | null;
}

/** A Transactions / ACH Returns table row. */
export interface NumberTransactionReportDisplayRow {
  txId: string;
  kind: string;
  txType: string;
  status: string;
  createdOn: string;
  settledOn: string;
  amount: string;
  amountValue: number;
  surcharge: string;
  surchargeValue: number;
  accountHolder: string;
  account: string;
  approvalCode: string;
  batchNo: string;
  returnReason: string;
  paymentCode: string;
  paymentDate: string;
  invoiceCodes: string;
  /** No RentAll payment, or the payment was deleted: needs a look. */
  needsAttention: boolean;
}

/** A Settlements table row. */
export interface NumberSettlementReportDisplayRow {
  batchNo: string;
  createdOn: string;
  finishedOn: string;
  records: string;
  amount: string;
  amountValue: number;
  code: string;
  settleResponse: string;
}
