import type { CalendarDateString } from '../../../services/utility.service';

// Reservation models will be added here

export interface ReservationRequest {
  reservationId?: string | null;
  organizationId: string;
  officeId: number;
  agentId?: string | null;
  propertyId: string;
  reservationCode?: string | null;
  reservationTypeId: number;
  reservationStatusId: number;
  reservationNoticeId: number;
  contactIds: string[];
  companyId?: string | null;
  companyName?: string | null;
  numberOfPeople: number;
  tenantName: string;
  referenceNo: string;
  arrivalDate: CalendarDateString;
  departureDate: CalendarDateString;
  billingStartDate?: CalendarDateString | null;
  billingEndDate?: CalendarDateString | null;
  checkInTimeId: number;
  checkOutTimeId: number;
  maidUserId?: string | null;
  lockBoxCode?: string | null;
  unitTenantCode?: string | null;
  garageCode?: string | null;
  currentInvoiceNo: number;
  billingMethodId: number;
  prorateTypeId: number;
  billingTypeId: number;
  billingRate: number;
  deposit: number;
  depositTypeId: number;
  depositReturned: boolean;
  paymentProcessed: boolean;
  departureFee: number;
  propertyProtectionFee: number;
  administrativeFee: number;
  applicationFee: number;
  monthlyUtilityAllowance: number;
  taxes: number;
  hasPets: boolean;
  petFee: number;
  petSecurityDeposit: number;
  numberOfPets: number;
  petDescription?: string | null;
  maidService: boolean;
  maidServiceFee: number;
  /** Corporate reservation with Tenant Incidentals: pet charges go on the tenant invoice. */
  tenantPaysPets?: boolean;
  /** Corporate reservation with Tenant Incidentals: maid service goes on the tenant invoice. */
  tenantPaysMaid?: boolean;
  frequencyId: number;
  maidStartDate: CalendarDateString;
  referralFee: boolean;
  referralMethodId: number;
  referralPercentage: number;
  referralFlatRate: number;
  extraFeeLines: ExtraFeeLineRequest[];
  notes?: string | null;
  allowExtensions: boolean;
  billedToEmployer: boolean;
  collapseCharges: boolean;
  invoiceMethodId: number;
  currencyId: number;
  overrideOwnerPayout: boolean;
  managementFeeTypeId?: number | null;
  flatRateAmount?: number | null;
  revenueSplitOwner?: number | null;
  revenueSplitOffice?: number | null;

  aCleanerUserId?: string | null;
  aCleaningDate?: CalendarDateString | null;
  aCarpetUserId?: string | null;
  aCarpetDate?: CalendarDateString | null;
  aInspectorUserId?: string | null;
  aInspectingDate?: CalendarDateString | null;
  dCleanerUserId?: string | null;
  dCleaningDate?: CalendarDateString | null;
  dCarpetUserId?: string | null;
  dCarpetDate?: CalendarDateString | null;
  dInspectorUserId?: string | null;
  dInspectingDate?: CalendarDateString | null;
  isActive: boolean;
}

