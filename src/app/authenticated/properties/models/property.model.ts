import type { CalendarDateString } from '../../../services/utility.service';


export interface PropertyRequest {
  // Top section
  propertyId?: string | null;
  organizationId: string;
  propertyCode: string;
  /** Blank on save: the API stores the PropertyCode. */
  externalRefNo?: string | null;
  propertyLeaseTypeId: number;
  agentId?: string | null;
  owner1Id?: string | null;
  owner2Id?: string | null;
  owner3Id?: string | null;
  vendorId?: string| null;
  isActive: boolean;
  
  // Availability section
  availableFrom?: CalendarDateString | null;
  availableUntil?: CalendarDateString | null;
  confirmationNo?: string | null;
  checkInTimeId: number;
  checkOutTimeId: number;
  minStay: number;
  maxStay: number;
  propertyStyleId: number;
  propertyTypeId: number;
  propertyStatusId: number;
  noticeToVacateId: number;
  noticeStatusId: number;
  monthlyRate: number;
  dailyRate: number;
  departureFee: number;
  maidServiceFee: number;
  petFee: number;
  monthlyUtilityAllowance: number;
  unitLevel: number;
  bldgNo?: string | null;
  bedrooms: number;
  bathrooms: number;
  accommodates: number;
  squareFeet: number;
  bedroomId1: number;
  bedroomId2: number;
  bedroomId3: number;
  bedroomId4: number;
  sofabed: number;
  
  // Address section
  address1: string;
  address2?: string | null;
  suite?: string | null;
  city: string;
  state: string;
  zip: string;
  isInternational: boolean;
  phone?: string | null;
  communityAddress?: string | null;
  neighborhood?: string | null;
  crossStreet?: string | null;
  view?: string | null;
  mailbox?: string | null;
  
    // Location section
  officeId: number;
  regionId?: number | null;
  areaId?: number | null;
  buildingId?: number | null;
  latitude: number;
  longitude: number;
  externalCalendars?: string[];

  // Features & Security section
  unfurnished: boolean;
  heating: boolean;
  ac: boolean;
  elevator: boolean;
  security: boolean;
  gated: boolean;
  petsAllowed: boolean;
  dogsOkay: boolean;
  catsOkay: boolean;
  poundLimit: string;
  smoking: boolean;
  parking: boolean;
  parkingNotes?: string | null;
  alarmCode?: string | null;
  unitMstrCode?: string | null;
  bldgMstrCode?: string | null;
  bldgTenantCode?: string | null;
  mailRoomCode?: string | null;
  gateCode?: string | null;
  trashCode?: string | null;
  storageCode?: string | null;
 
  // Kitchen & Bath section
  kitchen: boolean;
  oven: boolean;
  refrigerator: boolean;
  microwave: boolean;
  dishwasher: boolean;
  bathtub: boolean;
  washerDryerInUnit: boolean;
  washerDryerInBldg: boolean;
  
  // Electronics section
  tv: boolean;
  cable: boolean;
  dvd: boolean;
  streaming: boolean;
  fastInternet: boolean;
  internetNetwork?: string | null;
  internetPassword?: string | null;
  
  // Outdoor Spaces section
  deck: boolean;
  patio: boolean;
  yard: boolean;
  garden: boolean;
  
  // Pool & Spa section
  commonPool: boolean;
  privatePool: boolean;
  jacuzzi: boolean;
  sauna: boolean;
  gym: boolean;
  
  // Trash section
  trashPickupId: number;
  trashRemoval?: string | null;
  
  // Additional Amenities section
  amenities?: string | null;
  description?: string | null;
  notes?: string | null;

  // Online Service Providers
  onCleanerUserId?: string | null;
  onCleaningDate?: CalendarDateString | null;
  onCarpetUserId?: string | null;
  onCarpetDate?: CalendarDateString | null;
  onInspectorUserId?: string | null;
  onInspectingDate?: CalendarDateString | null;

  // Offline Service Providers
  offCleanerUserId?: string | null;
  offCleaningDate?: CalendarDateString | null;
  offCarpetUserId?: string | null;
  offCarpetDate?: CalendarDateString | null;
  offInspectorUserId?: string | null;
  offInspectingDate?: CalendarDateString | null;
  onlineChecked: boolean;
  offlineChecked: boolean;
}
export interface PropertyResponse {
  propertyId: string;
  organizationId: string;
  propertyCode: string;
  /** Blank on save: the API stores the PropertyCode. */
  externalRefNo?: string | null;
  propertyLeaseTypeId: number;
  agentId?: string | null;
  owner1Id?: string | null;
  owner2Id?: string | null;
  owner3Id?: string | null;
  vendorId?: string| null;
  currentReservationId?: string | null;
  isActive: boolean;
   
