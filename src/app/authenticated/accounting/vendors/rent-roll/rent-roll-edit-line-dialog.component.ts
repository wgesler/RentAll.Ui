import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, Subscription, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { SearchableSelectComponent } from '../../../shared/searchable-select/searchable-select.component';
import { SearchableSelectOption } from '../../../shared/models/searchable-select.model';
import { ChartOfAccountsService } from '../../services/chart-of-accounts.service';
import { ContactService } from '../../../contacts/services/contact.service';
import { ContactResponse } from '../../../contacts/models/contact.model';
import { EntityType, TermType, getTermType } from '../../../contacts/models/contact-enum';
import { AuthService } from '../../../../services/auth.service';
import { UtilityService } from '../../../../services/utility.service';
import { OfficeService } from '../../../organizations/services/office.service';
import { AccountingOfficeResponse } from '../../../organizations/models/accounting-office.model';
import { BankCardResponse } from '../../../organizations/models/bank.model';
import { AccountingOfficeService } from '../../../organizations/services/accounting-office.service';
import { MappingService } from '../../../../services/mapping.service';
import { PropertyService } from '../../../properties/services/property.service';
import { ReceiptType, getAgreementLineReceiptTypes } from '../../../maintenance/models/maintenance-enums';
import { PropertyCodeResponse } from '../../../properties/models/property.model';
import { NewContactDialogService } from '../../../shared/contacts/new-contact-dialog.service';
import { RECEIPT_COMPANY_PROPERTY_ID, isReceiptCompanyPropertyId } from '../../../maintenance/models/receipt.model';
import { RentRollEditLineDialogData, RentRollEditLineDialogResult } from '../../models/rent-roll.model';
import { Currency, getCurrencies, getCurrencySymbol } from '../../models/accounting-enum';

