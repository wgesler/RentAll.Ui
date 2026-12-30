import type { CalendarDateString } from '../../../services/utility.service';
import type { MatDialogRef } from '@angular/material/dialog';
import type { ReservationResponse } from '../../reservations/models/reservation-model';

/** Body for POST accounting/invoice/pre-billing/search — matches API GetPreBillingInvoicesDto. */
export interface PreBillingInvoiceSearchRequest {
  officeIds: number[];
  billingMonth: string;
}

/** Body for POST accounting/invoice/missing/search — matches API GetMissingInvoicesDto. */
export interface MissingInvoiceSearchRequest {
  officeIds: number[];
  startDate?: string | null;
  endDate?: string | null;
}

/** Body for POST accounting/invoice/reservation/preview-all/search — matches API GetReservationInvoicePreviewsDto. */
export interface ReservationInvoicePreviewSearchRequest {
  reservationId: string;
}

export interface PreBillingInvoiceDisplay extends Omit<InvoiceResponse, 'totalAmount' | 'invoiceDate' | 'ledgerLines' | 'organizationId' | 'reservationId'> {
  invoiceCode: string;
  period: string;
  invoiceDate: string;
  totalAmount: string;
  totalAmountValue: number;
  ledgerLines?: LedgerLineListDisplay[];
  expand?: string;
  expanded?: boolean;
  selected?: boolean;
  expandClick?: (event: Event, item: PreBillingInvoiceDisplay) => void;
}

/** Reservation Preview All + shared gap-style preview rows. */
export interface ReservationInvoicePreviewDisplay extends Omit<InvoiceResponse, 'totalAmount' | 'ledgerLines' | 'organizationId' | 'reservationId'> {
  invoiceCode: string;
  propertyCode: string;
  reservationCode: string;
  recipient: string;
  invoiceStartDate: string;
  invoiceEndDate: string;
  monthStart: string;
  periodStart: string;
  periodEnd: string;
  daysStayed: string | number;
  daysBilled: string | number;
  totalAmount: string;
  totalAmountValue: number;
  ledgerLines: LedgerLineListDisplay[];
  expand?: string;
  expanded?: boolean;
  selected?: boolean;
  expandClick?: (event: Event, item: ReservationInvoicePreviewDisplay) => void;
}

/** Missing Invoice Report — one row per Accounting.Billed mismatch (DaysStayed > DaysBilled). */
export interface MissingInvoiceReportDisplay extends Omit<InvoiceResponse, 'totalAmount' | 'ledgerLines' | 'organizationId' | 'reservationId'> {
  ignore: boolean;
  canOpenInvoice?: boolean;
  invoiceDisabled?: boolean;
  editDisabled?: boolean;
  invoiceCode: string;
  propertyCode: string;
  reservationCode: string;
  recipient: string;
  invoiceStartDate: string;
  invoiceEndDate: string;
  monthStart: string;
  periodStart: string;
  periodEnd: string;
  daysStayed: string | number;
  daysBilled: string | number;
  totalAmount: string;
  totalAmountValue: number;
  ledgerLines: LedgerLineListDisplay[];
  expand?: string;
  expanded?: boolean;
  selected?: boolean;
  expandClick?: (event: Event, item: MissingInvoiceReportDisplay) => void;
}

export interface InvoiceGetRequest {
  officeIds: number[];
  reservationId?: string | null;
  propertyId?: string | null;
  invoiceCode?: string | null;
  isActive?: boolean | null;
  includeInactive: boolean;
  includePaid: boolean;
  startDate?: string | null;
  endDate?: string | null;
}

export interface InvoiceRequest {
  invoiceId?: string;
  organizationId: string;
  officeId: number;
  officeName?: string;
  invoiceCode?: string;
  reservationId?: string | null;
  reservationCode?: string | null;
  propertyId?: string | null;
  propertyCode?: string | null;
  contactId?: string | null;
  contactName?: string | null;
  responsibleParty?: string | null;
  startDate: string;
  endDate: string;
  invoiceDate: CalendarDateString;
  dueDate: CalendarDateString;
  accountingPeriod: CalendarDateString;
  invoicePeriod?: string;
  totalAmount: number;
  paidAmount: number;
  notes?: string | null;
  invoiceKindId?: number;
  isActive: boolean;
  ledgerLines?: LedgerLineRequest[];
  refreshExchangeRate?: boolean;
  /** The amounts are USD (work orders): the API keeps them and works out the reservation-currency amounts. */
  amountsInUsd?: boolean;
}