export interface ReservationResponse {
  reservationId: string;
  organizationId: string;
  officeId: number;
  officeName: string;
  agentId?: string | null;
  propertyId: string;
  noticeStatusId?: number | null;
  reservationCode: string;
  externalRefNo?: string | null;
  reservationTypeId: number;
  reservationStatusId: number;
  reservationNoticeId?: number | null;
  contactIds: string[];
  contactName: string;
  companyId?: string | null;
  companyName?: string | null;
  numberOfPeople: number;
  tenantName: string;
  referenceNo: string;
  arrivalDate: CalendarDateString;
  departureDate: CalendarDateString;
  billingStartDate?: CalendarDateString | null;
  billingEndDate?: CalendarDateString | null;
  checkInTimeId: number;
  checkOutTimeId: number;
  maidUserId?: string | null;
  lockBoxCode?: string | null;
  unitTenantCode?: string | null;
  garageCode?: string | null;
  currentInvoiceNo: number;
  hasNumberCardOnFile?: boolean;
  hasNumberBankOnFile?: boolean;
  billingMethodId: number;
  prorateTypeId: number;
  billingTypeId: number;
  billingRate: number;
  deposit: number;
  depositTypeId?: number | null;
  depositReturned?: boolean | null;
  paymentProcessed?: boolean | null;
  departureFee: number;
  propertyProtectionFee: number;
  administrativeFee: number;
  applicationFee: number;
  monthlyUtilityAllowance: number;
  taxes: number;
  hasPets: boolean;
  petFee: number;
  petSecurityDeposit: number;
  numberOfPets: number;
  petDescription?: string | null;
  maidService: boolean;
  maidServiceFee: number;
  /** Corporate reservation with Tenant Incidentals: pet charges go on the tenant invoice. */
  tenantPaysPets?: boolean;
  /** Corporate reservation with Tenant Incidentals: maid service goes on the tenant invoice. */
  tenantPaysMaid?: boolean;
  frequencyId: number;
  maidStartDate: CalendarDateString;
  referralFee: boolean;
  referralMethodId: number;
  referralPercentage: number;
  referralFlatRate: number;
  extraFeeLines?: ExtraFeeLineResponse[] | null;
  notes?: string | null;
  allowExtensions: boolean;
  billedToEmployer: boolean;
  collapseCharges: boolean;
  invoiceMethodId: number;
  currencyId: number;
  overrideOwnerPayout: boolean;
  managementFeeTypeId?: number | null;
  flatRateAmount?: number | null;
  revenueSplitOwner?: number | null;
  revenueSplitOffice?: number | null;

  aCleanerUserId?: string | null;
  aCleaningDate?: CalendarDateString | null;
  aCarpetUserId?: string | null;
  aCarpetDate?: CalendarDateString | null;
  aInspectorUserId?: string | null;
  aInspectingDate?: CalendarDateString | null;
  dCleanerUserId?: string | null;
  dCleaningDate?: CalendarDateString | null;
  dCarpetUserId?: string | null;
  dCarpetDate?: CalendarDateString | null;
  dInspectorUserId?: string | null;
  dInspectingDate?: CalendarDateString | null;
  isActive: boolean;
  isDeleted?: boolean;
  createdOn?: string | null;
  createdBy?: string | null;
  modifiedOn?: string | null;
  modifiedBy?: string | null; 
}

/** ReservationPaymentLinkResponseDto: the pay-request page link sent in the payment email. */
export interface ReservationPaymentLinkResponse {
  paymentUrl: string;
}

/** Charge the reservation's saved Number card (ChargeCardOnFileRequestDto). */
export interface ChargeCardOnFileRequest {
  amount: number;
  contactCardId?: number | null;
  /** The invoices staff picked to pay (oldest first). Empty: all of the payer's unpaid invoices. */
  invoiceIds?: string[] | null;
}

/** ChargeCardOnFileOptionsResponseDto: the tenant's cards (default first) and what's owed before surcharge. */
export interface ChargeCardOnFileOptions {
  cards: ChargeCardOption[];
  balanceDue: number;
  invoices: ChargeCardInvoiceDue[];
}

/** One of the payer's unpaid invoices and what it owes before surcharge. */
export interface ChargeCardInvoiceDue {
  invoiceId: string;
  invoiceCode: string;
  balanceDue: number;
}

export interface ChargeCardOption {
  contactCardId: number;
  label: string;
  cardTypeId: number;
  expirationDate?: string | null;
  surchargePercent: number;
  isDefault: boolean;
}

