import { PropertyAgreementLineResponse } from '../../properties/models/property-agreement.model';

export interface RentRollRow {
  propertyId: string;
  propertyCode: string;
  officeId: number | null;
  agreementLineId: string | null;
  billDate: string | null;
  title: string;
  vendorId: string | null;
  vendorName: string;
  bankCardId: number | null;
  terms: string;
  chartOfAccountId: number | null;
  startDate: string | null;
  endDate: string | null;
  depositAmount: number;
  oneTimeAmount: number;
  monthlyAmount: number;
  dailyAmount: number;
  totalAmount: number;
  currencyId?: number;
  isRent: boolean;
  receiptTypeId: number;
  notes: string;
}

export interface RentRollRowDisplay {
  propertyId: string;
  agreementLineId: string | null;
  billDate: string | null;
  propertyCode: string;
  vendorName: string;
  chartOfAccountDisplay: string;
  terms: string;
  billDateDisplay: string;
  dueDateDisplay: string;
  depositAmountDisplay: string;
  oneTimeAmountDisplay: string;
  monthlyAmountDisplay: string;
  dailyAmountDisplay: string;
  totalAmountDisplay: string;
  isRent: boolean;
  receiptTypeId: number;
  receiptType: string;
  notes: string;
  depositAmountValue?: number;
  oneTimeAmountValue?: number;
  monthlyAmountValue?: number;
  dailyAmountValue?: number;
  totalAmountValue?: number;
  currencyId?: number;
  hasExistingBill?: boolean;
  invoiceDisabled?: boolean;
  skipDisabled?: boolean;
}

export interface RentRollPropertyAgreement {
  propertyId: string;
  propertyCode: string;
  officeId: number;
  agreementLines?: PropertyAgreementLineResponse[] | null;
}

export interface RentRollCreateBillRequest {
  propertyId: string;
  officeId: number | null;
  agreementLineId: string | null;
  notes?: string | null;
  billDate: string | null;
  dueDate: string | null;
  vendorId: string | null;
  vendorName: string;
  bankCardId: number | null;
  chartOfAccountId: number | null;
  receiptTypeId: number;
  terms: string;
  description: string;
  amount: number;
  /** The agreement line's currency: the bill is entered in it and converted to USD on save. */
  currencyId?: number;
  /** Group Items: one split per grouped Rent Roll row (null for a single-row bill). */
  splits?: RentRollCreateBillSplit[] | null;
}

export interface RentRollCreateBillSplit {
  propertyId: string;
  agreementLineId: string | null;
  amount: number;
  description: string;
  receiptTypeId: number;
  chartOfAccountId: number | null;
}

export interface RentRollEditLineDialogData {
  isEdit?: boolean;
  propertyId?: string | null;
  propertyCode: string;
  allowPropertySelection?: boolean;
  officeId: number | null;
  vendorId: string | null;
  vendorName: string;
  bankCardId: number | null;
  terms: string;
  chartOfAccountId: number | null;
  startDate: string | null;
  endDate: string | null;
  depositAmount: number;
  oneTimeAmount: number;
  monthlyAmount: number;
  dailyAmount: number;
  currencyId?: number | null;
  isRent: boolean;
  receiptTypeId: number;
  notes: string;
}

export interface RentRollEditLineDialogResult {
  officeId: number | null;
  propertyId: string | null;
  vendorId: string | null;
  vendorName: string;
  bankCardId: number | null;
  terms: string;
  chartOfAccountId: number | null;
  startDate: string | null;
  endDate: string | null;
  deposit: number | null;
  oneTime: number | null;
  monthly: number | null;
  daily: number | null;
  currencyId: number;
  isRent: boolean;
  receiptTypeId: number;
  notes: string | null;
}

export interface RentRollLinkBillDialogData {
  officeId: number | null;
  propertyId: string;
  propertyCode: string;
  vendorId: string | null;
  vendorName: string;
  agreementLineId: string;
  billDate: string | null;
  searchDateRange: { startDate: string | null; endDate: string | null };
}

export interface RentRollLinkBillOption {
  receiptId: string;
  receiptCode: string;
  receiptDate: string | null;
  vendorName: string;
  description: string;
  amountDisplay: string;
  linkStatus: string;
  selectable: boolean;
  vendorMatches: boolean;
}

export interface RentRollLinkBillDialogResult {
  receiptId: string;
}

export interface RentRollSearchDateRange {
  startDate: string | null;
  endDate: string | null;
}

export interface RentRollBillMatch {
  billDate: string | null;
  dueDate: string | null;
  receiptId: string | null;
  officeId: number | null;
  propertyId: string | null;
}

export interface RentRollBillMatches {
  byMatchKey: Map<string, RentRollBillMatch>;
  byAgreementLinePeriodKey: Map<string, RentRollBillMatch>;
}

export interface RentRollMobileLine {
  row: RentRollRow;
  billDate: string | null;
  dueDate: string | null;
  receiptId: string | null;
}

export type MobileRentRollAction = 'open' | 'create' | 'edit';

export interface MobileRentRollActionSheetData {
  title: string;
  canOpenBill: boolean;
  canCreateBill: boolean;
}
