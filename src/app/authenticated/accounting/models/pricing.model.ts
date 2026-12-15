/** SuperAdmin Pricing: GET / PUT organization/pricing. */
export interface PricingFeatureResponse {
  featureTypeId: number;
  featureCode: string;
  featureTypeDescription: string;
  monthlyPrice: number;
}

export interface PricingOrganizationResponse {
  organizationId: string;
  organizationCode: string;
  name: string;
  activeProperties: number;
  activeOffices: number;
  featureTypeIds: number[];
}

export interface PricingResponse {
  includedProperties: number;
  propertyPrice: number;
  includedOffices: number;
  officePrice: number;
  features: PricingFeatureResponse[];
  organizations: PricingOrganizationResponse[];
}

export interface PricingFeatureRequest {
  featureTypeId: number;
  monthlyPrice: number;
}

export interface PricingRequest {
  includedProperties: number;
  propertyPrice: number;
  includedOffices: number;
  officePrice: number;
  features: PricingFeatureRequest[];
}

/** One organization's monthly subscription, worked out from the rates. featureAmounts holds the price of each feature it has, or null. */
export interface PricingOrganizationTotal {
  organizationId: string;
  organizationCode: string;
  name: string;
  featureAmounts: Record<number, number | null>;
  featureSubtotal: number;
  activeProperties: number;
  propertyFees: number;
  activeOffices: number;
  officeFees: number;
  monthly: number;
  annual: number;
}

/** All organizations together (the Total column). */
export interface PricingGrandTotal {
  featureAmounts: Record<number, number>;
  featureSubtotal: number;
  activeProperties: number;
  propertyFees: number;
  activeOffices: number;
  officeFees: number;
  monthly: number;
  annual: number;
}
