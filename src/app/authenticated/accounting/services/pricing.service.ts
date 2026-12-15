import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { FeatureType } from '../../organizations/models/organization-enum';
import { PricingGrandTotal, PricingOrganizationResponse, PricingOrganizationTotal, PricingRequest, PricingResponse } from '../models/pricing.model';

/**
 * SuperAdmin Pricing: loads and saves the rates, and works out each organization's subscription.
 * Monthly = the prices of its features (Main Program always) + each active property over the included ones + each active office over the included ones.
 */
@Injectable({
  providedIn: 'root'
})
export class PricingService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'organization/pricing';

  //#region Api
  getPricing(): Observable<PricingResponse> {
    return this.http.get<PricingResponse>(this.controller);
  }

  updatePricing(request: PricingRequest): Observable<PricingResponse> {
    return this.http.put<PricingResponse>(this.controller, request);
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
    const featureSubtotal = this.roundCurrency(Object.values(featureAmounts).reduce<number>((sum, amount) => sum + (amount ?? 0), 0));
    const activeProperties = Math.max(0, Number(organization.activeProperties) || 0);
    const activeOffices = Math.max(0, Number(organization.activeOffices) || 0);
    const propertyFees = this.getOverageFee(activeProperties, rates.includedProperties, rates.propertyPrice);
    const officeFees = this.getOverageFee(activeOffices, rates.includedOffices, rates.officePrice);
    const monthly = this.roundCurrency(featureSubtotal + propertyFees + officeFees);
    return {
      organizationId: organization.organizationId,
      organizationCode: organization.organizationCode,
      name: organization.name,
      featureAmounts,
      featureSubtotal,
      activeProperties,
      propertyFees,
      activeOffices,
      officeFees,
      monthly,
      annual: this.roundCurrency(monthly * 12)
    };
  }

  /** Adds up every organization (the Total column). */
  calculateGrandTotal(rates: PricingRequest, totals: PricingOrganizationTotal[]): PricingGrandTotal {
    const featureAmounts: Record<number, number> = {};
    rates.features.forEach(feature => {
      featureAmounts[feature.featureTypeId] = this.roundCurrency(totals.reduce((sum, total) => sum + (total.featureAmounts[feature.featureTypeId] ?? 0), 0));
    });
    const sum = (pick: (total: PricingOrganizationTotal) => number) => this.roundCurrency(totals.reduce((total, row) => total + pick(row), 0));
    return {
      featureAmounts,
      featureSubtotal: sum(total => total.featureSubtotal),
      activeProperties: totals.reduce((total, row) => total + row.activeProperties, 0),
      propertyFees: sum(total => total.propertyFees),
      activeOffices: totals.reduce((total, row) => total + row.activeOffices, 0),
      officeFees: sum(total => total.officeFees),
      monthly: sum(total => total.monthly),
      annual: sum(total => total.annual)
    };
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