@Component({
  standalone: true,
  selector: 'app-rent-roll-edit-line-dialog',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule, SearchableSelectComponent],
  templateUrl: './rent-roll-edit-line-dialog.component.html',
  styleUrl: './rent-roll-edit-line-dialog.component.scss'
})
export class RentRollEditLineDialogComponent implements OnDestroy {
  protected data = inject<RentRollEditLineDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<RentRollEditLineDialogComponent, RentRollEditLineDialogResult | undefined>>(MatDialogRef);
  private fb = inject(FormBuilder);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private contactService = inject(ContactService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private mappingService = inject(MappingService);
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private newContactDialogService = inject(NewContactDialogService);

  form: FormGroup;
  officeOptions: SearchableSelectOption<number>[] = [];
  vendorOptions: SearchableSelectOption<string>[] = [];
  bankCardOptions: SearchableSelectOption<number>[] = [{ value: 0, label: 'Bill' }];
  propertyOptions: SearchableSelectOption<string>[] = [];
  chartOfAccountOptions: SearchableSelectOption<number>[] = [];
  receiptTypeOptions = getAgreementLineReceiptTypes();
  defaultTerms = getTermType(TermType.DueOnReceipt) || 'Due on receipt';
  vendorById = new Map<string, ContactResponse>();
  propertyOfficeById = new Map<string, number>();
  allPropertyCodes: PropertyCodeResponse[] = [];
  bankCardLoadId = 0;
  contacts: ContactResponse[] = [];
  chartOfAccountsSubscription?: Subscription;
  destroy$ = new Subject<void>();

  currencyOptions = getCurrencies();

  constructor() {
    this.loadContacts();
    const data = this.data;

    this.form = this.fb.group({
      officeId: [this.parseNullablePositiveInteger(data.officeId), Validators.required],
      propertyId: [this.normalizeOptionalText(data.propertyId)],
      vendorId: [(data.vendorId || '').trim()],
      vendorName: [data.vendorName || ''],
      bankCardId: [Number(data.bankCardId) > 0 ? Number(data.bankCardId) : 0],
      terms: [{ value: data.terms || this.defaultTerms, disabled: true }],
      chartOfAccountId: [data.chartOfAccountId ?? null],
      startDate: [this.toDateControlValue(data.startDate)],
      endDate: [this.toDateControlValue(data.endDate)],
      deposit: [this.formatCurrencyInput(data.depositAmount)],
      oneTime: [this.formatCurrencyInput(data.oneTimeAmount)],
      monthly: [this.formatCurrencyInput(data.monthlyAmount)],
      daily: [this.formatCurrencyInput(data.dailyAmount)],
      currencyId: [Number(data.currencyId ?? Currency.Usd)],
      isRent: [!!data.isRent],
      receiptTypeId: [data.receiptTypeId ?? ReceiptType.Company, Validators.required],
      notes: [(data.notes || '').trim()]
    });
    if (data.allowPropertySelection) {
      this.form.get('propertyId')?.setValidators([Validators.required]);
      this.form.get('propertyId')?.updateValueAndValidity({ emitEvent: false });
    }
    this.updateVendorValidators();
    this.loadOfficeOptions();
    this.loadPropertyOptions();
    this.loadVendorOptions();
    this.loadBankCardOptions();
    this.loadChartOfAccountOptions();
  }

  //#region Rent Roll Edit Line Dialog
  updateVendorValidators(): void {
    const vendorName = this.form.get('vendorName');
    if (this.showVendorNameField) {
      vendorName?.setValidators([Validators.required]);
    } else {
      vendorName?.clearValidators();
    }
    vendorName?.updateValueAndValidity({ emitEvent: false });
  }

  applyBankCardOptions(offices: AccountingOfficeResponse[], officeId: number): void {
    const office = offices.find(item => Number(item.officeId) === officeId) ?? null;
    const officeCards = this.toBankCardSelectOptions(office?.bankCards);
    const cards = officeCards.length > 0
      ? officeCards
      : this.toBankCardSelectOptions(offices.flatMap(item => item.bankCards || []));
    this.setBankCardOptions(cards);
  }

  applyOfficeFromSelectedProperty(): void {
    const propertyId = this.normalizeOptionalText(this.form.get('propertyId')?.value);
    if (!propertyId || isReceiptCompanyPropertyId(propertyId)) {
      return;
    }

    const propertyOfficeId = this.propertyOfficeById.get(propertyId) ?? null;
    if (!propertyOfficeId) {
      return;
    }

    const currentOfficeId = this.parseNullablePositiveInteger(this.form.get('officeId')?.value);
    if (currentOfficeId === propertyOfficeId) {
      return;
    }

    this.form.patchValue({ officeId: propertyOfficeId }, { emitEvent: false });
    this.applyPropertyOptions();
    this.loadVendorOptions();
    this.loadBankCardOptions();
    this.loadChartOfAccountOptions();
  }

  selectedOfficeId(): number {
    return this.parseNullablePositiveInteger(this.form.get('officeId')?.value) ?? 0;
  }

  applyPropertyOptions(): void {
    const officeId = this.selectedOfficeId();
    const scopedProperties = this.allPropertyCodes
      .filter(property => !officeId || Number(property.officeId) === officeId);
    this.propertyOptions = [
      { value: RECEIPT_COMPANY_PROPERTY_ID, label: 'Company' },
      ...scopedProperties
        .map(property => ({
          value: (property.propertyId || '').trim(),
          label: (property.propertyCode || '').trim() || (property.shortAddress || '').trim() || 'Property'
        }))
        .filter(option => !!option.value)
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
    ];

    const selectedPropertyId = this.normalizeOptionalText(this.form.get('propertyId')?.value);
    if (selectedPropertyId && !this.propertyOptions.some(option => option.value === selectedPropertyId)) {
      if (!isReceiptCompanyPropertyId(selectedPropertyId)) {
        this.form.patchValue({ propertyId: null }, { emitEvent: false });
      }
    }
  }

  openNewVendorDialog(): void {
    this.newContactDialogService.openNewContactDialog({
      entityTypeId: EntityType.Vendor,
      preselectPropertyOfficeId: this.selectedOfficeId() || null
    }).pipe(take(1)).subscribe(result => {
      const contactId = String(result?.contactId || '').trim();
      if (!result?.saved || !contactId) {
        return;
      }
      this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
        next: () => {
          this.loadVendorOptions(contactId);
        }
      });
    });
  }
  //#endregion

  //#region Data Load Methods
  loadBankCardOptions(): void {
    const officeId = this.selectedOfficeId();
    const loadId = ++this.bankCardLoadId;
    if (!officeId) {
      this.setBankCardOptions([]);
      return;
    }

    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe(offices => {
      if (loadId !== this.bankCardLoadId) {
        return;
      }
      const list = offices || [];
      this.applyBankCardOptions(list, officeId);
      if (this.bankCardOptions.length > 1) {
        return;
      }
      this.accountingOfficeService.getAccountingOfficeById(officeId).pipe(take(1)).subscribe({
        next: office => {
          if (loadId !== this.bankCardLoadId) {
            return;
          }
          const detailCards = this.toBankCardSelectOptions(office?.bankCards);
          if (detailCards.length > 0) {
            this.setBankCardOptions(detailCards);
          }
        }
      });
    });
  }

  loadOfficeOptions(): void {
    const organizationId = this.authService.getUser()?.organizationId?.trim() || '';
    if (!organizationId) {
      this.officeOptions = [];
      return;
    }

    this.officeService.ensureOfficesLoaded(organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe({
          next: offices => {
            this.officeOptions = (offices || [])
              .filter(office => office.organizationId === organizationId && office.isActive)
              .map(office => ({
                value: office.officeId,
                label: office.name
              }))
              .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
          },
          error: () => {
            this.officeOptions = [];
          }
        });
      },
      error: () => {
        this.officeOptions = [];
      }
    });
  }

  loadPropertyOptions(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: (properties: PropertyCodeResponse[]) => {
            this.allPropertyCodes = properties || [];
            this.propertyOfficeById = new Map<string, number>();
            for (const property of this.allPropertyCodes) {
              const propertyId = (property.propertyId || '').trim();
              const officeId = Number(property.officeId || 0);
              if (propertyId && Number.isFinite(officeId) && officeId > 0) {
                this.propertyOfficeById.set(propertyId, officeId);
              }
            }
            this.applyOfficeFromSelectedProperty();
            this.applyPropertyOptions();
          },
          error: () => {
            this.allPropertyCodes = [];
            this.propertyOfficeById = new Map<string, number>();
            this.propertyOptions = [];
          }
        });
      }
    });
  }

  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
        });
      }
    });
  }

  loadVendorOptions(preferredVendorId?: string | null): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        const officeId = this.selectedOfficeId();
        const vendors = this.contacts
          .filter(contact => contact.entityTypeId === EntityType.Vendor)
          .filter(contact => !!officeId && this.utilityService.contactHasOfficeAccess(contact, officeId));
        this.vendorById = new Map<string, ContactResponse>();
        const vendorOptions = vendors
          .map(contact => {
            const vendorId = String(contact.contactId || '').trim();
            if (!vendorId) {
              return null;
            }
            this.vendorById.set(vendorId, contact);
            return {
              value: vendorId,
              label: this.utilityService.getVendorDropdownLabel(contact)
            } as SearchableSelectOption<string>;
          })
          .filter((option): option is SearchableSelectOption<string> => !!option)
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
        const newVendorOption = this.newContactDialogService.buildSearchableSelectOption(EntityType.Vendor);
        this.vendorOptions = [newVendorOption, ...vendorOptions];
        const normalizedPreferredVendorId = this.normalizeOptionalText(preferredVendorId);
        if (normalizedPreferredVendorId && this.vendorById.has(normalizedPreferredVendorId)) {
          this.onVendorChange(normalizedPreferredVendorId);
        }
      }
    });
  }

  loadChartOfAccountOptions(): void {
    const officeId = this.selectedOfficeId();
    if (!officeId) {
      this.chartOfAccountOptions = [];
      return;
    }

    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe(() => {
      this.chartOfAccountsSubscription?.unsubscribe();
      this.chartOfAccountsSubscription = this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
        this.chartOfAccountOptions = (accounts || [])
          .filter(account => account.officeId === officeId)
          .map(account => ({
            value: account.accountId,
            label: this.utilityService.getChartOfAccountDropdownLabel(account)
          }))
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
      });
    });
  }
  //#endregion

  //#region Form Response Methods
  onCancel(): void {
    this.dialogRef.close();
  }

  onSave(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.dialogRef.close({
      officeId: this.parseNullablePositiveInteger(value.officeId),
      propertyId: this.normalizeOptionalText(value.propertyId),
      vendorId: this.showVendorNameField ? null : this.normalizeOptionalText(value.vendorId),
      vendorName: (value.vendorName || '').toString().trim(),
      bankCardId: this.showVendorNameField ? Number(value.bankCardId) : null,
      terms: (this.form.get('terms')?.value || '').toString().trim(),
      chartOfAccountId: this.parseNullablePositiveInteger(value.chartOfAccountId),
      startDate: this.toDateOnlyString(value.startDate),
      endDate: this.toDateOnlyString(value.endDate),
      deposit: this.parseNullableNumber(value.deposit),
      oneTime: this.parseNullableNumber(value.oneTime),
      monthly: this.parseNullableNumber(value.monthly),
      daily: this.parseNullableNumber(value.daily),
      currencyId: Number(value.currencyId ?? Currency.Usd),
      isRent: !!value.isRent,
      receiptTypeId: Number(value.receiptTypeId),
      notes: this.normalizeOptionalText(value.notes)
    });
  }

  onCurrencyChange(value: string | number | null | undefined): void {
    const currencyId = Number(value ?? Currency.Usd);
    this.form.get('currencyId')?.setValue(Number.isFinite(currencyId) ? currencyId : Currency.Usd);
    (['deposit', 'oneTime', 'monthly', 'daily'] as const).forEach(controlName => this.onCurrencyBlur(controlName));
  }

  onCurrencyBlur(controlName: 'deposit' | 'oneTime' | 'monthly' | 'daily'): void {
    const control = this.form.get(controlName);
    if (!control) {
      return;
    }
    const parsed = this.parseNullableNumber(control.value);
    control.setValue(this.formatCurrencyInput(parsed ?? 0), { emitEvent: false });
  }

  onVendorChange(value: string | number | null): void {
    const vendorId = this.normalizeOptionalText(value);
    if (this.newContactDialogService.isNewContactOptionValue(vendorId, EntityType.Vendor)) {
      this.form.patchValue({
        vendorId: null,
        vendorName: ''
      }, { emitEvent: false });
      this.form.get('terms')?.setValue(this.defaultTerms, { emitEvent: false });
      this.openNewVendorDialog();
      return;
    }
    const vendor = vendorId ? (this.vendorById.get(vendorId) || null) : null;
    const vendorName = vendor ? this.utilityService.getVendorDropdownLabel(vendor) : '';
    const terms = vendor ? (getTermType(vendor.paymentTermsId) || this.defaultTerms) : this.defaultTerms;
    this.form.patchValue({
      vendorId,
      vendorName
    }, { emitEvent: false });
    this.form.get('terms')?.setValue(terms, { emitEvent: false });
  }

  onPropertyChange(value: string | number | null): void {
    const propertyId = this.normalizeOptionalText(value);
    this.form.patchValue({
      propertyId
    }, { emitEvent: false });
    this.applyOfficeFromSelectedProperty();
  }

  onOfficeChange(value: string | number | null): void {
    const officeId = this.parseNullablePositiveInteger(value);
    const previousOfficeId = this.parseNullablePositiveInteger(this.form.get('officeId')?.value);
    this.form.patchValue({ officeId }, { emitEvent: false });
    if (officeId !== previousOfficeId) {
      const selectedPropertyId = this.normalizeOptionalText(this.form.get('propertyId')?.value);
      const propertyMatchesOffice = !!selectedPropertyId
        && (isReceiptCompanyPropertyId(selectedPropertyId)
          || this.propertyOfficeById.get(selectedPropertyId) === officeId);
      this.form.patchValue({
        propertyId: this.data.allowPropertySelection && !propertyMatchesOffice
          ? null
          : this.form.get('propertyId')?.value,
        vendorId: null,
        vendorName: '',
        bankCardId: 0,
        chartOfAccountId: null
      }, { emitEvent: false });
      this.form.get('terms')?.setValue(this.defaultTerms, { emitEvent: false });
    }
    this.applyPropertyOptions();
    this.loadVendorOptions();
    this.loadBankCardOptions();
    this.loadChartOfAccountOptions();
    this.updateVendorValidators();
  }

  onBankCardChange(value: string | number | null): void {
    const bankCardId = Number(value ?? 0);
    const isCard = Number.isFinite(bankCardId) && bankCardId > 0;
    this.form.patchValue({
      bankCardId: isCard ? Math.trunc(bankCardId) : 0,
      vendorId: null,
      vendorName: isCard ? (this.form.get('vendorName')?.value || '') : ''
    }, { emitEvent: false });
    if (!isCard) {
      this.form.get('terms')?.setValue(this.defaultTerms, { emitEvent: false });
    }
    this.updateVendorValidators();
  }
  //#endregion

  //#region Get Methods
  get showVendorNameField(): boolean {
    return Number(this.form.get('bankCardId')?.value ?? 0) > 0;
  }

  /** Amounts show the line's currency symbol. */
  get amountCurrencySymbol(): string {
    return getCurrencySymbol(Number(this.form?.get('currencyId')?.value ?? this.data?.currencyId ?? Currency.Usd));
  }
  //#endregion

  //#region Helper Methods
  toDateControlValue(value: string | null | undefined): Date | null {
    return this.utilityService.parseCalendarDateInput(value ?? null);
  }

  toDateOnlyString(value: unknown): string | null {
    return this.utilityService.toDateOnlyJsonString(value);
  }

  parseNullableNumber(value: unknown): number | null {
    const raw = (value || '').toString().trim();
    if (!raw) {
      return null;
    }
    const parsed = Number(raw.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }

  parseNullablePositiveInteger(value: unknown): number | null {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return Math.trunc(parsed);
  }

  normalizeOptionalText(value: unknown): string | null {
    const raw = (value || '').toString().trim();
    return raw.length > 0 ? raw : null;
  }

  formatCurrencyInput(value: number | null | undefined): string {
    const parsed = Number(value ?? 0);
    const symbol = this.form ? this.amountCurrencySymbol : getCurrencySymbol(Number(this.data?.currencyId ?? Currency.Usd));
    if (!Number.isFinite(parsed)) {
      return `${symbol}0.00`;
    }
    return `${symbol}${parsed.toFixed(2)}`;
  }

  toBankCardSelectOptions(cards: BankCardResponse[] | null | undefined): SearchableSelectOption<number>[] {
    const seen = new Set<number>();
    return this.mappingService.mapBankCardsFromResponse(cards)
      .filter(card => Number(card.bankCardId) > 0)
      .map(card => ({
        value: Number(card.bankCardId),
        label: (card.displayName || '').trim() || (card.cardName || '').trim()
      }))
      .filter(option => {
        if (!option.label || seen.has(option.value)) {
          return false;
        }
        seen.add(option.value);
        return true;
      })
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }));
  }

  setBankCardOptions(cards: SearchableSelectOption<number>[]): void {
    this.bankCardOptions = [{ value: 0, label: 'Bill' }, ...cards];
    const current = Number(this.form.get('bankCardId')?.value ?? 0);
    if (current > 0 && !this.bankCardOptions.some(option => option.value === current)) {
      this.onBankCardChange(0);
    }
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

}
