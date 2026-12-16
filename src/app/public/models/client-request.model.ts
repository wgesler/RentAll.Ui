import { FileDetails } from '../../shared/models/fileDetails';

/** The public Get Started form. homePage is a hidden field people never see; bots that fill it in are ignored. */
export interface ClientRequestCreateRequest {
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
  contactPhone?: string;
  website?: string;
  propertyCount: number;
  officeCount: number;
  featureTypeIds: number[];
  logo?: FileDetails | null;
  homePage: string;
}

export interface NewClientFeatureOption {
  featureTypeId: number;
  label: string;
  description: string;
  isIncluded: boolean;
}