/** ChargeCardOnFileResponseDto. */
export interface ChargeCardOnFileResponse {
  status: string;
  approved: boolean;
  transactionId: number;
  requestedAmount: number;
  approvedAmount: number;
  isPartialApproval: boolean;
  paymentId?: string | null;
  paymentCode?: string | null;
  cardLabel?: string | null;
  chargeAmount?: number;
  surchargePercent?: number;
  surchargeAmount?: number;
  numberCode: number;
  numberError?: string | null;
  numberResponse?: string | null;
  txnCode?: string | null;
  avsResult?: string | null;
  cvvResult?: string | null;
  codeMeaning?: string | null;
  suggestedAction?: string | null;
  message?: string | null;
}

export interface ReservationLoadedContext {
  officeId: number | null;
  propertyId: string | null;
  reservationId: string;
  reservationStatusId?: number;
}

export interface ReservationListResponse {
  reservationId: string;
  reservationCode: string;
  externalRefNo?: string | null;
  propertyId: string;
  propertyCode: string;
  noticeStatusId: number;
  officeId: number;
  officeName: string;
  contactId: string;
  contactName: string;
  companyId?: string | null;
  companyName?: string | null;
  tenantName: string;
  agentCode?: string | null;
  monthlyRate: number;
  dailyRate: number;
  billingRate: number;
  billingTypeId: number;
  billingMethodId: number;
  currencyId: number;
  arrivalDate: CalendarDateString;
  departureDate: CalendarDateString;
  reservationTypeId: number;
  reservationStatusId: number;
  reservationNoticeId: number;
  hasPets: boolean;
  maidUserId: string | null;
  maidStartDate: string | null;
  frequencyId: number;
  maidServiceFee: number;
  overrideOwnerPayout?: boolean;
  managementFeeTypeId?: number | null;
  flatRateAmount?: number | null;
  revenueSplitOwner?: number | null;
  currentInvoiceNo: number;

  aCleanerUserId?: string | null;
  aCleaningDate?: CalendarDateString | null;
  aCarpetUserId?: string | null;
  aCarpetDate?: CalendarDateString | null;
  aInspectorUserId?: string | null;
  aInspectingDate?: CalendarDateString | null;
  dCleanerUserId?: string | null;
  dCleaningDate?: CalendarDateString | null;
  dCarpetUserId?: string | null;
  dCarpetDate?: CalendarDateString | null;
  dInspectorUserId?: string | null;
  dInspectingDate?: CalendarDateString | null;
  isActive: boolean;
  createdOn: string;
}

export interface ReservationCodeResponse {
  reservationId: string;
  reservationCode: string;
  propertyId: string;
  propertyCode: string;
  officeId: number;
  officeName: string;
  contactId: string;
  contactName: string;
  companyId?: string | null;
  companyName?: string | null;
  tenantName: string;
  reservationTypeId: number;
  isActive: boolean;
}

export interface ReservationListDisplay {
  reservationId: string;
  reservationCode: string;
  externalRefNo?: string | null;
  propertyId: string;
  propertyCode: string;
  noticeStatusId: number;
  officeId: number;
  officeName: string;
  office?: string | null;
  contactId: string;
  entityId?: string | null;
  entityTypeId?: number | null;
  contactName: string;
  tenantName: string;
  companyId?: string | null;
  companyName: string;
  agentCode?: string | null;
  monthlyRate: number;
  dailyRate: number;
  billingRate: number;
  billingTypeId: number;
  billingMethodId: number;
  billingMethod?: string | { value: string; isOverridable: boolean; options: string[]; toString: () => string };
  currencyId?: number;
  currency?: string;
  arrivalDate: CalendarDateString;
  departureDate: CalendarDateString;
  reservationTypeId: number;
  reservationStatusId: number;
  reservationNoticeId: number;
  hasPets: boolean;
  maidUserId: string | null;
  maidStartDate?: string | null;
  frequencyId: number;
  maidServiceFee: number;
  overrideOwnerPayout?: boolean;
  managementFeeTypeId?: number | null;
  flatRateAmount?: number | null;
  revenueSplitOwner?: number | null;
  currentInvoiceNo: number;