export interface InvoiceResponse {
  invoiceId: string;
  organizationId: string;
  officeId: number;
  officeName: string;
  invoiceCode: string;
  reservationId?: string | null;
  reservationCode?: string | null;
  propertyId?: string | null;
  propertyCode?: string | null;
  contactId?: string | null;
  contactName?: string | null;
  tenantName?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  responsibleParty: string | null;
  startDate: string;
  endDate: string;
  invoiceDate: CalendarDateString;
  dueDate: CalendarDateString;
  accountingPeriod: CalendarDateString;
  invoicePeriod?: string;
  journalEntryId?: string | null;
  postingStatusId?: number | null;
  totalAmount: number;
  paidAmount: number;
  currencyId?: number;
  exchangeRate?: number | null;
  exchangeRateDate?: string | null;
  exchangeRateRetrievedOn?: string | null;
  notes?: string | null;
  invoiceKindId?: number;
  ledgerLines: LedgerLineResponse[];
  isActive: boolean;
  createdOn: string;
  createdBy: string;
  modifiedOn: string;
  modifiedBy: string;
  billedId?: number | null;
  billedIgnore?: boolean | null;
  billedDaysStayed?: number | null;
  billedDaysBilled?: number | null;
  billedMonthStart?: CalendarDateString | null;
  billedMonthEnd?: CalendarDateString | null;
  billedPeriodStart?: CalendarDateString | null;
  billedPeriodEnd?: CalendarDateString | null;
  billedStartDate?: CalendarDateString | null;
  billedEndDate?: CalendarDateString | null;
  billedRentalFeeLines?: string | null;
  referralBillCreated?: boolean;
  referralVendorCreated?: boolean;
}

export interface InvoiceSelection {
  invoiceId: string;
  officeId: number | null;
  reservationId: string | null;
  companyId?: string | null;
  invoice?: InvoiceResponse | null;
}

export interface InvoiceMonthlyDataRequest {
  invoiceCode: string;
  reservationId: string;
  invoiceDate: string;
  startDate: string;
  endDate: string;
  /** True: the tenant's charges (Corporate reservation with Tenant Incidentals). */
  billTenant?: boolean;
}

export interface InvoiceMonthlyDataResponse {
  invoiceCode: string;
  reservationId: string;
  ledgerLines: LedgerLineResponse[];
  /** Set on the tenant's charges: the tenant invoice goes to this contact. */
  billToContactId?: string | null;
  billToContactName?: string | null;
}

/** The tenant's invoice (Tenant Incidentals) created alongside the company's invoice. */
export interface TenantInvoiceDraft {
  contactId: string;
  contactName: string | null;
  ledgerLines: LedgerLineResponse[];
  total: number;
}

export interface BillingMonthlyDataRequest {
  invoiceCode: string;
  organizationId: string;
  invoiceDate: string;
  startDate: string;
  endDate: string;
}

export interface BillingMonthlyDataResponse {
  invoiceCode: string;
  organizationId: string;
  ledgerLines: LedgerLineResponse[];
}
export interface LedgerLineRequest {
  ledgerLineId?: string;
  invoiceId?: string | null;
  lineNumber: number;
  costCodeId?: number;
  reservationId?: string | null;
  amount: number;
  description: string;
  quantity?: number;
  unitId?: number;
  rate?: number | null;
  foreignAmount?: number | null;
  foreignRate?: number | null;
  ledgerLineDate: CalendarDateString;
  paymentId?: string | null;
}

export interface ExchangeRateResponse {
  baseCurrency: string;
  quoteCurrency: string;
  rate: number;
  rateDate: string;
  retrievedOn: string;
}

