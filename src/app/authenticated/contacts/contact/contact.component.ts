import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnChanges, OnDestroy, OnInit, AfterViewChecked, Input, Output, EventEmitter, SimpleChanges, TemplateRef, ViewChild, inject } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatTooltip } from '@angular/material/tooltip';
import { AbstractControl, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, filter, finalize, forkJoin, of, skip, switchMap, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message.enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { NavigationContextService } from '../../../services/navigation-context.service';
import { ImageOptimizationFailedError, UtilityService } from '../../../services/utility.service';
import { getNumberQueryParam, getStringQueryParam } from '../../shared/query-param.utils';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { PropertyService } from '../../properties/services/property.service';
import { PropertyListResponse } from '../../properties/models/property.model';
import { EntityType, getContactTypes, getEntityType, OwnerType, getOwnerTypes, VendorType, getVendorTypes, getTermTypes, TermType, getFederalTaxTypes, getOwnerDocumentTypes, getOwnerIdTypes, getPropertyManagerTypes } from '../models/contact-enum';
import { ChargeGrouping, InvoiceMethod, getChargeGroupings, getInvoiceMethods } from '../../accounting/models/accounting-enum';
import { getProrateTypes, ProrateType } from '../../reservations/models/reservation-enum';
import { ReservationService } from '../../reservations/services/reservation.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ContactBankRequest, ContactCardRequest, ContactCardResponse, ContactRequest, ContactResponse, W9ExtractResponse } from '../models/contact.model';
import { FileDetails } from '../../documents/models/document.model';
import { ContactService } from '../services/contact.service';
import { ContactCardService } from '../services/contact-card.service';
import { getBankAccountTypes } from '../../organizations/models/bank-account-type-enum';
import { getCardTypes } from '../../organizations/models/card-type-enum';
import { PdfThumbnailService } from '../../../services/pdf-thumbnail.service';
import { UserService } from '../../users/services/user.service';
import { UserRequest, UserResponse } from '../../users/models/user.model';
import { UserGroups } from '../../users/models/user-enums';
import { LeadsService } from '../../leads/services/leads.service';
import { PublicOwnerContactUpsertRequest } from '../../leads/models/owner-form-share.model';

@Component({
    standalone: true,
    selector: 'app-contact',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule],
    templateUrl: './contact.component.html',
    styleUrl: './contact.component.scss'
})

export class ContactComponent implements OnInit, OnChanges, AfterViewChecked, OnDestroy {

  @Input() id: string = 'new';
  /** When embedded with prefill, update this existing contact on save without loading by id. */
  @Input() linkedContactId: string | null = null;
  @Input() copyFrom: string | null = null;
  @Input() presetEntityTypeId: number | null = null;
  @Input() presetOfficeId: number | null = null;
  @Input() selectedOrganizationId: string | null = null;
  @Input() preselectPropertyCodes: string[] = [];
  @Input() preselectPropertyOfficeId: number | null = null;
  @Input() ownerLeadId: number | null = null;
  @Input() compactDialogMode: boolean = false;
  /** Owner tab renders W9, bank, and card as sibling accordions outside Basic Information. */
  @Input() placeExtraAccordionsOutside = false;
  @Input() showDialogCancelButton: boolean = false;
  @Input() prefillContact: Record<string, unknown> | null = null;
  @Input() publicOwnerToken: string | null = null;
  @Input() publicReadOnlyContactCode: string | null = null;
  @Output() extraAccordionsReady = new EventEmitter<TemplateRef<unknown>>();
  @Output() closed = new EventEmitter<{ saved?: boolean; contactId?: string; entityTypeId?: number }>();
  @ViewChild('extraAccordions') extraAccordions?: TemplateRef<unknown>;
  @ViewChild('w9FileInput') w9FileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('insuranceFileInput') insuranceFileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('documentFrontFileInput') documentFrontFileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('documentBackFileInput') documentBackFileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('identificationNumberInput') identificationNumberInputRef: ElementRef<HTMLInputElement> | null = null;
  accountNumberInputRef: ElementRef<HTMLInputElement> | null = null;
  // The bank row only renders once a bank account is on file, so fill the masked number in when the input appears.
  @ViewChild('accountNumberInput') set accountNumberInputElement(ref: ElementRef<HTMLInputElement> | undefined) {
    this.accountNumberInputRef = ref ?? null;
    if (ref) {
      queueMicrotask(() => this.syncAccountNumberInput());
    }
  }
  @ViewChild('contactCardPanInput') contactCardPanInputRef: ElementRef<HTMLInputElement> | null = null;

  private contactService = inject(ContactService);
  private contactCardService = inject(ContactCardService);
  private reservationService = inject(ReservationService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private commonService = inject(CommonService);
  private formatterService = inject(FormatterService);
  private authService = inject(AuthService);
  private leadsService = inject(LeadsService);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private mappingService = inject(MappingService);
  private navigationContextService = inject(NavigationContextService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  private pdfThumbnailService = inject(PdfThumbnailService);
  private userService = inject(UserService);
  private cdr = inject(ChangeDetectorRef);
  private dialogData? = inject<{
    preloadedContact?: ContactResponse;
    entityTypeId?: number;
    compactDialogMode?: boolean;
    showDialogCancelButton?: boolean;
    preselectPropertyCodes?: string[];
    preselectPropertyOfficeId?: number;
}>(MAT_DIALOG_DATA, { optional: true });

  extraAccordionsEmitted = false;
  ratingStars: number[] = [1, 2, 3, 4, 5];
  EntityType = EntityType;
  OwnerType = OwnerType;
  VendorType = VendorType;

  form: FormGroup;
  isAddMode: boolean = false;
  isEmbedded: boolean = true;
  isInOwnerMode: boolean = false;
  returnUrl: string | null = null;
  organizationId = '';
  states: string[] = [];
  
  contactId: string;
  contact: ContactResponse;
  availableContactTypes: { value: number, label: string }[] = [];
  availableOwnerTypes: { value: number; label: string }[] = [];
  availableVendorTypes: { value: number; label: string }[] = [];
  availablePaymentTerms: { value: number; label: string }[] = [];
  availableProrateTypes: { value: number; label: string }[] = [];
  availableInvoiceMethods: { value: number; label: string }[] = [];
  readonly availableChargeGroupings = getChargeGroupings();
  availableFederalTaxTypes: { value: number; label: string }[] = [];
  availableOwnerIdTypes: { value: number; label: string }[] = [];
  availableOwnerDocumentTypes: { value: number; label: string }[] = [];
  availablePropertyManagerTypes: { value: number; label: string }[] = [];

  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  availableDefaultOffices: { value: number, name: string }[] = [];

  allProperties: PropertyListResponse[] = [];
  availablePropertyCodes: { value: string; label: string }[] = [];

  w9FileName: string | null = null;
  w9FileDataUrl: string | null = null;
  w9FileContentType: string | null = null;
  w9FileDetails: FileDetails | null = null;
  w9Path: string | null = null;
  hasNewW9Upload = false;
  isExtractingW9 = false;
  w9ExtractToken = 0;
  insuranceFileName: string | null = null;
  insuranceFileDataUrl: string | null = null;
  insuranceFileContentType: string | null = null;
  insuranceFileDetails: FileDetails | null = null;
  insurancePath: string | null = null;
  hasNewInsuranceUpload = false;
  documentFrontFileName: string | null = null;
  documentFrontFileDataUrl: string | null = null;
  documentFrontFileContentType: string | null = null;
  documentFrontFileDetails: FileDetails | null = null;
  documentFrontPath: string | null = null;
  hasNewDocumentFrontUpload = false;
  documentBackFileName: string | null = null;
  documentBackFileDataUrl: string | null = null;
  documentBackFileContentType: string | null = null;
  documentBackFileDetails: FileDetails | null = null;
  documentBackPath: string | null = null;
  hasNewDocumentBackUpload = false;

  w9PdfThumbnailUrl: string | null = null;
  insurancePdfThumbnailUrl: string | null = null;

  contactCard: ContactCardResponse | null = null;
  /** All of the contact's cards; contactCard (the editor) is the default one. */
  contactCards: ContactCardResponse[] = [];
  cardTypeOptions: { value: number; label: string }[] = getCardTypes();
  bankAccountTypeOptions: { value: number; label: string }[] = getBankAccountTypes();
  isContactCardSaving = false;
  isContactCardPanDecrypting = false;
  skipContactCardPersist = false;
  isEditingContactCardNumber = false;
  revealedContactCardPan = '';
  identificationNumberVisible = false;
  identificationNumberFocused = false;
  accountNumberVisible = false;
  accountNumberFocused = false;
  accountNumberTyped = false;
  accountNumberDecryptToken = 0;
  accountNumberLastFour = '';
  revealedAccountNumber = '';
  isSavingBankInformation = false;
  isAccountNumberDecrypting = false;
  cardNumberVisible = false;
  cardNumberFocused = false;
  cardNumberTyped = false;
  cardNumberDecryptToken = 0;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['contact']));
  destroy$ = new Subject<void>();

