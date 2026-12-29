import { CommonModule } from '@angular/common';
import { Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Observable, Subject, catchError, finalize, map, of, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { AuthService } from '../../../services/auth.service';
import { UtilityService } from '../../../services/utility.service';
import { PdfThumbnailService } from '../../../services/pdf-thumbnail.service';
import { FileDetails } from '../../documents/models/document.model';
import { ManagementFeeType, OwnerPaymentType, PropertyLeaseType, getOwnerPaymentTypes, normalizeManagementFeeTypeId, normalizeOwnerPaymentTypeId, normalizePropertyLeaseTypeId } from '../models/property-enums';
import { AgreementLineDisplay, PropertyAgreementLineRequest, PropertyAgreementRequest, PropertyAgreementResponse } from '../models/property-agreement.model';
import { PropertyAgreementService } from '../services/property-agreement.service';
import { ReceiptType, getAgreementLineReceiptTypes } from '../../maintenance/models/maintenance-enums';
import { Currency, getCurrencies } from '../../accounting/models/accounting-enum';
import { ContactService } from '../../contacts/services/contact.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OfficeService } from '../../organizations/services/office.service';
import { ChartOfAccountsService } from '../../accounting/services/chart-of-accounts.service';
import { ChartOfAccountResponse } from '../../accounting/models/chart-of-accounts.model';
import { SearchableSelectComponent } from '../../shared/searchable-select/searchable-select.component';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { EntityType, TermType, getTermType } from '../../contacts/models/contact-enum';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';

@Component({
  selector: 'app-property-agreement',
  standalone: true,
  imports: [CommonModule, MaterialModule, ReactiveFormsModule, SearchableSelectComponent],
  templateUrl: './property-agreement.component.html',
  styleUrl: './property-agreement.component.scss'
})
export class PropertyAgreementComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) propertyId!: string;
  @Input({ required: true }) isAddMode!: boolean;
  @Input({ required: true }) canManageAgreement!: boolean;
  @Input() canViewManagementAgreement = false;
  @Input() officeId: number | null = null;
  @Input() isFurnished = true;
  @Input() bedrooms: number | null = null;
  @Input() propertyLeaseTypeId: number | null = null;
  @Input() panelOpen = false;
  @ViewChild('agreementAccountNumberInput') agreementAccountNumberInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('agreementW9FileInput') agreementW9FileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('agreementInsuranceFileInput') agreementInsuranceFileInputRef: ElementRef<HTMLInputElement> | null = null;
  @ViewChild('agreementDocFileInput') agreementDocFileInputRef: ElementRef<HTMLInputElement> | null = null;

  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private propertyAgreementService = inject(PropertyAgreementService);
  private pdfThumbnailService = inject(PdfThumbnailService);
  private contactService = inject(ContactService);
  private authService = inject(AuthService);
  private officeService = inject(OfficeService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private newContactDialogService = inject(NewContactDialogService);

  contacts: ContactResponse[] = [];
  ManagementFeeType = ManagementFeeType;
  OwnerPaymentType = OwnerPaymentType;
  ownerPaymentTypeOptions = getOwnerPaymentTypes();
  agreementAccountNumberVisible = false;
  agreementAccountNumberFocused = false;
  agreementAccountNumberTyped = false;
  agreementAccountNumberDecryptToken = 0;
  agreementAccountNumberLastFour = '';
  revealedAgreementAccountNumber = '';
  agreementForm: FormGroup | null = null;
  agreementExists = false;
  isAgreementSaving = false;
  offices: OfficeResponse[] = [];
  organizationId = '';
  agreementOfficeId: number | null = null;
  agreementLines: AgreementLineDisplay[] = [];
  agreementLineReceiptTypes = getAgreementLineReceiptTypes();
  agreementLineCurrencies = getCurrencies();
  chartOfAccountOptions: SearchableSelectOption<number>[] = [];
  chartOfAccounts: ChartOfAccountResponse[] = [];
  vendorOptions: SearchableSelectOption<string>[] = [];

  agreementW9FileName: string | null = null;
  agreementW9FileDataUrl: string | null = null;
  agreementW9FileContentType: string | null = null;
  agreementW9FileDetails: FileDetails | null = null;
  agreementW9Path: string | null = null;
  agreementHasNewW9Upload = false;
  agreementW9PdfThumbnailUrl: string | null = null;

  agreementInsuranceFileName: string | null = null;
  agreementInsuranceFileDataUrl: string | null = null;
  agreementInsuranceFileContentType: string | null = null;
  agreementInsuranceFileDetails: FileDetails | null = null;
  agreementInsurancePath: string | null = null;
  agreementHasNewInsuranceUpload = false;
  agreementInsurancePdfThumbnailUrl: string | null = null;
  
  agreementDocFileName: string | null = null;
  agreementDocFileDataUrl: string | null = null;
  agreementDocFileContentType: string | null = null;
  agreementDocFileDetails: FileDetails | null = null;
  agreementDocPath: string | null = null;
  agreementHasNewDocUpload = false;
  agreementDocPdfThumbnailUrl: string | null = null;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['propertyAgreement']));
  destroy$ = new Subject<void>();

  //#region Property Agreement
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.buildAgreementForm();
    if (!this.canManageAgreement || !this.propertyId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyAgreement');
      return;
    }

    this.loadOffices();
    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe(() => {
      this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
        this.chartOfAccounts = accounts || [];
        this.applyChartOfAccountOptions();
      });
    });
    this.loadVendorOptions();
    if (this.isAddMode) {
      this.agreementExists = false;
      this.resetAgreementForm();
      this.applyOfficeAgreementDefaults();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyAgreement');
    } else {
      this.loadAgreement();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.agreementForm) {
      return;
    }
    const bedroomsChange = changes['bedrooms'] && !changes['bedrooms'].firstChange;
    const furnishedChange = changes['isFurnished'] && !changes['isFurnished'].firstChange;
    if (this.agreementExists) {
      if (bedroomsChange || furnishedChange) {
        this.applyFurnishedAndBedroomDefaults();
      }
    } else {
      const officeDefaultsChange = changes['officeId'] || bedroomsChange || furnishedChange;
      if (officeDefaultsChange) {
        this.applyOfficeAgreementDefaults();
      }
    }
    const officeChanged = !!(changes['officeId'] && !changes['officeId'].firstChange);
    if (officeChanged) {
      this.applyChartOfAccountOptions();
      this.loadVendorOptions();
    }
  }

  persistAgreementIfDirty(): Observable<boolean> {
    if (!this.canManageAgreement || !this.agreementForm) {
      return of(true);
    }
    if (!this.agreementForm.dirty) {
      return of(true);
    }
    if (!this.propertyId || this.propertyId === 'new' || this.isAddMode) {
      return of(true);
    }
    if (!this.agreementForm.valid) {
      this.agreementForm.markAllAsTouched();
      this.toastr.warning(
        'Please correct the highlighted fields in Property Agreements, then save again.',
        'Agreement Not Saved',
        { timeOut: CommonTimeouts.Extended }
      );
      return of(false);
    }
    const lineValidation = this.validateAgreementLinesForSave();
    if (!lineValidation.isValid) {
      this.toastr.warning(lineValidation.errorMessage || 'The agreement lines are not valid. Please review them and try again.', 'Agreement Not Saved');
      return of(false);
    }
    const payload = this.buildPropertyAgreementRequest();
    this.isAgreementSaving = true;
    const req$ = this.agreementExists
      ? this.propertyAgreementService.updatePropertyAgreement(payload)
      : this.propertyAgreementService.createPropertyAgreement(payload);
    return req$.pipe(
      take(1),
      map((saved: PropertyAgreementResponse) => {
        this.agreementExists = true;
        this.populatePropertyAgreement(saved);
        this.agreementForm?.markAsPristine();
        this.agreementForm?.markAsUntouched();
        return true;
      }),
      catchError(() => {
        this.toastr.error('The property agreement could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
        return of(false);
      }),
      finalize(() => {
        this.isAgreementSaving = false;
      })
    );
  }

  persistAgreementForNewProperty(propertyId: string): Observable<boolean> {
    if (!this.canManageAgreement || !this.agreementForm || !propertyId) {
      return of(true);
    }
    if (!this.agreementForm.dirty) {
      return of(true);
    }
    if (!this.agreementForm.valid) {
      this.agreementForm.markAllAsTouched();
      this.toastr.warning('Please correct the highlighted fields in Property Agreements, then save again.', 'Agreement Not Saved', { timeOut: CommonTimeouts.Extended });
      return of(false);
    }
    const lineValidation = this.validateAgreementLinesForSave();
    if (!lineValidation.isValid) {
      this.toastr.warning(lineValidation.errorMessage || 'The agreement lines are not valid. Please review them and try again.', 'Agreement Not Saved');
      return of(false);
    }
    const payload: PropertyAgreementRequest = {
      ...this.buildPropertyAgreementRequest(),
      propertyId
    };
    this.isAgreementSaving = true;
    return this.propertyAgreementService.createPropertyAgreement(payload).pipe(take(1),
      map((saved: PropertyAgreementResponse) => {
        this.agreementExists = true;
        this.populatePropertyAgreement(saved);
        this.agreementForm?.markAsPristine();
        this.agreementForm?.markAsUntouched();
        this.toastr.success('Property agreement saved', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        return true;
      }),
      catchError(() => {
        this.toastr.error('The property agreement could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
        return of(false);
      }),
      finalize(() => {
        this.isAgreementSaving = false;
      })
    );
  }
  //#endregion

  //#region Form Methods
  buildAgreementForm(): void {
    this.agreementForm = this.fb.group({
      markup: new FormControl<string>(''),
      revenueSplitOwner: new FormControl<string>(''),
      revenueSplitOffice: new FormControl<string>(''),
      workingCapitalBalance: new FormControl<string>(''),
      linenAndTowelFee: new FormControl<string>(''),
      isMonthly: new FormControl<boolean>(false),
      hourlyLaborCost: new FormControl<string>(''),
      bankName: new FormControl(''),
      routingNumber: new FormControl(''),
      accountNumber: new FormControl(''),
      ownerPaymentTypeId: new FormControl<OwnerPaymentType>(OwnerPaymentType.Ach),
      notes: new FormControl(''),
      insuranceExpiration: new FormControl<Date | null>(null),
      managementFeeMode: new FormControl<ManagementFeeType>(ManagementFeeType.FlatRate),
      managementFlatRateAmount: new FormControl<string>('')
    });
    this.resetAgreementForm();
    this.agreementForm.get('managementFeeMode')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.syncManagementAgreementFieldState();
    });
    this.syncManagementAgreementFieldState();
  }

  resetAgreementForm(): void {
    if (!this.agreementForm) {
      return;
    }
    this.agreementExists = false;
    this.agreementOfficeId = this.officeId ?? null;
    this.agreementForm.reset({
      markup: '0%',
      revenueSplitOwner: '0%',
      revenueSplitOffice: '0%',
      workingCapitalBalance: '$0.00',
      linenAndTowelFee: '$0.00',
      isMonthly: false,
      hourlyLaborCost: '$0.00',
      bankName: '',
      routingNumber: '',
      accountNumber: '',
      ownerPaymentTypeId: OwnerPaymentType.Ach,
      notes: '',
      insuranceExpiration: null,
      managementFeeMode: ManagementFeeType.FlatRate,
      managementFlatRateAmount: '$0.00'
    }, { emitEvent: false });
    this.agreementAccountNumberVisible = false;
    this.agreementAccountNumberFocused = false;
    this.agreementAccountNumberLastFour = '';
    this.revealedAgreementAccountNumber = '';
    this.syncAgreementAccountNumberInput();
    this.syncManagementAgreementFieldState();
    this.clearAgreementW9Ui();
    this.clearAgreementInsuranceUi();
    this.clearAgreementDocUi();
    this.agreementLines = [];
  }

  populatePropertyAgreement(data: PropertyAgreementResponse): void {
    if (!this.agreementForm) {
      return;
    }
    const insuranceExpirationDate = this.utilityService.parseDateOnlyStringToDate(data.insuranceExpiration ?? null);
    this.agreementForm.patchValue({
      markup: this.formatterService.formatPercentageValue(data.markup, 25),
      revenueSplitOwner: this.formatAgreementPercentForDisplay(data.revenueSplitOwner),
      revenueSplitOffice: this.formatAgreementPercentForDisplay(data.revenueSplitOffice),
      workingCapitalBalance: this.formatAgreementDecimalForDisplay(data.workingCapitalBalance),
      linenAndTowelFee: this.formatAgreementDecimalForDisplay(data.linenAndTowelFee),
      isMonthly: !!data.isMonthly,
      hourlyLaborCost: this.formatAgreementDecimalForDisplay(data.hourlyLaborCost),
      bankName: data.bankName ?? '',
      routingNumber: data.routingNumber ?? '',
      accountNumber: data.accountNumber ?? '',
      ownerPaymentTypeId: normalizeOwnerPaymentTypeId(data.ownerPaymentTypeId),
      notes: data.notes ?? '',
      insuranceExpiration: insuranceExpirationDate,
      managementFeeMode: this.mappingService.mapManagementFeeTypeIdFromApi(data.managementFeeTypeId),
      managementFlatRateAmount: this.formatAgreementDecimalForDisplay(data.flatRateAmount ?? null)
    }, { emitEvent: false });
    this.agreementOfficeId = data.officeId ?? this.officeId ?? null;
    this.syncManagementAgreementFieldState();
    this.populateAgreementW9(data);
    this.populateAgreementInsurance(data);
    this.populateAgreementDoc(data);
    this.agreementAccountNumberLastFour = data.accountNumberLastFour || '';
    this.agreementAccountNumberVisible = false;
    this.agreementAccountNumberFocused = false;
    this.revealedAgreementAccountNumber = '';
    this.populateAgreementLines(data);
    this.applyChartOfAccountOptions();
    setTimeout(() => this.syncAgreementAccountNumberInput());
  }
  //#endregion

  //#region Data Load Methods
  loadChartOfAccountOptions(): void {
    this.applyChartOfAccountOptions();
  }

  applyChartOfAccountOptions(): void {
    const officeId = this.resolveAgreementOfficeId();
    if (!officeId) {
      this.chartOfAccountOptions = [];
      return;
    }

    this.chartOfAccountOptions = this.chartOfAccounts
      .filter(account => account.officeId === officeId)
      .map(account => ({
        value: account.accountId,
        label: this.utilityService.getChartOfAccountDropdownLabel(account)
      }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));

    const selectedAccountIds = (this.agreementLines || [])
      .map(line => Number(line.chartOfAccountId ?? 0))
      .filter(accountId => Number.isFinite(accountId) && accountId > 0);

    selectedAccountIds.forEach(accountId => {
      if (this.chartOfAccountOptions.some(option => option.value === accountId)) {
        return;
      }
      this.chartOfAccountOptions = [
        ...this.chartOfAccountOptions,
        { value: accountId, label: this.utilityService.getChartOfAccountDropdownLabel(null, accountId) }
      ].sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    });
  }

  loadVendorOptions(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
          this.refreshVendorOptions();
        });
      },
      error: () => {
        this.vendorOptions = [];
      }
    });
  }

  refreshVendorOptions(): void {
    const officeId = this.resolveAgreementOfficeId();
    const contacts = this.contacts
      .filter(contact => contact.entityTypeId === EntityType.Vendor)
      .filter(contact => officeId == null || this.utilityService.contactHasOfficeAccess(contact, officeId));

    const byId = new Map<string, SearchableSelectOption<string>>();
    contacts.forEach(contact => {
      const contactId = String(contact.contactId || '').trim();
      if (!contactId || byId.has(contactId)) {
        return;
      }
      byId.set(contactId, {
        value: contactId,
        label: this.utilityService.getVendorDropdownLabel(contact)
      });
    });

    let vendorOptions = Array.from(byId.values())
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }));

    (this.agreementLines || []).forEach(line => {
      const vendorId = this.normalizeAgreementLineVendorId(line.vendorId);
      if (!vendorId || vendorOptions.some(option => option.value === vendorId)) {
        return;
      }
      const label = (line.vendorName || '').trim() || 'Selected vendor';
      vendorOptions = [...vendorOptions, { value: vendorId, label }]
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    });

    const newVendorOption = this.newContactDialogService.buildSearchableSelectOption(EntityType.Vendor);
    this.vendorOptions = [
      newVendorOption,
      ...vendorOptions.filter(option => !this.newContactDialogService.isNewContactOptionValue(option.value, EntityType.Vendor))
    ];
  }

  resolveAgreementOfficeId(): number | null {
    const resolvedOfficeId = this.agreementOfficeId ?? this.officeId;
    const parsedOfficeId = Number(resolvedOfficeId);
    return Number.isFinite(parsedOfficeId) && parsedOfficeId > 0 ? parsedOfficeId : null;
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe(() => {
      this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
        this.offices = offices || [];
      });
    });
  }

  loadAgreement(): void {
    this.propertyAgreementService.getPropertyAgreement(this.propertyId).pipe(take(1),finalize(() => {this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyAgreement');})).subscribe({
      next: (data: PropertyAgreementResponse | null) => {
        if (this.hasPersistedAgreement(data)) {
          this.agreementExists = true;
          this.populatePropertyAgreement(data);
          this.applyFurnishedAndBedroomDefaults();
          this.agreementForm?.markAsPristine();
          this.agreementForm?.markAsUntouched();
        } else {
          this.agreementExists = false;
          this.resetAgreementForm();
          this.applyOfficeAgreementDefaults();
          this.agreementForm?.markAsPristine();
          this.agreementForm?.markAsUntouched();
        }
      },
      error: () => {
        this.agreementExists = false;
        this.resetAgreementForm();
        this.applyOfficeAgreementDefaults();
        this.agreementForm?.markAsPristine();
        this.agreementForm?.markAsUntouched();
      }
    });
  }
  //#endregion

  //#region Get Methods
 get isAgreementDirty(): boolean {
    return !!this.agreementForm?.dirty;
  }

  get managementFlatRateFieldLabel(): string {
    const mode = this.agreementForm?.get('managementFeeMode')?.value;
    return mode === ManagementFeeType.Minimum ? 'Minimum Amount' : 'Flat Rate Amount';
  }

  get isPropertyManagementLease(): boolean {
    return normalizePropertyLeaseTypeId(this.propertyLeaseTypeId) === PropertyLeaseType.PropertyManagement;
  }

  get w9DocumentTitle(): string {
    return this.isPropertyManagementLease ? 'Owner W9' : 'Vendor W9';
  }

  get agreementDocumentTitle(): string {
    return this.isPropertyManagementLease ? 'Owner Agreement' : 'Vendor Agreement';
  }
  //#endregion

  //#region Default Mapping Functions
  getAgreementOffice(): OfficeResponse | null {
    const resolvedOfficeId = this.officeId ?? this.agreementOfficeId;
    if (resolvedOfficeId == null || Number.isNaN(Number(resolvedOfficeId))) {
      return null;
    }
    return this.offices.find(o => o.officeId === Number(resolvedOfficeId)) ?? null;
  }

   applyFurnishedAndBedroomDefaults(): void {
    if (!this.agreementForm) {
      return;
    }

    // Existing agreement values are user-owned; do not auto-override from office defaults.
    if (this.agreementExists) {
      return;
    }

    const office = this.getAgreementOffice();
    if (!office) {
      return;
    }

    const patch = this.buildFurnishedAndBedroomDefaultPatch(office);
    if (Object.keys(patch).length === 0) {
      return;
    }

    this.agreementForm.patchValue(patch, { emitEvent: false });
  }

  /** Sync agreement fields from property context (furnished, bedrooms, office). */
  syncFromPropertyContext(markDirty = false): void {
    if (!this.agreementForm) {
      return;
    }
    if (this.agreementExists) {
      this.applyFurnishedAndBedroomDefaults();
    } else {
      this.applyOfficeAgreementDefaults();
    }
    if (markDirty) {
      this.agreementForm.markAsDirty();
    }
  }

  applyOfficeAgreementDefaults(): void {
    if (!this.agreementForm) {
      return;
    }

    const office = this.getAgreementOffice();
    if (!office) {
      return;
    }

    if (this.agreementForm.pristine) {
      const patch = this.buildOfficeAgreementDefaultPatch(office);
      if (Object.keys(patch).length > 0) {
        this.agreementForm.patchValue(patch, { emitEvent: false });
        this.syncManagementAgreementFieldState();
      }
      return;
    }

    const patch = this.buildFurnishedAndBedroomDefaultPatch(office);
    if (Object.keys(patch).length > 0) {
      this.agreementForm.patchValue(patch, { emitEvent: false });
    }
  }

  buildFurnishedAndBedroomDefaultPatch(office: OfficeResponse): Record<string, string | number | null> {
    const patch: Record<string, string | number | null> = {};
    const linenFee = this.resolveLinenTowelFeeFromOffice(office, this.bedrooms);
    if (linenFee != null) {
      patch['linenAndTowelFee'] = this.formatAgreementDecimalForDisplay(linenFee);
    }
    return patch;
  }

  buildOfficeAgreementDefaultPatch(office: OfficeResponse): Record<string, string | number | null> {
    const patch: Record<string, string | number | null> = {};
    if (office.defaultMarkup != null) {
      patch['markup'] = this.formatterService.formatPercentageValue(office.defaultMarkup, 0);
    }
    if (office.defaultRevenueSplitOwner != null) {
      patch['revenueSplitOwner'] = this.formatAgreementPercentForDisplay(office.defaultRevenueSplitOwner);
    }
    if (office.defaultRevenueSplitOffice != null) {
      patch['revenueSplitOffice'] = this.formatAgreementPercentForDisplay(office.defaultRevenueSplitOffice);
    }
    if (office.defaultWorkingCapitalBalance != null) {
      patch['workingCapitalBalance'] = this.formatAgreementDecimalForDisplay(office.defaultWorkingCapitalBalance);
    }
    if (office.defaultHourlyLaborCost != null) {
      patch['hourlyLaborCost'] = this.formatAgreementDecimalForDisplay(office.defaultHourlyLaborCost);
    }
    const linenFee = this.resolveLinenTowelFeeFromOffice(office, this.bedrooms);
    if (linenFee != null) {
      patch['linenAndTowelFee'] = this.formatAgreementDecimalForDisplay(linenFee);
    }
    return patch;
  }

  resolveLinenTowelFeeFromOffice(office: OfficeResponse, bedrooms: number | null | undefined): number | null {
    if (!this.isFurnished) {
      return 0;
    }
    const count = Number(bedrooms);
    if (!Number.isFinite(count) || count < 1 || count > 4) {
      return null;
    }
    switch (count) {
      case 1:
        return office.defaultLinenTowelOneBed ?? null;
      case 2:
        return office.defaultLinenTowelTwoBed ?? null;
      case 3:
        return office.defaultLinenTowelThreeBed ?? null;
      case 4:
        return office.defaultLinenTowelFourBed ?? null;
      default:
        return null;
    }
  }
  
  discardAndReloadIfDirty(): void {
    if (this.agreementForm?.dirty) {
      this.loadAgreement();
    }
  }

  buildPropertyAgreementRequest(): PropertyAgreementRequest {
    const v = this.agreementForm?.getRawValue();
    const insExp = this.utilityService.formatDateOnlyForApi(v?.insuranceExpiration);
    return {
      propertyId: this.propertyId,
      w9Path: this.agreementHasNewW9Upload ? undefined : (this.agreementW9Path ?? null),
      w9FileDetails: this.agreementHasNewW9Upload ? (this.agreementW9FileDetails ?? null) : undefined,
      insurancePath: this.agreementHasNewInsuranceUpload ? undefined : (this.agreementInsurancePath ?? null),
      insuranceFileDetails: this.agreementHasNewInsuranceUpload ? (this.agreementInsuranceFileDetails ?? null) : undefined,
      insuranceExpiration: insExp,
      agreementPath: this.agreementHasNewDocUpload ? undefined : (this.agreementDocPath ?? null),
      agreementFileDetails: this.agreementHasNewDocUpload ? (this.agreementDocFileDetails ?? null) : undefined,
      markup: this.formatterService.parsePercentageValue(v?.markup, 0),
      revenueSplitOwner:
        v?.managementFeeMode === ManagementFeeType.Percentage || v?.managementFeeMode === ManagementFeeType.Minimum
          ? this.parseAgreementPercentFromForm(v?.revenueSplitOwner)
          : null,
      revenueSplitOffice:
        v?.managementFeeMode === ManagementFeeType.Percentage || v?.managementFeeMode === ManagementFeeType.Minimum
          ? this.parseAgreementPercentFromForm(v?.revenueSplitOffice)
          : null,
      workingCapitalBalance: this.parseAgreementDecimalFromForm(v?.workingCapitalBalance),
      linenAndTowelFee: this.parseAgreementDecimalFromForm(v?.linenAndTowelFee),
      isMonthly: !!v?.isMonthly,
      hourlyLaborCost: this.parseAgreementDecimalFromForm(v?.hourlyLaborCost),
      bankName: (v?.bankName || '').trim() || null,
      routingNumber: (v?.routingNumber || '').trim() || null,
      accountNumber: this.agreementAccountNumberForSave(),
      ownerPaymentTypeId: normalizeOwnerPaymentTypeId(v?.ownerPaymentTypeId),
      agreementLines: this.mapAgreementLinesToRequest(),
      notes: (v?.notes || '').trim() || null,
      managementFeeTypeId: normalizeManagementFeeTypeId(v?.managementFeeMode),
      flatRateAmount:
        v?.managementFeeMode === ManagementFeeType.Percentage
          ? null
          : this.parseAgreementDecimalFromForm(v?.managementFlatRateAmount)
    };
  }
  //#endregion

  //#region Agreement Line Methods
  populateAgreementLines(data: PropertyAgreementResponse): void {
    const sourceLines = data.agreementLines || [];
    this.agreementLines = sourceLines.map(line => ({
      agreementLineId: line.agreementLineId ?? null,
      title: (line.title ?? null)?.trim() || null,
      vendorId: this.normalizeAgreementLineVendorId(line.vendorId),
      vendorName: (line.vendorName || '').trim(),
      bankCardId: Number(line.bankCardId) > 0 ? Number(line.bankCardId) : null,
      terms: (line.terms || '').trim() || 'Due on receipt',
      chartOfAccountId: this.normalizeAgreementLineChartOfAccountId(line.chartOfAccountId),
      startDate: this.utilityService.parseCalendarDateInput(line.startDate ?? null),
      endDate: this.utilityService.parseCalendarDateInput(line.endDate ?? null),
      deposit: this.formatAgreementLineAmount(line.deposit, line.currencyId),
      oneTime: this.formatAgreementLineAmount(line.oneTime, line.currencyId),
      monthly: this.formatAgreementLineAmount(line.monthly, line.currencyId),
      daily: this.formatAgreementLineAmount(line.daily, line.currencyId),
      isRent: !!line.isRent,
      receiptTypeId: line.receiptTypeId ?? ReceiptType.Company,
      currencyId: line.currencyId ?? Currency.Usd,
      notes: (line.notes || '').trim()
    }));
    this.refreshVendorOptions();
  }

  addAgreementLine(): void {
    this.agreementLines.push({
      agreementLineId: null,
      title: null,
      vendorId: null,
      vendorName: '',
      bankCardId: null,
      terms: 'Due on receipt',
      chartOfAccountId: null,
      startDate: null,
      endDate: null,
      deposit: '$0.00',
      oneTime: '$0.00',
      monthly: '$0.00',
      daily: '$0.00',
      isRent: false,
      receiptTypeId: ReceiptType.Company,
      currencyId: Currency.Usd,
      notes: ''
    });
    this.agreementForm?.markAsDirty();
  }

  removeAgreementLine(index: number): void {
    if (index < 0 || index >= this.agreementLines.length) {
      return;
    }
    this.agreementLines.splice(index, 1);
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineChartOfAccount(index: number, value: string | number | null): void {
    if (!this.agreementLines[index]) {
      return;
    }
    this.agreementLines[index].chartOfAccountId = this.normalizeAgreementLineChartOfAccountId(value);
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineVendor(index: number, value: string | number | null): void {
    if (!this.agreementLines[index]) {
      return;
    }

    if (this.newContactDialogService.isNewContactOptionValue(value, EntityType.Vendor)) {
      const line = this.agreementLines[index];
      line.vendorId = null;
      line.vendorName = '';
      line.terms = 'Due on receipt';
      this.agreementForm?.markAsDirty();
      this.openNewVendorDialogForAgreementLine(index);
      return;
    }

    const vendorId = this.normalizeAgreementLineVendorId(value);
    const line = this.agreementLines[index];
    line.vendorId = vendorId;

    if (!vendorId) {
      line.vendorName = '';
      line.terms = 'Due on receipt';
      this.agreementForm?.markAsDirty();
      return;
    }

    this.contactService.getContactByGuid(vendorId).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: contact => {
        if (!this.agreementLines[index] || this.agreementLines[index].vendorId !== vendorId) {
          return;
        }

        this.applyVendorToAgreementLine(this.agreementLines[index], contact);
        this.agreementForm?.markAsDirty();
      },
      error: () => {
        if (!this.agreementLines[index] || this.agreementLines[index].vendorId !== vendorId) {
          return;
        }

        line.vendorName = '';
        line.terms = 'Due on receipt';
        this.agreementForm?.markAsDirty();
      }
    });

    this.agreementForm?.markAsDirty();
  }

  openNewVendorDialogForAgreementLine(index: number): void {
    const officeId = this.resolveAgreementOfficeId();
    this.newContactDialogService.openNewContactDialog({
      entityTypeId: EntityType.Vendor,
      preselectPropertyOfficeId: officeId
    }).pipe(take(1)).subscribe(result => {
      if (!result?.saved || !result.contactId) {
        return;
      }

      this.contactService.refreshContacts().pipe(take(1)).subscribe({
        next: () => {
          this.refreshVendorOptions();
          this.updateAgreementLineVendor(index, result.contactId ?? null);
        },
        error: () => {
          this.refreshVendorOptions();
          this.updateAgreementLineVendor(index, result.contactId ?? null);
        }
      });
    });
  }

  applyVendorToAgreementLine(line: AgreementLineDisplay, contact: ContactResponse | null | undefined): void {
    line.vendorName = this.utilityService.getVendorDropdownLabel(contact);
    line.terms = this.resolveTermsFromContact(contact);
  }

  resolveTermsFromContact(contact: ContactResponse | null | undefined): string {
    const termsId = contact?.paymentTermsId ?? TermType.DueOnReceipt;
    return getTermType(termsId) || 'Due on receipt';
  }

  normalizeAgreementLineVendorId(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized.length > 0 ? normalized : null;
  }

  normalizeAgreementLineChartOfAccountId(value: unknown): number | null {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  updateAgreementLineDate(index: number, field: 'startDate' | 'endDate', value: Date | null): void {
    if (!this.agreementLines[index]) {
      return;
    }
    this.agreementLines[index][field] = value ? new Date(value) : null;
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineIsRent(index: number, value: boolean): void {
    if (!this.agreementLines[index]) {
      return;
    }
    this.agreementLines[index].isRent = !!value;
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineReceiptType(index: number, value: string | number | null): void {
    if (!this.agreementLines[index]) {
      return;
    }
    this.agreementLines[index].receiptTypeId = value == null ? ReceiptType.Company : Number(value);
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineCurrency(index: number, value: string | number | null): void {
    if (!this.agreementLines[index]) {
      return;
    }
    const line = this.agreementLines[index];
    line.currencyId = value == null ? Currency.Usd : Number(value);
    line.deposit = this.formatAgreementLineAmount(line.deposit, line.currencyId);
    line.oneTime = this.formatAgreementLineAmount(line.oneTime, line.currencyId);
    line.monthly = this.formatAgreementLineAmount(line.monthly, line.currencyId);
    line.daily = this.formatAgreementLineAmount(line.daily, line.currencyId);
    this.agreementForm?.markAsDirty();
  }

  updateAgreementLineNotes(index: number, event: Event): void {
    if (!this.agreementLines[index]) {
      return;
    }
    const input = event.target as HTMLTextAreaElement;
    this.agreementLines[index].notes = (input.value || '').trimStart();
    this.agreementForm?.markAsDirty();
  }

  onAgreementLineAmountInput(event: Event, index: number, field: 'deposit' | 'oneTime' | 'monthly' | 'daily'): void {
    if (!this.agreementLines[index]) {
      return;
    }
    const input = event.target as HTMLInputElement;
    const sanitized = (input.value || '').replace(/[^0-9.]/g, '');
    const normalized = sanitized.replace(/(\..*)\./g, '$1');
    input.value = normalized;
    this.agreementLines[index][field] = normalized;
    this.agreementForm?.markAsDirty();
  }

  onAgreementLineAmountFocus(event: Event, index: number, field: 'deposit' | 'oneTime' | 'monthly' | 'daily'): void {
    if (!this.agreementLines[index]) {
      return;
    }
    const input = event.target as HTMLInputElement;
    const parsed = this.parseAgreementDecimalFromForm(this.agreementLines[index][field]);
    const editableValue = parsed == null ? '' : `${parsed}`;
    this.agreementLines[index][field] = editableValue;
    input.value = editableValue;
    input.select();
  }

  onAgreementLineAmountBlur(event: Event, index: number, field: 'deposit' | 'oneTime' | 'monthly' | 'daily'): void {
    if (!this.agreementLines[index]) {
      return;
    }
    const input = event.target as HTMLInputElement;
    const parsed = this.parseAgreementDecimalFromForm(input.value);
    const formatted = this.formatAgreementLineAmount(parsed ?? 0, this.agreementLines[index].currencyId);
    this.agreementLines[index][field] = formatted;
    input.value = formatted;
    this.agreementForm?.markAsDirty();
  }

  mapAgreementLinesToRequest(): PropertyAgreementLineRequest[] {
    const officeId = this.resolveAgreementOfficeId();
    return (this.agreementLines || [])
      .filter(line => !this.isAgreementLineBlank(line))
      .map(line => ({
        agreementLineId: line.agreementLineId || null,
        officeId: officeId ?? null,
        title: line.title ?? null,
        vendorId: Number(line.bankCardId) > 0 ? null : (line.vendorId ?? null),
        vendorName: Number(line.bankCardId) > 0 ? ((line.vendorName || '').trim() || null) : null,
        bankCardId: Number(line.bankCardId) > 0 ? Number(line.bankCardId) : null,
        chartOfAccountId: line.chartOfAccountId ?? null,
        startDate: this.utilityService.toDateOnlyJsonString(line.startDate) ?? null,
        endDate: this.utilityService.toDateOnlyJsonString(line.endDate) ?? null,
        deposit: this.parseAgreementDecimalFromForm(line.deposit),
        oneTime: this.parseAgreementDecimalFromForm(line.oneTime),
        monthly: this.parseAgreementDecimalFromForm(line.monthly),
        daily: this.parseAgreementDecimalFromForm(line.daily),
        isRent: !!line.isRent,
        receiptTypeId: line.receiptTypeId,
        currencyId: line.currencyId,
        notes: (line.notes || '').trim() || null
      }));
  }

  validateAgreementLinesForSave(): { isValid: boolean; errorMessage?: string } {
    const lines = this.agreementLines || [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (this.isAgreementLineBlank(line)) {
        continue;
      }
      const lineNumber = i + 1;
      if (!line.startDate) {
        return { isValid: false, errorMessage: `Agreement Line ${lineNumber}: Start Date is required.` };
      }
      if (line.endDate && line.endDate < line.startDate) {
        return { isValid: false, errorMessage: `Agreement Line ${lineNumber}: End Date must be on or after the Start Date.` };
      }
    }
    return { isValid: true };
  }

  isAgreementLineBlank(line: AgreementLineDisplay): boolean {
    const hasDates = !!line.startDate || !!line.endDate;
    const deposit = this.parseAgreementDecimalFromForm(line.deposit) ?? 0;
    const oneTime = this.parseAgreementDecimalFromForm(line.oneTime) ?? 0;
    const monthly = this.parseAgreementDecimalFromForm(line.monthly) ?? 0;
    const daily = this.parseAgreementDecimalFromForm(line.daily) ?? 0;
    const hasAmounts = deposit !== 0 || oneTime !== 0 || monthly !== 0 || daily !== 0;
    const hasChartOfAccount = this.normalizeAgreementLineChartOfAccountId(line.chartOfAccountId) != null;
    const hasVendor = this.normalizeAgreementLineVendorId(line.vendorId) != null;
    const hasRentToggle = !!line.isRent;
    const hasNotes = (line.notes || '').trim().length > 0;
    return !hasDates && !hasAmounts && !hasChartOfAccount && !hasVendor && !hasRentToggle && !hasNotes;
  }
  //#endregion

  //#region W9 Methods
  populateAgreementW9(data: PropertyAgreementResponse): void {
    const fd = data.w9FileDetails;
    const path = data.w9Path;
    this.agreementHasNewW9Upload = false;
    const hasW9Details = !!(fd?.dataUrl || fd?.file);
    if (hasW9Details) {
      const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
      const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
      this.agreementW9FileDetails = fd;
      this.agreementW9Path = path ?? null;
      this.agreementW9FileDataUrl = resolvedDataUrl;
      this.agreementW9FileContentType = resolvedContentType;
      this.agreementW9FileName = fd.fileName ?? path?.replace(/^.*[/\\]/, '') ?? 'W9';
      this.setAgreementPdfThumbnail(this.agreementW9FileDataUrl, this.agreementW9FileContentType, u => { this.agreementW9PdfThumbnailUrl = u; });
    } else if (path) {
      this.agreementW9Path = path;
      this.agreementW9FileDetails = null;
      this.agreementW9FileName = path.replace(/^.*[/\\]/, '') || 'W9';
      this.agreementW9FileDataUrl = null;
      this.agreementW9FileContentType = this.utilityService.getContentTypeFromPath(path);
      this.agreementW9PdfThumbnailUrl = null;
    } else {
      this.clearAgreementW9Ui();
    }
  }

  clearAgreementW9Ui(): void {
    this.agreementW9Path = null;
    this.agreementW9FileDetails = null;
    this.agreementW9FileName = null;
    this.agreementW9FileDataUrl = null;
    this.agreementW9FileContentType = null;
    this.agreementW9PdfThumbnailUrl = null;
    this.agreementHasNewW9Upload = false;
    if (this.agreementW9FileInputRef?.nativeElement) {
      this.agreementW9FileInputRef.nativeElement.value = '';
    }
  }

  getAgreementW9PreviewSource(): string | null {
    if (this.agreementW9FileDataUrl?.startsWith('data:')) return this.agreementW9FileDataUrl;
    const detailsDataUrl = this.utilityService.resolveFileDetailsDataUrl(this.agreementW9FileDetails, this.agreementW9Path);
    return detailsDataUrl?.startsWith('data:') ? detailsDataUrl : null;
  }

  onAgreementW9FileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      this.agreementW9FileName = null;
      this.agreementW9FileDataUrl = null;
      this.agreementW9FileContentType = null;
      this.agreementW9FileDetails = null;
      this.agreementW9PdfThumbnailUrl = null;
      return;
    }
    const file = input.files[0];
    this.agreementW9FileName = file.name;
    this.agreementW9FileContentType = file.type;
    this.agreementW9Path = null;
    this.agreementHasNewW9Upload = true;
    this.agreementW9FileDetails = { contentType: file.type, fileName: file.name, file: '', dataUrl: '' };
    const reader = new FileReader();
    reader.onload = (): void => {
      const dataUrl = reader.result as string;
      this.agreementW9FileDataUrl = dataUrl;
      if (this.agreementW9FileDetails) {
        this.agreementW9FileDetails.dataUrl = dataUrl;
        const base64String = dataUrl.split(',')[1];
        this.agreementW9FileDetails.file = base64String ?? '';
      }
      this.setAgreementPdfThumbnail(dataUrl, file.type, u => { this.agreementW9PdfThumbnailUrl = u; });
    };
    reader.readAsDataURL(file);
    this.agreementForm?.markAsDirty();
  }

  openAgreementW9FilePicker(): void {
    this.agreementW9FileInputRef?.nativeElement?.click();
  }

  removeAgreementW9(): void {
    this.clearAgreementW9Ui();
    this.agreementForm?.markAsDirty();
  }

  openAgreementW9Preview(event?: Event): void {
    const imageSrc = this.getAgreementW9PreviewSource();
    this.openAgreementPreview(imageSrc, 'W9', event);
  }
  //#endregion

  //#region Agreement Insurance Methods
  populateAgreementInsurance(data: PropertyAgreementResponse): void {
    const fd = data.insuranceFileDetails;
    const path = data.insurancePath;
    this.agreementHasNewInsuranceUpload = false;
    const hasInsuranceDetails = !!(fd?.dataUrl || fd?.file);
    if (hasInsuranceDetails) {
      const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
      const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
      this.agreementInsuranceFileDetails = fd;
      this.agreementInsurancePath = path ?? null;
      this.agreementInsuranceFileDataUrl = resolvedDataUrl;
      this.agreementInsuranceFileContentType = resolvedContentType;
      this.agreementInsuranceFileName = fd.fileName ?? path?.replace(/^.*[/\\]/, '') ?? 'Insurance';
      this.setAgreementPdfThumbnail(this.agreementInsuranceFileDataUrl, this.agreementInsuranceFileContentType, u => { this.agreementInsurancePdfThumbnailUrl = u; });
    } else if (path) {
      this.agreementInsurancePath = path;
      this.agreementInsuranceFileDetails = null;
      this.agreementInsuranceFileName = path.replace(/^.*[/\\]/, '') || 'Insurance';
      this.agreementInsuranceFileDataUrl = null;
      this.agreementInsuranceFileContentType = this.utilityService.getContentTypeFromPath(path);
      this.agreementInsurancePdfThumbnailUrl = null;
    } else {
      this.clearAgreementInsuranceUi();
    }
  }

  clearAgreementInsuranceUi(): void {
    this.agreementInsurancePath = null;
    this.agreementInsuranceFileDetails = null;
    this.agreementInsuranceFileName = null;
    this.agreementInsuranceFileDataUrl = null;
    this.agreementInsuranceFileContentType = null;
    this.agreementInsurancePdfThumbnailUrl = null;
    this.agreementHasNewInsuranceUpload = false;
    if (this.agreementInsuranceFileInputRef?.nativeElement) {
      this.agreementInsuranceFileInputRef.nativeElement.value = '';
    }
  }

  getAgreementInsurancePreviewSource(): string | null {
    if (this.agreementInsuranceFileDataUrl?.startsWith('data:')) return this.agreementInsuranceFileDataUrl;
    const detailsDataUrl = this.utilityService.resolveFileDetailsDataUrl(this.agreementInsuranceFileDetails, this.agreementInsurancePath);
    return detailsDataUrl?.startsWith('data:') ? detailsDataUrl : null;
  }

  onAgreementInsuranceFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      this.agreementInsuranceFileName = null;
      this.agreementInsuranceFileDataUrl = null;
      this.agreementInsuranceFileContentType = null;
      this.agreementInsuranceFileDetails = null;
      this.agreementInsurancePdfThumbnailUrl = null;
      return;
    }
    const file = input.files[0];
    this.agreementInsuranceFileName = file.name;
    this.agreementInsuranceFileContentType = file.type;
    this.agreementInsurancePath = null;
    this.agreementHasNewInsuranceUpload = true;
    this.agreementInsuranceFileDetails = { contentType: file.type, fileName: file.name, file: '', dataUrl: '' };
    const reader = new FileReader();
    reader.onload = (): void => {
      const dataUrl = reader.result as string;
      this.agreementInsuranceFileDataUrl = dataUrl;
      if (this.agreementInsuranceFileDetails) {
        this.agreementInsuranceFileDetails.dataUrl = dataUrl;
        const base64String = dataUrl.split(',')[1];
        this.agreementInsuranceFileDetails.file = base64String ?? '';
      }
      this.setAgreementPdfThumbnail(dataUrl, file.type, u => { this.agreementInsurancePdfThumbnailUrl = u; });
    };
    reader.readAsDataURL(file);
    this.agreementForm?.markAsDirty();
  }

  openAgreementInsuranceFilePicker(): void {
    this.agreementInsuranceFileInputRef?.nativeElement?.click();
  }

  removeAgreementInsurance(): void {
    this.clearAgreementInsuranceUi();
    this.agreementForm?.markAsDirty();
  }

  openAgreementInsurancePreview(event?: Event): void {
    const imageSrc = this.getAgreementInsurancePreviewSource();
    this.openAgreementPreview(imageSrc, 'Insurance', event);
  }
  //#endregion

  //#region Agreement Doc Methods
  populateAgreementDoc(data: PropertyAgreementResponse): void {
    const fd = data.agreementFileDetails;
    const path = data.agreementPath;
    this.agreementHasNewDocUpload = false;
    const hasDocDetails = !!(fd?.dataUrl || fd?.file);
    if (hasDocDetails) {
      const resolvedDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
      const resolvedContentType = (this.utilityService.getContentTypeFromDataUrl(resolvedDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
      this.agreementDocFileDetails = fd;
      this.agreementDocPath = path ?? null;
      this.agreementDocFileDataUrl = resolvedDataUrl;
      this.agreementDocFileContentType = resolvedContentType;
      this.agreementDocFileName = fd.fileName ?? path?.replace(/^.*[/\\]/, '') ?? 'Agreement';
      this.setAgreementPdfThumbnail(this.agreementDocFileDataUrl, this.agreementDocFileContentType, u => { this.agreementDocPdfThumbnailUrl = u; });
    } else if (path) {
      this.agreementDocPath = path;
      this.agreementDocFileDetails = null;
      this.agreementDocFileName = path.replace(/^.*[/\\]/, '') || 'Agreement';
      this.agreementDocFileDataUrl = null;
      this.agreementDocFileContentType = this.utilityService.getContentTypeFromPath(path);
      this.agreementDocPdfThumbnailUrl = null;
    } else {
      this.clearAgreementDocUi();
    }
  }

  clearAgreementDocUi(): void {
    this.agreementDocPath = null;
    this.agreementDocFileDetails = null;
    this.agreementDocFileName = null;
    this.agreementDocFileDataUrl = null;
    this.agreementDocFileContentType = null;
    this.agreementDocPdfThumbnailUrl = null;
    this.agreementHasNewDocUpload = false;
    if (this.agreementDocFileInputRef?.nativeElement) {
      this.agreementDocFileInputRef.nativeElement.value = '';
    }
  }

  getAgreementDocPreviewSource(): string | null {
    if (this.agreementDocFileDataUrl?.startsWith('data:')) return this.agreementDocFileDataUrl;
    const detailsDataUrl = this.utilityService.resolveFileDetailsDataUrl(this.agreementDocFileDetails, this.agreementDocPath);
    return detailsDataUrl?.startsWith('data:') ? detailsDataUrl : null;
  }
  onAgreementDocFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      this.agreementDocFileName = null;
      this.agreementDocFileDataUrl = null;
      this.agreementDocFileContentType = null;
      this.agreementDocFileDetails = null;
      this.agreementDocPdfThumbnailUrl = null;
      return;
    }
    const file = input.files[0];
    this.agreementDocFileName = file.name;
    this.agreementDocFileContentType = file.type;
    this.agreementDocPath = null;
    this.agreementHasNewDocUpload = true;
    this.agreementDocFileDetails = { contentType: file.type, fileName: file.name, file: '', dataUrl: '' };
    const reader = new FileReader();
    reader.onload = (): void => {
      const dataUrl = reader.result as string;
      this.agreementDocFileDataUrl = dataUrl;
      if (this.agreementDocFileDetails) {
        this.agreementDocFileDetails.dataUrl = dataUrl;
        const base64String = dataUrl.split(',')[1];
        this.agreementDocFileDetails.file = base64String ?? '';
      }
      this.setAgreementPdfThumbnail(dataUrl, file.type, u => { this.agreementDocPdfThumbnailUrl = u; });
    };
    reader.readAsDataURL(file);
    this.agreementForm?.markAsDirty();
  }

  removeAgreementDoc(): void {
    this.clearAgreementDocUi();
    this.agreementForm?.markAsDirty();
  }

  openAgreementDocPreview(event?: Event): void {
    const imageSrc = this.getAgreementDocPreviewSource();
    this.openAgreementPreview(imageSrc, 'Agreement', event);
  }
  //#endregion

  //#region Formatting Methods
  onAgreementMarkupInput(event: Event): void {
    this.formatterService.formatPercentageInput(event, this.agreementForm?.get('markup') ?? null);
    this.agreementForm?.markAsDirty();
  }

  clearAgreementMarkupOnFocus(event: FocusEvent): void {
    this.formatterService.clearPercentageOnFocus(event, this.agreementForm?.get('markup') ?? null);
  }

  formatAgreementMarkupOnBlur(): void {
    this.formatterService.formatPercentageOnBlur(this.agreementForm?.get('markup') ?? null, 0);
  }

  formatAgreementMarkupOnEnter(event: KeyboardEvent): void {
    this.formatterService.formatPercentageOnEnter(event, this.agreementForm?.get('markup') ?? null, 0);
  }

  formatAgreementPercentForDisplay(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '0%';
    }
    const n = Number(String(value).replace(/%\s*$/, ''));
    if (isNaN(n)) {
      return '0%';
    }
    return `${this.formatAgreementPercentPlain(n)}%`;
  }

  formatAgreementPercentPlain(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '0';
    }
    const n = Number(String(value).replace(/%\s*$/, '').trim());
    if (!Number.isFinite(n)) {
      return '0';
    }
    const rounded = Math.round(n * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }

  formatAgreementDecimalForDisplay(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '$0.00';
    }
    const n = Number(String(value).replace(/[$,]/g, ''));
    return isNaN(n) ? '$0.00' : this.formatAgreementCurrency(n);
  }

  /** Agreement line amounts show the line's currency symbol (CA$2,500.00, €214.00). */
  formatAgreementLineAmount(value: number | string | null | undefined, currencyId: number | null | undefined): string {
    return this.formatterService.currencyWithSymbol(this.parseAgreementDecimalFromForm(value) ?? 0, currencyId ?? Currency.Usd);
  }

  formatAgreementCurrency(n: number): string {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  parseAgreementPercentFromForm(value: string | number | null | undefined): number | null {
    if (value == null || value === '') {
      return 0;
    }
    const s = String(value).replace(/%\s*$/, '').trim();
    const n = Number(s);
    if (isNaN(n)) {
      return 0;
    }
    return Math.round(n * 100) / 100;
  }

  parseAgreementDecimalFromForm(value: string | number | null | undefined): number | null {
    if (value == null || value === '') {
      return 0;
    }
    const s = String(value).replace(/[^0-9.\-]/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  syncManagementAgreementFieldState(): void {
    if (!this.agreementForm) {
      return;
    }
    const mode = this.agreementForm.get('managementFeeMode')?.value;
    const flat = this.agreementForm.get('managementFlatRateAmount');
    const owner = this.agreementForm.get('revenueSplitOwner');
    const office = this.agreementForm.get('revenueSplitOffice');
    if (mode === ManagementFeeType.Percentage) {
      flat?.disable({ emitEvent: false });
      owner?.enable({ emitEvent: false });
      office?.enable({ emitEvent: false });
    } else if (mode === ManagementFeeType.Minimum) {
      flat?.enable({ emitEvent: false });
      owner?.enable({ emitEvent: false });
      office?.enable({ emitEvent: false });
    } else {
      flat?.enable({ emitEvent: false });
      owner?.disable({ emitEvent: false });
      office?.disable({ emitEvent: false });
    }
  }

  formatAgreementPercentBlur(controlName: 'revenueSplitOwner' | 'revenueSplitOffice'): void {
    const c = this.agreementForm?.get(controlName);
    const v = c?.value;
    if (v == null || v === '') {
      c?.setValue('0%', { emitEvent: false });
      return;
    }
    const plain = this.formatAgreementPercentPlain(v);
    c?.setValue(`${plain}%`, { emitEvent: false });
    this.agreementForm?.markAsDirty();
  }

  formatAgreementDecimalBlur(controlName: 'workingCapitalBalance' | 'linenAndTowelFee' | 'managementFlatRateAmount' | 'hourlyLaborCost'): void {
    const c = this.agreementForm?.get(controlName);
    const v = c?.value;
    if (v == null || v === '') {
      c?.setValue('$0.00', { emitEvent: false });
      return;
    }
    const n = this.parseAgreementDecimalFromForm(v);
    c?.setValue(n == null ? '$0.00' : this.formatAgreementCurrency(n), { emitEvent: false });
    this.agreementForm?.markAsDirty();
  }

  allowAgreementNumericOnly(event: KeyboardEvent, allowDecimal: boolean): void {
    const key = event.key;
    if (['Backspace', 'Tab', 'End', 'Home', 'ArrowLeft', 'ArrowRight', 'Delete'].includes(key)) {
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      if (['a', 'c', 'v', 'x'].includes(key.toLowerCase())) {
        return;
      }
    }
    const pattern = allowDecimal ? /[0-9.]/ : /[0-9]/;
    if (!pattern.test(key)) {
      event.preventDefault();
    }
  }

  get maskedAgreementAccountNumber(): string {
    const value = String(this.agreementForm?.get('accountNumber')?.value || '');
    if (value.length > 4) {
      return `${'*'.repeat(value.length - 4)}${value.slice(-4)}`;
    }
    if (value.length > 0) {
      return value;
    }
    return this.agreementAccountNumberLastFour ? `${'*'.repeat(8)}${this.agreementAccountNumberLastFour}` : '';
  }

  agreementAccountNumberForSave(): string | null {
    const value = String(this.agreementForm?.get('accountNumber')?.value || '').trim();
    if (!value || value.includes('*')) {
      return null;
    }
    return value;
  }

  onAgreementAccountNumberFocus(event: FocusEvent): void {
    this.agreementAccountNumberFocused = true;
    this.agreementAccountNumberTyped = false;
    const input = event.target as HTMLInputElement;
    const current = String(this.agreementForm?.get('accountNumber')?.value || '');
    if (current || !this.agreementAccountNumberLastFour || !this.propertyId || this.propertyId === 'new') {
      this.revealedAgreementAccountNumber = current;
      input.value = current;
      return;
    }

    const token = ++this.agreementAccountNumberDecryptToken;
    input.value = '';
    this.propertyAgreementService.getAgreementAccountNumber(this.propertyId).pipe(take(1)).subscribe({
      next: (result) => {
        if (token !== this.agreementAccountNumberDecryptToken || this.agreementAccountNumberTyped) {
          return;
        }
        this.revealedAgreementAccountNumber = result.accountNumber || '';
        this.agreementForm?.get('accountNumber')?.setValue(this.revealedAgreementAccountNumber, { emitEvent: false });
        if (this.agreementAccountNumberFocused) {
          input.value = this.revealedAgreementAccountNumber;
        }
      },
      error: () => {
        this.toastr.error('The account number could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  onAgreementAccountNumberInput(event: Event): void {
    this.agreementAccountNumberTyped = true;
    this.agreementAccountNumberDecryptToken++;
    const value = (event.target as HTMLInputElement).value;
    this.agreementForm?.get('accountNumber')?.setValue(value, { emitEvent: false });
    this.agreementForm?.get('accountNumber')?.markAsDirty();
  }

  onAgreementAccountNumberBlur(event: FocusEvent): void {
    const accountWasTyped = this.agreementAccountNumberTyped;
    this.agreementAccountNumberFocused = false;
    this.agreementAccountNumberTyped = false;
    if (!accountWasTyped && this.agreementAccountNumberLastFour) {
      this.agreementForm?.get('accountNumber')?.setValue('', { emitEvent: false });
    }
    if (!this.agreementAccountNumberVisible) {
      (event.target as HTMLInputElement).value = this.maskedAgreementAccountNumber;
    }
  }

  toggleAgreementAccountNumberVisibility(): void {
    if (this.agreementAccountNumberVisible) {
      const current = String(this.agreementForm?.get('accountNumber')?.value || '');
      if (this.agreementAccountNumberLastFour && current === this.revealedAgreementAccountNumber) {
        this.agreementForm?.get('accountNumber')?.setValue('', { emitEvent: false });
      }
      this.agreementAccountNumberVisible = false;
      this.agreementAccountNumberFocused = false;
      this.revealedAgreementAccountNumber = '';
      this.syncAgreementAccountNumberInput();
      this.markViewForCheck();
      return;
    }

    const current = String(this.agreementForm?.get('accountNumber')?.value || '').trim();
    if (current || !this.agreementAccountNumberLastFour || !this.propertyId || this.propertyId === 'new') {
      this.revealedAgreementAccountNumber = current;
      this.agreementAccountNumberVisible = true;
      this.syncAgreementAccountNumberInput();
      this.markViewForCheck();
      return;
    }

    this.propertyAgreementService.getAgreementAccountNumber(this.propertyId).pipe(take(1)).subscribe({
      next: (result) => {
        this.revealedAgreementAccountNumber = result.accountNumber || '';
        this.agreementForm?.get('accountNumber')?.setValue(this.revealedAgreementAccountNumber, { emitEvent: false });
        this.agreementAccountNumberVisible = true;
        this.syncAgreementAccountNumberInput();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The account number could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  syncAgreementAccountNumberInput(): void {
    const real = String(this.agreementForm?.get('accountNumber')?.value || '');
    const input = this.agreementAccountNumberInputRef?.nativeElement;
    if (!input) {
      return;
    }
    const next = this.agreementAccountNumberVisible || this.agreementAccountNumberFocused ? real : this.maskedAgreementAccountNumber;
    if (input.value !== next) {
      input.value = next;
    }
  }

  selectAllOnFocus(event: Event): void {
    const input = event.target as HTMLInputElement;
    input.select();
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  setAgreementPdfThumbnail(dataUrl: string | null, contentType: string | null, setter: (url: string | null) => void): void {
    if (!dataUrl || !contentType?.toLowerCase().includes('pdf')) {
      setter(null);
      return;
    }
    setter(null);
    this.pdfThumbnailService.getFirstPageDataUrl(dataUrl).then(url => setter(url));
  }

  openAgreementPreview(imageSrc: string | null, title: string, event?: Event): void {
    event?.stopPropagation();
    if (!imageSrc || !String(imageSrc).startsWith('data:')) {
      this.toastr.warning('This file could not be opened. Please upload it again.', 'Agreement');
      return;
    }
    const queryParams: Record<string, string> = {
      returnTo: 'propertyAgreement',
      propertyId: this.propertyId
    };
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
            contentType: this.getAgreementAttachmentContentType(title),
            fileName: title
          }
        }
      }
    );
  }

  getAgreementAttachmentContentType(title: string): string | null {
    const normalized = title.toLowerCase();
    if (normalized.includes('insurance')) {
      return this.agreementInsuranceFileContentType
        || this.agreementInsuranceFileDetails?.contentType
        || this.utilityService.getContentTypeFromPath(this.agreementInsurancePath)
        || this.utilityService.getContentTypeFromDataUrl(this.getAgreementInsurancePreviewSource())
        || null;
    }
    if (normalized.includes('agreement')) {
      return this.agreementDocFileContentType
        || this.agreementDocFileDetails?.contentType
        || this.utilityService.getContentTypeFromPath(this.agreementDocPath)
        || this.utilityService.getContentTypeFromDataUrl(this.getAgreementDocPreviewSource())
        || null;
    }
    return this.agreementW9FileContentType
      || this.agreementW9FileDetails?.contentType
      || this.utilityService.getContentTypeFromPath(this.agreementW9Path)
      || this.utilityService.getContentTypeFromDataUrl(this.getAgreementW9PreviewSource())
      || null;
  }

  hasPersistedAgreement(data: PropertyAgreementResponse | null | undefined): data is PropertyAgreementResponse {
    return !!data && typeof data.propertyId === 'string' && data.propertyId.trim().length > 0;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
