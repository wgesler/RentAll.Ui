import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { PricingFeatureResponse, PricingGrandTotal, PricingOrganizationResponse, PricingOrganizationTotal, PricingRequest, PricingResponse } from '../models/pricing.model';
import { PricingService } from '../services/pricing.service';

const PRICE_PATTERN = /^\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/;
const COUNT_PATTERN = /^\s*[0-9]+\s*$/;

/** SuperAdmin Pricing: the monthly rates, and every organization's subscription worked out from its features, active properties and active offices. */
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
  private utilityService = inject(UtilityService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  features: PricingFeatureResponse[] = [];
  organizations: PricingOrganizationResponse[] = [];
  organizationTitleBarOptions: { value: string; label: string; code?: string }[] = [];
  selectedOrganizationId: string | null = null;
  totals: PricingOrganizationTotal[] = [];
  grandTotal: PricingGrandTotal | null = null;
  loadFailed = false;
  isSubmitting = false;

  form: FormGroup = this.fb.group({
    includedProperties: ['0', [Validators.required, Validators.pattern(COUNT_PATTERN)]],
    propertyPrice: ['0.00', [Validators.required, Validators.pattern(PRICE_PATTERN)]],
    includedOffices: ['0', [Validators.required, Validators.pattern(COUNT_PATTERN)]],
    officePrice: ['0.00', [Validators.required, Validators.pattern(PRICE_PATTERN)]],
    features: this.fb.array([])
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

  /** Like Billing: pick one organization to see only its subscription; none shows every organization. */
  onOrganizationDropdownChange(value: string | number | null): void {
    this.selectedOrganizationId = value == null || value === '' ? null : String(value);
    this.recalculate();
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
  formatPriceControl(control: string, index: number | null = null): void {
    const field = index === null ? this.form.get(control) : this.featureArray.at(index)?.get(control);
    if (!field || field.invalid || String(field.value ?? '').trim() === '') {
      return;
    }
    field.setValue(this.parsePrice(field.value).toFixed(2));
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

  applyResponse(response: PricingResponse): void {
    this.features = [...(response?.features || [])].sort((left, right) => left.featureTypeId - right.featureTypeId);
    this.organizations = response?.organizations || [];
    this.organizationTitleBarOptions = this.organizations.map(organization => ({ value: organization.organizationId, label: organization.name || '', code: organization.organizationCode || '' }));
    if (this.selectedOrganizationId && !this.organizations.some(organization => organization.organizationId === this.selectedOrganizationId)) {
      this.selectedOrganizationId = null;
    }
    const featureArray = this.fb.array(this.features.map(feature => this.fb.group({
      featureTypeId: [feature.featureTypeId],
      monthlyPrice: [this.parsePrice(feature.monthlyPrice).toFixed(2), [Validators.required, Validators.pattern(PRICE_PATTERN)]]
    })));
    this.form.setControl('features', featureArray, { emitEvent: false });
    this.form.patchValue({
      includedProperties: String(Number(response?.includedProperties) || 0),
      propertyPrice: this.parsePrice(response?.propertyPrice).toFixed(2),
      includedOffices: String(Number(response?.includedOffices) || 0),
      officePrice: this.parsePrice(response?.officePrice).toFixed(2)
    }, { emitEvent: false });
    this.form.markAsPristine();
    this.recalculate();
  }

  /** The rates as typed (blank or invalid values count as zero in the table until fixed). */
  getRates(): PricingRequest {
    const value = this.form.getRawValue();
    return {
      includedProperties: this.parseCount(value.includedProperties),
      propertyPrice: this.parsePrice(value.propertyPrice),
      includedOffices: this.parseCount(value.includedOffices),
      officePrice: this.parsePrice(value.officePrice),
      features: (value.features || []).map((feature: { featureTypeId: number; monthlyPrice: string }) => ({ featureTypeId: Number(feature.featureTypeId), monthlyPrice: this.parsePrice(feature.monthlyPrice) }))
    };
  }
  //#endregion

  //#region Get Methods
  /** Table feature rows: every feature for all organizations; only the features it has for one organization. */
  get visibleFeatures(): PricingFeatureResponse[] {
    const selected = this.selectedOrganizationId ? this.totals[0] : null;
    return selected ? this.features.filter(feature => selected.featureAmounts[feature.featureTypeId] != null) : this.features;
  }
  //#endregion

  //#region Utility Methods
  recalculate(): void {
    const rates = this.getRates();
    const organizations = this.selectedOrganizationId ? this.organizations.filter(organization => organization.organizationId === this.selectedOrganizationId) : this.organizations;
    this.totals = organizations.map(organization => this.pricingService.calculateOrganization(rates, organization));
    this.grandTotal = this.pricingService.calculateGrandTotal(rates, this.totals);
    this.markViewForCheck();
  }

  formatAmount(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : this.formatter.currencyUsd(value);
  }

  parsePrice(value: unknown): number {
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  }

  parseCount(value: unknown): number {
    const count = Number(String(value ?? '').trim());
    return Number.isInteger(count) && count > 0 ? count : 0;
  }
  //#endregion
}