  //#region Contacts
  ngAfterViewChecked(): void {
    if (!this.placeExtraAccordionsOutside || this.extraAccordionsEmitted || !this.extraAccordions) {
      return;
    }
    this.extraAccordionsEmitted = true;
    const template = this.extraAccordions;
    queueMicrotask(() => this.extraAccordionsReady.emit(template));
  }

  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.navigationContextService.getIsInOwnerMode().pipe(takeUntil(this.destroy$)).subscribe(value => {
      this.isInOwnerMode = value;
      this.syncDefaultOfficeOptions();
    });
    this.organizationId = (this.selectedOrganizationId || this.authService.getUser()?.organizationId || '').trim();
    this.initializeContactTypes();
    this.availableOwnerTypes = getOwnerTypes();
    this.availableVendorTypes = getVendorTypes();
    this.availablePaymentTerms = getTermTypes();
    this.availableProrateTypes = getProrateTypes();
    this.availableInvoiceMethods = getInvoiceMethods();
    this.availableFederalTaxTypes = getFederalTaxTypes();
    this.availableOwnerIdTypes = getOwnerIdTypes();
    this.availableOwnerDocumentTypes = getOwnerDocumentTypes();
    this.availablePropertyManagerTypes = getPropertyManagerTypes();
    this.loadStates();
    this.loadOffices();
    this.loadAllProperties();

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      if (this.isAddMode && this.form && this.offices.length > 0) {
        const currentOfficeId = this.form.get('officeId')?.value ?? null;
        const nextOfficeId = officeId ?? null;
        if (currentOfficeId !== nextOfficeId) {
          const nextOfficeAccess = nextOfficeId != null ? [nextOfficeId] : [];
          this.form.patchValue({ officeAccess: nextOfficeAccess, officeId: nextOfficeId }, { emitEvent: false });
          this.syncDefaultOfficeOptions();
        }
      }
      this.filterPropertiesByGlobalOffice();
    });

    // When opened in dialog with preloaded contact (e.g. from property owner click), use it so the form shows filled immediately (no jump).
    if (this.dialogData?.preloadedContact) {
      this.contact = this.dialogData.preloadedContact;
      this.applyContactCardFromContact(this.contact);
      this.contactId = this.contact.contactId;
      this.isAddMode = false;
      if (this.dialogData.entityTypeId != null) this.presetEntityTypeId = this.dialogData.entityTypeId;
      if (this.dialogData.compactDialogMode != null) this.compactDialogMode = this.dialogData.compactDialogMode;
      if (this.dialogData.showDialogCancelButton != null) this.showDialogCancelButton = this.dialogData.showDialogCancelButton;
    } else {
      if (this.dialogData) {
        if (this.dialogData.entityTypeId != null) {
          this.presetEntityTypeId = this.dialogData.entityTypeId;
        }
        if (this.dialogData.compactDialogMode != null) {
          this.compactDialogMode = this.dialogData.compactDialogMode;
        }
        if (this.dialogData.showDialogCancelButton != null) {
          this.showDialogCancelButton = this.dialogData.showDialogCancelButton;
        }
      }
      this.resolveContactIdentity();
    }
    this.captureReturnUrl();
    if (this.dialogData?.preloadedContact) {
      this.clearContactLoading();
      this.buildForm();
      this.populateForm();
      this.applyContactTypeLockedState();
    } else if (this.isAddMode) {
      this.clearContactLoading();
      this.buildForm();
      if (this.copyFrom) {
        this.copyFromContact(this.copyFrom);
      } else {
        this.setFormValuesFromQueryParams();
        if (this.presetEntityTypeId != null) {
          const patch: { entityTypeId: number; ownerTypeId: number; vendorTypeId: number } = {
            entityTypeId: this.presetEntityTypeId,
            ownerTypeId: OwnerType.Individual,
            vendorTypeId: VendorType.Individual
          };
          this.form?.patchValue(patch, { emitEvent: false });
        }
        this.applyPrefillContact();
      }
      this.applyContactTypeLockedState();
      if (!this.copyFrom) {
        this.applyEntityTypeContactValidators(this.form?.getRawValue()?.entityTypeId);
      }
      this.applyPresetOfficeScope();
    } else {
      this.getContact();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['id'] && !changes['id'].firstChange && !this.dialogData?.preloadedContact) {
      this.resolveContactIdentity();
      if (this.isAddMode) {
        this.clearContactLoading();
        if (!this.form) {
          this.buildForm();
        }
        if (this.copyFrom) {
          this.copyFromContact(this.copyFrom);
        } else {
          this.setFormValuesFromQueryParams();
          this.applyPrefillContact();
        }
        this.applyContactTypeLockedState();
      } else {
        this.getContact();
      }
      return;
    }
    if (!this.form || !this.isAddMode) {
      return;
    }
    if (changes['prefillContact'] || changes['presetEntityTypeId'] || changes['linkedContactId']) {
      this.applyPrefillContact();
      this.applyPresetOfficeScope();
    }
    if (changes['presetOfficeId']) {
      this.applyPresetOfficeScope();
    }
    if (changes['selectedOrganizationId'] && this.isAddMode) {
      const organizationId = String(this.selectedOrganizationId || this.authService.getUser()?.organizationId || '').trim();
      if (organizationId) {
        this.organizationId = organizationId;
      }
    }
    if (changes['preselectPropertyCodes'] || changes['preselectPropertyOfficeId']) {
      this.mergePreselectPropertiesFromContext();
      this.filterPropertiesByGlobalOffice();
      this.patchPreselectedPropertyCodesForAdd();
    }
  }
  
  setFormValuesFromQueryParams(): void {
    if (!this.form) {
      return;
    }
    
    if (this.offices && this.offices.length > 0) {
      this.applyFormValuesFromQueryParams();
    } else {
      // Otherwise wait for offices to load
      this.officeService.areOfficesLoaded().pipe(filter(loaded => loaded === true), take(1)).subscribe(() => {
        this.officeService.getAllOffices().pipe(take(1)).subscribe(offices => {
          this.offices = offices || [];
          this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
          this.applyFormValuesFromQueryParams();
        });
      });
    }
  }
  
  applyFormValuesFromQueryParams(): void {
    if (!this.form || !this.offices || this.offices.length === 0) {
      return;
    }
    
    const queryParams = this.route.snapshot.queryParams;
    const patchOptions = { emitEvent: false };

    const officeId = getNumberQueryParam(queryParams, 'officeId');
    if (officeId !== null) {
      const office = this.offices.find(o => o.officeId === officeId);
      if (office) {
        this.form.patchValue({ officeAccess: [office.officeId], officeId: office.officeId }, patchOptions);
      }
    } else if (this.isAddMode) {
      const globalOfficeId = this.globalSelectionService.getSelectedOfficeIdValue();
      if (globalOfficeId != null) {
        const office = this.offices.find(o => o.officeId === globalOfficeId);
        if (office) {
          this.form.patchValue({ officeAccess: [office.officeId], officeId: office.officeId }, patchOptions);
        }
      }
    }

    this.syncDefaultOfficeOptions();
    
    const entityTypeId = getNumberQueryParam(queryParams, 'entityTypeId');
    if (entityTypeId !== null && Object.values(EntityType).includes(entityTypeId)) {
      this.form.patchValue({ entityTypeId: entityTypeId }, patchOptions);
      if (this.isAddMode) {
        this.form.patchValue({ prorateTypeId: this.getDefaultProrateTypeId(entityTypeId) }, patchOptions);
      }
      if (this.isAddMode && entityTypeId === EntityType.Vendor && !Number.isFinite(Number(this.form.getRawValue().vendorTypeId))) {
        this.form.patchValue({ vendorTypeId: VendorType.Company }, patchOptions);
      }
    }
    this.applyEntityTypeContactValidators(this.form.getRawValue().entityTypeId);
  }

  resolveContactIdentity(): void {
    const pathOnly = this.router.url.split('?')[0].split('#')[0];
    const contactDetailRoute = /\/contacts\/[^/]+$/.test(pathOnly);
    const routeId = contactDetailRoute ? this.route.snapshot.paramMap.get('id') : null;
    if (routeId != null) {
      this.isEmbedded = false;
      this.contactId = routeId;
    } else {
      this.isEmbedded = true;
      const fromInput = String(this.id ?? '').trim();
      this.contactId = fromInput.length > 0 ? fromInput : 'new';
    }
    this.isAddMode = this.contactId === 'new';
  }

  clearContactLoading(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'contact');
    this.cdr.markForCheck();
  }

  getContact(): void {
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'contact');
    this.contactService.getContactByGuid(this.contactId).pipe(take(1), finalize(() => this.clearContactLoading())).subscribe({
      next: (response: ContactResponse) => {
        this.contact = response;
        this.applyContactCardFromContact(response);
        this.buildForm();
        this.populateForm();
        this.applyContactTypeLockedState();
        this.cdr.markForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.cdr.markForCheck();
      }
    });
  }

  copyFromContact(sourceContactId: string): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'contact');

    const officesLoaded$ = this.officeService.areOfficesLoaded().pipe(
      filter(loaded => loaded === true),
      take(1)
    );

    forkJoin({
      offices: officesLoaded$
    }).pipe(take(1),switchMap(() => this.contactService.getContactByGuid(sourceContactId).pipe(take(1))),
      finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'contact'); })
    ).subscribe({
      next: (response: ContactResponse) => {
        this.contact = response;
        if (this.contact && this.form) {
          this.populateForm();
          this.form.get('contactCode')?.setValue('');
          this.form.get('email')?.setValue('');
        }
        // Clear the contact ID reference after populating
        this.contact = null;
      },
      error: () => {
        this.isServiceError = true;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'contact');
        this.setFormValuesFromQueryParams();
      }
    });
  }

  saveContact(): void {
    if (this.isPublicOwnerTokenMode()) {
      this.savePublicOwnerContact();
      return;
    }
    if (!this.form) {
      return;
    }
    this.form.markAllAsTouched();
    this.form.updateValueAndValidity({ emitEvent: false });

    if (!this.form.valid) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }

    const formValue = this.form.getRawValue();
    const contactFormFields = { ...formValue };
    delete (contactFormFields as Record<string, unknown>)['propertyCodes'];
    delete (contactFormFields as Record<string, unknown>)['vendorId'];
    const user = this.authService.getUser();
    const entityTypeId = formValue.entityTypeId;
    const officeAccess = this.mappingService.normalizeOfficeAccessNumbers(formValue.officeAccess || []);
    const pickedDefault = Number(formValue.officeId);
    const resolvedOfficeId = Number.isFinite(pickedDefault) && pickedDefault > 0 ? pickedDefault : 0;
    if (resolvedOfficeId <= 0) {
      this.form.get('officeId')?.markAsTouched();
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }

    // Bulk map: form → request, normalizing optional strings to empty string
    const isInternational = formValue.isInternational || false;
    const strippedPhone = this.formatterService.stripPhoneFormatting(formValue.phone);
    const isCompanyType = entityTypeId === EntityType.Company;
    const isVendorType = entityTypeId === EntityType.Vendor;
    // Companies and tenants are billed clients: their Preferences are saved; other contacts get the defaults.
    const hasClientPreferences = isCompanyType || entityTypeId === EntityType.Tenant;
    const resolveDisplayName = (): string | null => {
      const entered = (formValue.displayName || '').trim();
      if (entered) {
        return entered.slice(0, 10);
      }
      const fromNames = `${(formValue.firstName || '').trim()} ${(formValue.lastName || '').trim()}`.trim();
      if (isCompanyType || isVendorType) {
        const vendorName = (formValue.companyName || '').trim();
        const fallback = vendorName || fromNames;
        return fallback ? fallback.slice(0, 10) : null;
      }
      return fromNames ? fromNames.slice(0, 10) : null;
    };
    const contactRequest: ContactRequest = {
      ...contactFormFields,
      ownerLeadId: this.ownerLeadId ?? this.contact?.ownerLeadId ?? null,
      organizationId: user?.organizationId || '',
      entityTypeId: entityTypeId,
      officeAccess,
      officeId: resolvedOfficeId,
      address1: formValue.address1 || '',
      address2: formValue.address2 || undefined,
      city: isInternational ? undefined : (formValue.city || '').trim() || undefined,
      state: isInternational ? undefined : (formValue.state || '').trim() || undefined,
      zip: isInternational ? undefined : (formValue.zip || '').trim() || undefined,
      phone: strippedPhone ? strippedPhone : null,
      extension: ((formValue.extension || '').trim() || null),
      notes: this.compactDialogMode && this.contact ? (this.contact.notes ?? undefined) : (formValue.notes || undefined),
      markup: this.formatterService.parsePercentageValue(formValue.markup, 0),
      rating: Number(formValue.rating ?? 0),
      displayName: resolveDisplayName(),
      isInternational: isInternational,
      // Compact dialog: preserve W9/insurance not shown there.
      w9Path: this.compactDialogMode && this.contact ? (this.w9Path ?? this.contact.w9Path ?? null) : (this.hasNewW9Upload ? undefined : this.w9Path),
      w9FileDetails: this.compactDialogMode && this.contact ? (this.w9FileDetails ?? this.contact.w9FileDetails ?? null) : (this.hasNewW9Upload ? (this.w9FileDetails ?? null) : undefined),
      insurancePath: this.compactDialogMode && this.contact ? (this.insurancePath ?? this.contact.insurancePath ?? null) : (this.hasNewInsuranceUpload ? undefined : this.insurancePath),
      insuranceFileDetails: this.compactDialogMode && this.contact ? (this.insuranceFileDetails ?? this.contact.insuranceFileDetails ?? null) : (this.hasNewInsuranceUpload ? (this.insuranceFileDetails ?? null) : undefined),
      insuranceExpiration: this.compactDialogMode && this.contact ? (this.utilityService.formatDateOnlyForApi(formValue.insuranceExpiration) ?? this.contact.insuranceExpiration ?? null) : (this.utilityService.formatDateOnlyForApi(formValue.insuranceExpiration)),
      dateOfBirth: this.utilityService.formatDateOnlyForApi(formValue.dateOfBirth),
      federalTaxClassificationId: formValue.federalTaxClassificationId ?? null,
      ownerIdTypeId: formValue.ownerIdTypeId ?? null,
      identificationNumber: (String(formValue.identificationNumber || '').trim().slice(0, 9) || null),
      ownerDocumentId: formValue.ownerDocumentId ?? null,
      propertyManagedBy: formValue.propertyManagedBy ?? null,
      documentFront: this.hasNewDocumentFrontUpload ? undefined : this.documentFrontPath,
      documentFrontFileDetails: this.hasNewDocumentFrontUpload ? (this.documentFrontFileDetails ?? null) : undefined,
      documentBack: this.hasNewDocumentBackUpload ? undefined : this.documentBackPath,
      documentBackFileDetails: this.hasNewDocumentBackUpload ? (this.documentBackFileDetails ?? null) : undefined,
      contactBank: this.canViewBankInformation ? this.buildContactBankRequest() : undefined,
      contactCardId: (this.contact?.contactCardId || 0) > 0
        ? this.contact?.contactCardId
        : ((this.contactCard?.contactCardId || 0) > 0 ? this.contactCard?.contactCardId : null),
      paymentTermsId: this.compactDialogMode && this.contact
        ? (this.contact.paymentTermsId ?? TermType.DueOnReceipt)
        : (formValue.paymentTermsId ?? TermType.DueOnReceipt),
      prorateTypeId: hasClientPreferences
        ? (this.compactDialogMode && this.contact ? (this.contact.prorateTypeId ?? this.getDefaultProrateTypeId(entityTypeId)) : (formValue.prorateTypeId ?? this.getDefaultProrateTypeId(entityTypeId)))
        : this.getDefaultProrateTypeId(entityTypeId),
      invoiceMethodTypeId: hasClientPreferences
        ? (this.compactDialogMode && this.contact ? (this.contact.invoiceMethodTypeId ?? InvoiceMethod.Create) : (formValue.invoiceMethodTypeId ?? InvoiceMethod.Create))
        : InvoiceMethod.Create,
      includeTermsOnInvoiceLines: hasClientPreferences
        ? (this.compactDialogMode && this.contact ? !!this.contact.includeTermsOnInvoiceLines : !!formValue.includeTermsOnInvoiceLines)
        : false,
      chargeGroupingId: hasClientPreferences
        ? (this.compactDialogMode && this.contact ? (this.contact.chargeGroupingId ?? ChargeGrouping.Invoice) : (formValue.chargeGroupingId ?? ChargeGrouping.Invoice))
        : ChargeGrouping.Invoice,
      isOwnerReady: !!formValue.isOwnerReady
    };
    this.applyEntityTypeSpecificContactFields(contactRequest, entityTypeId, formValue);
    contactRequest.companyName = ((formValue.companyName || '').trim() || undefined);
    contactRequest.companyEmail = ((formValue.companyEmail || '').trim() || undefined);
    if (entityTypeId === EntityType.Property) {
      const trimmedEmail = String(contactRequest.email || '').trim();
      if (!trimmedEmail) {
        const existingEmail = String(this.contact?.email || '').trim();
        if (this.utilityService.isAutoGeneratedContactEmail(existingEmail)) {
          contactRequest.email = existingEmail;
        } else {
          const fallbackOfficeId = Number.isFinite(resolvedOfficeId) && resolvedOfficeId > 0 ? resolvedOfficeId : 0;
          contactRequest.email = `property-contact-${fallbackOfficeId}-${Date.now()}@rentall.local`;
        }
      }
    }
    const linkedContactId = String(this.linkedContactId || '').trim();
    if (!this.isAddMode) {
      contactRequest.contactId = this.contactId;
      contactRequest.contactCode = this.contact?.contactCode;
      contactRequest.externalRefNo = this.contact?.externalRefNo ?? null;
      contactRequest.organizationId = String(this.contact?.organizationId || this.selectedOrganizationId || '').trim();
      contactRequest.userId = this.contact?.userId;
      if (!contactRequest.organizationId) {
        this.toastr.error('Organization is required to save this contact.', CommonMessage.Error);
        return;
      }
    } else if (linkedContactId) {
      contactRequest.contactId = linkedContactId;
      contactRequest.contactCode = String(this.prefillContact?.['contactCode'] ?? contactRequest.contactCode ?? '').trim() || contactRequest.contactCode;
      contactRequest.externalRefNo = this.contact?.externalRefNo ?? (typeof this.prefillContact?.['externalRefNo'] === 'string' ? this.prefillContact['externalRefNo'] : null);
      contactRequest.organizationId = String(this.selectedOrganizationId || user?.organizationId || '').trim();
    } else {
      contactRequest.organizationId = String(this.selectedOrganizationId || user?.organizationId || '').trim();
    }

    if (!contactRequest.organizationId) {
      this.toastr.error('Organization is required to save this contact.', CommonMessage.Error);
      return;
    }

    if (!this.validatePendingContactCardForSave()) {
      return;
    }

    const save$ = this.isAddMode && !linkedContactId
      ? this.contactService.createContact(contactRequest)
      : this.contactService.updateContact(contactRequest);

    save$.pipe(take(1)).subscribe({
      next: (savedContact: ContactResponse) => {
        const message = this.isAddMode ? 'Contact created successfully' : 'Contact updated successfully';
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        const savedContactId = String(savedContact?.contactId || contactRequest.contactId || '').trim();
        const savedEntityTypeId = savedContact?.entityTypeId ?? contactRequest.entityTypeId;
        const finalizeContactSave = (): void => {
          if (this.isEmbedded) {
            this.closed.emit({ saved: true, contactId: savedContactId, entityTypeId: savedEntityTypeId });
          } else {
            this.navigateBackToOrigin();
          }
        };
        const finishSave = (): void => {
          finalizeContactSave();
        };

        const continueAfterContact = (): void => {
          if (this.isAddMode && entityTypeId === EntityType.Owner && this.shouldCreateOwnerUser(savedContact)) {
            const ownerUserRequest = this.buildOwnerUserRequest(savedContact, contactRequest);
            if (!ownerUserRequest) {
              this.toastr.warning('Owner saved, but user account could not be created (missing contact code or email).', CommonMessage.Error);
              finishSave();
              return;
            }
            this.runCreateUserAndLinkContact(
              savedContact,
              contactRequest,
              ownerUserRequest,
              'Owner user account created and linked successfully.',
              'Owner saved, but user account or link step could not be completed.',
              finishSave
            );
            return;
          }

          if (this.isAddMode && entityTypeId === EntityType.Vendor && this.shouldCreateVendorUser(formValue, savedContact)) {
            const vendorUserRequest = this.buildVendorUserRequest(savedContact, contactRequest);
            if (!vendorUserRequest) {
              this.toastr.warning('Vendor saved, but user account could not be created (missing vendor code or email).', CommonMessage.Error);
              finishSave();
              return;
            }
            this.runCreateUserAndLinkContact(
              savedContact,
              contactRequest,
              vendorUserRequest,
              'Vendor user account created and linked successfully.',
              'Vendor saved, but user account or link step could not be completed.',
              finishSave
            );
            return;
          }

          finishSave();
        };

        this.persistPendingContactCardThen(savedContactId, continueAfterContact);
      },
      error: () => {}
    });
  }
  //#endregion

  //#region Form Methods
  buildForm(): void {
    this.form = this.fb.group({
      contactCode: new FormControl(''), // Not required - only shown in Edit Mode
      entityTypeId: new FormControl(EntityType.Unknown, [Validators.required]),
      ownerTypeId: new FormControl<number>(OwnerType.Individual),
      vendorTypeId: new FormControl<number>(VendorType.Individual),
      propertyCodes: new FormControl<string[]>([]),
      firstName: new FormControl('', [Validators.required]),
      lastName: new FormControl('', [Validators.required]),
      preferredName: new FormControl(''),
      officeAccess: new FormControl<number[]>([], [Validators.required]),
      officeId: new FormControl<number | null>(null, [Validators.required]),
      companyName: new FormControl(''),
      companyEmail: new FormControl('', [Validators.email]),
      displayName: new FormControl(''),
      phone: new FormControl('', [Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]),
      extension: new FormControl('', [Validators.maxLength(20)]),
      email: new FormControl('', [Validators.required, Validators.email]),
      address1: new FormControl(''),
      address2: new FormControl(''),
      city: new FormControl(''),
      state: new FormControl(''),
      zip: new FormControl(''),
      notes: new FormControl(''),
      markup: new FormControl('0%'),
      bankName: new FormControl(''),
      routingNumber: new FormControl('', [(control: AbstractControl): ValidationErrors | null => !control.value || this.utilityService.isValidRoutingNumber(control.value) ? null : { routingNumber: true }]),
      accountNumber: new FormControl(''),
      bankAccountTypeId: new FormControl<number | null>(null),
      nameOnAccount: new FormControl(''),
      rating: new FormControl(0, [Validators.min(0), Validators.max(5)]),
      isInternational: new FormControl(false),
      isOwnerReady: new FormControl(false),
      isActive: new FormControl(true),
      insuranceExpiration: new FormControl<Date | null>(null),
      dateOfBirth: new FormControl<Date | null>(null),
      federalTaxClassificationId: new FormControl<number | null>(null),
      ownerIdTypeId: new FormControl<number | null>(null),
      identificationNumber: new FormControl('', [Validators.maxLength(9)]),
      ownerDocumentId: new FormControl<number | null>(null),
      propertyManagedBy: new FormControl<number | null>(null),
      paymentTermsId: new FormControl<number>(TermType.DueOnReceipt, { nonNullable: true }),
      prorateTypeId: new FormControl<number | null>(null),
      invoiceMethodTypeId: new FormControl<number>(InvoiceMethod.Create, { nonNullable: true }),
      includeTermsOnInvoiceLines: new FormControl<boolean>(false),
      chargeGroupingId: new FormControl<number>(ChargeGrouping.Invoice),
      addAsUser: new FormControl(false)
    });

    this.setupConditionalFields();
    this.formatContactMarkupOnBlur();

    this.form.get('entityTypeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(entityTypeId => {
      this.applyEntityTypeContactValidators(entityTypeId);
      if (this.isAddMode) {
        this.form.get('prorateTypeId')?.setValue(this.getDefaultProrateTypeId(entityTypeId), { emitEvent: false });
      }
      if (entityTypeId !== EntityType.Company && entityTypeId !== EntityType.Vendor) {
        this.form.get('displayName')?.setValue('', { emitEvent: false });
      }
      if (entityTypeId !== EntityType.Vendor) {
        this.form.get('addAsUser')?.setValue(false, { emitEvent: false });
        this.form.get('vendorTypeId')?.setValue(VendorType.Individual, { emitEvent: false });
      }
      if (entityTypeId !== EntityType.Owner) {
        this.form.get('ownerTypeId')?.setValue(OwnerType.Individual, { emitEvent: false });
        this.form.patchValue({
          dateOfBirth: null,
          federalTaxClassificationId: null,
          ownerIdTypeId: null,
          identificationNumber: '',
          ownerDocumentId: null,
          propertyManagedBy: null
        }, { emitEvent: false });
        this.removeOwnerDocument('front');
        this.removeOwnerDocument('back');
      }
    });

    this.form.get('addAsUser')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      const entityTypeId = this.form.getRawValue().entityTypeId;
      const phoneControl = this.form.get('phone');
      if (this.needsStrictPhoneValidation(entityTypeId)) {
        phoneControl?.setValidators([Validators.required, Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      } else {
        phoneControl?.setValidators([Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      }
      phoneControl?.updateValueAndValidity({ emitEvent: false });
    });

    this.form.get('vendorTypeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.form?.getRawValue().entityTypeId === EntityType.Vendor) {
        this.applyVendorNameCompanyValidators();
      }
    });

    this.form.get('ownerTypeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.form?.getRawValue().entityTypeId === EntityType.Owner) {
        this.applyOwnerNameCompanyValidators();
      }
    });

    this.applyEntityTypeContactValidators(this.form.getRawValue().entityTypeId);

    this.form.get('officeAccess')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.syncDefaultOfficeOptions();
    });

    this.form.get('officeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(selectedOfficeId => {
      this.syncOfficeAccessFromDefaultOffice(selectedOfficeId);
    });

    if (!this.contactCard) {
      this.contactCard = this.createBlankContactCard();
    }
  }

  populateForm(): void {
    this.identificationNumberVisible = false;
    this.accountNumberVisible = false;
    if (this.contact && this.form) {
      const isActiveValue = typeof this.contact.isActive === 'number' ? this.contact.isActive === 1 : Boolean(this.contact.isActive);
      const entityTypeId = this.contact.entityTypeId ?? EntityType.Unknown;
      const companyName = this.contact.companyName ?? '';
      const officeAccess = this.mappingService.normalizeOfficeAccessNumbers(this.contact.officeAccess);
      const normalizedOfficeAccess = officeAccess.length > 0
        ? officeAccess
        : (Number.isFinite(Number(this.contact.officeId)) && Number(this.contact.officeId) > 0 ? [Number(this.contact.officeId)] : []);
      const rawContactOfficeId = Number(this.contact.officeId);
      const patchOfficeId = Number.isFinite(rawContactOfficeId) && rawContactOfficeId > 0
        ? rawContactOfficeId
        : (normalizedOfficeAccess[0] ?? null);
      this.accountNumberLastFour = this.contact.contactBank?.lastFour || '';
      const rawCodes = (this.contact.properties ?? []) as string[] | string;
      const propertyCodesArray = Array.isArray(rawCodes) ? rawCodes : (typeof rawCodes === 'string' && rawCodes ? rawCodes.split(',').map(c => c.trim()).filter(c => c) : []);

      const insuranceExpirationDate = this.utilityService.parseDateOnlyStringToDate(this.contact.insuranceExpiration ?? null);
      this.form.patchValue({
        contactCode: this.contact.contactCode,
        entityTypeId: entityTypeId,
        ownerTypeId: this.contact.ownerTypeId ?? OwnerType.Individual,
        vendorTypeId: this.contact.vendorTypeId ?? VendorType.Individual,
        propertyCodes: propertyCodesArray,
        firstName: this.contact.firstName,
        lastName: this.contact.lastName,
        preferredName: this.contact.preferredName,
        officeAccess: normalizedOfficeAccess,
        officeId: patchOfficeId,
        companyName: companyName,
        companyEmail: this.contact.companyEmail ?? '',
        displayName: this.resolveContactDisplayName(this.contact),
        address1: this.contact.address1 || '',
        address2: this.contact.address2 || '',
        city: this.contact.city || '',
        state: this.contact.state || '',
        zip: this.contact.zip || '',
        dateOfBirth: this.utilityService.parseDateOnlyStringToDate(this.contact.dateOfBirth ?? null),
        federalTaxClassificationId: this.contact.federalTaxClassificationId ?? null,
        ownerIdTypeId: this.contact.ownerIdTypeId ?? null,
        identificationNumber: this.contact.identificationNumber || '',
        ownerDocumentId: this.contact.ownerDocumentId ?? null,
        propertyManagedBy: this.contact.propertyManagedBy ?? null,
        phone: this.formatterService.phoneNumber(this.contact.phone),
        extension: this.contact.extension || '',
        email: this.utilityService.getDisplayContactEmail(this.contact.email),
        notes: this.contact.notes || '',
        markup: this.formatterService.formatPercentageValue(this.contact.markup, 0),
        bankName: this.contact.contactBank?.bankName ?? '',
        routingNumber: this.contact.contactBank?.routingNumber ?? '',
        accountNumber: '',
        bankAccountTypeId: this.contact.contactBank?.bankAccountTypeId || null,
        nameOnAccount: this.contact.contactBank?.nameOnAccount ?? '',
        rating: this.contact.rating ?? 0,
        isInternational: this.contact.isInternational || false,
        isOwnerReady: this.contact.isOwnerReady || false,
        isActive: isActiveValue,
        insuranceExpiration: insuranceExpirationDate,
        paymentTermsId: this.contact.paymentTermsId ?? TermType.DueOnReceipt,
        prorateTypeId: this.contact.prorateTypeId ?? this.getDefaultProrateTypeId(this.contact.entityTypeId),
        invoiceMethodTypeId: this.contact.invoiceMethodTypeId ?? InvoiceMethod.Create,
        includeTermsOnInvoiceLines: !!this.contact.includeTermsOnInvoiceLines,
        chargeGroupingId: this.contact.chargeGroupingId ?? ChargeGrouping.Invoice,
        addAsUser: (this.contact.addAsUser ?? 0) === 1
      }, { emitEvent: false });

      this.syncDefaultOfficeOptions();
      this.applyPresetOfficeScope();

      if (!this.isAddMode) {
        this.form.get('entityTypeId')?.disable();
      }

      this.applyEntityTypeContactValidators(entityTypeId);

      this.populateW9FromContact();
      this.populateOwnerDocumentsFromContact();
      this.populateInsuranceFromContact();
      setTimeout(() => {
        this.syncIdentificationNumberInput();
        this.syncAccountNumberInput();
        this.syncCardNumberInput();
      });
    }
  }

  private resolveContactDisplayName(contact: ContactResponse): string {
    const stored = String(contact.displayName ?? '').trim();
    if (stored) {
      return stored;
    }
    const entityTypeId = contact.entityTypeId ?? EntityType.Unknown;
    if (entityTypeId === EntityType.Company || entityTypeId === EntityType.Vendor) {
      const companyName = String(contact.companyName ?? '').trim();
      if (companyName) {
        return companyName.slice(0, 10);
      }
    }
    const fromNames = `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim();
    return fromNames ? fromNames.slice(0, 10) : '';
  }
  //#endregion

  //#region Validators
  applyEntityTypeContactValidators(entityTypeId: number | null | undefined): void {
    if (!this.form) {
      return;
    }
    const isCompany = entityTypeId === EntityType.Company;
    const companyNameControl = this.form.get('companyName');
    const companyEmailControl = this.form.get('companyEmail');
    const displayNameControl = this.form.get('displayName');
    const firstNameControl = this.form.get('firstName');
    const lastNameControl = this.form.get('lastName');
    const phoneControl = this.form.get('phone');
    const emailControl = this.form.get('email');
    const address1Control = this.form.get('address1');
    const cityControl = this.form.get('city');
    const stateControl = this.form.get('state');
    const zipControl = this.form.get('zip');
    const vendorTypeIdControl = this.form.get('vendorTypeId');

    if (isCompany) {
      companyNameControl?.setValidators([Validators.required]);
      companyEmailControl?.setValidators([Validators.required, Validators.email]);
      displayNameControl?.setValidators([Validators.required]);
      firstNameControl?.clearValidators();
      lastNameControl?.clearValidators();
      vendorTypeIdControl?.clearValidators();
      phoneControl?.setValidators([Validators.required, Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      emailControl?.setValidators([Validators.required, Validators.email]);
      address1Control?.setValidators([Validators.required]);
      cityControl?.setValidators([Validators.required]);
      stateControl?.setValidators([Validators.required]);
      zipControl?.setValidators([Validators.required]);
    } else if (entityTypeId === EntityType.Vendor) {
      companyEmailControl?.setValidators([Validators.email]);
      displayNameControl?.clearValidators();
      phoneControl?.setValidators([Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      emailControl?.setValidators([Validators.required, Validators.email]);
      address1Control?.clearValidators();
      cityControl?.clearValidators();
      stateControl?.clearValidators();
      zipControl?.clearValidators();
      vendorTypeIdControl?.setValidators([Validators.required]);
      this.applyVendorNameCompanyValidators();
    } else if (entityTypeId === EntityType.Property) {
      companyNameControl?.clearValidators();
      companyEmailControl?.setValidators([Validators.email]);
      displayNameControl?.clearValidators();
      firstNameControl?.clearValidators();
      lastNameControl?.clearValidators();
      phoneControl?.setValidators([Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      emailControl?.setValidators([Validators.email]);
      address1Control?.clearValidators();
      cityControl?.clearValidators();
      stateControl?.clearValidators();
      zipControl?.clearValidators();
      vendorTypeIdControl?.clearValidators();
    } else if (entityTypeId === EntityType.Owner) {
      companyEmailControl?.setValidators([Validators.email]);
      displayNameControl?.clearValidators();
      firstNameControl?.setValidators([Validators.required]);
      lastNameControl?.setValidators([Validators.required]);
      phoneControl?.setValidators([Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      emailControl?.setValidators([Validators.required, Validators.email]);
      address1Control?.clearValidators();
      cityControl?.clearValidators();
      stateControl?.clearValidators();
      zipControl?.clearValidators();
      vendorTypeIdControl?.clearValidators();
      this.applyOwnerNameCompanyValidators();
    } else {
      companyNameControl?.clearValidators();
      companyEmailControl?.setValidators([Validators.email]);
      displayNameControl?.clearValidators();
      firstNameControl?.setValidators([Validators.required]);
      lastNameControl?.setValidators([Validators.required]);
      phoneControl?.setValidators([Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
      emailControl?.setValidators([Validators.required, Validators.email]);
      address1Control?.clearValidators();
      cityControl?.clearValidators();
      stateControl?.clearValidators();
      zipControl?.clearValidators();
      vendorTypeIdControl?.clearValidators();
    }

    if (this.needsStrictPhoneValidation(entityTypeId)) {
      phoneControl?.setValidators([Validators.required, Validators.pattern(/^(\([0-9]{3}\) [0-9]{3}-[0-9]{4}|\+[0-9\s]+|^$)$/)]);
    }

    companyNameControl?.updateValueAndValidity({ emitEvent: false });
    companyEmailControl?.updateValueAndValidity({ emitEvent: false });
    displayNameControl?.updateValueAndValidity({ emitEvent: false });
    firstNameControl?.updateValueAndValidity({ emitEvent: false });
    lastNameControl?.updateValueAndValidity({ emitEvent: false });
    phoneControl?.updateValueAndValidity({ emitEvent: false });
    emailControl?.updateValueAndValidity({ emitEvent: false });
    address1Control?.updateValueAndValidity({ emitEvent: false });
    cityControl?.updateValueAndValidity({ emitEvent: false });
    stateControl?.updateValueAndValidity({ emitEvent: false });
    zipControl?.updateValueAndValidity({ emitEvent: false });
    vendorTypeIdControl?.updateValueAndValidity({ emitEvent: false });
  }

  applyVendorNameCompanyValidators(): void {
    if (!this.form || this.form.getRawValue().entityTypeId !== EntityType.Vendor) {
      return;
    }
    const vendorTypeId = this.form.getRawValue().vendorTypeId;
    const companyNameControl = this.form.get('companyName');
    const firstNameControl = this.form.get('firstName');
    const lastNameControl = this.form.get('lastName');
    if (vendorTypeId === VendorType.Company) {
      companyNameControl?.setValidators([Validators.required]);
      firstNameControl?.clearValidators();
      lastNameControl?.clearValidators();
    } else if (vendorTypeId === VendorType.Individual) {
      companyNameControl?.clearValidators();
      firstNameControl?.setValidators([Validators.required]);
      lastNameControl?.setValidators([Validators.required]);
    } else {
      companyNameControl?.clearValidators();
      firstNameControl?.clearValidators();
      lastNameControl?.clearValidators();
    }
    companyNameControl?.updateValueAndValidity({ emitEvent: false });
    firstNameControl?.updateValueAndValidity({ emitEvent: false });
    lastNameControl?.updateValueAndValidity({ emitEvent: false });
  }

  vendorFirstLastRequired(): boolean {
    const raw = this.form?.getRawValue();
    return raw?.entityTypeId === EntityType.Vendor && raw?.vendorTypeId === VendorType.Individual;
  }

  vendorCompanyNameRequired(): boolean {
    const raw = this.form?.getRawValue();
    return raw?.entityTypeId === EntityType.Vendor && raw?.vendorTypeId === VendorType.Company;
  }

  applyOwnerNameCompanyValidators(): void {
    if (!this.form || this.form.getRawValue().entityTypeId !== EntityType.Owner) {
      return;
    }
    const ownerTypeId = this.form.getRawValue().ownerTypeId;
    const companyNameControl = this.form.get('companyName');
    if (ownerTypeId === OwnerType.Company) {
      companyNameControl?.setValidators([Validators.required]);
    } else {
      companyNameControl?.clearValidators();
    }
    companyNameControl?.updateValueAndValidity({ emitEvent: false });
  }

  ownerCompanyNameVisible(): boolean {
    const raw = this.form?.getRawValue();
    return raw?.entityTypeId === EntityType.Owner && raw?.ownerTypeId === OwnerType.Company;
  }

  ownerCompanyNameRequired(): boolean {
    return this.ownerCompanyNameVisible();
  }
  //#endregion

  //#region Form Response Methods
  applyPrefillContact(): void {
    if (!this.form || !this.isAddMode || !this.prefillContact) {
      return;
    }
    const officeId = Number(this.prefillContact['officeId'] ?? 0);
    const patchedOfficeId = Number.isFinite(officeId) && officeId > 0 ? officeId : null;
    const phone = this.formatterService.phoneNumber(String(this.prefillContact['phone'] ?? '').trim()) || '';
    const patch: Record<string, unknown> = {
      entityTypeId: this.presetEntityTypeId ?? EntityType.Owner,
      ownerTypeId: OwnerType.Individual,
      vendorTypeId: VendorType.Individual,
      firstName: String(this.prefillContact['firstName'] ?? '').trim(),
      lastName: String(this.prefillContact['lastName'] ?? '').trim(),
      preferredName: String(this.prefillContact['preferredName'] ?? '').trim(),
      email: String(this.prefillContact['email'] ?? '').trim(),
      phone,
      address1: String(this.prefillContact['address'] ?? '').trim(),
      city: String(this.prefillContact['city'] ?? '').trim(),
      state: String(this.prefillContact['state'] ?? '').trim(),
      zip: String(this.prefillContact['zip'] ?? '').trim()
    };
    if (patchedOfficeId != null) {
      patch['officeId'] = patchedOfficeId;
      patch['officeAccess'] = [patchedOfficeId];
    }
    this.form.patchValue(patch, { emitEvent: false });
    const prefillContactCode = String(this.prefillContact['contactCode'] ?? '').trim();
    if (prefillContactCode) {
      this.publicReadOnlyContactCode = prefillContactCode;
    }
    this.syncDefaultOfficeOptions();
  }

  populateW9FromContact(): void {
    if (!this.contact) return;
    const fd = this.contact.w9FileDetails;
    const path = this.contact.w9Path;
    this.hasNewW9Upload = false;
    const hasW9Details = !!(fd?.dataUrl || fd?.file);
    if (hasW9Details) {
      const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
      const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
      this.w9FileDetails = fd;
      this.w9Path = path ?? null;
      this.w9FileDataUrl = resolvedDataUrl;
      this.w9FileContentType = resolvedContentType;
      this.w9FileName = fd.fileName ?? path?.replace(/^.*[/\\]/, '') ?? 'W9 Form';
      this.setPdfThumbnail(this.w9FileDataUrl, this.w9FileContentType, u => this.w9PdfThumbnailUrl = u);
    } else if (path) {
      this.w9Path = path;
      this.w9FileDetails = null;
      this.w9FileName = path.replace(/^.*[/\\]/, '') || 'W9 Form';
      this.w9FileDataUrl = null;
      this.w9FileContentType = this.utilityService.getContentTypeFromPath(path);
      this.w9PdfThumbnailUrl = null;
    } else {
      this.w9Path = null;
      this.w9FileDetails = null;
      this.w9FileName = null;
      this.w9FileDataUrl = null;
      this.w9FileContentType = null;
      this.w9PdfThumbnailUrl = null;
    }
  }

  populateInsuranceFromContact(): void {
    if (!this.contact) return;
    const fd = this.contact.insuranceFileDetails;
    const path = this.contact.insurancePath;
    this.hasNewInsuranceUpload = false;
    const hasInsuranceDetails = !!(fd?.dataUrl || fd?.file);
    if (hasInsuranceDetails) {
      const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
      const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
      this.insuranceFileDetails = fd;
      this.insurancePath = path ?? null;
      this.insuranceFileDataUrl = resolvedDataUrl;
      this.insuranceFileContentType = resolvedContentType;
      this.insuranceFileName = fd.fileName ?? path?.replace(/^.*[/\\]/, '') ?? 'Insurance Form';
      this.setPdfThumbnail(this.insuranceFileDataUrl, this.insuranceFileContentType, u => this.insurancePdfThumbnailUrl = u);
    } else if (path) {
      this.insurancePath = path;
      this.insuranceFileDetails = null;
      this.insuranceFileName = path.replace(/^.*[/\\]/, '') || 'Insurance Form';
      this.insuranceFileDataUrl = null;
      this.insuranceFileContentType = this.utilityService.getContentTypeFromPath(path);
      this.insurancePdfThumbnailUrl = null;
    } else {
      this.insurancePath = null;
      this.insuranceFileDetails = null;
      this.insuranceFileName = null;
      this.insuranceFileDataUrl = null;
      this.insuranceFileContentType = null;
      this.insurancePdfThumbnailUrl = null;
    }
  }

  getPreselectedPropertyCodes(): string[] {
    const fromInput = Array.isArray(this.preselectPropertyCodes) ? this.preselectPropertyCodes : [];
    if (fromInput.length > 0) {
      return fromInput;
    }
    return this.dialogData?.preselectPropertyCodes ?? [];
  }

  getPreselectedPropertyOfficeId(): number | null {
    const inputOfficeId = Number(this.preselectPropertyOfficeId);
    if (Number.isFinite(inputOfficeId) && inputOfficeId > 0) {
      return inputOfficeId;
    }
    const dialogOfficeId = Number(this.dialogData?.preselectPropertyOfficeId);
    return Number.isFinite(dialogOfficeId) && dialogOfficeId > 0 ? dialogOfficeId : null;
  }

  mergePreselectPropertiesFromContext(): void {
    const codes = this.getPreselectedPropertyCodes()
      .map(c => String(c ?? '').trim())
      .filter(c => c.length > 0);
    const officeId = this.getPreselectedPropertyOfficeId();
    if (!codes.length || officeId == null || !Number.isFinite(Number(officeId))) {
      return;
    }
    const oid = Number(officeId);
    const officeName = this.offices.find(o => o.officeId === oid)?.name ?? '';
    for (const code of codes) {
      const upper = code.toUpperCase();
      const exists = this.allProperties.some(p => (p.propertyCode || '').toUpperCase() === upper);
      if (!exists) {
        this.allProperties.push(this.createSyntheticPropertyListItem(upper, oid, officeName));
      }
    }
  }

  createSyntheticPropertyListItem(propertyCode: string, officeId: number, officeName: string): PropertyListResponse {
    return {
      propertyId: '',
      propertyCode,
      propertyLeaseTypeId: 0,
      shortAddress: '',
      officeId,
      officeName,
      contactName: '',
      unitLevel: 0,
      bedrooms: 0,
      bathrooms: 0,
      accommodates: 0,
      squareFeet: 0,
      monthlyRate: 0,
      dailyRate: 0,
      propertyTypeId: 0,
      departureFee: 0,
      petFee: 0,
      maidServiceFee: 0,
      propertyStatusId: 0,
      bedroomId1: 0,
      bedroomId2: 0,
      bedroomId3: 0,
      bedroomId4: 0,
      onlineChecked: false,
      offlineChecked: false,
      isActive: true
    };
  }

  patchPreselectedPropertyCodesForAdd(): void {
    if (!this.form || !this.isAddMode) {
      return;
    }
    const entityTypeId = Number(this.form.get('entityTypeId')?.value);
    if (entityTypeId !== EntityType.Owner && entityTypeId !== EntityType.Property) {
      return;
    }
    const codes = this.getPreselectedPropertyCodes()
      .map(c => String(c ?? '').trim().toUpperCase())
      .filter(c => c.length > 0);
    if (!codes.length) {
      return;
    }
    const cur = (this.form.get('propertyCodes')?.value as string[]) ?? [];
    const merged: string[] = [...cur];
    const seen = new Set(merged.map(c => String(c).toUpperCase()));
    for (const want of codes) {
      const opt = this.availablePropertyCodes.find(o => (o.value || '').toUpperCase() === want);
      const v = opt?.value ?? want;
      const key = v.toUpperCase();
      if (!seen.has(key)) {
        merged.push(v);
        seen.add(key);
      }
    }
    this.form.patchValue({ propertyCodes: merged }, { emitEvent: false });
  }

  setPdfThumbnail(
    dataUrl: string | null,
    contentType: string | null,
    setter: (url: string | null) => void
  ): void {
    if (!dataUrl || !contentType?.toLowerCase().includes('pdf')) {
      setter(null);
      return;
    }
    setter(null);
    this.pdfThumbnailService.getFirstPageDataUrl(dataUrl).then(url => setter(url));
  }

  filterPropertiesByGlobalOffice(): void {
    const officeId = this.globalSelectionService.getSelectedOfficeIdValue();
    const list = (this.allProperties || []);
    const filtered = officeId != null ? list.filter(p => p.officeId === officeId) : list;
    this.availablePropertyCodes = filtered.map(p => ({
      value: p.propertyCode || '',
      label: p.propertyCode || ''
    })).filter(p => p.value);
  }

  initializeContactTypes(): void {
    this.availableContactTypes = getContactTypes();
    const presetType = Number(this.presetEntityTypeId);
    const hasPreset = Number.isFinite(presetType) && this.availableContactTypes.some(option => option.value === presetType);
    if (Number.isFinite(presetType) && !hasPreset) {
      const label = getEntityType(presetType);
      if (label) {
        this.availableContactTypes = [{ value: presetType, label }, ...this.availableContactTypes];
      }
    }
  }

  setupConditionalFields(): void {
    this.form.get('isInternational')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(isInternational => {
      const cityControl = this.form.get('city');
      const stateControl = this.form.get('state');
      const zipControl = this.form.get('zip');
      const isCompany = this.form.get('entityTypeId')?.value === EntityType.Company;

      if (isInternational && !isCompany) {
        cityControl?.clearValidators();
        stateControl?.clearValidators();
        zipControl?.clearValidators();
      } else {
        if (isCompany) {
          cityControl?.setValidators([Validators.required]);
          stateControl?.setValidators([Validators.required]);
          zipControl?.setValidators([Validators.required]);
        } else {
          cityControl?.clearValidators();
          stateControl?.clearValidators();
          zipControl?.clearValidators();
        }
      }

      cityControl?.updateValueAndValidity({ emitEvent: false });
      stateControl?.updateValueAndValidity({ emitEvent: false });
      zipControl?.updateValueAndValidity({ emitEvent: false });
    });
  }

  applyPresetOfficeScope(): void {
    if (!this.form) {
      return;
    }

    const isPropertyPreset = Number(this.presetEntityTypeId) === EntityType.Property;
    const presetOfficeId = Number(this.presetOfficeId);
    if (!isPropertyPreset || !Number.isFinite(presetOfficeId) || presetOfficeId <= 0) {
      return;
    }

    this.form.patchValue(
      {
        officeAccess: [presetOfficeId],
        officeId: presetOfficeId
      },
      { emitEvent: false }
    );
    this.syncDefaultOfficeOptions();
  }

  get contactTypeTitleLabel(): string {
    const id = this.isAddMode
      ? (this.form?.get('entityTypeId')?.value ?? this.presetEntityTypeId)
      : this.contact?.entityTypeId;
    const label = getEntityType(id);
    const known = [EntityType.Tenant, EntityType.Owner, EntityType.Company, EntityType.Vendor, EntityType.Property].includes(Number(id));
    return known && label ? label : 'Contact';
  }

  get readOnlyContactCodeDisplay(): string {
    if (this.isAddMode) {
      return (this.publicReadOnlyContactCode || '').trim() || 'New';
    }
    return (this.contact?.contactCode || this.publicReadOnlyContactCode || '').trim();
  }
  
  get ratingValue(): number {
    const raw = Number(this.form?.get('rating')?.value ?? 0);
    return Math.min(5, Math.max(0, Math.round(raw)));
  }

  setRating(star: number): void {
    const normalized = Math.min(5, Math.max(0, Math.round(star)));
    this.form?.get('rating')?.setValue(normalized);
    this.form?.get('rating')?.markAsDirty();
    this.form?.get('rating')?.markAsTouched();
  }

  syncDefaultOfficeOptions(): void {
    if (!this.form) {
      return;
    }

    if (this.isInOwnerMode) {
      this.availableDefaultOffices = [...this.availableOffices];
      const currentDefaultOffice = this.form.get('officeId')?.value;
      const hasCurrentDefaultOffice = this.availableDefaultOffices.some(office => office.value === currentDefaultOffice);
      if (!hasCurrentDefaultOffice) {
        const globalOfficeId = this.globalSelectionService.getSelectedOfficeIdValue();
        const fallbackOfficeId = globalOfficeId ?? this.availableDefaultOffices[0]?.value ?? null;
        this.form.get('officeId')?.setValue(fallbackOfficeId, { emitEvent: false });
      }
      return;
    }

    const officeAccess = this.mappingService.normalizeOfficeAccessNumbers(this.form.get('officeAccess')?.value || []);
    const selectedSet = new Set<number>(officeAccess);
    this.availableDefaultOffices = this.availableOffices.filter(office => selectedSet.has(office.value));

    const currentDefaultOffice = this.form.get('officeId')?.value;
    const hasCurrentDefaultOffice = this.availableDefaultOffices.some(office => office.value === currentDefaultOffice);
    if (!hasCurrentDefaultOffice) {
      this.form.get('officeId')?.setValue(officeAccess[0] ?? null, { emitEvent: false });
    }
  }

  syncOfficeAccessFromDefaultOffice(selectedOfficeId: number | null | undefined): void {
    if (!this.form) {
      return;
    }

    const normalizedOfficeId = Number(selectedOfficeId);
    if (!Number.isFinite(normalizedOfficeId) || normalizedOfficeId <= 0) {
      return;
    }

    const currentOfficeAccess = this.mappingService.normalizeOfficeAccessNumbers(this.form.get('officeAccess')?.value || []);
    if (currentOfficeAccess.includes(normalizedOfficeId)) {
      return;
    }

    this.form.get('officeAccess')?.setValue([...currentOfficeAccess, normalizedOfficeId], { emitEvent: false });
    this.syncDefaultOfficeOptions();
  }

  needsStrictPhoneValidation(entityTypeId: number | null | undefined): boolean {
    const id = Number(entityTypeId);
    if (id === EntityType.Company || id === EntityType.Owner || id === EntityType.Vendor) {
      return true;
    }
    return false;
  }

  applyEntityTypeSpecificContactFields(
    contactRequest: ContactRequest,
    entityTypeId: number,
    formValue: { ownerTypeId: number; vendorTypeId: number; propertyCodes?: string[]; addAsUser?: boolean }
  ): void {
    contactRequest.ownerTypeId = this.normalizeContactTypeId(formValue.ownerTypeId ?? this.contact?.ownerTypeId, OwnerType.Individual);
    contactRequest.vendorTypeId = this.normalizeContactTypeId(formValue.vendorTypeId ?? this.contact?.vendorTypeId, VendorType.Individual);

    if (entityTypeId === EntityType.Owner) {
      contactRequest.properties = formValue.propertyCodes || [];
      contactRequest.addAsUser = 0;
      contactRequest.isOwnerReady = !!(contactRequest.isOwnerReady ?? false);
      return;
    }

    contactRequest.properties = entityTypeId === EntityType.Property ? (formValue.propertyCodes || []) : [];
    contactRequest.isOwnerReady = false;
    contactRequest.addAsUser = entityTypeId === EntityType.Vendor && formValue.addAsUser ? 1 : 0;
  }

  private normalizeContactTypeId(value: unknown, fallback = 0): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  applyContactTypeLockedState(): void {
    if (!this.form || !this.isAddMode) {
      return;
    }
    const locked =
      !this.copyFrom &&
      (this.presetEntityTypeId === EntityType.Owner ||
        this.presetEntityTypeId === EntityType.Vendor ||
        this.presetEntityTypeId === EntityType.Tenant ||
        this.presetEntityTypeId === EntityType.Company ||
        this.presetEntityTypeId === EntityType.Property);
    const ctl = this.form.get('entityTypeId');
    if (!ctl) {
      return;
    }
    if (locked) {
      ctl.disable({ emitEvent: false });
    } else {
      ctl.enable({ emitEvent: false });
    }
  }
  //#endregion

  //#region Data Loading Methods
  loadStates(): void {
    const cachedStates = this.commonService.getStatesValue();
    if (cachedStates && cachedStates.length > 0) {
      this.states = [...cachedStates];
      return;
    }
    
    this.commonService.getStates().pipe(filter(states => states && states.length > 0), take(1)).subscribe({
      next: (states) => {
        this.states = [...states];
      },
      error: (err) => {
        console.error('Contact Component - Error loading states:', err);
      }
    });
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
          this.syncDefaultOfficeOptions();
          // If in add mode and form is built, set values from query params
          if (this.isAddMode && this.form) {
            this.applyFormValuesFromQueryParams();
          }
        });
      },
      error: () => {
        this.offices = [];
        this.availableOffices = [];
        this.availableDefaultOffices = [];
      }
    });
  }

  loadAllProperties(): void {
    this.propertyService.getPropertyList().pipe(take(1)).subscribe({
      next: (list) => {
        this.allProperties = list || [];
        this.mergePreselectPropertiesFromContext();
        this.filterPropertiesByGlobalOffice();
        this.patchPreselectedPropertyCodesForAdd();
      },
      error: () => {}
    });
  }
  //#endregion

  //#region W9 and Insurance Methods
  async onW9FileSelected(event: Event): Promise<void> {
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file) {
      this.removeW9Form();
      return;
    }
    await this.applyOptimizedContactFile(file, details => {
      this.w9FileName = details.fileName;
      this.w9FileContentType = details.contentType;
      this.w9Path = null;
      this.hasNewW9Upload = true;
      this.w9FileDetails = details;
      this.w9FileDataUrl = details.dataUrl;
      this.setPdfThumbnail(details.dataUrl, details.contentType, url => this.w9PdfThumbnailUrl = url);
    });
    this.clearFileInput(event);
    if (this.hasNewW9Upload && this.w9FileDetails) {
      await this.extractW9FromUpload();
    }
  }

  async extractW9FromUpload(): Promise<void> {
    const fileDetails = this.w9FileDetails;
    const organizationId = (this.organizationId || '').trim();
    if (!fileDetails || !organizationId) {
      return;
    }

    const token = ++this.w9ExtractToken;
    this.isExtractingW9 = true;
    try {
      const extraction = await this.contactService.extractW9(organizationId, fileDetails).pipe(take(1)).toPromise();
      if (!extraction || token !== this.w9ExtractToken || !this.hasNewW9Upload) {
        return;
      }

      this.applyW9Extract(extraction);
    } catch {
      return;
    } finally {
      if (token === this.w9ExtractToken) {
        this.isExtractingW9 = false;
        this.markViewForCheck();
      }
    }
  }

  applyW9Extract(extraction: W9ExtractResponse): void {
    if (!this.form) {
      return;
    }

    const patch: Record<string, string | number | null> = {};
    if (extraction.federalTaxClassificationId !== null && extraction.federalTaxClassificationId !== undefined) {
      patch['federalTaxClassificationId'] = extraction.federalTaxClassificationId;
    }
    if (extraction.ownerIdTypeId !== null && extraction.ownerIdTypeId !== undefined) {
      patch['ownerIdTypeId'] = extraction.ownerIdTypeId;
    }
    if (extraction.identificationNumber) {
      patch['identificationNumber'] = extraction.identificationNumber.slice(0, 9);
    }

    this.form.patchValue(patch);
    this.form.markAsDirty();
    this.cdr.detectChanges();
    this.syncIdentificationNumberInput();
    setTimeout(() => this.syncIdentificationNumberInput());
  }

  populateOwnerDocumentsFromContact(): void {
    this.applyOwnerDocumentFromContact('front');
    this.applyOwnerDocumentFromContact('back');
  }

  async onOwnerDocumentSelected(side: 'front' | 'back', event: Event): Promise<void> {
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file) {
      this.removeOwnerDocument(side);
      return;
    }
    await this.applyOptimizedContactFile(file, details => {
      if (side === 'front') {
        this.documentFrontFileName = details.fileName;
        this.documentFrontFileContentType = details.contentType;
        this.documentFrontPath = null;
        this.hasNewDocumentFrontUpload = true;
        this.documentFrontFileDetails = details;
        this.documentFrontFileDataUrl = details.dataUrl;
        return;
      }
      this.documentBackFileName = details.fileName;
      this.documentBackFileContentType = details.contentType;
      this.documentBackPath = null;
      this.hasNewDocumentBackUpload = true;
      this.documentBackFileDetails = details;
      this.documentBackFileDataUrl = details.dataUrl;
    });
    this.clearFileInput(event);
  }

  isContactImagePreview(contentType: string | null, dataUrl: string | null): boolean {
    return !!contentType?.startsWith('image/') || !!dataUrl?.startsWith('data:image/');
  }

  private async applyOptimizedContactFile(file: File, apply: (details: FileDetails) => void): Promise<void> {
    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      apply(payload.fileDetails);
      this.markViewForCheck();
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      } else {
        this.toastr.error(`Unable to prepare ${file.name}.`, CommonMessage.Error);
      }
    }
  }

  private clearFileInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (input) {
      input.value = '';
    }
  }

  removeOwnerDocument(side: 'front' | 'back'): void {
    if (side === 'front') {
      this.documentFrontPath = null;
      this.documentFrontFileName = null;
      this.documentFrontFileDataUrl = null;
      this.documentFrontFileContentType = null;
      this.documentFrontFileDetails = null;
      this.hasNewDocumentFrontUpload = false;
      if (this.documentFrontFileInputRef?.nativeElement) {
        this.documentFrontFileInputRef.nativeElement.value = '';
      }
      return;
    }
    this.documentBackPath = null;
    this.documentBackFileName = null;
    this.documentBackFileDataUrl = null;
    this.documentBackFileContentType = null;
    this.documentBackFileDetails = null;
    this.hasNewDocumentBackUpload = false;
    if (this.documentBackFileInputRef?.nativeElement) {
      this.documentBackFileInputRef.nativeElement.value = '';
    }
  }

  private applyOwnerDocumentFromContact(side: 'front' | 'back'): void {
    if (!this.contact) {
      return;
    }
    const fd = side === 'front' ? this.contact.documentFrontFileDetails : this.contact.documentBackFileDetails;
    const path = side === 'front' ? this.contact.documentFront : this.contact.documentBack;
    const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
    const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
    if (side === 'front') {
      this.hasNewDocumentFrontUpload = false;
      this.documentFrontFileDetails = fd ?? null;
      this.documentFrontPath = path ?? null;
      this.documentFrontFileDataUrl = resolvedDataUrl;
      this.documentFrontFileContentType = resolvedContentType;
      this.documentFrontFileName = fd?.fileName || (path ? path.split('/').pop() || null : null);
      return;
    }
    this.hasNewDocumentBackUpload = false;
    this.documentBackFileDetails = fd ?? null;
    this.documentBackPath = path ?? null;
    this.documentBackFileDataUrl = resolvedDataUrl;
    this.documentBackFileContentType = resolvedContentType;
    this.documentBackFileName = fd?.fileName || (path ? path.split('/').pop() || null : null);
  }

  removeW9Form(): void {
    this.w9ExtractToken++;
    this.isExtractingW9 = false;
    this.w9Path = null;
    this.w9FileName = null;
    this.w9FileDataUrl = null;
    this.w9FileContentType = null;
    this.w9FileDetails = null;
    this.w9PdfThumbnailUrl = null;
    this.hasNewW9Upload = false;
    if (this.w9FileInputRef?.nativeElement) {
      this.w9FileInputRef.nativeElement.value = '';
    }
  }

  onInsuranceFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      this.insuranceFileName = null;
      this.insuranceFileDataUrl = null;
      this.insuranceFileContentType = null;
      this.insuranceFileDetails = null;
      this.insurancePdfThumbnailUrl = null;
      return;
    }
    const file = input.files[0];
    this.insuranceFileName = file.name;
    this.insuranceFileContentType = file.type;
    this.insurancePath = null;
    this.hasNewInsuranceUpload = true;
    this.insuranceFileDetails = { contentType: file.type, fileName: file.name, file: '', dataUrl: '' };
    const reader = new FileReader();
    reader.onload = (): void => {
      const dataUrl = reader.result as string;
      this.insuranceFileDataUrl = dataUrl;
      if (this.insuranceFileDetails) {
        this.insuranceFileDetails.dataUrl = dataUrl;
        const base64String = dataUrl.split(',')[1];
        this.insuranceFileDetails.file = base64String ?? '';
      }
      this.setPdfThumbnail(dataUrl, file.type, u => this.insurancePdfThumbnailUrl = u);
    };
    reader.readAsDataURL(file);
  }

  removeInsuranceForm(): void {
    this.insurancePath = null;
    this.insuranceFileName = null;
    this.insuranceFileDataUrl = null;
    this.insuranceFileContentType = null;
    this.insuranceFileDetails = null;
    this.insurancePdfThumbnailUrl = null;
    this.hasNewInsuranceUpload = false;
    if (this.insuranceFileInputRef?.nativeElement) {
      this.insuranceFileInputRef.nativeElement.value = '';
    }
  }

  openW9Preview(event?: Event): void {
    const imageSrc = this.getW9PreviewSource();
    this.openContactAttachmentPreview(imageSrc, 'W9 Form', event);
  }

  openInsurancePreview(event?: Event): void {
    const imageSrc = this.getInsurancePreviewSource();
    this.openContactAttachmentPreview(imageSrc, 'Insurance Form', event);
  }

  openContactAttachmentPreview(imageSrc: string | null, title: string, event?: Event): void {
    event?.stopPropagation();
    if (!imageSrc || !String(imageSrc).startsWith('data:')) {
      this.toastr.warning('Unable to preview this file because file bytes are unavailable.');
      return;
    }
    const queryParams: Record<string, string> = { returnTo: 'contacts' };
    const currentTab = this.route.snapshot.queryParamMap.get('tab');
    const currentOfficeId = this.route.snapshot.queryParamMap.get('officeId');
    if (currentTab) {
      queryParams['tab'] = currentTab;
    }
    if (currentOfficeId) {
      queryParams['officeId'] = currentOfficeId;
    }
    this.router.navigate(
      [RouterUrl.replaceTokens(RouterUrl.DocumentView, ['inline-preview'])],
      {
        queryParams,
        state: {
          inlineDocument: {
            dataUrl: imageSrc,
            contentType: this.getAttachmentContentType(title),
            fileName: title
          }
        }
      }
    );
  }

  getW9PreviewSource(): string | null {
    if (this.w9FileDataUrl?.startsWith('data:')) return this.w9FileDataUrl;
    const detailsDataUrl = this.utilityService.resolveFileDetailsDataUrl(this.w9FileDetails, this.w9Path);
    return detailsDataUrl?.startsWith('data:') ? detailsDataUrl : null;
  }

  getInsurancePreviewSource(): string | null {
    if (this.insuranceFileDataUrl?.startsWith('data:')) return this.insuranceFileDataUrl;
    const detailsDataUrl = this.utilityService.resolveFileDetailsDataUrl(this.insuranceFileDetails, this.insurancePath);
    return detailsDataUrl?.startsWith('data:') ? detailsDataUrl : null;
  }

  getAttachmentContentType(title: string): string | null {
    if (title.toLowerCase().includes('insurance')) {
      return this.insuranceFileContentType
        || this.insuranceFileDetails?.contentType
        || this.utilityService.getContentTypeFromPath(this.insurancePath)
        || this.utilityService.getContentTypeFromDataUrl(this.getInsurancePreviewSource())
        || null;
    }
    return this.w9FileContentType
      || this.w9FileDetails?.contentType
      || this.utilityService.getContentTypeFromPath(this.w9Path)
      || this.utilityService.getContentTypeFromDataUrl(this.getW9PreviewSource())
      || null;
  }
  //#endregion

  //#region Contract Negotiation Helpers
  onContactMarkupInput(event: Event): void {
    this.formatterService.formatPercentageInput(event, this.form.get('markup'));
    this.form.markAsDirty();
  }

  clearContactMarkupOnFocus(event: FocusEvent): void {
    this.formatterService.clearPercentageOnFocus(event, this.form.get('markup'));
  }

  formatContactMarkupOnBlur(): void {
    this.formatterService.formatPercentageOnBlur(this.form.get('markup'), 0);
  }

  formatContactMarkupOnEnter(event: KeyboardEvent): void {
    this.formatterService.formatPercentageOnEnter(event, this.form.get('markup'), 0);
  }

  //#endregion

  //#region Phone Helpers
  formatPhone(): void {
    this.formatterService.formatPhoneControl(this.form.get('phone'));
  }

  onPhoneInput(event: Event): void {
    this.formatterService.formatPhoneInput(event, this.form.get('phone'));
  }

  isPublicOwnerTokenMode(): boolean {
    return String(this.publicOwnerToken || '').trim().length > 0;
  }

  savePublicOwnerContact(): void {
    if (!this.form) {
      return;
    }
    const token = String(this.publicOwnerToken || '').trim();
    if (!token) {
      return;
    }

    this.form.markAllAsTouched();
    this.form.updateValueAndValidity({ emitEvent: false });
    if (!this.form.valid) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }

    const formValue = this.form.getRawValue();
    const officeId = Number(formValue.officeId);
    if (!Number.isFinite(officeId) || officeId <= 0) {
      this.toastr.error('Please select a default office before saving.', CommonMessage.Error);
      return;
    }

    const body: PublicOwnerContactUpsertRequest = {
      officeId,
      firstName: String(formValue.firstName || '').trim() || null,
      lastName: String(formValue.lastName || '').trim() || null,
      email: String(formValue.email || '').trim() || null,
      phone: this.formatterService.stripPhoneFormatting(String(formValue.phone || '').trim()) || null,
      address1: String(formValue.address1 || '').trim() || null,
      address2: String(formValue.address2 || '').trim() || null,
      city: String(formValue.city || '').trim() || null,
      state: String(formValue.state || '').trim() || null,
      zip: String(formValue.zip || '').trim() || null
    };

    this.leadsService.upsertPublicOwnerContactByToken(token, body).pipe(take(1)).subscribe({
      next: response => {
        this.publicReadOnlyContactCode = String(response?.contactCode || '').trim() || this.publicReadOnlyContactCode;
        this.contact = response;
        this.isAddMode = false;
        this.form.patchValue({
          ownerTypeId: response.ownerTypeId ?? this.form.get('ownerTypeId')?.value ?? OwnerType.Individual,
          officeId: response.officeId ?? officeId,
          officeAccess: response.officeAccess ?? [response.officeId ?? officeId],
          firstName: response.firstName ?? body.firstName ?? '',
          lastName: response.lastName ?? body.lastName ?? '',
          phone: this.formatterService.phoneNumber(response.phone) || '',
          email: response.email ?? body.email ?? '',
          address1: response.address1 ?? body.address1 ?? '',
          address2: response.address2 ?? body.address2 ?? '',
          city: response.city ?? body.city ?? '',
          state: response.state ?? body.state ?? '',
          zip: response.zip ?? body.zip ?? ''
        }, { emitEvent: false });
        this.syncDefaultOfficeOptions();
        this.toastr.success('Owner contact saved.', CommonMessage.Success);
        this.closed.emit({ saved: true, contactId: response.contactId, entityTypeId: response.entityTypeId });
      },
      error: () => {
        this.toastr.error('Unable to save owner contact.', CommonMessage.Error);
      }
    });
  }
  //#endregion

  //#region User Create Methods
  shouldCreateOwnerUser(savedContact: ContactResponse): boolean {
    if ((savedContact?.userId || '').trim().length > 0) {
      return false;
    }
    const email = (savedContact?.email || '').trim();
    const code = (savedContact?.contactCode || '').trim();
    return email.length > 0 && code.length > 0;
  }

  shouldCreateVendorUser(formValue: { addAsUser?: boolean; email?: string }, savedContact: ContactResponse): boolean {
    if (!formValue?.addAsUser) {
      return false;
    }
    const vendorEmail = (savedContact?.email || formValue?.email || '').trim();
    return vendorEmail.length > 0;
  }

  buildOwnerUserRequest(savedContact: ContactResponse, contactRequest: ContactRequest): UserRequest | null {
    const contactCode = (savedContact.contactCode || contactRequest.contactCode || '').trim();
    const email = (savedContact.email || contactRequest.email || '').trim();
    if (!contactCode || !email) {
      return null;
    }

    const officeAccess = this.mappingService.normalizeOfficeAccessNumbers(savedContact.officeAccess ?? contactRequest.officeAccess);
    const officeId = this.resolveValidOfficeIdForUser(savedContact, contactRequest, officeAccess);
    const firstName = (savedContact.firstName || contactRequest.firstName || '').trim();
    const lastName = (savedContact.lastName || contactRequest.lastName || '').trim();
    const phone = this.formatterService.stripPhoneFormatting(savedContact.phone || contactRequest.phone || '');

    return {
      organizationId: savedContact.organizationId || contactRequest.organizationId,
      firstName: firstName || 'Owner',
      lastName: lastName || 'Owner',
      email,
      phone: phone || '',
      password: contactCode,
      userGroups: [UserGroups[UserGroups.Owner]],
      officeAccess: officeAccess.length > 0 ? officeAccess : (officeId != null ? [officeId] : []),
      properties: contactRequest.properties || [],
      startupPageId: 0,
      defaultPageSize: 10,
      defaultOfficeId: officeId,
      contactId: savedContact.contactId,
      isActive: typeof savedContact.isActive === 'number' ? savedContact.isActive === 1 : !!savedContact.isActive
    };
  }

  buildVendorUserRequest(savedContact: ContactResponse, contactRequest: ContactRequest): UserRequest | null {
    const vendorCode = (savedContact?.contactCode || contactRequest.contactCode || '').trim();
    const vendorEmail = (savedContact?.email || contactRequest.email || '').trim();
    if (!vendorCode || !vendorEmail) {
      return null;
    }

    const officeAccess = this.mappingService.normalizeOfficeAccessNumbers(savedContact.officeAccess ?? contactRequest.officeAccess);
    const officeId = this.resolveValidOfficeIdForUser(savedContact, contactRequest, officeAccess);
    const firstName = (savedContact?.firstName || contactRequest.firstName || '').trim() || (savedContact?.companyName || contactRequest.companyName || 'Vendor').trim();
    const lastName = (savedContact?.lastName || contactRequest.lastName || '').trim() || 'Vendor';
    const phone = this.formatterService.stripPhoneFormatting(savedContact?.phone || contactRequest.phone || '');

    return {
      organizationId: savedContact?.organizationId || contactRequest.organizationId,
      firstName,
      lastName,
      email: vendorEmail,
      phone: phone || '',
      password: vendorCode,
      userGroups: [UserGroups[UserGroups.Vendor]],
      officeAccess: officeAccess.length > 0 ? officeAccess : (officeId != null ? [officeId] : []),
      properties: [],
      startupPageId: 0,
      defaultPageSize: 10,
      defaultOfficeId: officeId,
      contactId: savedContact.contactId,
      isActive: !!savedContact?.isActive
    };
  }

  resolveValidOfficeIdForUser(savedContact: ContactResponse,contactRequest: ContactRequest,normalizedOfficeAccess: number[]): number | null {
    const rawOfficeId = Number(savedContact.officeId ?? contactRequest.officeId);
    if (Number.isFinite(rawOfficeId) && rawOfficeId > 0) {
      return rawOfficeId;
    }
    return normalizedOfficeAccess.length > 0 ? normalizedOfficeAccess[0] : null;
  }

  resolveCreatedUserId(createdUser: UserResponse | null | undefined, userRequest: UserRequest): string | null {
    const fromResponse = (createdUser?.userId || '').trim();
    if (fromResponse) {
      return fromResponse;
    }
    const fromRequest = (userRequest.userId || '').trim();
    if (fromRequest) {
      return fromRequest;
    }
    const fromEmail = (userRequest.email || '').trim();
    return fromEmail || null;
  }

  buildContactRequestWithUserId(savedContact: ContactResponse, originalRequest: ContactRequest, userId: string): ContactRequest {
    const isActive =
      typeof savedContact.isActive === 'number' ? savedContact.isActive === 1 : !!savedContact.isActive;
    return {
      ...originalRequest,
      contactId: savedContact.contactId,
      ownerLeadId: savedContact.ownerLeadId ?? originalRequest.ownerLeadId ?? null,
      contactCode: savedContact.contactCode,
      organizationId: savedContact.organizationId,
      officeId: savedContact.officeId,
      officeAccess: this.mappingService.normalizeOfficeAccessNumbers(savedContact.officeAccess ?? originalRequest.officeAccess),
      userId,
      entityTypeId: savedContact.entityTypeId,
      ownerTypeId: savedContact.ownerTypeId ?? originalRequest.ownerTypeId ?? OwnerType.Individual,
      vendorTypeId: savedContact.vendorTypeId ?? originalRequest.vendorTypeId ?? VendorType.Individual,
      properties: savedContact.entityTypeId === EntityType.Owner ? (savedContact.properties ?? originalRequest.properties ?? []) : [],
      companyName: savedContact.companyName ?? originalRequest.companyName,
      companyEmail: savedContact.companyEmail ?? originalRequest.companyEmail,
      displayName: savedContact.displayName ?? originalRequest.displayName,
      firstName: savedContact.firstName ?? originalRequest.firstName,
      lastName: savedContact.lastName ?? originalRequest.lastName,
      preferredName: savedContact.preferredName ?? originalRequest.preferredName,
      address1: savedContact.address1 ?? originalRequest.address1,
      address2: savedContact.address2 ?? originalRequest.address2,
      city: savedContact.city ?? originalRequest.city,
      state: savedContact.state ?? originalRequest.state,
      zip: savedContact.zip ?? originalRequest.zip,
      phone: savedContact.phone ?? originalRequest.phone,
      extension: savedContact.extension ?? originalRequest.extension,
      email: savedContact.email,
      rating: savedContact.rating ?? originalRequest.rating,
      notes: savedContact.notes ?? originalRequest.notes,
      isInternational: savedContact.isInternational ?? originalRequest.isInternational,
      w9Path: savedContact.w9Path ?? originalRequest.w9Path,
      w9FileDetails: savedContact.w9FileDetails ?? originalRequest.w9FileDetails,
      insurancePath: savedContact.insurancePath ?? originalRequest.insurancePath,
      insuranceFileDetails: savedContact.insuranceFileDetails ?? originalRequest.insuranceFileDetails,
      insuranceExpiration: savedContact.insuranceExpiration ?? originalRequest.insuranceExpiration,
      dateOfBirth: savedContact.dateOfBirth ?? originalRequest.dateOfBirth ?? null,
      federalTaxClassificationId: savedContact.federalTaxClassificationId ?? originalRequest.federalTaxClassificationId ?? null,
      ownerIdTypeId: savedContact.ownerIdTypeId ?? originalRequest.ownerIdTypeId ?? null,
      identificationNumber: savedContact.identificationNumber ?? originalRequest.identificationNumber ?? null,
      ownerDocumentId: savedContact.ownerDocumentId ?? originalRequest.ownerDocumentId ?? null,
      propertyManagedBy: savedContact.propertyManagedBy ?? originalRequest.propertyManagedBy ?? null,
      documentFront: savedContact.documentFront ?? originalRequest.documentFront ?? null,
      documentFrontFileDetails: savedContact.documentFrontFileDetails ?? originalRequest.documentFrontFileDetails ?? null,
      documentBack: savedContact.documentBack ?? originalRequest.documentBack ?? null,
      documentBackFileDetails: savedContact.documentBackFileDetails ?? originalRequest.documentBackFileDetails ?? null,
      markup: savedContact.markup ?? originalRequest.markup,
      contactCardId: savedContact.contactCardId ?? originalRequest.contactCardId ?? null,
      paymentTermsId: savedContact.paymentTermsId ?? originalRequest.paymentTermsId ?? null,
      prorateTypeId: savedContact.prorateTypeId ?? originalRequest.prorateTypeId ?? null,
      invoiceMethodTypeId: savedContact.invoiceMethodTypeId ?? originalRequest.invoiceMethodTypeId ?? InvoiceMethod.Create,
      includeTermsOnInvoiceLines: savedContact.includeTermsOnInvoiceLines ?? originalRequest.includeTermsOnInvoiceLines ?? false,
      chargeGroupingId: savedContact.chargeGroupingId ?? originalRequest.chargeGroupingId ?? ChargeGrouping.Invoice,
      isOwnerReady: savedContact.isOwnerReady ?? originalRequest.isOwnerReady ?? false,
      addAsUser: savedContact.addAsUser ?? originalRequest.addAsUser ?? 0,
      isActive
    };
  }

  runCreateUserAndLinkContact(savedContact: ContactResponse,contactRequest: ContactRequest,userRequest: UserRequest,successMessage: string,failureMessage: string, finalizeContactSave: () => void): void {
    this.userService.createUser(userRequest).pipe(
      switchMap(created => {
        const createdUserId = this.resolveCreatedUserId(created, userRequest);
        if (!createdUserId) {
          throw new Error('Created user id was empty.');
        }

        const currentLinkedUserId = (savedContact.userId || '').trim();
        if (currentLinkedUserId === createdUserId) {
          return of(savedContact);
        }

        return this.contactService.updateContact(this.buildContactRequestWithUserId(savedContact, contactRequest, createdUserId));
      }),
      take(1)
    ).subscribe({
      next: () => {
        this.toastr.success(successMessage, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        finalizeContactSave();
      },
      error: (err: unknown) => {
        const httpErr = err as { error?: { message?: string; title?: string }; message?: string };
        const apiMessage = String(httpErr?.error?.message || httpErr?.error?.title || httpErr?.message || '').trim();
        const message = apiMessage ? `${failureMessage} ${apiMessage}` : failureMessage;
        this.toastr.warning(message, CommonMessage.Error);
        finalizeContactSave();
      }
    });
  }
  //#endregion 

  get maskedIdentificationNumber(): string {
    const value = String(this.form?.get('identificationNumber')?.value || '');
    if (value.length <= 4) {
      return value;
    }
    return `${'*'.repeat(value.length - 4)}${value.slice(-4)}`;
  }

  toggleIdentificationNumberVisibility(): void {
    this.identificationNumberVisible = !this.identificationNumberVisible;
    this.syncIdentificationNumberInput();
  }

  onIdentificationNumberFocus(event: FocusEvent): void {
    this.identificationNumberFocused = true;
    (event.target as HTMLInputElement).value = String(this.form?.get('identificationNumber')?.value || '');
  }

  onIdentificationNumberInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value.slice(0, 9);
    this.form?.get('identificationNumber')?.setValue(value, { emitEvent: false });
    this.form?.get('identificationNumber')?.markAsDirty();
  }

  onIdentificationNumberBlur(event: FocusEvent): void {
    this.identificationNumberFocused = false;
    if (!this.identificationNumberVisible) {
      (event.target as HTMLInputElement).value = this.maskedIdentificationNumber;
    }
  }

  syncIdentificationNumberInput(): void {
    const real = String(this.form?.get('identificationNumber')?.value || '');
    this.writeSecretInput(this.identificationNumberInputRef?.nativeElement, this.identificationNumberVisible || this.identificationNumberFocused, real, this.maskedIdentificationNumber);
  }

  get maskedAccountNumber(): string {
    const value = String(this.form?.get('accountNumber')?.value || '');
    if (value.length > 4) {
      return `${'*'.repeat(value.length - 4)}${value.slice(-4)}`;
    }
    if (value.length > 0) {
      return value;
    }
    return this.accountNumberLastFour ? `${'*'.repeat(8)}${this.accountNumberLastFour}` : '';
  }

  clearBankInformation(): void {
    const previous = {
      bankName: this.form?.get('bankName')?.value ?? '',
      routingNumber: this.form?.get('routingNumber')?.value ?? '',
      accountNumber: this.form?.get('accountNumber')?.value ?? '',
      bankAccountTypeId: this.form?.get('bankAccountTypeId')?.value ?? null,
      nameOnAccount: this.form?.get('nameOnAccount')?.value ?? '',
      accountNumberLastFour: this.accountNumberLastFour,
      revealedAccountNumber: this.revealedAccountNumber,
      contactBankId: this.contact?.contactBankId ?? null,
      contactBank: this.contact?.contactBank ?? null
    };
    this.form?.patchValue({
      bankName: '',
      routingNumber: '',
      accountNumber: '',
      bankAccountTypeId: null,
      nameOnAccount: ''
    }, { emitEvent: false });
    this.accountNumberVisible = false;
    this.accountNumberFocused = false;
    this.accountNumberLastFour = '';
    this.revealedAccountNumber = '';
    if (this.contact) {
      this.contact.contactBankId = null;
      this.contact.contactBank = null;
    }
    this.markViewForCheck();
    this.syncAccountNumberInput();

    if (this.isAddMode || !this.contactId || this.contactId === 'new') {
      return;
    }

    this.contactService.clearBankInformation(this.contactId).pipe(take(1)).subscribe({
      error: () => {
        this.form?.patchValue({
          bankName: previous.bankName,
          routingNumber: previous.routingNumber,
          accountNumber: previous.accountNumber,
          bankAccountTypeId: previous.bankAccountTypeId,
          nameOnAccount: previous.nameOnAccount
        }, { emitEvent: false });
        this.accountNumberLastFour = previous.accountNumberLastFour;
        this.revealedAccountNumber = previous.revealedAccountNumber;
        if (this.contact) {
          this.contact.contactBankId = previous.contactBankId;
          this.contact.contactBank = previous.contactBank;
        }
        this.toastr.error('Failed to clear bank information.', CommonMessage.Error);
        this.syncAccountNumberInput();
        this.markViewForCheck();
      }
    });
  }

  onAccountNumberFocus(event: FocusEvent): void {
    this.accountNumberFocused = true;
    this.accountNumberTyped = false;
    const input = event.target as HTMLInputElement;
    const current = String(this.form?.get('accountNumber')?.value || '');
    if (current || !this.accountNumberLastFour || this.isAddMode) {
      this.revealedAccountNumber = current;
      input.value = current;
      return;
    }

    const token = ++this.accountNumberDecryptToken;
    this.isAccountNumberDecrypting = true;
    input.value = '';
    this.contactService.getAccountNumber(this.contactId).pipe(take(1), finalize(() => {
      this.isAccountNumberDecrypting = false;
      this.markViewForCheck();
    })).subscribe({
      next: (result) => {
        if (token !== this.accountNumberDecryptToken || this.accountNumberTyped) {
          return;
        }
        this.revealedAccountNumber = result.accountNumber || '';
        this.form?.get('accountNumber')?.setValue(this.revealedAccountNumber, { emitEvent: false });
        if (this.accountNumberFocused) {
          input.value = this.revealedAccountNumber;
        }
      },
      error: () => {
        this.toastr.error('Unable to load account number', CommonMessage.Error);
      }
    });
  }

  onAccountNumberInput(event: Event): void {
    this.accountNumberTyped = true;
    this.accountNumberDecryptToken++;
    const value = (event.target as HTMLInputElement).value;
    this.form?.get('accountNumber')?.setValue(value, { emitEvent: false });
    this.form?.get('accountNumber')?.markAsDirty();
  }

  onAccountNumberBlur(event: FocusEvent): void {
    const accountWasTyped = this.accountNumberTyped;
    this.accountNumberFocused = false;
    this.accountNumberTyped = false;
    if (!this.accountNumberVisible) {
      (event.target as HTMLInputElement).value = this.maskedAccountNumber;
    }
    this.saveBankInformationIfComplete(accountWasTyped);
  }

  onBankInformationBlur(): void {
    this.saveBankInformationIfComplete(false);
  }

  buildContactBankRequest(): ContactBankRequest {
    const formValue = this.form.getRawValue();
    return {
      contactBankId: this.contact?.contactBankId ?? null,
      bankAccountTypeId: formValue.bankAccountTypeId ?? 0,
      nameOnAccount: (formValue.nameOnAccount || '').trim() || null,
      bankName: (formValue.bankName || '').trim() || null,
      routingNumber: (formValue.routingNumber || '').trim() || null,
      accountNumber: (formValue.accountNumber || '').trim() || null
    };
  }

  saveBankInformationIfComplete(accountWasTyped: boolean): void {
    if (this.isAddMode || this.isPublicOwnerTokenMode() || this.isSavingBankInformation || !this.contact || !this.form) {
      return;
    }

    const bankName = String(this.form.get('bankName')?.value || '').trim();
    const routingNumber = String(this.form.get('routingNumber')?.value || '').trim();
    const bankAccountTypeId = (this.form.get('bankAccountTypeId')?.value as number | null) ?? null;
    const nameOnAccount = String(this.form.get('nameOnAccount')?.value || '').trim();
    const accountNumber = String(this.form.get('accountNumber')?.value || '').trim();
    const accountDigits = accountNumber.replace(/[\s-]/g, '');
    const hasClearAccount = accountDigits.length >= 4 && /^[0-9]+$/.test(accountDigits);
    const hasStoredAccount = !!this.accountNumberLastFour;
    if (!bankName || !routingNumber || (!hasClearAccount && !hasStoredAccount) || this.form.get('routingNumber')?.invalid) {
      return;
    }

    const savedBank = this.contact.contactBank;
    const bankChanged = bankName !== (savedBank?.bankName || '').trim()
      || routingNumber !== (savedBank?.routingNumber || '').trim()
      || bankAccountTypeId !== (savedBank?.bankAccountTypeId || null)
      || nameOnAccount !== (savedBank?.nameOnAccount || '').trim();
    const accountChanged = hasClearAccount && (
      !hasStoredAccount
      || !accountDigits.endsWith(this.accountNumberLastFour)
      || accountWasTyped
    );
    if (!bankChanged && !accountChanged) {
      return;
    }

    this.isSavingBankInformation = true;
    const request = this.mappingService.mapContactResponseToUpdateRequest(this.contact, {
      contactBank: {
        contactBankId: savedBank?.contactBankId ?? null,
        bankAccountTypeId: bankAccountTypeId ?? 0,
        nameOnAccount: nameOnAccount || null,
        bankName,
        routingNumber,
        accountNumber: hasClearAccount ? accountNumber : null
      }
    });
    this.contactService.updateContact(request).pipe(take(1), finalize(() => {
      this.isSavingBankInformation = false;
      this.markViewForCheck();
    })).subscribe({
      next: (savedContact) => {
        this.contact = { ...this.contact!, ...savedContact };
        this.accountNumberLastFour = savedContact.contactBank?.lastFour || (hasClearAccount ? accountDigits.slice(-4) : this.accountNumberLastFour);
        if (hasClearAccount) {
          this.accountNumberVisible = false;
          this.accountNumberFocused = false;
          this.form?.get('accountNumber')?.setValue('', { emitEvent: false });
          this.syncAccountNumberInput();
        }
        this.toastr.success('Bank information updated successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {
        this.toastr.error('Failed to update bank information.', CommonMessage.Error);
      }
    });
  }

  syncAccountNumberInput(): void {
    const real = String(this.form?.get('accountNumber')?.value || '');
    this.writeSecretInput(this.accountNumberInputRef?.nativeElement, this.accountNumberVisible || this.accountNumberFocused, real, this.maskedAccountNumber);
  }

  writeSecretInput(input: HTMLInputElement | null | undefined, showReal: boolean, real: string, masked: string): void {
    if (!input) {
      return;
    }
    const next = showReal ? real : masked;
    if (input.value !== next) {
      input.value = next;
    }
  }

  toggleAccountNumberVisibility(): void {
    if (this.accountNumberVisible) {
      const current = String(this.form?.get('accountNumber')?.value || '');
      if (this.accountNumberLastFour && current === this.revealedAccountNumber) {
        this.form?.get('accountNumber')?.setValue('', { emitEvent: false });
      }
      this.accountNumberVisible = false;
      this.accountNumberFocused = false;
      this.revealedAccountNumber = '';
      this.syncAccountNumberInput();
      this.markViewForCheck();
      return;
    }

    const current = String(this.form?.get('accountNumber')?.value || '').trim();
    if (current || !this.accountNumberLastFour || this.isAddMode) {
      this.revealedAccountNumber = current;
      this.accountNumberVisible = true;
      this.syncAccountNumberInput();
      this.markViewForCheck();
      return;
    }

    this.isAccountNumberDecrypting = true;
    this.contactService.getAccountNumber(this.contactId).pipe(take(1), finalize(() => {
      this.isAccountNumberDecrypting = false;
      this.markViewForCheck();
    })).subscribe({
      next: (result) => {
        this.revealedAccountNumber = result.accountNumber || '';
        this.form?.get('accountNumber')?.setValue(this.revealedAccountNumber, { emitEvent: false });
        this.accountNumberVisible = true;
        this.syncAccountNumberInput();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('Unable to load account number', CommonMessage.Error);
      }
    });
  }

  //#region Card On File
  get canViewContactCardOnFile(): boolean {
    const entityTypeId = Number(this.form?.getRawValue()?.entityTypeId ?? this.contact?.entityTypeId);
    const isPaymentContact = entityTypeId === EntityType.Owner
      || entityTypeId === EntityType.Company
      || entityTypeId === EntityType.Tenant
      || entityTypeId === EntityType.Vendor;
    const hasPaymentRole = this.authService.hasRole(UserGroups.SuperAdmin)
      || this.authService.hasRole(UserGroups.Admin)
      || this.authService.hasRole(UserGroups.OfficeAdmin)
      || this.authService.hasRole(UserGroups.Accounting)
      || this.authService.hasRole(UserGroups.AccountingAdmin);
    return isPaymentContact && hasPaymentRole;
  }

  /** A bank account saved for this contact (by the Payment Email); until then the panel shows "No bank account on file." */
  get hasBankAccountOnFile(): boolean {
    return !!(this.contact?.contactBankId || this.contact?.contactBank);
  }

  /** Tenants prorate the second month; companies and everyone else the first (as new reservations do). */
  getDefaultProrateTypeId(entityTypeId: number | null | undefined): number {
    return entityTypeId === EntityType.Tenant ? ProrateType.SecondMonth : ProrateType.FirstMonth;
  }

  get canViewBankInformation(): boolean {
    return this.canViewContactCardOnFile;
  }

  applyContactCardFromContact(contact: ContactResponse | null): void {
    this.contactCard = contact?.contactCard
      ? this.mappingService.mapContactCardFromResponse(contact.contactCard)
      : this.createBlankContactCard();
    this.isEditingContactCardNumber = false;
    this.revealedContactCardPan = '';
    this.cardNumberVisible = false;
    this.cardNumberFocused = false;
    setTimeout(() => this.syncCardNumberInput());
    this.loadContactCards();
  }

  /** Loads the contact's cards for the list above the default card's editor. */
  loadContactCards(): void {
    if (!this.canViewContactCardOnFile || this.isAddMode || !this.contactId || this.contactId === 'new') {
      this.contactCards = [];
      return;
    }
    this.contactCardService.getContactCards(this.contactId).pipe(take(1)).subscribe({
      next: cards => {
        this.contactCards = cards || [];
        this.markViewForCheck();
      },
      error: () => {
        this.contactCards = [];
        this.markViewForCheck();
      }
    });
  }

  /** Shows the cards and puts the default one in the editor (after Make Default or removing the default). */
  applyContactCards(cards: ContactCardResponse[]): void {
    // Default first, then newest.
    this.contactCards = [...(cards || [])].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault) || b.contactCardId - a.contactCardId);
    const defaultCard = this.contactCards.find(card => card.isDefault) ?? null;
    this.contactCard = defaultCard ? this.mappingService.mapContactCardFromResponse(defaultCard) : this.createBlankContactCard();
    if (this.contact) {
      this.contact.contactCardId = defaultCard?.contactCardId ?? null;
      this.contact.contactCard = defaultCard;
    }
    this.cardNumberDecryptToken++;
    this.isEditingContactCardNumber = false;
    this.isContactCardPanDecrypting = false;
    this.revealedContactCardPan = '';
    this.cardNumberVisible = false;
    this.cardNumberFocused = false;
    this.cardNumberTyped = false;
    setTimeout(() => this.syncCardNumberInput());
    this.markViewForCheck();
  }

  /** Make Default: the only way the default card (and the contact's contactCardId) changes. */
  makeDefaultContactCard(card: ContactCardResponse): void {
    if (!this.contactId || card.isDefault) {
      return;
    }
    // Show the change right away; the server's list replaces it, or the old list comes back if it fails.
    const previous = this.contactCards;
    this.applyContactCards(previous.map(item => ({ ...item, isDefault: item.contactCardId === card.contactCardId })));
    this.contactCardService.setDefaultContactCard(this.contactId, card.contactCardId).pipe(take(1)).subscribe({
      next: cards => {
        this.applyContactCards(cards);
        this.toastr.success('Default card updated.');
      },
      error: () => {
        this.applyContactCards(previous);
        this.toastr.error('The default card could not be changed.', CommonMessage.Error);
      }
    });
  }

  /** Turns the credit card surcharge off (or back on) for one card; the change saves right away. */
  setDisableSurcharge(card: ContactCardResponse, disableSurcharge: boolean): void {
    if (!this.contactId) {
      return;
    }
    const previous = this.contactCards;
    this.contactCards = previous.map(item => item.contactCardId === card.contactCardId ? { ...item, disableSurcharge } : item);
    this.markViewForCheck();
    this.contactCardService.setContactCardDisableSurcharge(this.contactId, card.contactCardId, disableSurcharge).pipe(take(1)).subscribe({
      next: cards => {
        this.applyContactCards(cards);
        this.toastr.success(disableSurcharge ? 'Surcharge disabled for this card.' : 'Surcharge enabled for this card.');
      },
      error: () => {
        this.contactCards = previous;
        this.markViewForCheck();
        this.toastr.error('The card could not be updated.', CommonMessage.Error);
      }
    });
  }

  isSendingPaymentEmail = false;

  /**
   * Cards and bank accounts are added by the contact through the payment email. It goes out for the contact's
   * current reservation (not yet departed, latest arrival), or their latest one.
   */
  sendPaymentEmail(): void {
    const contactId = String(this.contactId || '').trim();
    if (!contactId || contactId === 'new' || this.isSendingPaymentEmail) {
      return;
    }
    this.isSendingPaymentEmail = true;
    this.markViewForCheck();
    this.reservationService.getReservationList().pipe(take(1)).subscribe({
      next: reservations => {
        const today = new Date().toISOString().slice(0, 10);
        const byArrival = (reservations ?? [])
          .filter(reservation => reservation.contactId === contactId)
          .sort((a, b) => String(b.arrivalDate).localeCompare(String(a.arrivalDate)));
        const reservation = byArrival.find(item => String(item.departureDate) >= today) ?? byArrival[0];
        if (!reservation) {
          this.isSendingPaymentEmail = false;
          this.toastr.warning('This contact has no reservation to send a payment email for.', CommonMessage.Error);
          this.markViewForCheck();
          return;
        }
        this.reservationService.sendPaymentRequestEmail(reservation.reservationId).pipe(take(1), finalize(() => {
          this.isSendingPaymentEmail = false;
          this.markViewForCheck();
        })).subscribe({
          next: () => this.toastr.success(`Payment email sent for reservation ${reservation.reservationCode}.`, CommonMessage.Success),
          error: (err: HttpErrorResponse) => {
            const body = err?.error as { message?: string; Message?: string } | string | null;
            const message = typeof body === 'string' ? body : String(body?.message || body?.Message || 'Payment email could not be sent.');
            this.toastr.error(message, CommonMessage.Error);
          }
        });
      },
      error: () => {
        this.isSendingPaymentEmail = false;
        this.toastr.error('Could not load the contact\'s reservations.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  /** Removes one of the contact's cards from the list. Removing the default goes through removeContactCard. */
  removeListedContactCard(card: ContactCardResponse): void {
    if (!this.contactId) {
      return;
    }
    if (card.isDefault) {
      this.removeContactCard();
      return;
    }
    this.contactCardService.deleteContactCard(this.contactId, card.contactCardId).pipe(take(1)).subscribe({
      next: () => this.loadContactCards(),
      error: () => this.toastr.error('Failed to delete contact card.', CommonMessage.Error)
    });
  }

  createBlankContactCard(): ContactCardResponse {
    return {
      contactCardId: 0,
      organizationId: this.contact?.organizationId || this.selectedOrganizationId || '',
      officeId: Number(this.contact?.officeId || this.form?.get('officeId')?.value || 0),
      cardTypeId: -1,
      cardName: '',
      displayName: '',
      cardNumber: '',
      rawCardNumber: '',
      lastFour: ''
    };
  }

  prepareClearContactCard(): void {
    this.skipContactCardPersist = true;
    this.cardNumberDecryptToken++;
  }

  removeContactCard(): void {
    if (!this.canViewContactCardOnFile || !this.contactCard) {
      return;
    }

    const previous = this.contactCard;
    const previousVisible = this.cardNumberVisible;
    const previousRevealed = this.revealedContactCardPan;
    this.skipContactCardPersist = false;
    this.cardNumberDecryptToken++;
    this.cardNumberVisible = false;
    this.cardNumberFocused = false;
    this.cardNumberTyped = false;
    this.isEditingContactCardNumber = false;
    this.isContactCardPanDecrypting = false;
    this.revealedContactCardPan = '';
    this.contactCard = this.createBlankContactCard();
    if (this.contact) {
      this.contact.contactCardId = null;
      this.contact.contactCard = null;
    }
    this.syncCardNumberInput();
    this.markViewForCheck();

    if ((previous.contactCardId || 0) <= 0 || this.isAddMode || !this.contactId || this.contactId === 'new') {
      return;
    }

    const contactId = this.contactId;
    this.contactCardService.deleteContactCard(contactId, previous.contactCardId).pipe(take(1)).subscribe({
      // The newest remaining card becomes the default; show it in the editor.
      next: () => this.contactCardService.getContactCards(contactId).pipe(take(1)).subscribe({
        next: cards => this.applyContactCards(cards),
        error: () => this.loadContactCards()
      }),
      error: () => {
        this.contactCard = previous;
        this.cardNumberVisible = previousVisible;
        this.revealedContactCardPan = previousRevealed;
        if (this.contact) {
          this.contact.contactCardId = previous.contactCardId;
          this.contact.contactCard = previous;
        }
        this.syncCardNumberInput();
        this.toastr.error('Failed to delete contact card.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onContactCardFieldChange(): void {
    if (this.skipContactCardPersist) {
      this.skipContactCardPersist = false;
      return;
    }

    if (!this.contactCard || this.isAddMode || this.isContactCardSaving) {
      return;
    }

    if ((this.contactCard.contactCardId || 0) > 0) {
      this.persistContactCardUpdate();
      return;
    }

    this.persistContactCardCreate();
  }

  hasCompleteDraftContactCard(): boolean {
    if (!this.contactCard || (this.contactCard.contactCardId || 0) > 0) {
      return false;
    }

    return this.isValidContactCardType(this.contactCard.cardTypeId)
      && !!(this.contactCard.cardName || '').trim()
      && this.getContactCardNumberDigits().length >= 13;
  }

  hasStartedDraftContactCard(): boolean {
    if (!this.contactCard || (this.contactCard.contactCardId || 0) > 0) {
      return false;
    }

    return this.isValidContactCardType(this.contactCard.cardTypeId)
      || !!(this.contactCard.cardName || '').trim()
      || this.getContactCardNumberDigits().length > 0;
  }

  validatePendingContactCardForSave(): boolean {
    if (!this.hasStartedDraftContactCard()) {
      return true;
    }

    if (this.hasCompleteDraftContactCard()) {
      return true;
    }

    this.toastr.error('Please complete the card on file (type, name, and number) before saving.', CommonMessage.Error);
    return false;
  }

  persistPendingContactCardThen(savedContactId: string, then: () => void): void {
    const targetContactId = (savedContactId || '').trim();
    if (!this.hasCompleteDraftContactCard() || !targetContactId || targetContactId === 'new') {
      then();
      return;
    }

    this.contactId = targetContactId;
    this.persistContactCardCreate(targetContactId, then);
  }

  persistContactCardCreate(contactIdOverride?: string, then?: () => void): void {
    if (!this.contactCard || (this.contactCard.contactCardId || 0) > 0 || this.isContactCardSaving) {
      then?.();
      return;
    }

    if (!this.isValidContactCardType(this.contactCard.cardTypeId) || !(this.contactCard.cardName || '').trim() || this.getContactCardNumberDigits().length < 13) {
      then?.();
      return;
    }

    const targetContactId = (contactIdOverride || this.contactId || '').trim();
    if (!targetContactId || targetContactId === 'new') {
      then?.();
      return;
    }

    this.isContactCardSaving = true;
    const request = this.buildContactCardRequest();
    this.contactCardService.createContactCard(targetContactId, request).pipe(take(1), finalize(() => { this.isContactCardSaving = false; })).subscribe({
      next: (response) => {
        const digits = this.getContactCardNumberDigits();
        this.contactCard = this.mappingService.mapContactCardFromResponse(response);
        if (this.contact && this.contactCard) {
          this.contact.contactCardId = this.contactCard.contactCardId;
          this.contact.contactCard = this.contactCard;
        }
        this.restoreRevealedCardNumber(digits);
        this.loadContactCards();
        this.markViewForCheck();
        then?.();
      },
      error: () => {
        this.toastr.error('Contact saved, but the card on file could not be created.', CommonMessage.Error);
        then?.();
      }
    });
  }

  persistContactCardUpdate(): void {
    if (!this.contactCard || (this.contactCard.contactCardId || 0) <= 0 || this.isContactCardSaving) {
      return;
    }

    if (!this.isValidContactCardType(this.contactCard.cardTypeId) || !(this.contactCard.cardName || '').trim()) {
      return;
    }

    const request = this.buildContactCardRequest();
    this.isContactCardSaving = true;
    this.contactCardService.updateContactCard(this.contactId, this.contactCard.contactCardId, request).pipe(take(1), finalize(() => { this.isContactCardSaving = false; })).subscribe({
      next: (response) => {
        if (this.skipContactCardPersist || (this.contactCard?.contactCardId || 0) <= 0) {
          return;
        }
        const digits = this.getContactCardNumberDigits();
        this.contactCard = this.mappingService.mapContactCardFromResponse(response);
        if (this.contact) {
          this.contact.contactCardId = this.contactCard?.contactCardId ?? this.contact.contactCardId;
          this.contact.contactCard = this.contactCard;
        }
        this.restoreRevealedCardNumber(digits);
        this.toastr.success('Card on file updated successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('Failed to update contact card.', CommonMessage.Error);
      }
    });
  }

  onContactCardNumberInput(event: Event): void {
    this.cardNumberTyped = true;
    this.cardNumberDecryptToken++;
    this.formatterService.formatCreditCardInput(event, null);
    if (!this.contactCard) {
      return;
    }

    const input = event.target as HTMLInputElement;
    const cardNumber = input.value || '';
    this.contactCard.cardNumber = cardNumber;
    this.contactCard.rawCardNumber = this.formatterService.stripCreditCardFormatting(cardNumber);
    this.contactCard.lastFour = this.mappingService.normalizeBankCardLastFour(null, this.contactCard.rawCardNumber);
  }

  onContactCardPanBlur(): void {
    if (this.isContactCardPanDecrypting) {
      return;
    }

    this.onContactCardFieldChange();
  }

  get maskedContactCardNumber(): string {
    const digits = this.formatterService.stripCreditCardFormatting(this.contactCard?.rawCardNumber || this.revealedContactCardPan || '');
    const isPersisted = (this.contactCard?.contactCardId || 0) > 0;
    if (!isPersisted) {
      if (digits.length <= 4) {
        return digits;
      }
      return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
    }

    if (digits.length > 4) {
      return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
    }

    const lastFour = String(this.contactCard?.lastFour || '').replace(/\D/g, '').slice(-4);
    if (!lastFour) {
      return '';
    }
    return `${'*'.repeat(12)}${lastFour}`;
  }

  /** Saved card whose number is held by Number: there is nothing here to decrypt or show. */
  get isContactCardExternallyStored(): boolean {
    return !!this.contactCard?.isExternallyStored && (this.contactCard.contactCardId || 0) > 0;
  }

  toggleCardNumberVisibility(tooltip?: MatTooltip): void {
    if (!this.canViewContactCardOnFile || !this.contactCard || this.isContactCardPanDecrypting) {
      return;
    }

    if (this.isContactCardExternallyStored) {
      tooltip?.show();
      setTimeout(() => tooltip?.hide(), 2000);
      return;
    }

    if (this.cardNumberVisible) {
      this.cardNumberVisible = false;
      this.isEditingContactCardNumber = false;
      this.syncCardNumberInput();
      this.markViewForCheck();
      return;
    }

    this.revealContactCardNumber(true);
  }

  onCardNumberFocus(event: FocusEvent): void {
    this.cardNumberFocused = true;
    this.cardNumberTyped = false;
    const input = event.target as HTMLInputElement;
    const digits = this.getContactCardNumberDigits();
    const isDraft = !this.contactCard || (this.contactCard.contactCardId || 0) <= 0;
    if (this.isContactCardExternallyStored && digits.length < 13) {
      // Number holds the full number; leave the field empty so a new card can be typed over it.
      input.value = '';
      return;
    }
    if (isDraft || digits.length >= 13) {
      input.value = isDraft ? (this.contactCard?.cardNumber || '') : digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
      return;
    }

    const token = ++this.cardNumberDecryptToken;
    input.value = '';
    this.isContactCardPanDecrypting = true;
    this.contactCardService.getContactCardPan(this.contactId, this.contactCard.contactCardId).pipe(take(1), finalize(() => {
      this.isContactCardPanDecrypting = false;
      this.markViewForCheck();
    })).subscribe({
      next: (response) => {
        if (token !== this.cardNumberDecryptToken || this.cardNumberTyped) {
          return;
        }
        const loaded = this.formatterService.stripCreditCardFormatting(response?.cardNumber || '');
        this.revealedContactCardPan = loaded;
        this.applyContactCardDigits(loaded);
        if (this.cardNumberFocused) {
          input.value = this.contactCard?.cardNumber || loaded;
        }
      },
      error: () => {
        this.toastr.error('Unable to load card number');
      }
    });
  }

  onCardNumberBlur(event: FocusEvent): void {
    this.cardNumberFocused = false;
    this.cardNumberTyped = false;
    this.onContactCardPanBlur();
    if (!this.cardNumberVisible) {
      (event.target as HTMLInputElement).value = this.maskedContactCardNumber;
    }
  }

  syncCardNumberInput(): void {
    const real = this.contactCard?.cardNumber || '';
    this.writeSecretInput(this.contactCardPanInputRef?.nativeElement, this.cardNumberVisible || this.cardNumberFocused, real, this.maskedContactCardNumber);
  }

  revealContactCardNumber(pinVisible = true): void {
    if (!this.contactCard) {
      return;
    }

    if ((this.contactCard.contactCardId || 0) <= 0) {
      this.showContactCardNumber(this.contactCard.rawCardNumber || this.formatterService.stripCreditCardFormatting(this.contactCard.cardNumber || ''), pinVisible);
      return;
    }

    if (this.revealedContactCardPan) {
      this.showContactCardNumber(this.revealedContactCardPan, pinVisible);
      return;
    }

    this.isContactCardPanDecrypting = true;
    this.contactCardService.getContactCardPan(this.contactId, this.contactCard.contactCardId).pipe(take(1), finalize(() => { this.isContactCardPanDecrypting = false; this.markViewForCheck(); })).subscribe({
      next: (response) => {
        const digits = this.formatterService.stripCreditCardFormatting(response?.cardNumber || '');
        this.revealedContactCardPan = digits;
        this.showContactCardNumber(digits, pinVisible);
      },
      error: () => {
        this.cardNumberVisible = false;
        this.isEditingContactCardNumber = false;
        this.toastr.error('Unable to load card number');
      }
    });
  }

  applyContactCardDigits(digits: string): void {
    if (!this.contactCard) {
      return;
    }
    this.contactCard.rawCardNumber = digits;
    this.contactCard.cardNumber = digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
  }

  showContactCardNumber(digits: string, pinVisible = true): void {
    if (!this.contactCard) {
      return;
    }

    this.applyContactCardDigits(digits);
    if (pinVisible) {
      this.cardNumberVisible = true;
    }
    this.isEditingContactCardNumber = true;
    this.syncCardNumberInput();
    this.markViewForCheck();
  }

  restoreRevealedCardNumber(digits: string): void {
    if (this.cardNumberVisible && digits.length >= 13) {
      this.revealedContactCardPan = digits;
      this.showContactCardNumber(digits);
      return;
    }

    this.revealedContactCardPan = '';
    this.isEditingContactCardNumber = false;
    this.cardNumberVisible = false;
    this.syncCardNumberInput();
  }

  getContactCardDisplayLabel(): string {
    return (this.contactCard?.displayName || '').trim() || this.mappingService.formatBankCardMaskedPan(this.contactCard?.lastFour);
  }

  buildContactCardRequest(): ContactCardRequest {
    const isPersisted = (this.contactCard?.contactCardId || 0) > 0;
    const digits = this.getContactCardNumberDigits();
    return {
      contactCardId: isPersisted ? this.contactCard?.contactCardId : undefined,
      cardTypeId: Number(this.contactCard?.cardTypeId),
      cardName: (this.contactCard?.cardName || '').trim(),
      cardNumber: isPersisted && digits.length < 13 ? '' : digits
    };
  }

  getContactCardNumberDigits(): string {
    return this.formatterService.stripCreditCardFormatting(this.contactCard?.rawCardNumber || this.contactCard?.cardNumber || '');
  }

  isValidContactCardType(cardTypeId: number): boolean {
    return this.cardTypeOptions.some(option => option.value === cardTypeId);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  back(): void {
    if (this.isEmbedded) {
      this.closed.emit({});
    } else {
      this.navigateBackToOrigin();
    }
  }

  captureReturnUrl(): void {
    const fromQuery = getStringQueryParam(this.route.snapshot.queryParams, 'returnUrl');
    if (fromQuery) {
      const normalized = fromQuery.startsWith('/') ? fromQuery : `/${fromQuery}`;
      if (normalized.startsWith('/auth/') && !/\/contacts\/[^/?]+/.test(normalized)) {
        this.returnUrl = normalized;
        return;
      }
    }

    const returnTo = getStringQueryParam(this.route.snapshot.queryParams, 'returnTo');
    if (returnTo === 'reservation-list') {
      this.returnUrl = RouterUrl.ReservationList;
      return;
    }
    if (returnTo === 'property-list') {
      this.returnUrl = RouterUrl.PropertyList;
      return;
    }
    if (returnTo === 'maintenance-list') {
      this.returnUrl = RouterUrl.MaintenanceList;
      return;
    }
    if (returnTo === 'dashboard-main') {
      this.returnUrl = RouterUrl.Dashboard;
      return;
    }

    this.returnUrl = null;
  }

  navigateBackToOrigin(): void {
    if (this.returnUrl) {
      this.router.navigateByUrl(this.returnUrl);
      return;
    }
    this.router.navigate([RouterUrl.ContactList]);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}

