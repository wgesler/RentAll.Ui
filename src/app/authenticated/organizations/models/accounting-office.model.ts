import { FileDetails } from "../../../shared/models/fileDetails";
import { BankAccountResponse, BankCardResponse } from "./bank.model";

export interface AccountingOfficeRequest {
  organizationId: string;
  officeId: number;
  name: string;
  address1: string;
  address2?: string;
  suite?: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  fax: string;
  email: string;
  website: string;
  bankName: string;
  bankRouting: string;
  bankSwiftCode: string;
  bankAddress: string;
  bankPhone: string;
  accountNo: string;
  accountNoLastFour?: string | null;
  accountChartOfAccountId?: number | null;
  startMonth: number;
  startYear: number;
  invoiceStartMonth: number;
  invoiceStartYear: number;
  yearEndMonth: number;
  yearEndDay: number;
  softClosedMonth: number;
  softClosedYear: number;
  hardClosedMonth: number;
  hardClosedYear: number;
  workOrderNo: number;
  paymentIntegrationTypeId: number;
  merchId?: number | null;
  visaFeePercentage: number;
  mcFeePercentage: number;
  amexFeePercentage: number;
  discoverFeePercentage: number;
  dinersFeePercentage: number;
  achDebitFee: number;
  defaultTenantIncAccountId?: number | null;
  defaultTenantExpAccountId?: number | null;
  defaultOwnerIncAccountId?: number | null;
  defaultOwnerExpAccountId?: number | null;
  defaultCompanyExpAccountId?: number | null;
  defaultPmUtilityIncAccountId?: number | null;
  defaultLaborIncAccountId?: number | null;
  defaultLinenTowelIncAccountId?: number | null;
  defaultDepartureIncAccountId?: number | null;
  defaultDepartureExpAccountId?: number | null;
  defaultBankAccountId?: number | null;
  defaultActRcvableAccountId?: number | null;
  defaultActPayableAccountId?: number | null;
  defaultUndepFundsAccountId?: number | null;
  defaultEscrowDepositAccountId?: number | null;
  defaultEscrowOwnersAccountId?: number | null;
  defaultEscrowSecDepAccountId?: number | null;
  defaultEscrowSdwAccountId?: number | null;
  defaultOwnActPayableAccountId?: number | null;
  defaultPrePayAccountId?: number | null;
  defaultRetainedEarningsAccountId?: number | null;
  defaultInterOfficeAccountId?: number | null;
  logoPath?: string; 
  fileDetails?: FileDetails;
  currentCheckNumber: number;
  checkHtml?: string | null;
  isActive: boolean;
}

export interface AccountingOfficeResponse {
  organizationId: string;
  officeId: number;
  name: string;
  address1: string;
  address2?: string;
  suite?: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  fax: string;
  email: string;
  website: string;
  bankName: string;
  bankRouting: string;
  bankSwiftCode: string;
  bankAddress: string;
  bankPhone: string;
  accountNo: string;
  accountNoLastFour?: string | null;
  accountChartOfAccountId?: number | null;
  startMonth: number;
  startYear: number;
  invoiceStartMonth: number;
  invoiceStartYear: number;
  yearEndMonth: number;
  yearEndDay: number;
  softClosedMonth: number;
  softClosedYear: number;
  hardClosedMonth: number;
  hardClosedYear: number;
  bankCards?: BankCardResponse[];
  banks?: BankAccountResponse[];
  workOrderNo: number;
  paymentIntegrationTypeId: number;
  merchId?: number | null;
  visaFeePercentage: number;
  mcFeePercentage: number;
  amexFeePercentage: number;
  discoverFeePercentage: number;
  dinersFeePercentage: number;
  achDebitFee: number;
  defaultTenantIncAccountId?: number | null;
  defaultTenantExpAccountId?: number | null;
  defaultOwnerIncAccountId?: number | null;
  defaultOwnerExpAccountId?: number | null;
  defaultCompanyExpAccountId?: number | null;
  defaultPmUtilityIncAccountId?: number | null;
  defaultLaborIncAccountId?: number | null;
  defaultLinenTowelIncAccountId?: number | null;
  defaultDepartureIncAccountId?: number | null;
  defaultDepartureExpAccountId?: number | null;
  defaultBankAccountId?: number | null;
  defaultActRcvableAccountId?: number | null;
  defaultActPayableAccountId?: number | null;
  defaultUndepFundsAccountId?: number | null;
  defaultEscrowDepositAccountId?: number | null;
  defaultEscrowOwnersAccountId?: number | null;
  defaultEscrowSecDepAccountId?: number | null;
  defaultEscrowSdwAccountId?: number | null;
  defaultOwnActPayableAccountId?: number | null;
  defaultPrePayAccountId?: number | null;
  defaultRetainedEarningsAccountId?: number | null;
  defaultInterOfficeAccountId?: number | null;
  logoPath?: string; 
  fileDetails?: FileDetails;
  checkStockPath?: string | null;
  checkStockFileDetails?: FileDetails | null;
  checkHtml?: string | null;
  currentCheckNumber: number;
  isActive: boolean;
}