  // Availability section
  availableFrom?: CalendarDateString | null;
  availableUntil?: CalendarDateString | null;
  confirmationNo?: string | null;
  checkInTimeId: number;
  checkOutTimeId: number;
  minStay: number;
  maxStay: number;
  propertyStyleId: number;
  propertyTypeId: number;
  propertyStatusId: number;
  noticeToVacateId: number;
  noticeStatusId: number;
  monthlyRate: number;
  dailyRate: number;
  departureFee: number;
  maidServiceFee: number;
  petFee: number;
  monthlyUtilityAllowance: number;
  unitLevel: number;
  bldgNo?: string | null;
  bedrooms: number;
  bathrooms: number;
  accommodates: number;
  squareFeet: number;
  bedroomId1: number;
  bedroomId2: number;
  bedroomId3: number;
  bedroomId4: number;
  sofabed: number;
  
  // Address section
  address1: string;
  address2?: string | null;
  suite?: string | null;
  city: string;
  state: string;
  zip: string;
  isInternational: boolean;
  phone?: string | null;
  communityAddress?: string | null;
  neighborhood?: string | null;
  crossStreet?: string | null;
  view?: string | null;
  mailbox?: string | null;
  
    // Location section
  officeId: number;
  officeName: string;
  regionId?: number | null;
  areaId?: number | null;
  buildingId?: number | null;
  latitude: number;
  longitude: number;
  externalCalendars?: string[];
  
  // Features & Security section
  unfurnished: boolean;
  heating: boolean;
  ac: boolean;
  elevator: boolean;
  security: boolean;
  gated: boolean;
  petsAllowed: boolean;
  dogsOkay: boolean;
  catsOkay: boolean;
  poundLimit: string;
  smoking: boolean;
  parking: boolean;
  parkingNotes?: string | null;
  alarmCode?: string | null;
  unitMstrCode?: string | null;
  bldgMstrCode?: string | null;
  bldgTenantCode?: string | null;
  mailRoomCode?: string | null;
  gateCode?: string | null;
  trashCode?: string | null;
  storageCode?: string | null;

  // Kitchen & Bath section
  kitchen: boolean;
  oven: boolean;
  refrigerator: boolean;
  microwave: boolean;
  dishwasher: boolean;
  bathtub: boolean;
  washerDryerInUnit: boolean;
  washerDryerInBldg: boolean;
  
  // Electronics section
  tv: boolean;
  cable: boolean;
  dvd: boolean;
  streaming: boolean;
  fastInternet: boolean;
  internetNetwork?: string | null;
  internetPassword?: string | null;
 
  // Outdoor Spaces section
  deck: boolean;
  patio: boolean;
  yard: boolean;
  garden: boolean;
  
  // Pool & Spa section
  commonPool: boolean;
  privatePool: boolean;
  jacuzzi: boolean;
  sauna: boolean;
  gym: boolean;
  
  // Trash section
  trashPickupId: number;
  trashRemoval?: string | null;
  
  // Additional Amenities section
  amenities?: string | null;
  description?: string | null;
  notes?: string | null;

  // Online Service Providers
  onCleanerUserId?: string | null;
  onCleaningDate?: CalendarDateString | null;
  onCarpetUserId?: string | null;
  onCarpetDate?: CalendarDateString | null;
  onInspectorUserId?: string | null;
  onInspectingDate?: CalendarDateString | null;

  // Offline Service Providers
  offCleanerUserId?: string | null;
  offCleaningDate?: CalendarDateString | null;
  offCarpetUserId?: string | null;
  offCarpetDate?: CalendarDateString | null;
  offInspectorUserId?: string | null;
  offInspectingDate?: CalendarDateString | null;
  onlineChecked: boolean;
  offlineChecked: boolean;
}
export interface PropertyListResponse{
  propertyId: string;
  propertyCode: string;
  externalRefNo?: string | null;
  noticeStatusId?: number | null;
  propertyLeaseTypeId: number;
  agentId?: string | null;
  shortAddress: string;
  officeId: number;  
  officeName: string;
  owner1Id?: string | null;
  vendorId?: string| null;
  contactName: string;
  availableFrom?: CalendarDateString | null;
  availableUntil?: CalendarDateString | null;
  unitLevel: number;
  bedrooms: number;
  bathrooms: number;
  accommodates: number;
  squareFeet: number;
  propertyTypeId: number;
  unfurnished?: boolean;
  monthlyRate: number;
  dailyRate: number;
  departureFee: number;
  petFee: number;
  monthlyUtilityAllowance: number;
  maidServiceFee: number;
  propertyStatusId: number;
  bedroomId1: number;
  bedroomId2: number;
  bedroomId3: number;
  bedroomId4: number;
  onCleanerUserId?: string | null;
  onCleaningDate?: CalendarDateString | null;
  onCarpetUserId?: string | null;
  onCarpetDate?: CalendarDateString | null;
  onInspectorUserId?: string | null;
  onInspectingDate?: CalendarDateString | null;
  offCleanerUserId?: string | null;
  offCleaningDate?: CalendarDateString | null;
  offCarpetUserId?: string | null;
  offCarpetDate?: CalendarDateString | null;
  offInspectorUserId?: string | null;
  offInspectingDate?: CalendarDateString | null;
  onlineChecked: boolean;
  offlineChecked: boolean;
  externalCalendars?: string[];
  isActive: boolean;
 }

