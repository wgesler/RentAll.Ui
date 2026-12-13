/** Accounting > Reports > Payment Gateway: what the office's payment gateway processed, read live from the gateway. */
export type PaymentGatewayReportKind = 'paymentGatewayTransactions' | 'paymentGatewayAchReturns' | 'paymentGatewaySettlements';

export const PaymentGatewayReportKinds: { kind: PaymentGatewayReportKind; label: string }[] = [
  { kind: 'paymentGatewayTransactions', label: 'Payment Transactions' },
  { kind: 'paymentGatewayAchReturns', label: 'ACH Returns' },
  { kind: 'paymentGatewaySettlements', label: 'Settlements' }
];

export function isPaymentGatewayReportKind(kind: string | null | undefined): kind is PaymentGatewayReportKind {
  return PaymentGatewayReportKinds.some(option => option.kind === kind);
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

/**
 * Number's transaction statuses (TxSTATUS) as colored text, with the legend shown above the report.
 * HOST / AUTHOK are what Number returns before a transaction settles.
 */
export const NumberTransactionStatusLegend: { statuses: string[]; label: string; color: string }[] = [
  { statuses: ['HOST', 'OPEN'], label: 'Approved, not settled yet', color: 'var(--color-link)' },
  { statuses: ['SETTLED'], label: 'Settled', color: 'var(--color-success)' },
  { statuses: ['AUTHOK'], label: 'Authorization only (no charge, e.g. card saved)', color: 'var(--color-schedule-purple)' },
  { statuses: ['VOID'], label: 'Voided', color: 'var(--color-warning)' },
  { statuses: ['FAILED', 'DECLINED', 'RETURNED'], label: 'Not collected', color: 'var(--color-danger)' },
  { statuses: ['OTHER'], label: 'Any other Number status', color: 'var(--color-info)' }
];

/** ACH Returns: whether Number has resolved the return (its ResolvedOn date), as colored text with its own legend. */
export const NumberAchReturnStatusLegend: { statuses: string[]; label: string; color: string }[] = [
  { statuses: ['UNRESOLVED'], label: 'Returned, not resolved yet', color: 'var(--color-danger)' },
  { statuses: ['RESOLVED'], label: 'Returned and resolved', color: 'var(--color-success)' }
];

/** Settlements: Number's batch code ("A" approved; anything else did not settle), as colored text with its own legend. */
export const NumberSettlementStatusLegend: { statuses: string[]; label: string; color: string }[] = [
  { statuses: ['APPROVED'], label: 'Settled, paid out to the bank', color: 'var(--color-success)' },
  { statuses: ['FAILED'], label: 'Did not settle, not paid out', color: 'var(--color-danger)' }
];

/** Number's batch status codes (Query/BatchLog variable B). */
export const NumberSettlementStatusOptions: { value: number; label: string }[] = [
  { value: -1, label: 'All' },
  { value: 2, label: 'Approved' },
  { value: 1, label: 'Failed' }
];

/** Every status has a color: one not in the legend uses the legend's "other" color. */
export function getNumberTransactionStatusColor(status: string | null | undefined): string {
  const code = (status || '').trim().toUpperCase();
  return (NumberTransactionStatusLegend.find(entry => entry.statuses.includes(code)) ?? NumberTransactionStatusLegend[NumberTransactionStatusLegend.length - 1]).color;
}

export type PaymentGatewayTransactionKindFilter = 'All' | 'Card' | 'ACH';

export const PaymentGatewayTransactionKindOptions: { value: PaymentGatewayTransactionKindFilter; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Card', label: 'Card' },
  { value: 'ACH', label: 'ACH' }
];

/** The reports read Number live: keep a run to 31 days. */
export const PaymentGatewayReportMaxDays = 31;

export interface PaymentGatewayReportRequest {
  officeId: number;
  startDate: string;
  endDate: string;
  status?: number;
  kind?: PaymentGatewayTransactionKindFilter;
}

export interface PaymentGatewayTransactionReportRowResponse {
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

export interface PaymentGatewaySettlementReportRowResponse {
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
export interface PaymentGatewayTransactionReportDisplayRow {
  txId: string;
  kind: string;
  txType: string;
  /** Number's TxSTATUS, shown as colored text (see NumberTransactionStatusLegend). */
  txStatus: string;
  txStatusTextColor: string;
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
  /** ACH Returns: Resolved / Unresolved from Number's ResolvedOn, as colored text. */
  returnStatus: string;
  returnStatusTextColor: string;
  resolvedOn: string;
  paymentCode: string;
  paymentDate: string;
  invoiceCodes: string;
  /** No RentAll payment, or the payment was deleted: needs a look. */
  needsAttention: boolean;
}

/** A Settlements table row. */
export interface PaymentGatewaySettlementReportDisplayRow {
  batchNo: string;
  createdOn: string;
  finishedOn: string;
  records: string;
  amount: string;
  amountValue: number;
  /** Approved / Failed from Number's batch code, as colored text. */
  batchStatus: string;
  batchStatusTextColor: string;
  settleResponse: string;
}
