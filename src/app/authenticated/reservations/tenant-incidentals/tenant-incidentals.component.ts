import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, Subscription, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { UtilityService } from '../../../services/utility.service';
import { FormatterService } from '../../../services/formatter-service';
import { getInvoiceMethods } from '../../accounting/models/accounting-enum';
import { EntityType } from '../../contacts/models/contact-enum';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { SearchableSelectComponent } from '../../shared/searchable-select/searchable-select.component';
import { BillingMethod, getBillingMethods, getBillingTypes, isClientPaymentBillingMethod } from '../models/reservation-enum';
import { TenantIncidentalsRequest, TenantIncidentalsResponse } from '../models/tenant-incidentals.model';
import { TenantIncidentalsService } from '../services/tenant-incidentals.service';
import { PaymentMethodsOnFileResponse } from '../../shared/models/payment-gateway.model';
import { PaymentGatewayService } from '../../shared/services/payment-gateway.service';

/**
 * Tenant Incidentals: the tenant's rent on a Corporate reservation, laid out like the reservation's Billing and Fees.
 * When present, Get Charges bills the tenant on a separate invoice for this rent plus whatever Billing and Fees
 * marks Tenant Pays (pets, maid service, extra fee lines).
 */
@Component({
  standalone: true,
  selector: 'app-tenant-incidentals',
  imports: [CommonModule, ReactiveFormsModule, MaterialModule, SearchableSelectComponent],
  templateUrl: './tenant-incidentals.component.html',
  styleUrl: './tenant-incidentals.component.scss'
})
export class TenantIncidentalsComponent implements OnChanges, OnDestroy, OnInit {
  @Input() reservationId: string | null = null;
  @Input() officeId: number | null = null;
  @Input() defaultBillingTypeId: number | null = null;
  @Input() defaultBillingMethodId: number | null = null;
  /** Tells the reservation whether Tenant Incidentals exists (it shows the Tenant Pays checkboxes). */
  @Output() existsChange = new EventEmitter<boolean>();
  /** The reservation's office takes card / bank payments through Number. */
  @Input() paymentGatewayEnabled = false;
  /** Send Payment Email to the tenant (contact id), for this reservation. */
  @Output() sendPaymentEmail = new EventEmitter<string>();
  /** Charge the tenant's card (isAch: debit their bank account) for the tenant's invoices. */
  @Output() chargeOnFile = new EventEmitter<{ contactId: string; isAch: boolean }>();
  /** Tenant Incidentals was removed (the API also turned the reservation's Tenant Pays flags off). */
  @Output() removed = new EventEmitter<void>();

  private tenantIncidentalsService = inject(TenantIncidentalsService);
  private contactService = inject(ContactService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);
  private newContactDialogService = inject(NewContactDialogService);
  private formatterService = inject(FormatterService);
  private toastr = inject(ToastrService);
  private paymentGatewayService = inject(PaymentGatewayService);

  readonly availableBillingMethods = getBillingMethods();
  readonly availableBillingTypes = getBillingTypes();
  readonly availableInvoiceMethods = getInvoiceMethods();