export interface PropertyCodeResponse {
  propertyId: string;
  propertyCode: string;
  propertyLeaseTypeId: number;
  shortAddress: string;
  officeId: number;
  officeName: string;
}

/** Plain text order, character by character, ignoring case: 101..., 211..., 55BREM..., 577E..., 65... */
export function comparePropertyCodesText(left: string | null | undefined, right: string | null | undefined): number {
  const a = String(left || '').trim().toLocaleLowerCase();
  const b = String(right || '').trim().toLocaleLowerCase();
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Code order: natural only when both codes start with a number, otherwise plain text (S1935, S200, S35). */
export function comparePropertyCodes(left: string | null | undefined, right: string | null | undefined): number {
  const a = String(left || '').trim();
  const b = String(right || '').trim();
  const numeric = /^\d/.test(a) && /^\d/.test(b);
  return a.localeCompare(b, undefined, { numeric, sensitivity: 'base' });
}

export interface PropertyListDisplay {
  propertyId: string;
  propertyCode: string;
  externalRefNo?: string | null;
  propertyLeaseTypeId: number;
  agentId?: string | null;
  shortAddress:string;
  officeId: number;  
  officeName: string;
  owner1Id?: string | null;
  vendorId?: string| null;
  contactName: string;
  ownerName?: string;
  unitLevel: number;
  bedrooms: number;
  bathrooms: number;
  accommodates: number;
  squareFeet: number;
  monthlyRate: number;
  dailyRate: number;
  rateDisplay: string;
  propertyTypeId: number;
  propertyType: string;
  unfurnished: boolean;
  departureFee: number;
  petFee: number;
  monthlyUtilityAllowance: number;
  maidServiceFee: number;
  propertyStatusId: number;
  bedroomId1: number;
  bedroomId2: number;
  bedroomId3: number;
  bedroomId4: number;
  bed1Text: PropertyBedDropdownCell;
  bed2Text: PropertyBedDropdownCell;
  bed3Text: PropertyBedDropdownCell;
  bed4Text: PropertyBedDropdownCell;
  
  onCleanerUserId?: string | null;
  onCleaningDate?: CalendarDateString | null;
  onCarpetUserId?: string | null;
  onCarpetDate?: CalendarDateString | null;
  onInspectorUserId?: string | null;
  onInspectingDate?: CalendarDateString | null;
  offCleanerUserId?: string | null;
  offCleaningDate?: CalendarDateString | null;
  offCarpetUserId?: string | null;
  offCarpetDate?: CalendarDateString | null;
  offInspectorUserId?: string | null;
  offInspectingDate?: CalendarDateString | null;
  onlineChecked: boolean;
  offlineChecked: boolean;
  externalCalendars?: string[];
  isActive: boolean;
}

export interface PropertyBedDropdownCell {
  value: string;
  isOverridable: boolean;
  panelClass?: string | string[];
  dropdownReadOnly?: boolean;
  toString: () => string;
}

export interface PropertyTrackerResponseRequest {
  trackerResponseId?: string;
  trackerDefinitionId: string;
  propertyId: string;
  isChecked: boolean;
  checkedOn?: string | null;
  checkedBy?: string | null;
}

export interface PropertyTrackerResponse {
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

export interface PropertyTrackerResponseOptionRequest {
  trackerResponseId: string;
  trackerDefinitionOptionId: string;
}

export interface PropertyTrackerResponseOption {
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

export type PropertyListDisplayRow = PropertyListDisplay & {
  propertyStatusText: string;
  propertyLeaseType: string;
  propertyStatusDropdown: {
    value: string;
    isOverridable: boolean;
    toString: () => string;
  };
};

export interface PropertyCodeDialogResult {
  code: string;
}
