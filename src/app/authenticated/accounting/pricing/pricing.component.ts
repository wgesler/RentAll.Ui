import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { FeatureType } from '../../organizations/models/organization-enum';
import { PricingFeatureResponse, PricingGrandTotal, PricingOrganizationResponse, PricingOrganizationTotal, PricingOverviewResponse, PricingRequest, PricingResponse } from '../models/pricing.model';
import { PricingService } from '../services/pricing.service';

const PRICE_PATTERN = /^\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/;
const DISCOUNT_PATTERN = /^\s*-?\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/;
const COUNT_PATTERN = /^\s*[0-9]+\s*$/;

/** SuperAdmin Pricing: the default pricing or the selected organization's, and every organization's subscription worked out from its features, properties and active offices. */
@Component({
  standalone: true,
  selector: 'app-pricing',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule, TitleBarSelectComponent],
  templateUrl: './pricing.component.html',
  styleUrl: './pricing.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PricingComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private pricingService = inject(PricingService);
  private formatter = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  features: PricingFeatureResponse[] = [];
  pricedFeatures: PricingFeatureResponse[] = [];
  defaultPricing: PricingResponse | null = null;
  organizations: PricingOrganizationResponse[] = [];
  organizationTitleBarOptions: { value: string; label: string; code?: string }[] = [];
  selectedOrganizationId: string | null = null;
  totals: PricingOrganizationTotal[] = [];
  grandTotal: PricingGrandTotal | null = null;
  loadFailed = false;
  isSubmitting = false;

  form: FormGroup = this.fb.group({
    includedOffices: ['0', [Validators.required, Validators.pattern(COUNT_PATTERN)]],
    officePrice: ['0.00', [Validators.required, Validators.pattern(PRICE_PATTERN)]],
    negotiatedDiscount: ['0.00', [Validators.required, Validators.pattern(DISCOUNT_PATTERN)]],
    fixedMonthlyFee: ['0.00', [Validators.required, Validators.pattern(PRICE_PATTERN)]],
    features: this.fb.array([]),
    maintenanceTiers: this.fb.array([]),
    propertyTiers: this.fb.array([])
  });

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['pricing']));
  destroy$ = new Subject<void>();

  //#region Pricing
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    // The table follows the rates as they are typed; nothing is saved until Save.
    this.form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.recalculate());
    this.loadPricing();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  /** Pick one organization to see and save its pricing; none shows the default pricing and every organization except demos, which bring in no income. */
  onOrganizationDropdownChange(value: string | number | null): void {
    this.selectedOrganizationId = value == null || value === '' ? null : String(value);
    this.populateForm();
  }

  savePricing(): void {
    if (this.isSubmitting) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.isSubmitting = true;
    this.markViewForCheck();
    this.pricingService.updatePricing(this.getRates()).pipe(take(1), finalize(() => {
      this.isSubmitting = false;
      this.markViewForCheck();
    })).subscribe({
      next: response => {
        this.applyResponse(response);
        this.toastr.success('Pricing saved', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {}
    });
  }

  /** Shows a price with two decimals (250 -> 250.00) when its field loses focus. */
  formatPriceControl(control: string, group: AbstractControl = this.form): void {
    const field = group.get(control);
    if (!field || field.invalid || String(field.value ?? '').trim() === '') {
      return;
    }
    field.setValue(this.parsePrice(field.value).toFixed(2));
  }

  formatDiscountControl(): void {
    const field = this.form.get('negotiatedDiscount');
    if (!field || field.invalid) {
      return;
    }
    field.setValue(this.parseDiscount(field.value).toFixed(2));
  }

  /** Adds a tier 50 properties after the last one, at the same prices. */
  addTier(tiers: FormArray, priceControls: string[]): void {
    const last = tiers.at(tiers.length - 1);
    const prices: Record<string, number> = {};
    priceControls.forEach(control => prices[control] = this.parsePrice(last?.get(control)?.value));
    tiers.push(this.buildTier(this.parseCount(last?.get('fromProperties')?.value) + (last ? 50 : 1), prices));
    this.form.markAsDirty();
  }

  removeTier(tiers: FormArray, index: number): void {
    tiers.removeAt(index);
    this.form.markAsDirty();
  }
  //#endregion

  //#region Data Load Methods
  loadPricing(): void {
    this.pricingService.getPricing().pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'pricing'))).subscribe({
      next: response => this.applyResponse(response),
      error: () => {
        this.loadFailed = true;
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Form Methods
  get featureArray(): FormArray {
    return this.form.get('features') as FormArray;
  }

  get maintenanceTierArray(): FormArray {
    return this.form.get('maintenanceTiers') as FormArray;
  }

  get propertyTierArray(): FormArray {
    return this.form.get('propertyTiers') as FormArray;
  }

  buildTier(fromProperties: number, prices: Record<string, number>): FormGroup {
    const group = this.fb.group({ fromProperties: [String(fromProperties), [Validators.required, Validators.pattern(COUNT_PATTERN)]] }) as FormGroup;
    Object.entries(prices).forEach(([control, price]) => group.addControl(control, this.fb.control(this.parsePrice(price).toFixed(2), [Validators.required, Validators.pattern(PRICE_PATTERN)])));
    return group;
  }

  /** The first tier starts at 1 and every other tier starts after the one before it. */
  validateTierStarts(control: AbstractControl): ValidationErrors | null {
    const starts = ((control as FormArray).getRawValue() as { fromProperties: string }[]).map(tier => Number(tier.fromProperties));
    return starts.length > 0 && starts[0] === 1 && starts.every((start, index) => index === 0 || start > starts[index - 1]) ? null : { tierStarts: true };
  }

  applyResponse(response: PricingOverviewResponse): void {
    this.defaultPricing = response?.defaultPricing ?? null;
    this.organizations = response?.organizations || [];
    this.organizationTitleBarOptions = this.organizations.map(organization => ({ value: organization.organizationId, label: organization.name || '', code: organization.organizationCode || '' }));
    if (this.selectedOrganizationId && !this.organizations.some(organization => organization.organizationId === this.selectedOrganizationId)) {
      this.selectedOrganizationId = null;
    }
    this.populateForm();
  }

  populateForm(): void {
    const pricing = this.selectedPricing;
    this.features = this.mappingService.mapPricingFeatures(pricing?.features || []);
    this.pricedFeatures = this.features.filter(feature => feature.featureTypeId !== FeatureType.Management);
    const featureArray = this.fb.array(this.pricedFeatures.map(feature => this.fb.group({
      featureTypeId: [feature.featureTypeId],
      monthlyPrice: [this.parsePrice(feature.monthlyPrice).toFixed(2), [Validators.required, Validators.pattern(PRICE_PATTERN)]]
    })));
    this.form.setControl('features', featureArray, { emitEvent: false });
    this.form.setControl('maintenanceTiers', this.fb.array((pricing?.maintenanceTiers || []).map(tier => this.buildTier(tier.fromProperties, { monthlyPrice: tier.monthlyPrice })), this.validateTierStarts), { emitEvent: false });
    this.form.setControl('propertyTiers', this.fb.array((pricing?.propertyTiers || []).map(tier => this.buildTier(tier.fromProperties, { propertyPrice: tier.propertyPrice, inactivePropertyPrice: tier.inactivePropertyPrice })), this.validateTierStarts), { emitEvent: false });
    this.form.patchValue({
      includedOffices: String(Number(pricing?.includedOffices) || 0),
      officePrice: this.parsePrice(pricing?.officePrice).toFixed(2),
      negotiatedDiscount: this.parseDiscount(pricing?.negotiatedDiscount).toFixed(2),
      fixedMonthlyFee: this.parsePrice(pricing?.fixedMonthlyFee).toFixed(2)
    }, { emitEvent: false });
    this.form.markAsPristine();
    this.recalculate();
  }

  /** The rates as typed (blank or invalid values count as zero in the table until fixed). */
  getRates(): PricingRequest {
    const value = this.form.getRawValue();
    return {
      organizationId: this.selectedOrganizationId ?? this.defaultPricing?.organizationId ?? '',
      includedOffices: this.parseCount(value.includedOffices),
      officePrice: this.parsePrice(value.officePrice),
      negotiatedDiscount: this.parseDiscount(value.negotiatedDiscount),
      fixedMonthlyFee: this.selectedOrganizationId ? this.parsePrice(value.fixedMonthlyFee) : 0,
      features: (value.features || []).map((feature: { featureTypeId: number; monthlyPrice: string }) => ({ featureTypeId: Number(feature.featureTypeId), monthlyPrice: this.parsePrice(feature.monthlyPrice) })),
      maintenanceTiers: (value.maintenanceTiers || []).map((tier: { fromProperties: string; monthlyPrice: string }) => ({ fromProperties: this.parseCount(tier.fromProperties), monthlyPrice: this.parsePrice(tier.monthlyPrice) })),
      propertyTiers: (value.propertyTiers || []).map((tier: { fromProperties: string; propertyPrice: string; inactivePropertyPrice: string }) => ({ fromProperties: this.parseCount(tier.fromProperties), propertyPrice: this.parsePrice(tier.propertyPrice), inactivePropertyPrice: this.parsePrice(tier.inactivePropertyPrice) }))
    };
  }
  //#endregion

  //#region Get Methods
  /** The selected organization's pricing (its own, or the default when it has none); the default when none is selected. */
  get selectedPricing(): PricingResponse | null {
    return this.organizations.find(organization => organization.organizationId === this.selectedOrganizationId)?.pricing ?? this.defaultPricing;
  }

  /** Table feature rows: every feature for all organizations; only the features it has for one organization. */
  get visibleFeatures(): PricingFeatureResponse[] {
    const selected = this.selectedOrganizationId ? this.totals[0] : null;
    return selected ? this.features.filter(feature => selected.featureAmounts[feature.featureTypeId] != null) : this.features;
  }

  /** With a fixed monthly fee (more than 0) the discount is worked out from it, so the discount can't be typed. */
  get hasFixedMonthlyFee(): boolean {
    return !!this.selectedOrganizationId && this.parsePrice(this.form.get('fixedMonthlyFee')?.value) > 0;
  }

  /** Where a tier ends: one before the next tier's start, or "and up" for the last one. */
  getTierEnd(tiers: FormArray, index: number): string {
    if (index === tiers.length - 1) {
      return 'and up';
    }
    const nextStart = this.parseCount(tiers.at(index + 1).get('fromProperties')?.value);
    return nextStart > 1 ? String(nextStart - 1) : '';
  }
  //#endregion

  //#region Utility Methods
  /** The rates as typed, except that the list of every organization uses an organization's own pricing when it has one. */
  getOrganizationRates(organization: PricingOrganizationResponse, rates: PricingRequest): PricingRequest {
    return !this.selectedOrganizationId && organization.pricing.organizationId === organization.organizationId ? organization.pricing : rates;
  }

  recalculate(): void {
    const rates = this.getRates();
    const organizations = this.selectedOrganizationId ? this.organizations.filter(organization => organization.organizationId === this.selectedOrganizationId) : this.organizations.filter(organization => !organization.isDemo);
    this.totals = organizations.map(organization => this.pricingService.calculateOrganization(this.getOrganizationRates(organization, rates), organization));
    this.grandTotal = this.pricingService.calculateGrandTotal(rates, this.totals);
    if (this.hasFixedMonthlyFee && this.totals[0]) {
      this.form.get('negotiatedDiscount')?.setValue(this.totals[0].negotiatedDiscount.toFixed(2), { emitEvent: false });
    }
    this.markViewForCheck();
  }

  formatAmount(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : this.formatter.currencyUsd(value);
  }

  parsePrice(value: unknown): number {
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  }

  /** Like parsePrice, but keeps a minus sign. */
  parseDiscount(value: unknown): number {
    const price = this.parsePrice(String(value ?? '').replace('-', ''));
    return price > 0 && String(value ?? '').includes('-') ? -price : price;
  }

  parseCount(value: unknown): number {
    const count = Number(String(value ?? '').trim());
    return Number.isInteger(count) && count > 0 ? count : 0;
  }
  //#endregion
}
