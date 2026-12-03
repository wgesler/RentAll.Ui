import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { finalize, take } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { getInvoiceMethods } from '../../accounting/models/accounting-enum';
import { EntityType } from '../../contacts/models/contact-enum';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { SearchableSelectComponent } from '../../shared/searchable-select/searchable-select.component';
import { getBillingMethods, getBillingTypes } from '../models/reservation-enum';
import { TenantIncidentalsRequest, TenantIncidentalsResponse } from '../models/tenant-incidentals.model';
import { TenantIncidentalsService } from '../services/tenant-incidentals.service';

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
export class TenantIncidentalsComponent implements OnChanges {
  @Input() reservationId: string | null = null;
  @Input() officeId: number | null = null;
  @Input() defaultBillingTypeId: number | null = null;
  @Input() defaultBillingMethodId: number | null = null;
  /** Tells the reservation whether Tenant Incidentals exists (it shows the Tenant Pays checkboxes). */
  @Output() existsChange = new EventEmitter<boolean>();

  private tenantIncidentalsService = inject(TenantIncidentalsService);
  private contactService = inject(ContactService);
  private newContactDialogService = inject(NewContactDialogService);
  private formatterService = inject(FormatterService);
  private toastr = inject(ToastrService);

  readonly availableBillingMethods = getBillingMethods();
  readonly availableBillingTypes = getBillingTypes();
  readonly availableInvoiceMethods = getInvoiceMethods();

  isLoading = false;
  isSaving = false;
  exists = false;
  showForm = false;
  form: FormGroup = this.buildForm();
  tenantContacts: ContactResponse[] = [];
  tenantContactOptions: SearchableSelectOption[] = [];

  //#region Lifecycle
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reservationId']) {
      this.load();
    }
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
    this.isLoading = true;
    this.tenantIncidentalsService.getTenantIncidentals(this.reservationId).pipe(take(1), finalize(() => { this.isLoading = false; })).subscribe({
      next: response => {
        if (response) {
          this.populate(response);
        }
      },
      error: () => this.toastr.error('Unable to load the tenant incidentals.')
    });
  }

  populate(response: TenantIncidentalsResponse): void {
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

  setExists(exists: boolean): void {
    if (this.exists !== exists) {
      this.exists = exists;
      this.existsChange.emit(exists);
    } else if (!exists) {
      this.existsChange.emit(false);
    }
  }

  /** Same list as the reservation's Contact Name: "New Tenant" at the top, then the Tenant contacts. */
  loadTenantContacts(selectContactId: string | null = null): void {
    this.contactService.getAllContacts().pipe(take(1)).subscribe({
      next: contacts => {
        this.tenantContacts = (contacts || []).filter(c => c.entityTypeId === EntityType.Tenant);
        this.tenantContactOptions = [
          this.newContactDialogService.buildSearchableSelectOption(EntityType.Tenant),
          ...this.tenantContacts
            .map(c => ({ value: c.contactId, label: this.getContactLabel(c) }))
            .sort((a, b) => a.label.localeCompare(b.label))
        ];
        if (selectContactId) {
          this.onTenantContactChange(selectContactId);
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
        this.setExists(false);
        this.toastr.success('Tenant incidentals removed.');
      },
      error: () => this.toastr.error('Unable to remove the tenant incidentals.')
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
  save(): void {
    if (!this.reservationId) {
      return;
    }
    this.form.markAllAsTouched();
    if (!this.form.get('tenantContactId')?.value) {
      this.toastr.error('A tenant contact is required. Create one with "New Tenant" if needed.');
      return;
    }
    if (this.form.invalid) {
      this.toastr.error('Please correct the highlighted fields before saving.');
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
        this.toastr.success('Tenant incidentals saved.');
      },
      error: (err) => this.toastr.error(typeof err?.error === 'string' ? err.error : 'Unable to save the tenant incidentals.')
    });
  }
  //#endregion
}
