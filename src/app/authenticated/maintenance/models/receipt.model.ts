import { FileDetails } from "../../documents/models/document.model";
import type { CalendarDateString } from '../../../services/utility.service';
import { ReceiptType } from './maintenance-enums';

/** Persisted on receipt propertyIds when the user selects Company at the receipt level. */
export const RECEIPT_COMPANY_PROPERTY_ID = '00000000-0000-0000-0000-000000000000';

export function isReceiptCompanyPropertyId(propertyId: string | null | undefined): boolean {
  return (propertyId || '').trim().toLowerCase() === RECEIPT_COMPANY_PROPERTY_ID;
}

export function normalizeReceiptPropertyIdForApi(propertyId: string | null | undefined): string | null {
  const normalized = (propertyId || '').trim();
  if (!normalized) {
    return null;
  }
  if (isReceiptCompanyPropertyId(normalized)) {
    return RECEIPT_COMPANY_PROPERTY_ID;
  }
  return normalized;
}

export function resolveFirstRealReceiptPropertyId(propertyIds: string[] | null | undefined): string | null {
  return (propertyIds || [])
    .map(propertyId => (propertyId || '').trim())
    .find(propertyId => propertyId.length > 0 && !isReceiptCompanyPropertyId(propertyId)) ?? null;
}

export function buildBillSplitLineDescription(
  bill: Pick<ReceiptResponse, 'description' | 'splits'> | Pick<ReceiptDisplayList, 'description' | 'splits'> | null | undefined
): string {
  if (!bill) {
    return '';
  }

  const splitDescriptions = (bill.splits || [])
    .filter(split => Number(split.receiptTypeId) !== ReceiptType.NonExpense && Number(split.amount) !== 0)
    .map(split => (split.description || '').trim())
    .filter(description => description.length > 0);

  if (splitDescriptions.length > 0) {
    return splitDescriptions.join(' — ');
  }

  return '';
}

export interface Split {
  receiptSplitId?: number | null;
  amount: number;
  /** The split in the bill's own currency (bills entered in another currency are saved in USD). */
  foreignAmount?: number | null;
  description: string;
  propertyId?: string | null;
  workOrderId?: string | null;
  workOrderCode?: string | null;
  receiptTypeId: number;
  chartOfAccountId?: number | null;
  agreementLineId?: number | null;
  chartOfAccountDisplayName?: string | null;
  bankCardId?: number | null;
  bankCardDisplayName?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  workOrder?: string;
}

/** Expandable bill detail rows (splits + optional green payment line). */
export interface ReceiptSplitDetailLineDisplay {
  lineId: string;
  lineDate: string | null;
  description: string;
  workOrder: string;
  receiptType: string;
  account: string;
  amount: number;
  rowColor?: string;
  currencySymbol?: string;
}

export interface ReceiptRequest {
  receiptId?: string;
  organizationId: string;
  officeId: number;
  propertyIds: string[];
  receiptDate: string;
  dueDate?: string;
  accountingPeriod?: string;
  billNumber?: string | null;
  ticketId: string;
  amount: number;
  foreignAmount?: number | null;
  currencyId: number;
  /** Converted bills: recalculate USD at today's rate instead of the saved one. */
  refreshExchangeRate?: boolean;
  /** The bank's rate for this conversion. */
  exchangeRate?: number | null;
  /** The bank's USD amount for this conversion (the rate is worked out from it). */
  usdAmount?: number | null;
  description: string;
  bankCardId?: number | null;
  vendorId?: string | null;
  vendorName?: string | null;
  paidAmount?: number | null;
  paidDate?: string | null;
  paymentDescription?: string | null;
  splits: Split[];
  agreementLineId?: number | null;
  receiptPath?: string | null;
  noReceiptAvailable?: boolean;
  fileDetails?: FileDetails | null;
  paymentTypeId?: number;
  checkPrinted?: boolean;
  isUtility?: boolean;
  businessPrivate?: boolean;
  isActive: boolean;
}

export interface ReceiptResponse {
  receiptId: string;
  receiptCode: string;
  invoiceId?: string | null;
  organizationId: string;
  officeId: number;
  officeName: string;
  propertyIds: string[];
  receiptDate: string;
  dueDate: string;
  accountingPeriod: string;
  billNumber?: string | null;
  ticketId: string;
  description: string;
  amount: number;
  foreignAmount?: number | null;
  currencyId?: number;
  exchangeRate?: number | null;
  exchangeRateDate?: string | null;
  exchangeRateRetrievedOn?: string | null;
  bankCardId?: number | null;
  vendorId?: string | null;
  vendorName?: string | null;
  paidAmount?: number | null;
  paidDate?: string | null;
  paymentDescription?: string | null;
  splits: Split[];
  agreementLineId?: number | null;
  agreementLineNotes?: string | null;
  receiptPath?: string | null;
  noReceiptAvailable?: boolean;
  fileDetails?: FileDetails | null;
  paymentTypeId?: number;
  checkPrinted?: boolean;
  journalEntryId?: string | null;
  postingStatusId?: number | null;
  bankCardDisplayName?: string;
  isUtility?: boolean;
  businessPrivate?: boolean;
  isActive: boolean;
  createdOn?: string;
  createdBy?: string;
  createdByName?: string;
  modifiedOn: string;
  modifiedBy: string;
}