  isSaving = false;
  /** The last saved record (null: none saved), for discarding unsaved changes. */
  lastSaved: TenantIncidentalsResponse | null = null;
  paymentMethodsOnFile: PaymentMethodsOnFileResponse | null = null;
  exists = false;
  showForm = false;
  form: FormGroup = this.buildForm();
  tenantContacts: ContactResponse[] = [];
  tenantContactOptions: SearchableSelectOption[] = [];
  tenantContactsSubscription?: Subscription;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set());
  destroy$ = new Subject<void>();

  //#region Lifecycle
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reservationId']) {
      this.load();
    } else if (changes['officeId']) {
      this.loadTenantContacts();
    }
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

  //#region Form
  buildForm(): FormGroup {
    return new FormGroup({
      tenantContactId: new FormControl<string | null>(null, [Validators.required]),
      invoiceMethodId: new FormControl<number>(0),
      billingTypeId: new FormControl<number | null>(null, [Validators.required]),
      billingRate: new FormControl<string>('0.00', [Validators.required]),
      billingMethodId: new FormControl<number | null>(null, [Validators.required])
    });
  }

  formatDecimal(fieldName: string): void {
    this.formatterService.formatDecimalControl(this.form.get(fieldName));
  }

  onDecimalInput(event: Event, fieldName: string): void {
    this.formatterService.formatDecimalInput(event, this.form.get(fieldName));
  }

  selectAllOnFocus(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  money(value: unknown): number {
    const parsed = parseFloat(String(value ?? '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
  }
  //#endregion

  //#region Load
  load(): void {
    this.setExists(false);
    this.showForm = false;
    this.loadTenantContacts();
    if (!this.reservationId) {
      return;
    }
    this.utilityService.addLoadItem(this.itemsToLoad$, 'tenantIncidentals');
    this.tenantIncidentalsService.getTenantIncidentals(this.reservationId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'tenantIncidentals'); })).subscribe({
      next: response => {
        if (response) {
          this.populate(response);
          this.loadPaymentMethodsOnFile();
        }
      },
      error: () => this.toastr.error('The tenant incidentals could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error)
    });
  }

  populate(response: TenantIncidentalsResponse): void {
    this.lastSaved = response;
    this.form = this.buildForm();
    this.form.patchValue({
      tenantContactId: response.tenantContactId,
      invoiceMethodId: response.invoiceMethodId,
      billingTypeId: response.billingTypeId,
      billingRate: this.money(response.billingRate).toFixed(2),
      billingMethodId: response.billingMethodId
    }, { emitEvent: false });
    this.showForm = true;
    this.setExists(true);
  }

  /** Reports only real changes: a reload starts at "none" without telling the reservation it was removed. */
  setExists(exists: boolean): void {
    if (this.exists !== exists) {
      this.exists = exists;
      this.existsChange.emit(exists);
    }
  }

  /** Like the reservation's Contact Name: "New Tenant" at the top, then the Tenant contacts for the reservation's office only. */
  loadTenantContacts(selectContactId: string | null = null): void {
    let pendingSelectContactId = selectContactId;
    this.tenantContactsSubscription?.unsubscribe();
    this.tenantContactsSubscription = this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe({
      next: contacts => {
        this.tenantContacts = (contacts || []).filter(c =>
          c.entityTypeId === EntityType.Tenant && this.utilityService.contactHasOfficeAccess(c, this.officeId));
        this.tenantContactOptions = [
          this.newContactDialogService.buildSearchableSelectOption(EntityType.Tenant),
          ...this.tenantContacts
            .map(c => ({ value: c.contactId, label: this.getContactLabel(c) }))
            .sort((a, b) => a.label.localeCompare(b.label))
        ];
        if (pendingSelectContactId && this.tenantContacts.some(c => c.contactId === pendingSelectContactId)) {
          this.onTenantContactChange(pendingSelectContactId);
          pendingSelectContactId = null;
        }
      },
      error: () => {
        this.tenantContacts = [];
        this.tenantContactOptions = [];
      }
    });
  }

  getContactLabel(contact: ContactResponse): string {
    const name = `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim();
    return name || contact.displayName || '';
  }
  //#endregion

  //#region Payments (like the reservation's: Send Payment Email, Charge Card on File / ACH Debit)
  get savedTenantContactId(): string | null {
    return this.exists ? (this.lastSaved?.tenantContactId ?? null) : null;
  }

  /** The saved tenant billing method is Credit Card or ACH Debit, in a Number office. */
  showTenantSendPaymentEmail(): boolean {
    return this.paymentGatewayEnabled && !!this.savedTenantContactId && isClientPaymentBillingMethod(this.lastSaved?.billingMethodId ?? null);
  }

  isTenantAchBilling(): boolean {
    return Number(this.lastSaved?.billingMethodId) === BillingMethod.AchDebit;
  }

  /** Whether the tenant has a card / bank account saved with the payment gateway (their own, not the reservation contact's). */
  loadPaymentMethodsOnFile(): void {
    const tenantContactId = this.lastSaved?.tenantContactId;
    if (!this.reservationId || !tenantContactId) {
      this.paymentMethodsOnFile = null;
      return;
    }
    this.paymentGatewayService.getPaymentMethodsOnFile(this.reservationId, tenantContactId).pipe(take(1)).subscribe({
      next: response => this.paymentMethodsOnFile = response,
      error: () => this.paymentMethodsOnFile = null
    });
  }

  showTenantChargeCardOnFile(): boolean {
    return this.showTenantSendPaymentEmail() && !this.isTenantAchBilling() && !!this.paymentMethodsOnFile?.hasCardOnFile;
  }

  showTenantChargeBankOnFile(): boolean {
    return this.showTenantSendPaymentEmail() && this.isTenantAchBilling() && !!this.paymentMethodsOnFile?.hasBankOnFile;
  }

  onSendTenantPaymentEmail(): void {
    if (this.savedTenantContactId) {
      this.sendPaymentEmail.emit(this.savedTenantContactId);
    }
  }

  onChargeTenantOnFile(isAch: boolean): void {
    if (this.savedTenantContactId) {
      this.chargeOnFile.emit({ contactId: this.savedTenantContactId, isAch });
    }
  }
  //#endregion

  //#region Unsaved changes
  /** Unsaved: a new record not saved yet, or edits since the last save. */
  hasUnsavedChanges(): boolean {
    return this.showForm && !this.isSaving && (!this.exists || this.form.dirty);
  }

  /** Saves when there are unsaved changes; resolves true when nothing needed saving or the save worked. */
  saveIfChanged(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) {
      return Promise.resolve(true);
    }
    return new Promise(resolve => this.save(resolve));
  }

  /** Puts the section back to the last saved record (or closes a new, unsaved one). */
  discardChanges(): void {
    if (this.lastSaved) {
      this.populate(this.lastSaved);
    } else {
      this.showForm = false;
    }
  }
  //#endregion

  //#region Add / Remove
  /** Starts a new Tenant Incidentals record (saved with Save). */
  addTenantIncidentals(): void {
    this.form = this.buildForm();
    this.form.patchValue({
      billingTypeId: this.defaultBillingTypeId,
      billingMethodId: this.defaultBillingMethodId
    }, { emitEvent: false });
    this.showForm = true;
  }

  removeTenantIncidentals(): void {
    if (!this.exists) {
      this.showForm = false;
      return;
    }
    if (!this.reservationId) {
      return;
    }
    this.isSaving = true;
    this.tenantIncidentalsService.deleteTenantIncidentals(this.reservationId).pipe(take(1), finalize(() => { this.isSaving = false; })).subscribe({
      next: () => {
        this.showForm = false;
        this.lastSaved = null;
        this.setExists(false);
        this.removed.emit();
        this.toastr.success('Tenant incidentals removed.', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => this.toastr.error('The tenant incidentals could not be removed. Please try again later, or contact your administrator.', CommonMessage.Error)
    });
  }

  /** "New Tenant": the same new-contact dialog the reservation uses; the saved tenant is selected. */
  openNewTenantContactDialog(): void {
    this.newContactDialogService.openNewContactDialog({
      entityTypeId: EntityType.Tenant,
      preselectPropertyOfficeId: this.officeId ?? undefined
    }).pipe(take(1)).subscribe(result => {
      if (result?.saved && result.contactId) {
        this.loadTenantContacts(result.contactId);
      }
    });
  }

  onTenantContactChange(value: string | number | null): void {
    if (this.newContactDialogService.isNewContactOptionValue(value)) {
      this.form.get('tenantContactId')?.setValue(null);
      this.openNewTenantContactDialog();
      return;
    }
    const contactId = value == null || value === '' ? null : String(value);
    this.form.get('tenantContactId')?.setValue(contactId);
    this.form.get('tenantContactId')?.markAsTouched();
    this.form.markAsDirty();
    // New record: the tenant's Preferences set the invoice method default.
    const contact = this.tenantContacts.find(c => c.contactId === contactId);
    if (contact && !this.exists) {
      if (contact.invoiceMethodTypeId != null) {
        this.form.get('invoiceMethodId')?.setValue(Number(contact.invoiceMethodTypeId));
      }
    }
  }
  //#endregion

  //#region Save
  /** Saves the section; onDone (used when leaving the page) gets whether the save worked. */
  save(onDone?: (saved: boolean) => void): void {
    if (!this.reservationId) {
      onDone?.(false);
      return;
    }
    this.form.markAllAsTouched();
    if (!this.form.get('tenantContactId')?.value) {
      this.toastr.error('Tenant Incidentals: Tenant contact is required.', CommonMessage.Error);
      onDone?.(false);
      return;
    }
    if (this.form.invalid) {
      this.toastr.error('Tenant Incidentals: Please correct the highlighted fields before saving.', CommonMessage.Error);
      onDone?.(false);
      return;
    }
    const v = this.form.getRawValue();
    const request: TenantIncidentalsRequest = {
      tenantContactId: v.tenantContactId,
      billingMethodId: Number(v.billingMethodId ?? 0),
      billingTypeId: Number(v.billingTypeId ?? 0),
      billingRate: this.money(v.billingRate),
      invoiceMethodId: Number(v.invoiceMethodId ?? 0)
    };

    this.isSaving = true;
    this.tenantIncidentalsService.saveTenantIncidentals(this.reservationId, request).pipe(take(1), finalize(() => { this.isSaving = false; })).subscribe({
      next: response => {
        this.populate(response);
        this.loadPaymentMethodsOnFile();
        this.toastr.success('Tenant incidentals saved.', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        onDone?.(true);
      },
      error: (err) => {
        this.toastr.error(typeof err?.error === 'string' ? err.error : 'The tenant incidentals could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
        onDone?.(false);
      }
    });
  }
  //#endregion
}