export interface AccountingOfficeListDisplay {
  officeId: number;
  officeName: string;
  name: string;
  address: string;
  phone: string;
  fax?: string;
  bankName: string;
  email: string;
  isActive: boolean;
}

export interface AccountingOfficeWorkOrderNoUpdateRequest {
  workOrderNo: number;
}

export interface AccountingOfficeWorkOrderNoUpdateResponse {
  officeId: number;
  workOrderNo: number;
}

export interface AccountingOfficeCheckNumberUpdateRequest {
  currentCheckNumber: number;
}

export interface AccountingOfficeCheckNumberUpdateResponse {
  officeId: number;
  currentCheckNumber: number;
}

export interface AccountingOfficeCheckStockUpdateRequest {
  checkStockPath?: string | null;
  checkStockFileDetails?: FileDetails | null;
}

export interface AccountingOfficeCheckStockUpdateResponse {
  officeId: number;
  checkStockPath?: string | null;
  checkStockFileDetails?: FileDetails | null;
}

export interface AssignCheckNumbersRequest {
  officeId: number;
  bankAccountId?: number | null;
  startingCheckNumber: number;
  journalEntryIds: string[];
}

export interface CheckPrintAssignment {
  journalEntryId: string;
  checkNumber: string;
}

export interface AssignCheckNumbersResponse {
  assignments: CheckPrintAssignment[];
  nextCheckNumber: number;
}

export interface ResyncAccountingOfficePostingStatusRequest {
  organizationId: string;
  softClosedMonth: number;
  softClosedYear: number;
  hardClosedMonth: number;
  hardClosedYear: number;
  startMonth: number;
  startYear: number;
}

export interface ReopenHardClosedPostingStatusRequest {
  organizationId: string;
  hardClosedMonth: number;
  hardClosedYear: number;
}

export interface ResyncAccountingOfficeClosedPeriodResult {
  successCount: number;
  failedCount: number;
  closedDateId?: number | null;
  errors: string[];
}

export type ClosedPeriodSnapshot = {
  existingMonth: number;
  existingYear: number;
  nextMonth: number;
  nextYear: number;
};

export interface CheckLayoutEditorDialogData {
  officeId: number;
  bank: BankAccountResponse;
  /** Already-loaded stock from Accounting Office (same PDF shown in the Check Printing thumbnail). */
  checkStockFileDetails?: FileDetails | null;
  checkStockPreviewDataUrl?: string | null;
  checkStockPdfThumbnailUrl?: string | null;
}

export interface LayoutField {
  className: string;
  label: string;
  sampleText: string;
  topIn: number;
  leftIn: number;
  widthIn: number;
  fontSizePx: number;
  textAlign: string;
  fontWeight: string;
  editable: boolean;
}
