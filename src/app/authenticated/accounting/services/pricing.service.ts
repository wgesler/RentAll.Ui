import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { FeatureType } from '../../organizations/models/organization-enum';
import { PricingGrandTotal, PricingMaintenanceTier, PricingOrganizationResponse, PricingOrganizationTotal, PricingOverviewResponse, PricingPropertyTier, PricingRequest } from '../models/pricing.model';

/**
 * SuperAdmin Pricing: loads and saves the rates, and works out each organization's subscription.
 * Monthly = the prices of its features (Main Program always; Inspections/Maintenance by its tier) + its active and its inactive properties, each by tier + each active office over the included ones.
 * Final monthly = monthly + the organization's negotiated discount (a negative amount lowers it), never below zero.
 * With a fixed monthly fee (more than 0), final monthly is the fee and the discount is worked out as fee - monthly, so only the discount moves as properties, offices or features change.
 */
@Injectable({
  providedIn: 'root'
})
export class PricingService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'organization/pricing';

  //#region Api
  getPricing(): Observable<PricingOverviewResponse> {
    return this.http.get<PricingOverviewResponse>(this.controller);
  }

  updatePricing(request: PricingRequest): Observable<PricingOverviewResponse> {
    return this.http.put<PricingOverviewResponse>(this.controller, request);
  }
  //#endregion

  //#region Calculations
  /** One organization's monthly and annual subscription at these rates. Every organization pays for the Main Program. */
  calculateOrganization(rates: PricingRequest, organization: PricingOrganizationResponse): PricingOrganizationTotal {
    const featureTypeIds = new Set([FeatureType.MainProgram as number, ...(organization.featureTypeIds || [])]);
    const featureAmounts: Record<number, number | null> = {};
    rates.features.forEach(feature => {
      featureAmounts[feature.featureTypeId] = featureTypeIds.has(feature.featureTypeId) ? this.roundCurrency(feature.monthlyPrice) : null;
    });
    featureAmounts[FeatureType.Management] = featureTypeIds.has(FeatureType.Management) ? this.getMaintenancePrice(organization.activeProperties, rates.maintenanceTiers) : null;
    const featureSubtotal = this.roundCurrency(Object.values(featureAmounts).reduce<number>((sum, amount) => sum + (amount ?? 0), 0));
    const activeProperties = Math.max(0, Number(organization.activeProperties) || 0);
    const inactiveProperties = Math.max(0, Number(organization.inactiveProperties) || 0);
    const activeOffices = Math.max(0, Number(organization.activeOffices) || 0);
    const propertyFees = this.getPropertyFees(activeProperties, rates.propertyTiers, 'propertyPrice');
    const inactivePropertyFees = this.getPropertyFees(inactiveProperties, rates.propertyTiers, 'inactivePropertyPrice');
    const officeFees = this.getOverageFee(activeOffices, rates.includedOffices, rates.officePrice);
    const monthly = this.roundCurrency(featureSubtotal + propertyFees + inactivePropertyFees + officeFees);
    const fixedMonthlyFee = rates.fixedMonthlyFee > 0 ? this.roundCurrency(rates.fixedMonthlyFee) : null;
    const negotiatedDiscount = fixedMonthlyFee == null ? Math.max(-monthly, this.roundCurrency(rates.negotiatedDiscount)) : this.roundCurrency(fixedMonthlyFee - monthly);
    const finalMonthly = this.roundCurrency(monthly + negotiatedDiscount);
    return {
      organizationId: organization.organizationId,
      organizationCode: organization.organizationCode,
      name: organization.displayName || organization.name,
      featureAmounts,
      featureSubtotal,
      activeProperties,
      propertyFees,
      inactiveProperties,
      inactivePropertyFees,
      activeOffices,
      officeFees,
      monthly,
      fixedMonthlyFee,
      negotiatedDiscount,
      finalMonthly,
      annual: this.roundCurrency(finalMonthly * 12)
    };
  }

  /** Adds up every organization (the Total column). */
  calculateGrandTotal(rates: PricingRequest, totals: PricingOrganizationTotal[]): PricingGrandTotal {
    const featureAmounts: Record<number, number> = {};
    [...rates.features.map(feature => feature.featureTypeId), FeatureType.Management].forEach(featureTypeId => {
      featureAmounts[featureTypeId] = this.roundCurrency(totals.reduce((sum, total) => sum + (total.featureAmounts[featureTypeId] ?? 0), 0));
    });
    const sum = (pick: (total: PricingOrganizationTotal) => number) => this.roundCurrency(totals.reduce((total, row) => total + pick(row), 0));
    return {
      featureAmounts,
      featureSubtotal: sum(total => total.featureSubtotal),
      activeProperties: totals.reduce((total, row) => total + row.activeProperties, 0),
      propertyFees: sum(total => total.propertyFees),
      inactiveProperties: totals.reduce((total, row) => total + row.inactiveProperties, 0),
      inactivePropertyFees: sum(total => total.inactivePropertyFees),
      activeOffices: totals.reduce((total, row) => total + row.activeOffices, 0),
      officeFees: sum(total => total.officeFees),
      monthly: sum(total => total.monthly),
      fixedMonthlyFee: sum(total => total.fixedMonthlyFee ?? 0),
      negotiatedDiscount: sum(total => total.negotiatedDiscount),
      finalMonthly: sum(total => total.finalMonthly),
      annual: sum(total => total.annual)
    };
  }

  /** The flat Inspections/Maintenance price of the tier the active property count falls in (the first tier when there are none). */
  getMaintenancePrice(activeProperties: number, tiers: PricingMaintenanceTier[]): number {
    const sortedTiers = [...tiers].sort((left, right) => left.fromProperties - right.fromProperties);
    const tier = [...sortedTiers].reverse().find(item => activeProperties >= item.fromProperties) ?? sortedTiers[0];
    return this.roundCurrency(tier?.monthlyPrice ?? 0);
  }

  /** Each property at the price of the tier it falls in, so only the properties past a tier's start get that tier's price. */
  getPropertyFees(properties: number, tiers: PricingPropertyTier[], price: 'propertyPrice' | 'inactivePropertyPrice'): number {
    const sortedTiers = [...tiers].sort((left, right) => left.fromProperties - right.fromProperties);
    return this.roundCurrency(sortedTiers.reduce((sum, tier, index) => {
      const lastProperty = index + 1 < sortedTiers.length ? Math.min(properties, sortedTiers[index + 1].fromProperties - 1) : properties;
      return sum + Math.max(0, lastProperty - tier.fromProperties + 1) * tier[price];
    }, 0));
  }

  /** What is charged for the count over the included number (none when at or under it). */
  getOverageFee(count: number, included: number, price: number): number {
    const extra = Math.max(0, (Number(count) || 0) - Math.max(0, Number(included) || 0));
    return this.roundCurrency(extra * (Number(price) || 0));
  }

  roundCurrency(value: number): number {
    return Math.round((Number(value) || 0) * 100) / 100;
  }
  //#endregion
}