  aCleanerUserId?: string | null;
  aCleaningDate?: CalendarDateString | null;
  aCarpetUserId?: string | null;
  aCarpetDate?: CalendarDateString | null;
  aInspectorUserId?: string | null;
  aInspectingDate?: CalendarDateString | null;
  dCleanerUserId?: string | null;
  dCleaningDate?: CalendarDateString | null;
  dCarpetUserId?: string | null;
  dCarpetDate?: CalendarDateString | null;
  dInspectorUserId?: string | null;
  dInspectingDate?: CalendarDateString | null;
  isActive: boolean;
  createdOn: string;
}

export interface ReservationTrackerResponseRequest {
  trackerResponseId?: string;
  trackerDefinitionId: string;
  reservationId: string;
  isChecked: boolean;
  checkedOn?: string | null;
  checkedBy?: string | null;
}

export interface ReservationTrackerResponse {
  trackerResponseId: string;
  trackerDefinitionId: string;
  propertyId: string;
  reservationId?: string | null;
  organizationId: string;
  officeId: number;
  officeName: string;
  trackerContextId: number;
  trackerContextCode: string;
  trackerDisplayName: string;
  trackerDescription?: string | null;
  trackerSortOrder: number;
  entityTypeId: number;
  entityTypeDescription: string;
  entityId: string;
  isChecked: boolean;
  checkedOn?: string | null;
  checkedBy?: string | null;
  createdOn: string;
  createdBy: string;
  modifiedOn: string;
  modifiedBy: string;
}

export interface ReservationTrackerResponseOptionRequest {
  trackerResponseId: string;
  trackerDefinitionOptionId: string;
}

export interface ReservationTrackerResponseOption {
  trackerResponseId: string;
  trackerDefinitionOptionId: string;
  propertyId: string;
  reservationId?: string | null;
  trackerDefinitionId: string;
  organizationId: string;
  officeId: number;
  officeName: string;
  trackerContextId: number;
  trackerContextCode: string;
  trackerDisplayName: string;
  trackerDescription?: string | null;
  trackerSortOrder: number;
  label: string;
  optionDescription?: string | null;
  optionSortOrder: number;
  entityTypeId: number;
  entityTypeDescription: string;
  entityId: string;
  isChecked: boolean;
  createdOn: string;
  createdBy: string;
}

export interface ReservationTrackerResponseGetByIdsRequest {
  reservationIds: string[];
}

export interface ReservationTrackerResponseGetByIdsResponse {
  responses: ReservationTrackerResponse[];
  options: ReservationTrackerResponseOption[];
}

// ExtraFeeLine models
export interface ExtraFeeLineRequest {
  extraFeeLineId?: string | null;
  reservationId?: string | null;
  feeDescription: string | null;
  feeAmount: number;
  feeFrequencyId: number;
  costCodeId: number;
  tenantPays?: boolean;
  /** yyyy-MM-dd. One Time: billed on the invoice holding this date. Recurring: counted from it. Empty: arrival. */
  startDate?: string | null;
}

export interface ExtraFeeLineResponse {
  extraFeeLineId: string;
  reservationId: string | null;
  feeDescription: string | null;
  feeAmount: number;
  feeFrequencyId: number;
  costCodeId: number;
  tenantPays?: boolean;
  /** yyyy-MM-dd. One Time: billed on the invoice holding this date. Recurring: counted from it. Empty: arrival. */
  startDate?: string | null;
}

/** UI state for an extra fee line on the reservation form. */
export interface ExtraFeeLineDisplay {
  extraFeeLineId: string | null;
  feeDescription: string | null;
  feeAmount: number | undefined;
  feeFrequencyId: number | undefined;
  costCodeId: number | undefined;
  tenantPays?: boolean;
  /** One Time: billed on the invoice holding this date. Recurring: counted from it. Empty: arrival. */
  startDate?: Date | null;
  isNew?: boolean;
}

