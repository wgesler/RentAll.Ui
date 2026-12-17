import { FileDetails } from '../../../shared/models/fileDetails';

export interface OrganizationRequest {
  organizationId?: string;
  organizationCode?: string;
  name: string;
  displayName?: string;
  organizationTypeId: number;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone: string;
  fax?: string;
  contactName?: string;
  contactEmail?: string;
  website?: string;
  domain: string;
  logoPath?: string; // File path (e.g., '/images/logos/organization-logo.png')
  fileDetails?: FileDetails; // Used for upload - contains base64 image data
  isInternational: boolean;
  currentInvoiceNo: number;
  sendGridName?: string;
  suffixKeyName?: string;
  isActive: boolean;
  isDemo: boolean;
  singleOffice: boolean;
  adminPassword?: string; // New organizations only: the password of its admin@ login
}

export interface OrganizationResponse {
  organizationId: string;
  organizationCode: string;
  name: string;
  displayName?: string;
  organizationTypeId: number;
  organizationType?: string;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone: string;
  fax?: string;
  contactName?: string;
  contactEmail?: string;
  website?: string;
  domain: string;
  logoPath?: string; // File path (e.g., '/images/logos/organization-logo.png')
  fileDetails?: FileDetails; // Contains base64 image data for display
  isInternational: boolean;
  currentInvoiceNo: number;
  sendGridName?: string;
  suffixKeyName?: string;
  isActive: boolean;
  isDemo: boolean;
  singleOffice: boolean;
  codeSequences?: OrganizationCodeSequence[];
}

export interface OrganizationCodeSequence {
  entityTypeId: number;
  entityType: string;
  prefix: string;
  nextNumber: number;
}

export interface OrganizationListDisplay {
  organizationId: string;
  organizationCode: string;
  name: string;
  displayName?: string;
  organizationTypeId: number;
  organizationType: string;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone: string;
  website?: string;
  isInternational: boolean;
  isActive: boolean;
  isDemo: boolean;
}

export interface OrganizationPartnerOptionResponse {
  organizationId: string;
  organizationCode: string;
  name: string;
  displayName?: string;
}

export interface OrganizationPartnerSettingsResponse {
  partnerOrganizations: OrganizationPartnerOptionResponse[];
  partnersIn: string[];
  partnersOut: string[];
}


