import { FileDetails } from "../../../shared/models/fileDetails";

export interface OfficeRequest {
  officeId?: number;
  organizationId: string;
  officeCode: string;
  name: string;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone: string;
  fax?: string;
  website?: string;
  propertyLink?: string | null;
  logoPath?: string; // File path (e.g., '/images/logos/organization-logo.png')
  fileDetails?: FileDetails; // Contains base64 image data for display
  isInternational: boolean;
  isActive: boolean;
  // Configuration fields
  maintenanceEmail?: string;
  afterHoursPhone?: string;
  afterHoursInstructions?: string;
  irsMethodTypeId: number;
  useDailyOnResBoard: boolean
  useStrictOnTickets: boolean
  useExternalRefNo: boolean
  petFeeTimesNoDogs: boolean
  sortPropertiesNumerically: boolean
  excludeInvoiceFromSubject: boolean
  daysToRefundDeposit: number;
  defaultDeposit: number;
  defaultSdw: number;
  defaultKeyFee: number;
  undisclosedPetFee: number;
  minimumSmokingFee: number;
  utilityOneBed: number;
  utilityTwoBed: number;
  utilityThreeBed: number;
  utilityFourBed: number;
  utilityHouse: number;
  maidOneBed: number;
  maidTwoBed: number;
  maidThreeBed: number;
  maidFourBed: number;
  maidHouse: number;
  parkingLowEnd: number;
  parkingHighEnd: number;
  defaultMarkup?: number | null;
  defaultRevenueSplitOwner?: number | null;
  defaultRevenueSplitOffice?: number | null;
  defaultWorkingCapitalBalance?: number | null;
  defaultHourlyLaborCost?: number | null;
  defaultLinenTowelOneBed?: number | null;
  defaultLinenTowelTwoBed?: number | null;
  defaultLinenTowelThreeBed?: number | null;
  defaultLinenTowelFourBed?: number | null;
  defaultOnlineFee?: number | null;
  defaultOnlineClean?: number | null;
  defaultOfflineFee?: number | null;
  emailListForReservations?: string | null;
  // Cost Codes
  furnishedRentChargeCcId?: number | null;
  furnishedRentExpenseCcId?: number | null;
  unfurnishedRentChargeCcId?: number | null;
  unfurnishedRentExpenseCcId?: number | null;
  maidServiceChargeCcId?: number | null;
  maidServiceExpenseCcId?: number | null;
  parkingChargeCcId?: number | null;
  parkingExpenseCcId?: number | null;
  departureFeeCcId?: number | null;
  petFeeCcId?: number | null;
  applicationFeeCcId?: number | null;
  administrativeFeeCcId?: number | null;
  securityDepositCcId?: number | null;
  securityDepositWaiverCcId?: number | null;
  creditCardSurchargeCcId?: number | null;
  quotePreface?: string | null;
  quoteSuffix?: string | null;
  quoteDisclaimer?: string | null;
  quotePropertyCode: boolean;
  quotePetFee: boolean;
  quoteDepartureFee: boolean;
  quoteMaidFee: boolean;
  docuSignApiAccountId?: string | null;
  docuSignBaseUri?: string | null;
  qbNameTypeId?: number | null;
  qbClassTypeId?: number | null;
}

export interface OfficeResponse {
  officeId: number;
  organizationId: string;
  officeCode: string;
  name: string;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone: string;
  fax?: string;
  website?: string;
  propertyLink?: string | null;
  logoPath?: string; // File path (e.g., '/images/logos/organization-logo.png')
  fileDetails?: FileDetails; // Contains base64 image data for display
  isInternational: boolean;
  isActive: boolean;
  // Configuration fields
  maintenanceEmail?: string;
  afterHoursPhone?: string;
  afterHoursInstructions?: string;
  irsMethodTypeId: number;
  useDailyOnResBoard: boolean
  useStrictOnTickets: boolean
  useExternalRefNo: boolean
  petFeeTimesNoDogs: boolean
  sortPropertiesNumerically: boolean
  excludeInvoiceFromSubject: boolean
  daysToRefundDeposit: number;
  defaultDeposit: number;
  defaultSdw: number;
  defaultKeyFee: number;
  undisclosedPetFee: number;
  minimumSmokingFee: number;
  utilityOneBed: number;
  utilityTwoBed: number;
  utilityThreeBed: number;
  utilityFourBed: number;
  utilityHouse: number;
  maidOneBed: number;
  maidTwoBed: number;
  maidThreeBed: number;
  maidFourBed: number;
  maidHouse: number;
  parkingLowEnd: number;
  parkingHighEnd: number;
  defaultMarkup?: number | null;
  defaultRevenueSplitOwner?: number | null;
  defaultRevenueSplitOffice?: number | null;
  defaultWorkingCapitalBalance?: number | null;
  defaultHourlyLaborCost?: number | null;
  defaultLinenTowelOneBed?: number | null;
  defaultLinenTowelTwoBed?: number | null;
  defaultLinenTowelThreeBed?: number | null;
  defaultLinenTowelFourBed?: number | null;
  defaultOnlineFee?: number | null;
  defaultOnlineClean?: number | null;
  defaultOfflineFee?: number | null;
  emailListForReservations?: string | null;
  // Cost Codes
  furnishedRentChargeCcId?: number | null;
  furnishedRentExpenseCcId?: number | null;
  unfurnishedRentChargeCcId?: number | null;
  unfurnishedRentExpenseCcId?: number | null;
  maidServiceChargeCcId?: number | null;
  maidServiceExpenseCcId?: number | null;
  parkingChargeCcId?: number | null;
  parkingExpenseCcId?: number | null;
  departureFeeCcId?: number | null;
  petFeeCcId?: number | null;
  applicationFeeCcId?: number | null;
  administrativeFeeCcId?: number | null;
  securityDepositCcId?: number | null;
  securityDepositWaiverCcId?: number | null;
  creditCardSurchargeCcId?: number | null;
  quotePreface?: string | null;
  quoteSuffix?: string | null;
  quoteDisclaimer?: string | null;
  quotePropertyCode: boolean;
  quotePetFee: boolean;
  quoteDepartureFee: boolean;
  quoteMaidFee: boolean;
  docuSignApiAccountId?: string | null;
  docuSignBaseUri?: string | null;
  qbNameTypeId?: number | null;
  qbClassTypeId?: number | null;

}

export interface OfficeListDisplay {
  officeId: number;
  officeCode: string;
  address: string;
  name: string;
  phone: string;
  fax?: string;
  website?: string;
  maintenanceEmail?: string;
  afterHoursPhone?: string;
  defaultDeposit: number;
  defaultSdw: number;
  isInternational: boolean;
  isActive: boolean;
  quotePreface?: string | null;
  quoteSuffix?: string | null;
  quoteDisclaimer?: string | null;
}

export type OfficeCostCodeKey =
  | 'furnishedRentChargeCcId'
  | 'furnishedRentExpenseCcId'
  | 'unfurnishedRentChargeCcId'
  | 'unfurnishedRentExpenseCcId'
  | 'maidServiceChargeCcId'
  | 'maidServiceExpenseCcId'
  | 'parkingChargeCcId'
  | 'parkingExpenseCcId'
  | 'departureFeeCcId'
  | 'petFeeCcId'
  | 'applicationFeeCcId'
  | 'administrativeFeeCcId'
  | 'securityDepositCcId'
  | 'securityDepositWaiverCcId'
  | 'creditCardSurchargeCcId';

export interface OfficeCopyPayload {
  office: OfficeResponse;
  organizationId: string | null;
}