/** Additional contact row on the reservation form. */
export interface AdditionalContactRow {
  contactId: string;
  contactPhone: string;
  contactEmail: string;
}

/** Context for reservation change notification emails. */
export interface ReservationNotificationContext {
  shouldNotify: boolean;
  isNewReservation: boolean;
  isCancellation: boolean;
  arrivalDateChanged: boolean;
  departureDateChanged: boolean;
  leaseAgreementUploaded: boolean;
}

export interface ReservationDepartureResponse {
  reservationId: string;
  reservationCode: string;
  propertyId: string;
  propertyCode: string;
  officeId: number;
  officeName: string;
  agentCode?: string | null;
  contactId: string;
  contactName: string;
  companyId?: string | null;
  companyName?: string | null;
  tenantName: string;
  monthlyRate: number;
  dailyRate: number;
  billingRate: number;
  billingTypeId: number;
  arrivalDate: CalendarDateString;
  departureDate: CalendarDateString;
  reservationTypeId: number;
  reservationStatusId: number;
  hasPets: boolean;
  depositTypeId: number;
  deposit: number;
  depositReturned: boolean;
  paymentProcessed: boolean;
  securityDepositReturnDate: CalendarDateString;
  collectedAmount: number;
  returnedAmount: number;
  transferredAmount: number;
  owedAmount: number;
  balanceAmount: number;
  toBeTransferredAmount: number;
  journalEntryId?: string | null;
  journalEntryCode?: string | null;
  paidJournalEntryId?: string | null;
  paidJournalEntryCode?: string | null;
  returnJournalEntryId?: string | null;
  returnJournalEntryCode?: string | null;
  invoiceId?: string | null;
  invoiceCode?: string | null;
}

export interface SecurityDepositReturnRequest {
  reservationId: string;
  paymentDate: CalendarDateString;
  chartOfAccountId: number;
  paymentTypeId: number;
  description: string;
  amount: number;
}

export interface UnreturnedSecurityDepositsResponse {
  rows: ReservationDepartureResponse[];
  totalDepositsOwed: number;
  escrowBalance: number;
  discrepancy: number;
  escrowAccountLabel: string;
}

export interface UnreturnedSecurityDepositDisplay {
  reservationId: string;
  reservationCode: string;
  propertyCode: string;
  officeId: number;
  invoiceId: string;
  invoiceCode: string;
  contactName: string;
  tenantName: string;
  companyName: string;
  arrivalDate: string;
  departureDate: string;
  securityDepositReturnDate: string;
  depositDisplay: string;
  deposit: number;
  collectedDisplay: string;
  collectedAmount: number;
  owedDisplay: string;
  owedAmount: number;
  tbtDisplay: string;
  toBeTransferredAmount: number;
  returnedDisplay: string;
  returnedBalanceAmount: number;
  paidDisplay: string;
  paidAmount: number;
  transferredDisplay: string;
  transferredAmount: number;
  journalEntryId: string;
  journalEntryCode: string;
  paidJournalEntryId: string;
  paidJournalEntryCode: string;
  returnJournalEntryId: string;
  returnJournalEntryCode: string;
  depositReturned: boolean;
  paymentProcessed: boolean;
  depositComplete: boolean;
  payableDisabled?: boolean;
  transferDisabled?: boolean;
  paymentProcessedDisabled?: boolean;
  undoDisabled?: boolean;
  securityDepositAttentionDot?: string;
}

export interface ReservationActiveStateResponse {
  invoicesAffected: number;
  invoiceIds: string[];
}

export interface ValidationProblemDetails {
  title?: string;
  message?: string;
  Message?: string;
  errors?: Record<string, string[]>;
}

export interface ReservationNotificationFormValue {
  arrivalDate?: string | Date | null;
  departureDate?: string | Date | null;
}