export interface LedgerLineResponse {
  ledgerLineId: string;
  invoiceId: string;
  lineNumber: number;
  costCodeId?: number;
  transactionTypeId: number;
  reservationId?: string | null;
  amount: number;
  foreignAmount?: number | null;
  description: string;
  quantity?: number;
  unitId?: number;
  rate?: number | null;
  foreignRate?: number | null;
  ledgerLineDate: CalendarDateString;
  paymentId?: string | null;
}

export interface LedgerLineListDisplay {
  ledgerLineId: string;
  lineNumber: number;
  costCodeId: number | null; // ID reference for dropdowns and saving
  costCode: string | null; // Display value retrieved from CostCodes
  transactionTypeId?: number; // From cost code (display/logic only; not saved on line)
  transactionType: string;
  description: string;
  amount: number;
  quantity?: number;
  unitId?: number;
  rate?: number | null;
  foreignAmount?: number | null;
  foreignRate?: number | null;
  ledgerLineDate?: CalendarDateString;
  paymentId?: string | null;
  isNew?: boolean; // Track if this is a newly added line (should remain editable)
  rowColor?: string; // Hidden column for row coloring
}

export interface InvoiceIifExportFieldContext {
  recipient: string;
  reservationCode: string;
  reservationBoardLabel: string;
  occupantName: string;
  city: string;
  propertyCode: string;
  officeCode: string;
  officeName: string;
  responsibleParty: string;
}

export interface InvoiceIifExportOptions {
  accountsReceivableAccount?: string;
  defaultIncomeAccount?: string;
  classByInvoiceId?: Record<string, string>;
  nameByInvoiceId?: Record<string, string>;
}

export interface InvoicePreviewSelection {
  invoiceId: string;
  invoiceCode?: string | null;
  officeId: number | null;
  reservationId: string | null;
  companyId?: string | null;
  returnToEditor?: boolean;
}

export type InvoiceLedgerLineLike = Pick<LedgerLineResponse, 'costCodeId' | 'amount'> & {
  transactionTypeId?: number;
  transactionType?: string;
};

export type LedgerLineDisplayRow = LedgerLineListDisplay & {
  reservationId?: string | null;
  transactionTypeId?: number;
};

export interface InvoiceListDisplayRow extends Omit<InvoiceResponse, 'totalAmount' | 'paidAmount' | 'invoiceDate' | 'dueDate' | 'ledgerLines'> {
  selected?: boolean;
  invoiceNumber: string;
  reservationCode: string;
  propertyCode: string;
  responsibleParty: string;
  totalAmount: string;
  totalAmountValue: number;
  paidAmount: string;
  paidAmountValue: number;
  paidAmountDisplay: string;
  dueAmount: string;
  dueAmountValue: number;
  // "CC" / "ACH" when the payer (company or Tenant Incidentals tenant) pays through Number: the Process Payment action charges it.
  chargeBadge?: InvoiceChargeBadge;
  originalDueAmountValue?: number;
  applyAmount: string;
  applyAmountValue: number;
  applyAmountDisplay: string;
  applyAmountEditable: boolean;
  startDate: string;
  endDate: string;
  period: string;
  invoiceDate: string;
  dueDate: string;
  created: string;
  expand: string;
  expanded: boolean;
  ledgerLines: LedgerLineListDisplay[];
  expandClick: (event: Event, item: InvoiceListDisplayRow) => void;
}

/** Number payment badge: CC (card on file), ACH (bank on file) or null (not charged through Number). */
export type InvoiceChargeBadge = 'CC' | 'ACH' | null;

/** What the shared CC / ACH charge action needs from an invoice (desktop row or mobile invoice). */
export interface InvoiceChargeRequest {
  invoiceId: string;
  reservationId: string | null | undefined;
  contactId: string | null | undefined;
  invoiceKindId?: number;
  dueAmount: number;
  chargeBadge: InvoiceChargeBadge;
  reservation: Pick<ReservationResponse, 'reservationCode' | 'companyId' | 'reservationTypeId'> | null | undefined;
}

/** How a CC / ACH charge came out: approved or not, and Number's answer dialog (still open). */
export interface InvoiceChargeOutcome {
  approved: boolean;
  resultDialog: MatDialogRef<unknown>;
}
