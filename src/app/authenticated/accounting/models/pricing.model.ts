import { FeatureType } from '../../organizations/models/organization-enum';

/** The order features are listed on the Pricing page; any feature not listed here comes last. */
export const PRICING_FEATURE_ORDER: FeatureType[] = [FeatureType.MainProgram, FeatureType.Accounting, FeatureType.Management, FeatureType.Leasing, FeatureType.Owners, FeatureType.Leads, FeatureType.Ticketing, FeatureType.PartnerIntegration, FeatureType.DocuSign, FeatureType.PaymentIntegration, FeatureType.QuickBooks];

export interface PricingFeatureResponse {
  featureTypeId: number;
  featureCode: string;
  featureTypeDescription: string;
  monthlyPrice: number;
}

/** One flat monthly price for Inspections/Maintenance, from this many active properties up to the next tier. */
export interface PricingMaintenanceTier {
  fromProperties: number;
  monthlyPrice: number;
}

/** The monthly price of each active property, and of each inactive property, inside the tier. The two are counted separately. */
export interface PricingPropertyTier {
  fromProperties: number;
  propertyPrice: number;
  inactivePropertyPrice: number;
}

/** One organization's pricing. When it has none of its own this is the default, with the default organization's id. */
export interface PricingResponse {
  organizationId: string;
  includedOffices: number;
  officePrice: number;
  negotiatedDiscount: number;
  features: PricingFeatureResponse[];
  maintenanceTiers: PricingMaintenanceTier[];
  propertyTiers: PricingPropertyTier[];
}

export interface PricingOrganizationResponse {
  organizationId: string;
  organizationCode: string;
  name: string;
  activeProperties: number;
  inactiveProperties: number;
  activeOffices: number;
  featureTypeIds: number[];
  pricing: PricingResponse;
}

/** SuperAdmin Pricing: GET / PUT organization/pricing. */
export interface PricingOverviewResponse {
  defaultPricing: PricingResponse;
  organizations: PricingOrganizationResponse[];
}

export interface PricingFeatureRequest {
  featureTypeId: number;
  monthlyPrice: number;
}

export interface PricingRequest {
  organizationId: string;
  includedOffices: number;
  officePrice: number;
  negotiatedDiscount: number;
  features: PricingFeatureRequest[];
  maintenanceTiers: PricingMaintenanceTier[];
  propertyTiers: PricingPropertyTier[];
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
  inactiveProperties: number;
  inactivePropertyFees: number;
  activeOffices: number;
  officeFees: number;
  monthly: number;
  negotiatedDiscount: number;
  finalMonthly: number;
  annual: number;
}

/** All organizations together (the Total column). */
export interface PricingGrandTotal {
  featureAmounts: Record<number, number>;
  featureSubtotal: number;
  activeProperties: number;
  propertyFees: number;
  inactiveProperties: number;
  inactivePropertyFees: number;
  activeOffices: number;
  officeFees: number;
  monthly: number;
  negotiatedDiscount: number;
  finalMonthly: number;
  annual: number;
}
