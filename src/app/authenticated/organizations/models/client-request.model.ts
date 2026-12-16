import { FileDetails } from '../../../shared/models/fileDetails';

export interface ClientRequestResponse {
  clientRequestId: string;
  clientRequestStatusId: number;
  name: string;
  displayName?: string;
  organizationTypeId: number;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  isInternational: boolean;
  phone: string;
  fax?: string;
  contactFirstName: string;
  contactLastName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  propertyCount: number;
  officeCount: number;
  organizationId?: string | null;
  featureTypeIds: number[];
  hasLogo: boolean;
  logo?: FileDetails | null;
  createdOn: string;
  modifiedOn: string;
}

/** Super Admin corrections: the Get Started form fields. Send logo only when it is new. */
export interface ClientRequestUpdateRequest {
  name: string;
  displayName?: string;
  address1: string;
  address2?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  isInternational: boolean;
  phone: string;
  fax?: string;
  contactFirstName: string;
  contactLastName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  propertyCount: number;
  officeCount: number;
  featureTypeIds: number[];
  logo?: FileDetails | null;
}

export interface ClientRequestStatusUpdateRequest {
  clientRequestStatusId: number;
  organizationId?: string | null;
}

export interface ClientRequestListDisplay {
  clientRequestId: string;
  createdOn: string;
  status: string;
  name: string;
  organizationType: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  propertyCount: number;
  officeCount: number;
  features: string;
}