export interface ReceiptDisplayList {
  receiptId: string;
  receiptCode: string;
  invoiceId?: string | null;
  officeId: number;
  officeName: string;
  propertyIds: string[];
  receiptDate: string;
  receiptDateReadOnly?: boolean;
  propertyCode?: string;
  ticketId: string;
  amount: number;
  amountDisplay?: string;
  /** Bills entered in another currency: the original amount, currency and rate (amounts above are USD). */
  foreignAmount?: number | null;
  currencyId?: number;
  exchangeRate?: number | null;
  splits: Split[];
  splitTotalAmount?: number;
  splitTotalDisplay?: string;
  splitSummaryDisplay?: string;
  bankCardId?: number | null;
  vendorId?: string | null;
  vendorName?: string | null;
  paymentDescription?: string | null;
  agreementLineId?: number | null;
  notes?: string;
  infoHidden?: boolean;
  bankCardDisplayName?: string;
  cardOwner?: string;
  accountDisplay?: string;
  bankCardDropdown?: {
    value: string;
    isOverridable: boolean;
    options: string[];
    toString: () => string;
  };
  vendorDisplay?: string | { value: string; isOverridable: boolean; options: Array<string | { label: string; value: string }>; toString: () => string; };
  vendorDisplayReadOnly?: boolean;
  vendorDisplayClickToEdit?: boolean;
  vendorDisplayEditing?: boolean;
  isSplitAmountValid?: boolean;
  workOrderDisplay?: string;
  receiptTypeDisplay?: string;
  receiptTypeTooltip?: string;
  descriptionDisplay?: string;
  isUtility?: boolean;
  businessPrivate?: boolean;
  postingStatusId?: number | null;
  isActive: boolean;
  payableDisabled?: boolean;
  receiptPath?: string | null;
  noReceiptAvailable?: boolean;
  description: string;
  billNumber?: string | null;
  dueDate: string;
  accountingPeriod: string;
  period?: string;
  created?: string;
  paidAmount?: string;
  paidDate?: string | null;
  dueAmount?: string;
  paidAmountValue?: number;
  dueAmountValue?: number;
  selected?: boolean;
  applyAmount?: string;
  applyAmountValue?: number;
  applyAmountDisplay?: string;
  applyAmountEditable?: boolean;
  createdBy?: string;
  createdByName?: string;
  modifiedOn: string;
  modifiedBy: string;
  attentionDot?: boolean;
  expand?: string;
  expanded?: boolean;
  detailLines?: ReceiptSplitDetailLineDisplay[];
  expandClick?: (event: Event, item: ReceiptDisplayList) => void;
}

export interface ReceiptSelection {
  receiptId: string | null;
  officeId: number | null;
  propertyId: string | null;
  receiptDraftId?: string | null;
  agreementLineId?: number | null;
  notes?: string | null;
  autoSaveValidationAttempt?: boolean;
  receipt?: ReceiptResponse | null;
}

export interface ReceiptExtractResponse {
  key: string;
  receiptDate?: CalendarDateString | null;
  dueDate?: CalendarDateString | null;
  accountingPeriod?: CalendarDateString | null;
  description?: string | null;
  amount?: number | null;
  vendorName?: string | null;
  billNumber?: string | null;
  bankCardId?: number | null;
  officeId?: number | null;
  cardPaymentDetected?: boolean | null;
  propertyIds?: string[] | null;
  detectedPropertyCodes?: string[] | null;
  split?: {
    amount?: number | null;
    description?: string | null;
    receiptTypeId?: number | null;
    chartOfAccountId?: number | null;
  } | null;
  warnings?: string[];
  fieldConfidences?: Record<string, number | null>;
}

export interface ReceiptPrefill {
  key: string;
  officeId?: number | null;
  propertyIds?: string[] | null;
  receiptDate?: CalendarDateString | null;
  dueDate?: CalendarDateString | null;
  accountingPeriod?: CalendarDateString | null;
  agreementLineNotes?: string | null;
  description?: string | null;
  amount?: number | null;
  bankCardId?: number | null;
  cardPaymentDetected?: boolean | null;
  vendorId?: string | null;
  vendorName?: string | null;
  agreementLineId?: number | null;
  billNumber?: string | null;
  businessPrivate?: boolean;
  /** The agreement line's currency (Rent Roll bills). */
  currencyId?: number | null;
  split?: ReceiptPrefillSplit | null;
  /** Several split lines at once (Rent Roll grouped bill); used instead of split when present. */
  splits?: ReceiptPrefillSplit[] | null;
}

export interface ReceiptPrefillSplit {
  amount?: number | null;
  description?: string | null;
  receiptTypeId?: number | null;
  chartOfAccountId?: number | null;
  propertyId?: string | null;
  agreementLineId?: number | null;
}

export interface BillPaymentRequest {
  paymentDate: CalendarDateString;
  chartOfAccountId: number;
  paymentTypeId: number;
  description: string;
  amount: number;
  costCodeId?: number | null;
  bills: string[];
}

export interface BillPaymentResponse {
  bills: ReceiptResponse[];
}
