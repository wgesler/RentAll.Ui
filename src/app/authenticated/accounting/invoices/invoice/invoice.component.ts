import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { MatDialog } from '@angular/material/dialog';
import { GenericModalComponent } from '../../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../../shared/modals/generic/models/generic-modal-data';
import { BehaviorSubject, Subject, finalize, map, of, skip, switchMap, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../../enums/common-message-enum';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { OfficeResponse } from '../../../organizations/models/office.model';
import { GlobalSelectionService } from '../../../organizations/services/global-selection.service';
import { OfficeService } from '../../../organizations/services/office.service';
import { TerminologyService } from '../../../organizations/services/terminology.service';
import { ReservationCodeResponse, ReservationResponse } from '../../../reservations/models/reservation-model';
import { ReservationType } from '../../../reservations/models/reservation-enum';
import { ReservationService } from '../../../reservations/services/reservation.service';
import { ContactResponse } from '../../../contacts/models/contact.model';
import { ContactService } from '../../../contacts/services/contact.service';
import { PropertyCodeResponse } from '../../../properties/models/property.model';
import { SearchableSelectComponent } from '../../../shared/searchable-select/searchable-select.component';
import { TitleBarSelectComponent } from '../../../shared/titlebar-select/titlebar-select.component';
import { Currency, LedgerLineUnit, TransactionType, TransactionTypeLabels, getCurrency, getCurrencySymbol, getLedgerLineUnits } from '../../models/accounting-enum';
import { CostCodesResponse } from '../../models/cost-codes.model';
import { InvoiceMonthlyDataRequest, InvoiceMonthlyDataResponse, InvoicePreviewSelection, InvoiceRequest, InvoiceResponse, LedgerLineListDisplay, LedgerLineRequest, TenantInvoiceDraft } from '../../models/invoice.model';
import { InvoiceService } from '../../services/invoice.service';
import { CurrencyDisplayService } from '../../services/currency-display.service';
import { JournalEntryService } from '../../services/journal-entry.service';
import { CostCodesService } from '../../services/cost-codes.service';

@Component({
    standalone: true,
    selector: 'app-invoice',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule, SearchableSelectComponent, TitleBarSelectComponent],
    templateUrl: './invoice.component.html',
    styleUrl: './invoice.component.scss'
})

export class InvoiceComponent implements OnInit, OnDestroy, OnChanges {

  @Input() shellMode: boolean = false;
  @Input() embedDocumentPreviewInShell = false;
  @Input() invoiceIdInput: string | null = null;
  @Input() officeIdInput: number | null = null;
  @Input() reservationIdInput: string | null = null;
  @Input() companyIdInput: string | null = null;
  @Input() propertyIdInput: string | null = null;
  @Input() shellPropertyCodes: PropertyCodeResponse[] = [];
  @Input() prefetchedInvoice: InvoiceResponse | null = null;
  @Input() shellCreateInPlace = false;
  @Output() previewEvent = new EventEmitter<InvoicePreviewSelection>();
  @Output() invoiceCreated = new EventEmitter<InvoiceResponse>();

  private invoiceService = inject(InvoiceService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private officeService = inject(OfficeService);
  private reservationService = inject(ReservationService);
  private contactService = inject(ContactService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private costCodesService = inject(CostCodesService);
  private formatter = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private globalSelectionService = inject(GlobalSelectionService);
  private terminologyService = inject(TerminologyService);
  private journalEntryService = inject(JournalEntryService);
  private cdr = inject(ChangeDetectorRef);
  private currencyDisplayService = inject(CurrencyDisplayService);
  private dialog = inject(MatDialog);

  globalOfficeId: number | null = null;
  invoiceId: string;
  invoice: InvoiceResponse;
  form: FormGroup;
  isSubmitting: boolean = false;
  isAddMode: boolean = false;
  saveAttempted: boolean = false;
  
  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  selectedOffice: OfficeResponse | null = null;

  reservations: ReservationCodeResponse[] = [];
  availableReservations: { value: string, label: string }[] = [];
  selectedReservation: ReservationCodeResponse | null = null;
  selectedReservationDetail: ReservationResponse | null = null;
  selectedReservationDetailRequestId: string | null = null;
  
  companyId: string | null = null;
  selectedPropertyId: string | null = null;
  companyContacts: ContactResponse[] = [];
  
  allCostCodes: CostCodesResponse[] = [];
  officeCostCodes:CostCodesResponse[] = [];
  availableCostCodes: { value: number, label: string }[] = [];
  isPaymentMode: boolean = false;
  showInUsd = false;
  ledgerLinesChanged = false;
  refreshExchangeRate = false;
  
  transactionTypes: { value: number, label: string }[] = TransactionTypeLabels;
  ledgerLines: LedgerLineListDisplay[] = [];
  ledgerLineDatesFormArray!: FormArray<FormControl<Date | null>>;
  originalLedgerLines: LedgerLineListDisplay[] = [];
  originalFormSnapshot: {
    officeId: number | null;
    reservationId: string | null;
    startDate: string | null;
    endDate: string | null;
    invoiceDate: string | null;
    dueDate: string | null;
    accountingPeriod: string | null;
    notes: string | null;
    isActive: boolean;
  } | null = null;

  routeInvoiceId: string | null = null;
  contextReady: boolean = false;
  lastContextKey: string | null = null;
  activeInvoiceLoadId = 0;
  organizationId = '';
  addModeQueryParamsBound = false;
  lastPrefetchedInvoiceKey: string | null = null;
  isInvoiceContentReady = false;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['invoice']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Invoice
  ngOnInit(): void {
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyDepositTermLabels());
    this.currencyDisplayService.getShowInUsd$().pipe(takeUntil(this.destroy$)).subscribe(showInUsd => {
      this.showInUsd = showInUsd;
      if (this.form) {
        this.updateTotalAmount();
      }
      this.cdr.markForCheck();
    });
    this.applyDepositTermLabels();
    this.isPaymentMode = false;
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.routeInvoiceId = this.route.snapshot.paramMap.get('id');
    const initialInvoiceId = this.resolveInvoiceContextId();
    this.isAddMode = initialInvoiceId === 'new';
    if (initialInvoiceId) {
      this.invoiceId = initialInvoiceId;
    }

    if (this.isAddMode) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice');
    }

    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.loadOffices();
    this.loadReservationCodes();
    this.loadCostCodes();
    if (this.isAddMode) {
      this.loadCompanyContacts();
    }

    this.buildForm();
    this.setupFormHandlers();
    this.contextReady = true;
    this.initializeInvoiceContext(false);

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      if (this.offices.length > 0 && this.isAddMode && this.form) {
        this.resolveOfficeScope(officeId);
        this.form.get('officeId')?.setValue(this.selectedOffice?.officeId ?? null, { emitEvent: false });
        this.updateAvailableReservations();
        this.filterCostCodes();
      }
    });

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((paramMap: ParamMap) => {
      this.routeInvoiceId = paramMap.get('id');
      if (this.contextReady && !this.shellMode) {
        this.initializeInvoiceContext(false);
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.contextReady) {
      return;
    }

    if (changes['shellMode'] || changes['invoiceIdInput']) {
      this.initializeInvoiceContext(false);
    }

    if (this.isAddMode && (
      changes['shellMode'] ||
      changes['invoiceIdInput'] ||
      changes['officeIdInput'] ||
      changes['reservationIdInput'] ||
      changes['companyIdInput'] ||
      changes['propertyIdInput'] ||
      changes['prefetchedInvoice']
    )) {
      if (changes['prefetchedInvoice']?.currentValue) {
        this.applyPrefetchedInvoiceDraft(true);
      } else {
        this.applyPrefilledInvoiceContext();
      }
    }
  }

  resolveInvoiceContextId(): string | null {
    if (this.invoiceIdInput !== null && this.invoiceIdInput !== undefined && this.invoiceIdInput !== '') {
      return this.invoiceIdInput;
    }

    if (this.shellMode) {
      return null;
    }

    return this.routeInvoiceId;
  }

  initializeInvoiceContext(force: boolean = false): void {
    const contextInvoiceId = this.resolveInvoiceContextId();
    if (!contextInvoiceId) {
      return;
    }

    const contextKey = [
      contextInvoiceId,
      this.officeIdInput ?? '',
      this.reservationIdInput ?? '',
      this.companyIdInput ?? '',
      this.shellMode ? 'shell' : 'route'
    ].join('|');

    if (!force && this.lastContextKey === contextKey) {
      return;
    }

    this.lastContextKey = contextKey;
    this.invoiceId = contextInvoiceId;
    this.isAddMode = this.invoiceId === 'new';

    if (!this.isAddMode) {
      // Always GET by id for the editor. List rows / prefetch are summary-shaped and
      // frequently omit (or already remapped) ledger lines.
      this.isInvoiceContentReady = false;
      this.getInvoice();
    } else {
      this.invoice = null as any;
      this.ledgerLines = [];
      this.originalLedgerLines = [];
      this.syncLedgerLineDatesFormArray();
      this.originalFormSnapshot = null;
      this.isInvoiceContentReady = true;
      this.handleAddModeQueryParams();
      if (this.prefetchedInvoice) {
        this.applyPrefetchedInvoiceDraft(true);
      }
    }
  }

  handleAddModeQueryParams(): void {
    this.processQueryParams(this.route.snapshot.queryParams);

    if (this.addModeQueryParamsBound) {
      return;
    }
    this.addModeQueryParamsBound = true;

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(queryParams => {
      this.processQueryParams(queryParams);
    });
  }

  processQueryParams(queryParams: Record<string, unknown> = this.route.snapshot.queryParams): void {
    this.applyPrefilledInvoiceContext(queryParams);

    if (this.isAddMode && this.offices.length > 0 && this.form && !this.form.get('officeId')?.value && !this.shellMode) {
      const globalOfficeId = this.globalOfficeId;
      if (globalOfficeId != null) {
        this.resolveOfficeScope(globalOfficeId);
        if (this.selectedOffice) {
          this.form.get('officeId')?.setValue(this.selectedOffice.officeId, { emitEvent: false });
          this.updateAvailableReservations();
          this.filterCostCodes();
        }
      }
    }
  }

  applyPrefilledInvoiceContext(queryParams: Record<string, unknown> = this.route.snapshot.queryParams): void {
    if (!this.isAddMode || !this.form) {
      return;
    }

    const reservationIdParam = this.getContextReservationId(queryParams);
    const companyIdParam = this.companyIdInput ?? queryParams['companyId'];
    const propertyIdParam = this.propertyIdInput ?? queryParams['propertyId'];
    const reservationFromContext = reservationIdParam
      ? this.reservations.find(r => r.reservationId === reservationIdParam) || null
      : null;
    const officeIdToApply = reservationFromContext?.officeId ?? this.parseContextOfficeId(queryParams);

    if (companyIdParam) {
      this.companyId = String(companyIdParam);
    }

    if (propertyIdParam) {
      this.selectedPropertyId = String(propertyIdParam);
    } else if (reservationFromContext?.propertyId) {
      this.selectedPropertyId = reservationFromContext.propertyId;
    }

    if (this.offices.length === 0 || officeIdToApply == null) {
      return;
    }

    this.resolveOfficeScope(officeIdToApply);
    if (!this.selectedOffice) {
      return;
    }

    this.form.get('officeId')?.setValue(this.selectedOffice.officeId, { emitEvent: false });
    if (this.reservations.length > 0) {
      this.updateAvailableReservations();
    }
    this.filterCostCodes();

    if (!reservationFromContext) {
      return;
    }

    this.form.get('reservationId')?.setValue(reservationFromContext.reservationId, { emitEvent: false });
    this.selectedReservation = reservationFromContext;
    this.applyReservationCompanyAndPropertyContext();
    this.setInvoiceCode(this.selectedReservation);
  }

  applyPrefetchedInvoiceDraft(force = false): void {
    if (!this.isAddMode || !this.prefetchedInvoice || !this.form) {
      return;
    }

    const draftKey = [
      this.prefetchedInvoice.reservationId ?? '',
      this.prefetchedInvoice.invoiceCode ?? '',
      this.prefetchedInvoice.accountingPeriod ?? ''
    ].join('|');

    if (!force && this.lastPrefetchedInvoiceKey === draftKey && this.invoice) {
      return;
    }

    this.lastPrefetchedInvoiceKey = draftKey;
    this.invoice = {
      ...this.prefetchedInvoice,
      ledgerLines: [...(this.prefetchedInvoice.ledgerLines ?? [])]
    };

    if (this.offices.length > 0) {
      this.resolveOfficeScope(this.invoice.officeId);
      this.form.get('officeId')?.setValue(this.selectedOffice?.officeId ?? this.invoice.officeId ?? null, { emitEvent: false });
      this.filterCostCodes();
    }

    if (this.reservations.length > 0) {
      this.updateAvailableReservations();
      this.syncSelectedReservationFromForm();
    }

    this.populateForm();
    if (this.officeCostCodes.length > 0) {
      this.loadLedgerLines(false);
      this.updateTotalAmount();
    }

    this.isInvoiceContentReady = true;
    this.cdr.markForCheck();
  }

  getContextReservationId(queryParams: Record<string, unknown> = this.route.snapshot.queryParams): string | null {
    const fromInput = this.reservationIdInput?.trim();
    if (fromInput) {
      return fromInput;
    }

    const fromQuery = queryParams['reservationId'];
    if (fromQuery == null || fromQuery === '') {
      return null;
    }

    return String(fromQuery).trim() || null;
  }

  parseContextOfficeId(queryParams: Record<string, unknown> = this.route.snapshot.queryParams): number | null {
    const officeIdParam = this.officeIdInput ?? queryParams['officeId'];
    if (officeIdParam == null || officeIdParam === '') {
      return null;
    }

    const parsedOfficeId = typeof officeIdParam === 'number' ? officeIdParam : parseInt(String(officeIdParam), 10);
    return !Number.isNaN(parsedOfficeId) ? parsedOfficeId : null;
  }

  getEffectiveReservationId(): string | null {
    const fromForm = this.form?.get('reservationId')?.value;
    if (fromForm) {
      return String(fromForm);
    }

    return this.getContextReservationId();
  }

  getInvoice(): void {
    const companyIdParam = this.companyIdInput ?? this.route.snapshot.queryParams['companyId'];
    if (companyIdParam) {
      this.companyId = companyIdParam;
    }

    const loadId = ++this.activeInvoiceLoadId;
    const requestedInvoiceId = this.invoiceId;
    this.isInvoiceContentReady = false;
    this.invoiceService.getInvoiceByGuid(this.invoiceId).pipe(take(1), finalize(() => {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice');
      })
    ).subscribe({
      next: (response: InvoiceResponse) => {
        if (this.activeInvoiceLoadId !== loadId || this.invoiceId !== requestedInvoiceId) {
          return;
        }
        this.applyLoadedInvoice(response);
        const addLedgerLineParam = this.route.snapshot.queryParams['addLedgerLine'];
        if (addLedgerLineParam === 'true') {
          this.isPaymentMode = true;
          this.filterCostCodes();
          this.addLedgerLine();
        }
      },
      error: (err: HttpErrorResponse) => {
        if (this.activeInvoiceLoadId !== loadId) {
          return;
        }
        this.isServiceError = true;
        if (err.status === 404) {
        }
      }
    });
  }

  applyLoadedInvoice(response: InvoiceResponse): void {
    this.invoice = response;
    try {
      this.populateForm();
      this.loadLedgerLines(false);
    } finally {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice');
      this.isInvoiceContentReady = true;
      this.cdr.markForCheck();
    }
  }

  saveInvoice(): void {
    if (this.isAddMode) {
      this.applyPrefilledInvoiceContext();
    }

    this.saveAttempted = true;
    this.isSubmitting = true;

    if (!this.form || !this.form.valid) {
      this.form?.markAllAsTouched();
      this.form?.updateValueAndValidity({ emitEvent: false });
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      this.isSubmitting = false;
      this.cdr.markForCheck();
      return;
    }

    if (this.isAddMode) {
      this.performSave();
      return;
    }

    this.refreshExchangeRate = false;
    // With a payment applied the rate can't change (the usual password confirmation follows); otherwise ask.
    if (this.isConvertedInvoice && this.ledgerLinesChanged && !this.isConvertedInvoicePaid && !this.isPaymentMode) {
      this.confirmExchangeRateChoice();
      return;
    }
    this.confirmEditAndSave();
  }

  /** A converted invoice whose lines changed: keep the saved rate or get today's (the API recalculates USD either way). */
  confirmExchangeRateChoice(): void {
    const currencyCode = this.amountCurrencyCodeFor(this.invoice?.currencyId);
    const rate = Number(this.invoice?.exchangeRate || 0);
    const rateDateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(this.invoice?.exchangeRateDate || ''));
    const rateDate = rateDateMatch ? new Date(Number(rateDateMatch[1]), Number(rateDateMatch[2]) - 1, Number(rateDateMatch[3])).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
    const dialogData: GenericModalData = {
      title: 'Exchange Rate',
      message: `The invoice lines changed. Keep the saved rate (1 ${currencyCode} = ${rate >= 1 ? rate.toFixed(4) : Number(rate.toPrecision(4))} USD${rateDate ? ', ' + rateDate : ''}) or get today's rate?`,
      icon: 'currency_exchange',
      iconColor: 'primary',
      no: 'Keep Rate',
      yes: "Get Today's Rate",
      noIcon: 'lock',
      yesIcon: 'refresh',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false
    };
    this.dialog.open(GenericModalComponent, { data: dialogData, width: '35rem' }).afterClosed().pipe(take(1)).subscribe(result => {
      if (result !== true && result !== false) {
        this.isSubmitting = false;
        this.cdr.markForCheck();
        return;
      }
      this.refreshExchangeRate = result;
      this.confirmEditAndSave();
    });
  }

  confirmEditAndSave(): void {
    this.journalEntryService.confirmInvoiceEditIfAllowed(this.invoice?.postingStatusId, this.invoice).pipe(take(1)).subscribe(canProceed => {
      this.journalEntryService.revertFormIfHardClosedUpdateBlocked(this.invoice?.postingStatusId, canProceed, () => this.restoreDocumentAfterClosedSaveFailure());
      if (!canProceed) {
        this.isSubmitting = false;
        this.cdr.markForCheck();
        return;
      }

      this.performSave();
    });
  }

  toInvoiceCreate(invoiceToUse: InvoiceResponse | null | undefined, formValue?: any): void {
    if (!invoiceToUse?.invoiceId) {
      this.back(formValue || this.form?.getRawValue() || {});
      return;
    }

    const officeIdToUse = this.selectedOffice?.officeId || invoiceToUse.officeId || formValue?.officeId;
    const reservationIdToUse = this.selectedReservation?.reservationId || invoiceToUse.reservationId || formValue?.reservationId;

    if (this.shellMode && this.embedDocumentPreviewInShell) {
      this.previewEvent.emit({
        invoiceId: invoiceToUse.invoiceId,
        invoiceCode: invoiceToUse.invoiceCode ?? null,
        officeId: officeIdToUse ?? null,
        reservationId: reservationIdToUse ?? null,
        companyId: this.companyId,
        returnToEditor: true
      });
      return;
    }

    const queryParams = this.route.snapshot.queryParams;
    const originReturnTo = this.shellMode
      ? 'reservation'
      : (queryParams['returnTo'] || 'accounting');
    const params: string[] = [
      'returnTo=invoice-edit',
      `originReturnTo=${encodeURIComponent(originReturnTo)}`
    ];

    if (officeIdToUse) {
      params.push(`officeId=${officeIdToUse}`);
    }
    if (reservationIdToUse) {
      params.push(`reservationId=${reservationIdToUse}`);
    }

    params.push(`invoiceId=${invoiceToUse.invoiceId}`);

    if (this.companyId) {
      params.push(`companyId=${this.companyId}`);
    }

    const organizationIdParam = queryParams['organizationId'];
    if (organizationIdParam) {
      params.push(`organizationId=${encodeURIComponent(organizationIdParam)}`);
    }

    const invoiceCreateUrl = `${RouterUrl.InvoiceCreate}?${params.join('&')}`;
    this.router.navigateByUrl(invoiceCreateUrl);
  }
  //#endregion

  //#region Form Response Methods
  onPrimaryAction(): void {
    if (!this.isAddMode && !this.isPaymentMode && !this.hasChanges()) {
      this.toInvoiceCreate(this.invoice, this.form?.getRawValue());
      return;
    }

    this.saveInvoice();
  }

  get officeTitleBarOptions(): { value: number, label: string }[] {
    return this.availableOffices.map(office => ({
      value: office.value,
      label: office.name
    }));
  }

  get reservationTitleBarOptions(): { value: string, label: string }[] {
    return this.availableReservations.map(reservation => ({
      value: reservation.value,
      label: reservation.label
    }));
  }

  get companyTitleBarOptions(): { value: string, label: string }[] {
    const officeId = this.selectedOffice?.officeId ?? this.form?.get('officeId')?.value ?? null;
    const scoped = this.companyContacts
      .filter(contact => !!contact?.isActive)
      .filter(contact => this.contactHasOfficeAccess(contact, officeId));
    return this.utilityService.getDistinctCompanyNameOptions(scoped, this.companyId);
  }

  get propertyTitleBarOptions(): { value: string, label: string }[] {
    const officeId = this.selectedOffice?.officeId ?? this.form?.get('officeId')?.value ?? null;
    const sourceProperties = this.shellPropertyCodes.length > 0
      ? this.shellPropertyCodes
      : this.buildPropertyOptionsFromReservations();
    const filteredProperties = officeId == null
      ? sourceProperties
      : sourceProperties.filter(property => property.officeId === officeId);

    return filteredProperties
      .map(property => ({ value: property.propertyId, label: property.propertyCode }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
  }

  buildPropertyOptionsFromReservations(): PropertyCodeResponse[] {
    const byPropertyId = new Map<string, PropertyCodeResponse>();
    for (const reservation of this.reservations) {
      if (!byPropertyId.has(reservation.propertyId)) {
        byPropertyId.set(reservation.propertyId, {
          propertyId: reservation.propertyId,
          propertyCode: reservation.propertyCode,
          propertyLeaseTypeId: 0,
          shortAddress: '',
          officeId: reservation.officeId,
          officeName: reservation.officeName
        });
      }
    }
    return Array.from(byPropertyId.values());
  }

  getSelectedCompanyContact(): ContactResponse | null {
    if (!this.companyId) {
      return null;
    }
    return this.companyContacts.find(contact => contact.contactId === this.companyId) ?? null;
  }

  isCorporateOrPlatformReservation(
    reservation: ReservationCodeResponse | ReservationResponse | null | undefined,
    detail: ReservationResponse | null = this.selectedReservationDetail
  ): boolean {
    const reservationTypeId = detail?.reservationTypeId ?? reservation?.reservationTypeId;
    return reservationTypeId === ReservationType.Corporate || reservationTypeId === ReservationType.Platform;
  }

  syncCompanyFromReservation(): void {
    if (!this.isAddMode || !this.selectedReservation) {
      return;
    }

    if (!this.isCorporateOrPlatformReservation(this.selectedReservation)) {
      return;
    }

    const companyContactId = (this.selectedReservationDetail?.companyId ?? this.selectedReservation.companyId ?? '').trim();
    if (companyContactId) {
      this.companyId = companyContactId;
    }
  }

  applyReservationCompanyAndPropertyContext(): void {
    if (!this.isAddMode || !this.selectedReservation) {
      return;
    }

    if (this.selectedReservation.propertyId) {
      this.selectedPropertyId = this.selectedReservation.propertyId;
    }

    this.syncCompanyFromReservation();
  }

  resolveInvoiceSnapshotFields(): {
    reservationId: string | null;
    reservationCode: string | null;
    propertyId: string | null;
    propertyCode: string | null;
    contactId: string | null;
    contactName: string | null;
  } {
    const reservationId = this.getEffectiveReservationId();
    const selectedReservation = reservationId
      ? this.reservations.find(reservation => reservation.reservationId === reservationId) ?? this.selectedReservation
      : null;
    const propertyOption = this.propertyTitleBarOptions.find(option => option.value === this.selectedPropertyId) ?? null;
    const propertyId = (this.selectedPropertyId || selectedReservation?.propertyId || '').trim() || null;
    const propertyCode = (propertyOption?.label || selectedReservation?.propertyCode || '').trim() || null;
    const reservationCode = selectedReservation?.reservationCode ?? ((this.form?.get('reservationCode')?.value || '').trim() || this.invoice?.reservationCode || null);

    // Tenant Incidentals: a tenant invoice (preview or saved) keeps its own contact, the tenant, not the company.
    const reservationCompanyId = (this.selectedReservationDetail?.companyId ?? selectedReservation?.companyId ?? '').trim();
    const tenantInvoiceContactId = this.getTenantInvoiceContactId(reservationCompanyId);
    if (tenantInvoiceContactId) {
      return {
        reservationId,
        reservationCode,
        propertyId,
        propertyCode,
        contactId: tenantInvoiceContactId,
        contactName: this.invoice?.contactName ?? null
      };
    }

    const selectedCompanyContact = this.getSelectedCompanyContact();
    if (selectedCompanyContact) {
      return {
        reservationId,
        reservationCode,
        propertyId,
        propertyCode,
        contactId: selectedCompanyContact.contactId,
        contactName: this.utilityService.getCompanyDropdownLabel(selectedCompanyContact) || null
      };
    }

    if (selectedReservation && this.isCorporateOrPlatformReservation(selectedReservation)) {
      const companyContactId = (this.selectedReservationDetail?.companyId ?? selectedReservation.companyId ?? '').trim() || null;
      if (companyContactId) {
        const companyContact = this.companyContacts.find(contact => contact.contactId === companyContactId) ?? null;
        return {
          reservationId,
          reservationCode,
          propertyId,
          propertyCode,
          contactId: companyContactId,
          contactName: companyContact
            ? this.utilityService.getCompanyDropdownLabel(companyContact)
            : (this.selectedReservationDetail?.companyName ?? selectedReservation.companyName ?? null)
        };
      }
    }

    if (selectedReservation?.contactId) {
      return {
        reservationId,
        reservationCode,
        propertyId,
        propertyCode,
        contactId: selectedReservation.contactId,
        contactName: selectedReservation.contactName ?? null
      };
    }

    return {
      reservationId,
      reservationCode,
      propertyId,
      propertyCode,
      contactId: null,
      contactName: null
    };
  }

  /** The invoice's own contact when it is a tenant invoice: a Corporate reservation's invoice whose contact isn't the company. */
  getTenantInvoiceContactId(reservationCompanyId: string): string | null {
    const contactId = (this.invoice?.contactId || '').trim();
    if (!contactId || !reservationCompanyId || !this.isCorporateReservationSelected()) {
      return null;
    }
    return contactId !== reservationCompanyId ? contactId : null;
  }

  contactHasOfficeAccess(contact: ContactResponse, officeId: number | null): boolean {
    if (officeId == null) {
      return true;
    }

    if (contact.officeId === officeId) {
      return true;
    }

    return (contact.officeAccess || []).some(id => Number(id) === officeId);
  }

  get titleBarPropertyCode(): string {
    const fromInvoice = (this.invoice?.propertyCode ?? '').trim();
    if (fromInvoice) {
      return fromInvoice;
    }

    const fromSelectedReservation = (this.selectedReservation?.propertyCode ?? '').trim();
    if (fromSelectedReservation) {
      return fromSelectedReservation;
    }

    const reservationId = String(this.form?.get('reservationId')?.value ?? this.invoice?.reservationId ?? '').trim();
    if (reservationId) {
      const fromReservationList = (this.reservations.find(r => r.reservationId === reservationId)?.propertyCode ?? '').trim();
      if (fromReservationList) {
        return fromReservationList;
      }
    }

    const propertyId = (this.selectedReservationDetail?.propertyId ?? this.invoice?.propertyId ?? '').trim();
    if (propertyId) {
      return (this.reservations.find(r => r.propertyId === propertyId)?.propertyCode ?? '').trim();
    }

    return '';
  }

  onTitleBarOfficeChange(value: string | number | null): void {
    if (!this.isAddMode || !this.form) {
      return;
    }
    this.form.get('officeId')?.setValue(value == null || value === '' ? null : Number(value));
  }

  onTitleBarCompanyChange(value: string | number | null): void {
    if (!this.isAddMode) {
      return;
    }

    this.companyId = value == null || value === '' ? null : String(value);
    this.updateAvailableReservations();
    this.clearReservationIfUnavailable();
    this.cdr.markForCheck();
  }

  onTitleBarPropertyChange(value: string | number | null): void {
    if (!this.isAddMode) {
      return;
    }

    this.selectedPropertyId = value == null || value === '' ? null : String(value);
    this.updateAvailableReservations();
    this.clearReservationIfUnavailable();
    this.cdr.markForCheck();
  }

  clearReservationIfUnavailable(): void {
    if (!this.form) {
      return;
    }

    const currentReservationId = this.form.get('reservationId')?.value;
    if (!currentReservationId) {
      return;
    }

    const stillAvailable = this.availableReservations.some(option => option.value === currentReservationId);
    if (stillAvailable) {
      return;
    }

    this.form.get('reservationId')?.setValue(null, { emitEvent: false });
    this.syncSelectedReservationFromForm();
    this.form.get('invoiceCode')?.setValue(' ', { emitEvent: false });
  }

  onTitleBarReservationChange(value: string | number | null): void {
    if (!this.isAddMode || !this.form) {
      return;
    }

    const reservationId = value == null || value === '' ? null : String(value);
    this.form.get('reservationId')?.setValue(reservationId, { emitEvent: false });
    this.syncSelectedReservationFromForm();

    if (this.selectedReservation?.propertyId) {
      this.selectedPropertyId = this.selectedReservation.propertyId;
    }

    this.applyReservationCompanyAndPropertyContext();

    if (this.selectedReservation) {
      this.setInvoiceCode(this.selectedReservation);
    } else {
      this.form.get('invoiceCode')?.setValue(' ', { emitEvent: false });
    }
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Reservation Tooltip Methods
  get showReservationInfoIcon(): boolean {
    return !!(this.resolveReservationForInfoTooltip() || this.form?.get('reservationId')?.value);
  }

  get reservationInfoTooltip(): string {
    return this.buildReservationInfoTooltip(this.resolveReservationForInfoTooltip());
  }

  resolveReservationForInfoTooltip(): ReservationCodeResponse | null {
    if (this.selectedReservation) {
      return this.selectedReservation;
    }

    const reservationId = this.form?.get('reservationId')?.value;
    if (!reservationId) {
      return null;
    }

    return this.reservations.find(r => r.reservationId === reservationId) || null;
  }

  syncSelectedReservationFromForm(): void {
    if (!this.form) {
      this.selectedReservation = null;
      this.loadSelectedReservationDetail(null);
      return;
    }

    const reservationId = this.form.get('reservationId')?.value;
    this.selectedReservation = reservationId
      ? this.reservations.find(r => r.reservationId === reservationId) || null
      : null;
    this.loadSelectedReservationDetail(reservationId ? String(reservationId) : null);
  }

  loadSelectedReservationDetail(reservationId: string | null): void {
    if (!reservationId) {
      this.selectedReservationDetail = null;
      this.selectedReservationDetailRequestId = null;
      return;
    }

    if (this.selectedReservationDetailRequestId === reservationId && this.selectedReservationDetail?.reservationId === reservationId) {
      return;
    }

    this.selectedReservationDetailRequestId = reservationId;
    this.reservationService.getReservationByGuid(reservationId).pipe(take(1)).subscribe({
      next: (detail) => {
        if (this.selectedReservationDetailRequestId !== reservationId) {
          return;
        }

        this.selectedReservationDetail = detail;
        this.applyReservationCompanyAndPropertyContext();
        this.updateInvoiceCodeFromSelectedReservation();
        this.form?.get('startDate')?.updateValueAndValidity({ emitEvent: false });
        this.form?.get('endDate')?.updateValueAndValidity({ emitEvent: false });
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.selectedReservationDetailRequestId !== reservationId) {
          return;
        }

        this.selectedReservationDetail = null;
        if (this.isAddMode && this.form && this.selectedReservation?.reservationId === reservationId) {
          this.form.get('invoiceCode')?.setValue(`${this.selectedReservation.reservationCode}-001`, { emitEvent: false });
        }
        this.cdr.markForCheck();
      }
    });
  }

  buildReservationInfoTooltip(reservation: ReservationCodeResponse | null): string {
    const detail = this.selectedReservationDetail;
    const reservationId = reservation?.reservationId ?? this.form?.get('reservationId')?.value ?? null;

    if (!reservation && !detail && reservationId) {
      return 'Loading reservation details...';
    }

    if (!reservation && !detail) {
      return '';
    }

    const contact = (reservation?.contactName ?? detail?.contactName ?? '').trim() || '—';
    const company = (reservation?.companyName ?? detail?.companyName ?? '').trim();
    const tenant = (reservation?.tenantName ?? detail?.tenantName ?? '').trim() || '—';
    const property = (reservation?.propertyCode ?? '').trim() || '—';
    const office = (reservation?.officeName ?? detail?.officeName ?? '').trim() || '—';
    const reservationCode = reservation?.reservationCode ?? detail?.reservationCode ?? this.form?.get('reservationCode')?.value ?? '—';

    const lines = [
      `Reservation: ${reservationCode || '—'}`,
      `Property: ${property}`,
      `Office: ${office}`,
      `Start Date: ${this.formatReservationTooltipDate(detail?.arrivalDate)}`,
      `End Date: ${this.formatReservationTooltipDate(detail?.departureDate)}`,
      `Billing Rate: ${this.formatReservationTooltipBillingRate(detail?.billingRate)}`,
      `Contact: ${contact}`
    ];

    if (company) {
      lines.push(`Company: ${company}`);
    }

    lines.push(`Tenant: ${tenant}`);
    return lines.join('\n');
  }

  formatReservationTooltipDate(value: string | Date | null | undefined): string {
    if (value instanceof Date) {
      return this.formatter.dateOnly(value) || '—';
    }

    const formatted = this.formatter.formatDateString(value ?? undefined);
    return formatted?.trim() || '—';
  }

  formatReservationTooltipBillingRate(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '—';
    }

    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
      return '—';
    }

    return '$' + this.formatter.currency(numeric);
  }
  //#endregion

  //#region Ledger Line Methods
  performSave(): void {
    this.isSubmitting = true;

    if (this.ledgerLines.length === 0) {
      this.toastr.error('Add or generate ledger lines before saving.', CommonMessage.Error);
      this.isSubmitting = false;
      this.cdr.markForCheck();
      return;
    }

    if (this.hasLedgerLineValidationErrors()) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      this.isSubmitting = false;
      this.cdr.markForCheck();
      return;
    }

    const formValue = this.form.getRawValue();
    const snapshot = this.resolveInvoiceSnapshotFields();
    const reservationId = snapshot.reservationId;
    if (!reservationId && !snapshot.contactId) {
      this.toastr.warning('Please select a company or reservation before saving.', 'Missing Selection');
      this.isSubmitting = false;
      this.cdr.markForCheck();
      return;
    }

    const user = this.authService.getUser();
    this.moveFeeLinesBeforePayments();
    this.recomputeLedgerLineNumbers();

    const invoiceDateString = this.utilityService.toDateOnlyJsonString(formValue.invoiceDate) ?? this.utilityService.todayAsCalendarDateString();
    const ledgerLines: LedgerLineRequest[] = this.ledgerLines.map((line, index) => {
        const numericCostCodeId = line.costCodeId == null ? NaN : Number(line.costCodeId);
        const ledgerLine: LedgerLineRequest = {
          ledgerLineId: line.ledgerLineId || undefined,
          invoiceId: this.isAddMode ? undefined : this.invoiceId,
          lineNumber: line.lineNumber !== undefined ? line.lineNumber : index + 1,
          costCodeId: Number.isInteger(numericCostCodeId) && numericCostCodeId > 0 ? numericCostCodeId : undefined,
          reservationId: reservationId || null,
          amount: line.amount || 0,
          description: line.description || '',
          quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 1,
          unitId: line.unitId ?? 0,
          rate: line.rate ?? null,
          foreignAmount: line.foreignAmount ?? null,
          foreignRate: line.foreignRate ?? null,
          ledgerLineDate: this.utilityService.toDateOnlyJsonString(this.getLedgerLineDateControl(index).value) ?? line.ledgerLineDate ?? invoiceDateString,
          paymentId: line.paymentId ?? null
        };
        return ledgerLine;
      });
    
    let invoiceCode = (formValue.invoiceCode || '').trim();
    const selectedOffice = this.availableOffices.find(office => office.value === formValue.officeId);
    const officeName = selectedOffice?.name || '';

    if (!invoiceCode || invoiceCode === '') {
      const companyPrefix = snapshot.contactName
        ? snapshot.contactName.replace(/[^a-z0-9]/gi, '').substring(0, 8).toUpperCase()
        : '';
      const prefix = snapshot.propertyCode || companyPrefix || 'INV';
      invoiceCode = `${prefix}-001`;
    }

    const invoicedAmount = this.calculateInvoicedAmount();
    const paidAmount = this.isPaymentMode
      ? this.calculateNewPaymentAmount()
      : this.calculatePaidAmount();
    
    let invoiceRequest: InvoiceRequest = {
      organizationId: user?.organizationId || '',
      officeId: formValue.officeId,
      officeName: officeName,
      invoiceCode: invoiceCode,
      reservationId: snapshot.reservationId,
      reservationCode: snapshot.reservationCode,
      propertyId: snapshot.propertyId,
      propertyCode: snapshot.propertyCode,
      contactId: snapshot.contactId,
      contactName: snapshot.contactName,
      responsibleParty: snapshot.contactName,
      startDate: this.utilityService.toDateOnlyJsonString(formValue.startDate) ?? '',
      endDate: this.utilityService.toDateOnlyJsonString(formValue.endDate) ?? '',
      invoiceDate: invoiceDateString,
      dueDate: this.utilityService.toDateOnlyJsonString(formValue.dueDate) ?? invoiceDateString,
      accountingPeriod: this.resolveAccountingPeriodForSave(formValue),
      invoicePeriod: (() => {
        const sd = this.utilityService.parseCalendarDateInput(formValue.startDate);
        const ed = this.utilityService.parseCalendarDateInput(formValue.endDate);
        return sd && ed ? `${this.formatter.dateOnly(sd)} - ${this.formatter.dateOnly(ed)}` : '';
      })(),
      totalAmount: invoicedAmount,
      paidAmount: paidAmount,
      notes: formValue.notes || null,
      isActive: formValue.isActive !== undefined ? formValue.isActive : true,
      ledgerLines: ledgerLines,
      refreshExchangeRate: !this.isAddMode && this.refreshExchangeRate
    };

    const isCreating = this.isAddMode;
    const previousIsActive = Boolean(this.invoice?.isActive ?? true);
    const nextIsActive = invoiceRequest.isActive ?? true;
    const isActiveChanging = !isCreating && previousIsActive !== nextIsActive;
    if (isActiveChanging) {
      invoiceRequest = { ...invoiceRequest, isActive: previousIsActive };
    }

    if (!isCreating) {
      invoiceRequest.invoiceId = this.invoiceId;
    }

    const save$ = isCreating
      ? this.invoiceService.createInvoice(invoiceRequest)
      : this.invoiceService.updateInvoice(invoiceRequest);

    save$.pipe(
      take(1),
      switchMap((savedInvoice: InvoiceResponse) => {
        const invoiceId = String(savedInvoice?.invoiceId || this.invoiceId || '').trim();
        if (!isActiveChanging || !invoiceId) {
          return of(savedInvoice);
        }
        const activeState$ = nextIsActive
          ? this.invoiceService.activateInvoice(invoiceId)
          : this.invoiceService.deactivateInvoice(invoiceId);
        return activeState$.pipe(
          map(() => ({ ...savedInvoice, isActive: nextIsActive }))
        );
      }),
      finalize(() => {
      this.isSubmitting = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: (savedInvoice: InvoiceResponse) => {
        const message = isCreating ? 'Invoice created successfully' : 'Invoice updated successfully';
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        if (isCreating && savedInvoice?.referralVendorCreated) {
          this.invoiceService.promptReferralVendorCreated();
        }

        if (isCreating) {
          const finishCreate = (): void => {
            if (this.shellMode && this.shellCreateInPlace) {
              this.invoiceCreated.emit(savedInvoice);
              return;
            }
            this.toInvoiceCreate(savedInvoice || this.invoice, formValue);
          };

          // Tenant Incidentals: the tenant's invoice for the same dates, created right after the company's.
          const tenantRequest = this.createTenantInvoice ? this.buildTenantInvoiceRequest(invoiceRequest, savedInvoice) : null;
          this.tenantInvoiceDraft = null;
          if (!tenantRequest) {
            finishCreate();
            return;
          }
          this.invoiceService.createInvoice(tenantRequest).pipe(take(1)).subscribe({
            next: tenantInvoice => {
              this.toastr.success(`Tenant invoice ${tenantInvoice?.invoiceCode ?? ''} created`, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
              finishCreate();
            },
            error: (tenantErr: HttpErrorResponse) => {
              const apiMessage = this.utilityService.extractApiErrorMessage(tenantErr);
              this.toastr.error(apiMessage || 'The company invoice was saved, but the tenant invoice was not. Create it from the Tenant invoices list.', CommonMessage.Error);
              finishCreate();
            }
          });
          return;
        }

        if (savedInvoice) {
          this.invoice = {
            ...savedInvoice,
            ledgerLines: savedInvoice.ledgerLines ?? []
          };
        }
        this.populateForm();
        this.loadLedgerLines(false);
        this.updateTotalAmount();
        this.captureFormSnapshot();
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 404) {
          return;
        }
        const closedDocumentMessage = this.utilityService.handleClosedDocumentSaveFailure(err, () => this.restoreDocumentAfterClosedSaveFailure());
        if (closedDocumentMessage) {
          this.toastr.error(closedDocumentMessage, CommonMessage.Error);
          return;
        }
        const apiMessage = this.utilityService.extractApiErrorMessage(err);
        if (apiMessage) {
          this.toastr.error(apiMessage, CommonMessage.Error);
          return;
        }
        this.toastr.error('Unable to save invoice. ' + CommonMessage.TryAgain, CommonMessage.ServiceError);
      }
    });
  }

  filterCostCodes(): void {
    if (!this.selectedOffice) {
      this.officeCostCodes = [];
      this.availableCostCodes = [];
      return;
    }
    
    this.officeCostCodes = this.allCostCodes.filter(c => c.officeId === this.selectedOffice.officeId);
    
    this.availableCostCodes = this.allCostCodes.filter(c => c.isActive).map(c => ({
        value: c.costCodeId,
        label: this.utilityService.getCostCodeDropdownLabel(c)
      }));
  }
  
  getCostCodesForLine(line: LedgerLineListDisplay): { value: number, label: string }[] {
    const allowedTypes = this.isPaymentLine(line)
      ? [TransactionType.Payment]
      : [
          TransactionType.ChargeProrate,
          TransactionType.ChargeOneTime,
          TransactionType.Deposit,
          TransactionType.SDW
        ];

    return this.officeCostCodes
      .filter(c => c.isActive && allowedTypes.includes(c.transactionTypeId))
      .map(c => ({
        value: c.costCodeId,
        label: this.utilityService.getCostCodeDropdownLabel(c)
      }));
  }

  isPaymentLine(line: LedgerLineListDisplay): boolean {
    const transactionTypeId = line.transactionTypeId;
    if (transactionTypeId !== undefined && transactionTypeId !== null) {
      return transactionTypeId === TransactionType.Payment;
    }
    return line.transactionType === 'Payment';
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe(() => {
      this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
        this.offices = offices || [];
        this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
        this.applyPrefilledInvoiceContext();
      });
    });
  }

  loadReservationCodes(): void {
    this.reservationService.ensureReservationCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.reservationService.getAllReservationCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: reservations => {
            this.reservations = reservations || [];
            this.syncSelectedReservationFromForm();
            if (this.form) {
              this.updateAvailableReservations();
            } else {
              this.availableReservations = this.reservations.map(r => ({
                value: r.reservationId,
                label: this.utilityService.getReservationDropdownLabel(r, this.getSelectedCompanyContact())
              }));
            }
            this.applyPrefilledInvoiceContext();
          },
          error: () => {
            this.reservations = [];
            this.availableReservations = [];
          }
        });
      },
      error: () => {
        this.reservations = [];
        this.availableReservations = [];
      }
    });
  }

  loadCompanyContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllCompanyContacts().pipe(takeUntil(this.destroy$)).subscribe({
          next: (contacts) => {
            this.companyContacts = contacts || [];
            this.updateAvailableReservations();
            this.cdr.markForCheck();
          },
          error: () => {
            this.companyContacts = [];
          }
        });
      },
      error: () => {
        this.companyContacts = [];
      }
    });
  }

  loadCostCodes(): void {
    this.costCodesService.ensureCostCodesLoaded().pipe(take(1)).subscribe(() => {
      this.costCodesService.getAllCostCodes().pipe(takeUntil(this.destroy$)).subscribe(costCodes => {
        this.allCostCodes = costCodes || [];
        this.filterCostCodes();
        if (this.prefetchedInvoice && this.isAddMode) {
          this.applyPrefetchedInvoiceDraft();
        } else if (this.invoice && this.form) {
          this.loadLedgerLines(false);
        }
      });
    });
  }

  loadLedgerLines(updateTotalAmount: boolean = true): void {
    const rawLedgerLines = this.invoice?.ledgerLines || [];
    if (!this.invoice || !rawLedgerLines || rawLedgerLines.length === 0) {
      this.ledgerLines = [];
      this.originalLedgerLines = [];
      this.syncLedgerLineDatesFormArray();
      if (updateTotalAmount) {
        this.form.get('invoicedAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('paidAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('totalDue')?.setValue('0.00', { emitEvent: false });
      }
      return;
    }
    
    if (!this.officeCostCodes || this.officeCostCodes.length === 0) {
      this.filterCostCodes();
    }
    
    this.ledgerLines = this.mappingService.mapLedgerLines(rawLedgerLines, this.officeCostCodes);
    this.ledgerLinesChanged = false;
    this.syncLedgerLineDatesFormArray();
    this.ledgerLines.forEach(line => {
      if (line.isNew === undefined) {
        (line as any).isNew = false;
      }
    });
    this.recomputeLedgerLineNumbers();
    this.originalLedgerLines = JSON.parse(JSON.stringify(this.ledgerLines));
    
    if (updateTotalAmount) {
      this.updateTotalAmount();
    }
  }

  /** Tenant Incidentals: the tenant's charges for the same dates, created as a second invoice when this one is saved. */
  tenantInvoiceDraft: TenantInvoiceDraft | null = null;
  createTenantInvoice = true;

  loadTenantInvoiceDraft(companyRequest: InvoiceMonthlyDataRequest): void {
    this.tenantInvoiceDraft = null;
    this.createTenantInvoice = true;
    if (!this.isAddMode || !this.isCorporateReservationSelected()) {
      return;
    }
    this.invoiceService.getMonthlyLedgerLines({ ...companyRequest, billTenant: true }).pipe(take(1)).subscribe({
      next: (response: InvoiceMonthlyDataResponse) => {
        const lines = response.ledgerLines || [];
        if (!response.billToContactId || lines.length === 0) {
          return;
        }
        const total = Math.round(lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0) * 100) / 100;
        this.tenantInvoiceDraft = { contactId: response.billToContactId, contactName: response.billToContactName ?? null, ledgerLines: lines, total };
        this.cdr.markForCheck();
      },
      // No Tenant Incidentals on this reservation: only the company invoice.
      error: () => { this.tenantInvoiceDraft = null; }
    });
  }

  isCorporateReservationSelected(): boolean {
    const reservationId = this.getEffectiveReservationId();
    const reservation = reservationId ? this.reservations.find(r => r.reservationId === reservationId) ?? this.selectedReservation : null;
    const reservationTypeId = this.selectedReservationDetail?.reservationTypeId ?? reservation?.reservationTypeId;
    return reservationTypeId === ReservationType.Corporate;
  }

  /** The tenant invoice's code: the next number after the company invoice's code (e.g. ABC-005 -> ABC-006). */
  getNextInvoiceCode(invoiceCode: string): string {
    const match = /^(.*-)(\d+)$/.exec((invoiceCode || '').trim());
    if (!match) {
      return `${(invoiceCode || 'INV').trim()}-T`;
    }
    const next = String(Number(match[2]) + 1).padStart(match[2].length, '0');
    return `${match[1]}${next}`;
  }

  buildTenantInvoiceRequest(companyRequest: InvoiceRequest, savedCompanyInvoice: InvoiceResponse | null): InvoiceRequest | null {
    const draft = this.tenantInvoiceDraft;
    if (!draft) {
      return null;
    }
    const companyCode = savedCompanyInvoice?.invoiceCode || companyRequest.invoiceCode;
    return {
      ...companyRequest,
      invoiceId: undefined,
      invoiceCode: this.getNextInvoiceCode(companyCode),
      contactId: draft.contactId,
      contactName: draft.contactName,
      responsibleParty: draft.contactName,
      totalAmount: draft.total,
      paidAmount: 0,
      ledgerLines: draft.ledgerLines.map((line, index) => ({
        lineNumber: index + 1,
        costCodeId: line.costCodeId,
        reservationId: companyRequest.reservationId ?? null,
        amount: Number(line.amount) || 0,
        description: line.description || '',
        quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 1,
        unitId: line.unitId ?? 0,
        rate: line.rate ?? null,
        ledgerLineDate: line.ledgerLineDate || companyRequest.invoiceDate,
        paymentId: null
      }))
    };
  }

  loadMonthlyLedgerLines(reservationId: string): void {
    const invoiceDate = this.form.get('invoiceDate')?.value; 
    const startDate = this.form.get('startDate')?.value;
    const endDate = this.form.get('endDate')?.value;
    const invoiceCode = this.form.get('invoiceCode')?.value || '';
    
    if (!startDate || !endDate) {
      this.toastr.warning('Start Date and End Date are required to load ledger lines', 'Missing Dates');
      return;
    }
    
    const request: InvoiceMonthlyDataRequest = {
      invoiceCode: invoiceCode,
      reservationId: reservationId,
      invoiceDate: this.utilityService.toDateOnlyJsonString(invoiceDate) ?? '', 
      startDate: this.utilityService.toDateOnlyJsonString(startDate) ?? '',
      endDate: this.utilityService.toDateOnlyJsonString(endDate) ?? ''
    };
    
    this.invoiceService.getMonthlyLedgerLines(request).pipe(take(1)).subscribe({
      next: (response: InvoiceMonthlyDataResponse) => {
        const rawLedgerLines = response.ledgerLines || [];
        this.ledgerLines = this.mappingService.mapLedgerLines(rawLedgerLines, this.officeCostCodes);
        this.ledgerLinesChanged = false;
        this.syncLedgerLineDatesFormArray();
        this.recomputeLedgerLineNumbers();
        this.originalLedgerLines = JSON.parse(JSON.stringify(this.ledgerLines));
        this.updateTotalAmount();
        this.loadTenantInvoiceDraft(request);
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.tenantInvoiceDraft = null;
        this.form.get('invoiceTotal')?.setValue('', { emitEvent: false });
        this.ledgerLines = [];
        this.syncLedgerLineDatesFormArray();
        this.form.get('invoicedAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('paidAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('totalDue')?.setValue('0.00', { emitEvent: false });
        this.cdr.markForCheck();
        if (err.status === 404) {
        }
      }
    });
  }
 //#endregion

  //#region Form methods
  buildForm(): void {
    this.ledgerLineDatesFormArray = this.fb.array<FormControl<Date | null>>([]);
    const user = this.authService.getUser();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const firstDayOfCurrentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    firstDayOfCurrentMonth.setHours(0, 0, 0, 0);
    
    const lastDayOfCurrentMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    lastDayOfCurrentMonth.setHours(0, 0, 0, 0);
    
    this.form = this.fb.group({
      organizationId: new FormControl(user?.organizationId || '', [Validators.required]),
      officeId: new FormControl(null, [Validators.required]),
      officeName: new FormControl({ value: '', disabled: true }), 
      reservationId: new FormControl(null),
      reservationCode: new FormControl({ value: '', disabled: true }), 
      startDate: new FormControl(firstDayOfCurrentMonth, [
        this.endDateValidator.bind(this),
        this.startDateReservationValidator.bind(this)
      ]),
      endDate: new FormControl(lastDayOfCurrentMonth, [
        this.endDateValidator.bind(this),
        this.endDateReservationValidator.bind(this)
      ]),
      invoiceDate: new FormControl(today, [Validators.required]),
      dueDate: new FormControl(today, [Validators.required]),
      accountingPeriod: new FormControl(firstDayOfCurrentMonth, [Validators.required]),
      invoiceTotal: new FormControl({ value: '', disabled: true }),
      invoiceCode: new FormControl({ value: ' ', disabled: true }),
      invoicedAmount: new FormControl({ value: '0.00', disabled: true }), 
      paidAmount: new FormControl({ value: '0.00', disabled: true }),
      totalDue: new FormControl({ value: '0.00', disabled: true }), 
      notes: new FormControl(''),
      isActive: new FormControl(true)
    });
    

    this.form.get('startDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((startDateValue) => {
      if (!startDateValue || this.prefetchedInvoice) {
        return;
      }

      const startDate = this.utilityService.parseCalendarDateInput(startDateValue);
      if (!startDate) {
        return;
      }

      const lastDayOfStartMonth = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
      lastDayOfStartMonth.setHours(0, 0, 0, 0);
      setTimeout(() => {
        this.form.get('endDate')?.setValue(lastDayOfStartMonth, { emitEvent: false });
        this.syncAccountingPeriodFromStartDate(startDate);
      }, 0);
    });
  }

  populateForm(): void {
    if (this.invoice && this.form) {
      const { startDate, endDate } = this.utilityService.invoicePeriodStartEnd(
        this.invoice.invoicePeriod,
        this.invoice.startDate,
        this.invoice.endDate
      );
      const parsedStartDate = this.utilityService.parseCalendarDateInput(startDate);
      const parsedEndDate = this.utilityService.parseCalendarDateInput(endDate);
      this.form.patchValue({
        organizationId: this.invoice.organizationId,
        officeId: this.invoice.officeId,
        officeName: this.invoice.officeName || '',
        reservationId: this.invoice.reservationId || null,
        reservationCode: this.invoice.reservationCode || '',
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        accountingPeriod: this.utilityService.parseCalendarDateInput(this.invoice.accountingPeriod),
        invoiceDate: this.utilityService.parseCalendarDateInput(this.invoice.invoiceDate),
        dueDate: this.utilityService.parseCalendarDateInput(this.invoice.dueDate),
        invoiceTotal: this.invoice.totalAmount || '',
        invoiceCode: this.invoice.invoiceCode || '',
        invoicedAmount: (this.invoice.totalAmount ?? 0).toFixed(2),
        paidAmount: (this.invoice.paidAmount || 0).toFixed(2),
        totalDue: ((this.invoice.totalAmount || 0) - (this.invoice.paidAmount || 0)).toFixed(2),
        notes: this.invoice.notes || '',
        isActive: this.invoice.isActive
      }, { emitEvent: false });

      if (this.prefetchedInvoice && parsedStartDate && parsedEndDate) {
        this.form.get('startDate')?.setValue(parsedStartDate, { emitEvent: false });
        this.form.get('endDate')?.setValue(parsedEndDate, { emitEvent: false });
      }
      
      this.captureFormSnapshot();
      
      const officeId = this.form.get('officeId')?.value;
      this.selectedOffice = officeId ? this.offices.find(o => o.officeId === officeId) || null : null;
      
      this.syncSelectedReservationFromForm();
      
      this.updateAvailableReservations();
      this.filterCostCodes();
      this.setInvoiceCode(this.selectedReservation);
    } else {
      this.originalFormSnapshot = null;
      
      setTimeout(() => {
        const invoicedInput = document.querySelector(`[formControlName="invoicedAmount"]`) as HTMLInputElement;
        if (invoicedInput && document.activeElement !== invoicedInput) {
          const invoicedValue = parseFloat(this.form.get('invoicedAmount')?.value) || 0;
          const formattedInvoiced = invoicedValue < 0 
            ? '-$' + this.formatter.currency(Math.abs(invoicedValue))
            : '$' + this.formatter.currency(invoicedValue);
          invoicedInput.value = formattedInvoiced;
        }
        const paidInput = document.querySelector(`[formControlName="paidAmount"]`) as HTMLInputElement;
        if (paidInput && document.activeElement !== paidInput) {
          const paidValue = parseFloat(this.form.get('paidAmount')?.value) || 0;
          const formattedPaid = paidValue < 0 
            ? '-$' + this.formatter.currency(Math.abs(paidValue))
            : '$' + this.formatter.currency(paidValue);
          paidInput.value = formattedPaid;
        }
        const totalDueInput = document.querySelector(`[formControlName="totalDue"]`) as HTMLInputElement;
        if (totalDueInput && document.activeElement !== totalDueInput) {
          const totalDueValue = parseFloat(this.form.get('totalDue')?.value) || 0;
          const formattedTotalDue = totalDueValue < 0 
            ? '-$' + this.formatter.currency(Math.abs(totalDueValue))
            : '$' + this.formatter.currency(totalDueValue);
          totalDueInput.value = formattedTotalDue;
        }
      }, 100);
      
      if (!this.invoice.reservationId) {
        this.form.get('invoiceTotal')?.setValue('', { emitEvent: false });
      }
    }
  }

  restoreDocumentAfterClosedSaveFailure(): void {
    if (!this.invoice) {
      return;
    }

    this.populateForm();
    this.loadLedgerLines(false);
    this.updateTotalAmount();
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Form Responders
  setupFormHandlers(): void {
    this.setupOfficeIdHandler();
    this.setupReservationIdHandler();
    this.setupInvoiceDateSyncHandler();
    
    
    setTimeout(() => {
      const invoicedInput = document.querySelector(`[formControlName="invoicedAmount"]`) as HTMLInputElement;
      if (invoicedInput && document.activeElement !== invoicedInput) {
        const invoicedValue = parseFloat(this.form.get('invoicedAmount')?.value) || 0;
        const formattedInvoiced = invoicedValue < 0 
          ? '-$' + this.formatter.currency(Math.abs(invoicedValue))
          : '$' + this.formatter.currency(invoicedValue);
        invoicedInput.value = formattedInvoiced;
      }
      const paidInput = document.querySelector(`[formControlName="paidAmount"]`) as HTMLInputElement;
      if (paidInput && document.activeElement !== paidInput) {
        const paidValue = parseFloat(this.form.get('paidAmount')?.value) || 0;
        const formattedPaid = paidValue < 0 
          ? '-$' + this.formatter.currency(Math.abs(paidValue))
          : '$' + this.formatter.currency(paidValue);
        paidInput.value = formattedPaid;
      }
      const totalDueInput = document.querySelector(`[formControlName="totalDue"]`) as HTMLInputElement;
      if (totalDueInput && document.activeElement !== totalDueInput) {
        const totalDueValue = parseFloat(this.form.get('totalDue')?.value) || 0;
        const formattedTotalDue = totalDueValue < 0 
          ? '-$' + this.formatter.currency(Math.abs(totalDueValue))
          : '$' + this.formatter.currency(totalDueValue);
        totalDueInput.value = formattedTotalDue;
      }
    }, 100);
  }

  setupInvoiceDateSyncHandler(): void {
    this.form.get('invoiceDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(invoiceDateValue => {
      if (!this.isAddMode || !this.form || this.prefetchedInvoice) {
        return;
      }

      const parsedInvoiceDate = this.utilityService.parseCalendarDateInput(invoiceDateValue);
      if (!parsedInvoiceDate) {
        return;
      }

      parsedInvoiceDate.setHours(0, 0, 0, 0);
      const syncedDate = new Date(parsedInvoiceDate.getTime());
      const syncedEndDate = new Date(parsedInvoiceDate.getFullYear(), parsedInvoiceDate.getMonth() + 1, 0);
      syncedEndDate.setHours(0, 0, 0, 0);

      // Keep Due Date and Start Date aligned with Invoice Date during add flow.
      this.form.get('dueDate')?.setValue(new Date(syncedDate.getTime()), { emitEvent: false });
      this.form.get('startDate')?.setValue(new Date(syncedDate.getTime()), { emitEvent: false });
      this.form.get('endDate')?.setValue(new Date(syncedEndDate.getTime()), { emitEvent: false });
      this.form.get('accountingPeriod')?.setValue(this.firstDayOfMonthDate(syncedDate), { emitEvent: false });
    });
  }

  firstDayOfMonthDate(value: Date | null | undefined): Date | null {
    if (!value) {
      return null;
    }
    const first = new Date(value.getFullYear(), value.getMonth(), 1);
    first.setHours(0, 0, 0, 0);
    return first;
  }

  syncAccountingPeriodFromStartDate(startDate: Date): void {
    const firstOfMonth = this.firstDayOfMonthDate(startDate);
    if (firstOfMonth) {
      this.form.get('accountingPeriod')?.setValue(firstOfMonth, { emitEvent: false });
    }
  }

  resolveAccountingPeriodForSave(formValue: Record<string, unknown>): string {
    const explicit = this.utilityService.toDateOnlyJsonString(formValue['accountingPeriod']);
    if (explicit) {
      return explicit;
    }
    const start = this.utilityService.parseCalendarDateInput(formValue['startDate'] as string | Date | null | undefined);
    const fromStart = start ? this.utilityService.toDateOnlyJsonString(this.firstDayOfMonthDate(start)) : null;
    if (fromStart) {
      return fromStart;
    }
    const fromInvoiceDate = this.utilityService.toDateOnlyJsonString(
      formValue['invoiceDate'] as string | Date | null | undefined
    );
    if (fromInvoiceDate) {
      const match = /^(\d{4})-(\d{2})/.exec(fromInvoiceDate);
      return match ? `${match[1]}-${match[2]}-01` : fromInvoiceDate;
    }
    const today = new Date();
    return this.utilityService.toDateOnlyJsonString(new Date(today.getFullYear(), today.getMonth(), 1)) ?? '';
  }

  setupOfficeIdHandler(): void {
    this.form.get('officeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.resolveOfficeScope(officeId);
      this.updateAvailableReservations();
      this.filterCostCodes();
      
      const currentReservationId = this.form.get('reservationId')?.value;
      if (currentReservationId && this.selectedOffice) {
        const currentReservation = this.reservations.find(r => r.reservationId === currentReservationId);
        if (currentReservation && currentReservation.officeId !== this.selectedOffice.officeId) {
          this.form.get('reservationId')?.setValue(null, { emitEvent: false });
          this.syncSelectedReservationFromForm();
        }
      } else if (!this.selectedOffice) {
        this.form.get('reservationId')?.setValue(null, { emitEvent: false });
        this.syncSelectedReservationFromForm();
      }

      if (this.isAddMode && this.selectedOffice) {
        const companyStillAvailable = !this.companyId
          || this.companyTitleBarOptions.some(option => option.value === this.companyId);
        if (!companyStillAvailable) {
          this.companyId = null;
        }

        const propertyStillAvailable = !this.selectedPropertyId
          || this.propertyTitleBarOptions.some(option => option.value === this.selectedPropertyId);
        if (!propertyStillAvailable) {
          this.selectedPropertyId = null;
        }
      }
    });
  }

  resolveOfficeScope(officeId: number | null): void {
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, officeId);
    this.applyDepositTermLabels();
  }

  applyDepositTermLabels(): void {
    const officeId = this.selectedOffice?.officeId ?? this.officeIdInput ?? null;
    this.transactionTypes = TransactionTypeLabels.map(type => ({
      ...type,
      label: this.terminologyService.applyDepositTerms(type.label, officeId)
    }));
    this.ledgerLines = (this.ledgerLines ?? []).map(line => {
      const transactionTypeId = (line as { transactionTypeId?: number }).transactionTypeId;
      const label = this.transactionTypes.find(type => type.value === transactionTypeId)?.label;
      return label ? { ...line, transactionType: label } : line;
    });
    this.cdr.markForCheck();
  }

  setupReservationIdHandler(): void {
    this.form.get('reservationId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.syncSelectedReservationFromForm();
      if (this.selectedReservation) {
        const selectedOfficeId = this.form.get('officeId')?.value;
        if (selectedOfficeId !== this.selectedReservation.officeId) {
          this.form.get('officeId')?.setValue(this.selectedReservation.officeId);
        }
        this.applyReservationCompanyAndPropertyContext();
        this.setInvoiceCode(this.selectedReservation);
      } else {
        this.form.get('invoiceCode')?.setValue(' ', { emitEvent: false });
      }
    });
  }

  setInvoiceCode(reservation: ReservationCodeResponse | null): void {
    if (!this.isAddMode || !reservation || !this.form) {
      return;
    }

    if (this.selectedReservationDetail?.reservationId === reservation.reservationId) {
      this.updateInvoiceCodeFromSelectedReservation();
      return;
    }

    if (this.selectedReservationDetailRequestId !== reservation.reservationId) {
      this.loadSelectedReservationDetail(reservation.reservationId);
    }
  }

  updateInvoiceCodeFromSelectedReservation(): void {
    if (!this.isAddMode || !this.form || !this.selectedReservation || !this.selectedReservationDetail) {
      return;
    }

    if (this.selectedReservation.reservationId !== this.selectedReservationDetail.reservationId) {
      return;
    }

    if (this.prefetchedInvoice?.invoiceCode) {
      return;
    }

    const invoiceCode = `${this.selectedReservation.reservationCode}-${((this.selectedReservationDetail.currentInvoiceNo ?? 0) + 1).toString().padStart(3, '0')}`;
    this.form.get('invoiceCode')?.setValue(invoiceCode, { emitEvent: false });
  }

  updateAvailableReservations(): void {
    let filteredReservations = this.selectedOffice
      ? this.reservations.filter(r => r.officeId === this.selectedOffice!.officeId)
      : this.reservations;

    const companyContact = this.getSelectedCompanyContact();
    if (companyContact) {
      const companyName = companyContact.companyName;
      const relatedCompanyContacts = this.companyContacts.filter(contact => contact.isActive && contact.companyName === companyName);
      const companyContactIds = relatedCompanyContacts.map(contact => contact.contactId);
      filteredReservations = filteredReservations.filter(reservation =>
        companyContactIds.includes(reservation.contactId)
        || relatedCompanyContacts.some(contact => contact.companyName === reservation.companyName || contact.displayName === reservation.companyName)
        || (reservation.companyId && companyContactIds.includes(reservation.companyId))
      );
    }

    if (this.selectedPropertyId) {
      filteredReservations = filteredReservations.filter(reservation => reservation.propertyId === this.selectedPropertyId);
    }

    this.availableReservations = filteredReservations.map(r => ({
      value: r.reservationId,
      label: this.utilityService.getReservationDropdownLabel(r, companyContact)
    }));
  }

  updateLedgerLineField(index: number, field: keyof LedgerLineListDisplay, value: any): void {
    if (this.ledgerLines[index]) {
      (this.ledgerLines[index] as any)[field] = value;
      if (field === 'amount') {
        this.updateTotalAmount();
      }
    }
  }

  getLedgerLineDateControl(index: number): FormControl<Date | null> {
    return this.ledgerLineDatesFormArray.at(index) as FormControl<Date | null>;
  }

  syncLedgerLineDatesFormArray(): void {
    if (!this.ledgerLineDatesFormArray) {
      return;
    }

    this.ledgerLineDatesFormArray.clear({ emitEvent: false });
    this.ledgerLines.forEach(line => {
      const date = this.utilityService.parseCalendarDateInput(line.ledgerLineDate);
      this.ledgerLineDatesFormArray.push(new FormControl<Date | null>(date), { emitEvent: false });
    });
  }

  onCostCodeChange(index: number, costCodeId: string | number | null): void {
    const parsedCostCodeId = costCodeId === null || costCodeId === undefined || costCodeId === '' ? NaN : Number(costCodeId);
    const normalizedCostCodeId = Number.isInteger(parsedCostCodeId) ? parsedCostCodeId : null;
    if (normalizedCostCodeId === null) {
      this.updateLedgerLineField(index, 'costCodeId', null);
      this.updateLedgerLineField(index, 'costCode', null);
      this.updateLedgerLineField(index, 'transactionTypeId', undefined);
      this.updateLedgerLineField(index, 'transactionType', '');
    } else {
      this.updateLedgerLineField(index, 'costCodeId', normalizedCostCodeId);
      const matchingCostCode = this.officeCostCodes.find(c => c.costCodeId === normalizedCostCodeId)
        ?? this.allCostCodes.find(c =>
          c.costCodeId === normalizedCostCodeId
          && (!this.selectedOffice || c.officeId === this.selectedOffice.officeId)
        );
      if (matchingCostCode) {
        this.updateLedgerLineField(index, 'costCode', matchingCostCode.costCode);
        const newTransactionTypeId = matchingCostCode.transactionTypeId;
        this.updateLedgerLineField(index, 'transactionTypeId', newTransactionTypeId);
        const transactionType = this.transactionTypes.find(t => t.value === newTransactionTypeId);
        if (transactionType) {
          this.updateLedgerLineField(index, 'transactionType', transactionType.label);
        }
        
      } else {
        this.updateLedgerLineField(index, 'costCode', null);
        this.updateLedgerLineField(index, 'transactionTypeId', undefined);
        this.updateLedgerLineField(index, 'transactionType', '');
      }
    }
  }

  getTransactionTypeId(line: LedgerLineListDisplay): number | null {
    return line.transactionTypeId !== undefined && line.transactionTypeId !== null ? line.transactionTypeId : null;
  }

  calculateInvoicedAmount(): number {
    if (!this.ledgerLines || this.ledgerLines.length === 0) {
      return 0;
    }
    return this.ledgerLines.reduce((sum, line) => {
      if (!this.isPaymentLine(line)) {
        const amount = line.amount || 0;
        return sum + amount;
      }
      return sum;
    }, 0);
  }

  calculatePaidAmount(): number {
    if (!this.ledgerLines || this.ledgerLines.length === 0) {
      return 0;
    }
    return this.ledgerLines.reduce((sum, line) => {
      if (this.isPaymentLine(line)) {
        const amount = line.amount || 0;
        return sum + amount;
      }
      return sum;
    }, 0);
  }

  calculateNewPaymentAmount(): number {
    if (!this.ledgerLines || this.ledgerLines.length === 0) {
      return 0;
    }
    return this.ledgerLines.reduce((sum, line) => {
      if (line.isNew === true && this.isPaymentLine(line)) {
        const amount = line.amount || 0;
        return sum + amount;
      }
      return sum;
    }, 0);
  }

  updateTotalAmount(): void {
    const invoicedAmount = this.calculateInvoicedAmount();
    const paidAmount = this.calculatePaidAmount();
    const totalDue = invoicedAmount - paidAmount;
    
    const invoicedControl = this.form.get('invoicedAmount');
    if (invoicedControl) {
      invoicedControl.setValue(invoicedAmount.toFixed(2), { emitEvent: false });
    }
    
    const paidControl = this.form.get('paidAmount');
    if (paidControl) {
      paidControl.setValue(paidAmount.toFixed(2), { emitEvent: false });
    }
    
    const totalDueControl = this.form.get('totalDue');
    if (totalDueControl) {
      totalDueControl.setValue(totalDue.toFixed(2), { emitEvent: false });
    }
    
    setTimeout(() => {
      const invoicedInput = document.querySelector(`[formControlName="invoicedAmount"]`) as HTMLInputElement;
      if (invoicedInput && document.activeElement !== invoicedInput) {
        invoicedInput.value = this.formatInvoiceTotalDisplay(invoicedAmount);
      }
      
      const paidInput = document.querySelector(`[formControlName="paidAmount"]`) as HTMLInputElement;
      if (paidInput && document.activeElement !== paidInput) {
        paidInput.value = this.formatInvoiceTotalDisplay(Math.abs(paidAmount));
      }
      
      const totalDueInput = document.querySelector(`[formControlName="totalDue"]`) as HTMLInputElement;
      if (totalDueInput && document.activeElement !== totalDueInput) {
        totalDueInput.value = this.formatInvoiceTotalDisplay(totalDue);
      }
    }, 0);
  }

  get isSaveDisabled(): boolean {
    if (this.isSubmitting) {
      return true;
    }
    
    if (this.isAddMode) {
      return false;
    }

    return false;
  }

  get showOfficeValidationError(): boolean {
    return !!this.form && this.saveAttempted && !!this.form.get('officeId')?.invalid;
  }

  get showInvoiceDateValidationError(): boolean {
    return !!this.form && this.saveAttempted && !!this.form.get('invoiceDate')?.invalid;
  }

  get showDueDateValidationError(): boolean {
    return !!this.form && this.saveAttempted && !!this.form.get('dueDate')?.invalid;
  }

  get invoiceCodeDisplay(): string {
    if (this.isAddMode) {
      return 'New';
    }

    return (this.invoice?.invoiceCode || this.form?.get('invoiceCode')?.value || '').trim();
  }

  getInvoiceOfficeFieldClass(baseClass: string = 'titlebar-field-office'): string {
    return this.showOfficeValidationError
      ? `${baseClass} invoice-required-field`
      : baseClass;
  }

  isLedgerLineFieldInvalid(line: LedgerLineListDisplay, field: 'costCodeId' | 'transactionType' | 'description' | 'amount' | 'ledgerLineDate', index?: number): boolean {
    if (!this.saveAttempted) {
      return false;
    }

    const hasTransactionTypeId = line.transactionTypeId !== undefined && line.transactionTypeId !== null;
    const parsedCostCodeId = line.costCodeId == null ? NaN : Number(line.costCodeId);
    const hasCostCodeId = Number.isInteger(parsedCostCodeId) && parsedCostCodeId > 0;
    const hasDescription = !!line.description && line.description.trim() !== '';
    const hasAmount = line.amount !== null && line.amount !== undefined && line.amount !== 0;
    const hasLedgerLineDate = index != null
      ? !!this.utilityService.toDateOnlyJsonString(this.getLedgerLineDateControl(index).value)
      : !!line.ledgerLineDate;

    switch (field) {
      case 'costCodeId':
        return !hasCostCodeId;
      case 'transactionType':
        return !hasTransactionTypeId;
      case 'description':
        return !hasDescription;
      case 'amount':
        return !hasAmount;
      case 'ledgerLineDate':
        return !hasLedgerLineDate;
      default:
        return false;
    }
  }

  getLedgerCostCodeSelectClass(line: LedgerLineListDisplay): string {
    const baseClass = 'w-full cost-code-select editable-select';
    return this.isLedgerLineFieldInvalid(line, 'costCodeId')
      ? `${baseClass} invoice-line-invalid`
      : baseClass;
  }

  hasLedgerLineValidationErrors(): boolean {
    return this.ledgerLines.some((line, index) =>
      this.isLedgerLineFieldInvalid(line, 'costCodeId', index)
      || this.isLedgerLineFieldInvalid(line, 'transactionType', index)
      || this.isLedgerLineFieldInvalid(line, 'description', index)
      || this.isLedgerLineFieldInvalid(line, 'amount', index)
      || this.isLedgerLineFieldInvalid(line, 'ledgerLineDate', index)
    );
  }

  get primaryActionLabel(): string {
    if (this.isPaymentMode) {
      return 'Apply';
    }

    if (this.isAddMode) {
      return 'Create';
    }

    return this.hasChanges() ? 'Modify' : 'View';
  }

  hasChanges(): boolean {
    if (this.hasLedgerLinesChanged()) {
      return true;
    }

    return this.hasFormStateChanged();
  }

  hasLedgerLinesChanged(): boolean {
    if (this.isAddMode && this.originalLedgerLines.length === 0) {
      return this.ledgerLines.length > 0;
    }
    
    if (this.ledgerLines.length !== this.originalLedgerLines.length) {
      return true;
    }
    
    for (let i = 0; i < this.ledgerLines.length; i++) {
      const current = this.ledgerLines[i];
      const original = this.originalLedgerLines[i];
      
      if (!original) {
        return true;
      }
      
      if (current.ledgerLineId !== original.ledgerLineId ||
          current.lineNumber !== original.lineNumber ||
          (this.utilityService.toDateOnlyJsonString(this.getLedgerLineDateControl(i).value) ?? current.ledgerLineDate ?? '') !== (original.ledgerLineDate ?? '') ||
          current.costCodeId !== original.costCodeId ||
          current.transactionTypeId !== original.transactionTypeId ||
          current.description !== original.description ||
          current.amount !== original.amount) {
        return true;
      }
    }
    
    return false;
  }

  hasFormStateChanged(): boolean {
    if (this.isAddMode || !this.form || !this.originalFormSnapshot) {
      return false;
    }

    const current = this.normalizeFormForDirtyCompare(this.form.getRawValue());
    return JSON.stringify(current) !== JSON.stringify(this.originalFormSnapshot);
  }

  captureFormSnapshot(): void {
    if (!this.form) {
      this.originalFormSnapshot = null;
      return;
    }
    this.originalFormSnapshot = this.normalizeFormForDirtyCompare(this.form.getRawValue());
  }

  normalizeFormForDirtyCompare(formValue: any): {
    officeId: number | null;
    reservationId: string | null;
    startDate: string | null;
    endDate: string | null;
    invoiceDate: string | null;
    dueDate: string | null;
    accountingPeriod: string | null;
    notes: string | null;
    isActive: boolean;
  } {
    const toDateKey = (value: any): string | null => this.utilityService.toDateOnlyJsonString(value);

    return {
      officeId: formValue?.officeId ?? null,
      reservationId: formValue?.reservationId ?? null,
      startDate: toDateKey(formValue?.startDate),
      endDate: toDateKey(formValue?.endDate),
      invoiceDate: toDateKey(formValue?.invoiceDate),
      dueDate: toDateKey(formValue?.dueDate),
      accountingPeriod: toDateKey(formValue?.accountingPeriod),
      notes: (formValue?.notes ?? '').trim() || null,
      isActive: !!formValue?.isActive
    };
  }
  //#endregion

  //#region Ledger Lines
  onLedgerAmountInput(event: Event, _index: number): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    const input = event.target as HTMLInputElement;
    let value = input.value;

    value = value.replace(/[^0-9.-]/g, '');
    const hasLeadingMinus = value.startsWith('-');
    const unsignedValue = value.replace(/-/g, '');
    const normalizedValue = hasLeadingMinus ? `-${unsignedValue}` : unsignedValue;

    const parts = normalizedValue.split('.');
    if (parts.length > 2) {
      input.value = parts[0] + '.' + parts.slice(1).join('');
    } else {
      input.value = normalizedValue;
    }
  }

  onLedgerAmountFocus(event: Event, index: number): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    if (this.showForeignAmounts) {
      const foreignInput = event.target as HTMLInputElement;
      const foreignLine = this.ledgerLines[index];
      foreignInput.value = foreignLine?.amount == null ? '' : String(foreignLine.foreignAmount ?? this.toForeignAmount(foreignLine.amount));
      foreignInput.select();
      return;
    }
    const input = event.target as HTMLInputElement;
    const line = this.ledgerLines[index];
    if (line && line.amount != null && line.amount !== undefined) {
      input.value = line.amount.toString();
      input.select();
    } else {
      input.value = '';
    }
  }

  onLedgerAmountBlur(event: Event, index: number): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    if (this.showForeignAmounts) {
      const foreignInput = event.target as HTMLInputElement;
      const foreignLine = this.ledgerLines[index];
      if (!foreignLine) {
        return;
      }
      const parsedForeign = parseFloat(foreignInput.value.replace(/[^0-9.-]/g, ''));
      const foreignAmount = Number.isFinite(parsedForeign) ? Math.round(parsedForeign * 100) / 100 : 0;
      foreignLine.foreignAmount = foreignAmount;
      // A typed amount keeps the line consistent: its rate becomes Amount ÷ Qty.
      if (foreignLine.foreignRate != null || foreignLine.rate != null) {
        const quantity = Number(foreignLine.quantity) > 0 ? Number(foreignLine.quantity) : 1;
        const multiplier = foreignLine.unitId === LedgerLineUnit.ProratedDay ? this.prorateDays : 1;
        foreignLine.foreignRate = Math.round((foreignAmount * multiplier / quantity) * 100) / 100;
      }
      this.applyForeignLineChange(foreignLine);
      foreignInput.value = `${this.amountCurrencySymbol}${foreignAmount.toFixed(2)}`;
      return;
    }
    const input = event.target as HTMLInputElement;
    const line = this.ledgerLines[index];
    if (line) {
      const rawValue = input.value.replace(/[^0-9.-]/g, '').trim();
      let numValue: number;
      let formattedValue: string;
      
      if (rawValue !== '' && rawValue !== null) {
        const parsed = parseFloat(rawValue);
        if (!isNaN(parsed)) {
          const finalValue = parsed;
          formattedValue = finalValue.toFixed(2);
          numValue = parseFloat(formattedValue);
        } else {
          formattedValue = '0.00';
          numValue = 0;
        }
      } else {
        formattedValue = '0.00';
        numValue = 0;
      }
      
      input.value = `${this.amountCurrencySymbol}${formattedValue}`;
      line.amount = numValue;
      // A typed amount keeps the line consistent: its rate becomes Amount ÷ Qty.
      if (line.rate != null) {
        const quantity = Number(line.quantity) > 0 ? Number(line.quantity) : 1;
        const multiplier = line.unitId === LedgerLineUnit.ProratedDay ? this.prorateDays : 1;
        line.rate = Math.round((numValue * multiplier / quantity) * 100) / 100;
      }
      this.updateTotalAmount();
    }
  }

  generateLedgerLines(): void {
    this.applyPrefilledInvoiceContext();
    const startDateControl = this.form?.get('startDate');
    startDateControl?.markAsTouched();
    startDateControl?.updateValueAndValidity({ emitEvent: false });
    if (startDateControl?.hasError('startDateBeforeArrivalMonth')) {
      this.toastr.error('Start Date month cannot be before the reservation arrival month.', CommonMessage.Error);
      return;
    }

    if (startDateControl?.hasError('startDateAfterDeparture')) {
      this.toastr.error('Start Date cannot be after the reservation departure date.', CommonMessage.Error);
      return;
    }

    const endDateControl = this.form?.get('endDate');
    endDateControl?.markAsTouched();
    endDateControl?.updateValueAndValidity({ emitEvent: false });
    if (endDateControl?.hasError('endDateAfterDepartureMonth')) {
      this.toastr.error('End Date month cannot be after the reservation departure month.', CommonMessage.Error);
      return;
    }

    const reservationId = this.getEffectiveReservationId();
    if (reservationId) {
      this.loadMonthlyLedgerLines(reservationId);
    } else {
      this.toastr.warning('Please select a reservation before generating ledger lines', 'No Reservation Selected');
    }
  }

  getLedgerAmountDisplay(line: LedgerLineListDisplay): string {
    if (line.amount == null || line.amount === undefined) {
      return '';
    }
    const amount = this.showForeignAmounts ? (line.foreignAmount ?? this.toForeignAmount(line.amount)) : line.amount;
    return `${this.amountCurrencySymbol}${amount.toFixed(2)}`;
  }

  readonly ledgerLineUnitOptions = getLedgerLineUnits();

  getLedgerQuantityDisplay(line: LedgerLineListDisplay): string {
    const quantity = Number(line.quantity);
    return Number.isFinite(quantity) && quantity > 0 ? String(+quantity.toFixed(2)) : '1';
  }

  getLedgerRateDisplay(line: LedgerLineListDisplay): string {
    if (line.rate == null) {
      return '';
    }
    const rate = this.showForeignAmounts ? (line.foreignRate ?? this.toForeignAmount(Number(line.rate))) : Number(line.rate);
    return `${this.amountCurrencySymbol}${rate.toFixed(2)}`;
  }

  /** Qty: a positive number (blank or invalid is 1). With a rate, Amount becomes Qty × Rate. */
  onLedgerQuantityBlur(event: Event, index: number): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    const line = this.ledgerLines[index];
    if (!line) {
      return;
    }
    const parsed = parseFloat((event.target as HTMLInputElement).value.replace(/[^0-9.]/g, ''));
    line.quantity = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 1;
    (event.target as HTMLInputElement).value = this.getLedgerQuantityDisplay(line);
    if (this.showForeignAmounts) {
      this.applyForeignQuantityTimesRate(line);
    } else {
      this.applyLedgerQuantityTimesRate(line);
    }
  }

  onLedgerUnitChange(index: number, value: string | number | null): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    const line = this.ledgerLines[index];
    if (line) {
      line.unitId = value == null || value === '' ? 0 : Number(value);
      if (this.showForeignAmounts) {
        this.applyForeignQuantityTimesRate(line);
      } else {
        this.applyLedgerQuantityTimesRate(line);
      }
    }
  }

  /** Rate: blank clears it (Amount is then typed directly). With a rate, Amount becomes Qty × Rate. */
  onLedgerRateBlur(event: Event, index: number): void {
    if (this.areLedgerAmountsReadOnly) {
      return;
    }
    if (this.showForeignAmounts) {
      const foreignLine = this.ledgerLines[index];
      if (!foreignLine) {
        return;
      }
      const rawForeign = (event.target as HTMLInputElement).value.replace(/[^0-9.-]/g, '').trim();
      const parsedForeign = parseFloat(rawForeign);
      foreignLine.foreignRate = rawForeign === '' || !Number.isFinite(parsedForeign) ? null : Math.round(parsedForeign * 100) / 100;
      if (foreignLine.foreignRate == null) {
        this.applyForeignLineChange(foreignLine);
      } else {
        this.applyForeignQuantityTimesRate(foreignLine);
      }
      (event.target as HTMLInputElement).value = this.getLedgerRateDisplay(foreignLine);
      return;
    }
    const line = this.ledgerLines[index];
    if (!line) {
      return;
    }
    const raw = (event.target as HTMLInputElement).value.replace(/[^0-9.-]/g, '').trim();
    const parsed = parseFloat(raw);
    line.rate = raw === '' || !Number.isFinite(parsed) ? null : Math.round(parsed * 100) / 100;
    (event.target as HTMLInputElement).value = this.getLedgerRateDisplay(line);
    this.applyLedgerQuantityTimesRate(line);
  }

  /** Prorated Day lines count days of a 30-day month at the monthly rate, as Get Charges bills them. */
  readonly prorateDays = 30;

  applyLedgerQuantityTimesRate(line: LedgerLineListDisplay): void {
    if (line.rate == null) {
      return;
    }
    const quantity = Number(line.quantity) > 0 ? Number(line.quantity) : 1;
    const divisor = line.unitId === LedgerLineUnit.ProratedDay ? this.prorateDays : 1;
    line.amount = Math.round((quantity * Number(line.rate) / divisor) * 100) / 100;
    this.updateTotalAmount();
  }

  addLedgerLine(): void {
    this.ledgerLinesChanged = true;
    this.recomputeLedgerLineNumbers();
    const invoiceDateString = this.utilityService.toDateOnlyJsonString(this.form?.get('invoiceDate')?.value) ?? this.utilityService.todayAsCalendarDateString();
    const newLine: LedgerLineListDisplay = {
      ledgerLineId: null,
      lineNumber: this.ledgerLines.length + 1,
      costCodeId: null as number | null,
      costCode: null,
      transactionType: '',
      description: '',
      amount: undefined as any,
      quantity: 1,
      unitId: 0,
      rate: null,
      ledgerLineDate: invoiceDateString,
      isNew: true
    };
    newLine.transactionTypeId = undefined;
    this.ledgerLines.push(newLine);
    this.syncLedgerLineDatesFormArray();
    this.moveFeeLinesBeforePayments();
    this.updateTotalAmount();
  }

  removeLedgerLine(index: number): void {
    if (index < 0 || index >= this.ledgerLines.length) {
      return;
    }

    const line = this.ledgerLines[index];
    if (this.isLinkedPaymentLine(line)) {
      this.toastr.error('This line is linked to a payment and cannot be removed here. Delete the payment record first.', CommonMessage.Error);
      return;
    }

    this.ledgerLinesChanged = true;
    this.ledgerLines.splice(index, 1);
    this.recomputeLedgerLineNumbers();
    this.syncLedgerLineDatesFormArray();
    this.updateTotalAmount();
  }

  isLinkedPaymentLine(line: LedgerLineListDisplay): boolean {
    return !!String(line.paymentId ?? '').trim();
  }

recomputeLedgerLineNumbers(): void {
    this.ledgerLines.forEach((line, index) => {
      line.lineNumber = index + 1;
    });
  }

  moveFeeLinesBeforePayments(): void {
    if (this.isPaymentMode || !this.ledgerLines?.length) {
      return;
    }

    const firstPaymentIndex = this.ledgerLines.findIndex(line => this.isPaymentLine(line));
    if (firstPaymentIndex < 0) {
      return;
    }

    const feeAfterPayment = this.ledgerLines.some((line, index) => index > firstPaymentIndex && !this.isPaymentLine(line));
    if (!feeAfterPayment) {
      return;
    }

    if (this.ledgerLineDatesFormArray) {
      this.ledgerLines.forEach((line, index) => {
        const dateString = this.utilityService.toDateOnlyJsonString(this.ledgerLineDatesFormArray.at(index)?.value);
        if (dateString) {
          line.ledgerLineDate = dateString;
        }
      });
    }

    const fees = this.ledgerLines.filter(line => !this.isPaymentLine(line));
    const payments = this.ledgerLines.filter(line => this.isPaymentLine(line));
    this.ledgerLines = [...fees, ...payments];
    this.recomputeLedgerLineNumbers();
    this.syncLedgerLineDatesFormArray();
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Formatting Methods
  /** A saved invoice converted from another currency (stored in USD with its rate). */
  get isConvertedInvoice(): boolean {
    return !this.isAddMode && Number(this.invoice?.exchangeRate || 0) > 0;
  }

  /** A converted invoice with a payment applied: edits keep its saved rate. */
  get isConvertedInvoicePaid(): boolean {
    return this.isConvertedInvoice && Number(this.invoice?.paidAmount || 0) !== 0;
  }

  /** A converted invoice shown and edited in its own currency (ShowUSD off). Payments are always entered in USD. */
  get showForeignAmounts(): boolean {
    return this.isConvertedInvoice && !this.showInUsd && !this.isPaymentMode;
  }

  /** Converted invoices are edited in their own currency: amounts are read-only in USD view. */
  get areLedgerAmountsReadOnly(): boolean {
    return this.isConvertedInvoice && !this.isPaymentMode && this.showInUsd;
  }

  amountCurrencyCodeFor(currencyId: number | null | undefined): string {
    return getCurrency(currencyId ?? Currency.Usd).substring(0, 3) || 'USD';
  }

  /** Native edits change the line's original amounts; its USD amounts follow at the invoice's saved rate (the API recalculates on save). */
  applyForeignLineChange(line: LedgerLineListDisplay): void {
    const exchangeRate = Number(this.invoice?.exchangeRate || 1);
    line.amount = Math.round(Number(line.foreignAmount || 0) * exchangeRate * 100) / 100;
    line.rate = line.foreignRate == null ? null : Math.round(Number(line.foreignRate) * exchangeRate * 100) / 100;
    this.ledgerLinesChanged = true;
    this.updateTotalAmount();
  }

  /** Native Qty / Term change: the original amount becomes Qty × original rate. */
  applyForeignQuantityTimesRate(line: LedgerLineListDisplay): void {
    const foreignRate = line.foreignRate ?? (line.rate == null ? null : this.toForeignAmount(Number(line.rate)));
    if (foreignRate == null) {
      return;
    }
    const quantity = Number(line.quantity) > 0 ? Number(line.quantity) : 1;
    const divisor = line.unitId === LedgerLineUnit.ProratedDay ? this.prorateDays : 1;
    line.foreignRate = foreignRate;
    line.foreignAmount = Math.round((quantity * foreignRate / divisor) * 100) / 100;
    this.applyForeignLineChange(line);
  }

  /** A new invoice is typed in the reservation's currency and converted to USD on save. Saved invoices are USD, or their own currency with ShowUSD off. */
  get amountCurrencyId(): number {
    if (this.isAddMode) {
      return this.selectedReservationDetail?.currencyId ?? Currency.Usd;
    }
    return this.showForeignAmounts ? (this.invoice?.currencyId ?? Currency.Usd) : Currency.Usd;
  }

  /** A saved USD amount in the invoice's own currency, at the rate it was converted at. */
  toForeignAmount(usdAmount: number): number {
    return Math.round((Number(usdAmount || 0) / Number(this.invoice?.exchangeRate || 1)) * 100) / 100;
  }

  formatInvoiceTotalDisplay(usdAmount: number): string {
    const amount = this.showForeignAmounts ? this.toForeignAmount(usdAmount) : usdAmount;
    return `${amount < 0 ? '-' : ''}${this.amountCurrencySymbol}${this.formatter.currency(Math.abs(amount))}`;
  }

  onShowInUsdToggleChange(showInUsd: boolean): void {
    this.currencyDisplayService.setShowInUsd(showInUsd);
  }

  get amountCurrencySymbol(): string {
    return getCurrencySymbol(this.amountCurrencyId);
  }

  get amountCurrencyCode(): string {
    return getCurrency(this.amountCurrencyId).substring(0, 3) || 'USD';
  }

  get reservationArrivalMonthMin(): Date | null {
    if (!this.isAddMode || !this.selectedReservationDetail?.arrivalDate) {
      return null;
    }

    const arrival = this.utilityService.parseCalendarDateInput(this.selectedReservationDetail.arrivalDate);
    if (!arrival) {
      return null;
    }

    return new Date(arrival.getFullYear(), arrival.getMonth(), 1);
  }

  get reservationDepartureDateMax(): Date | null {
    if (!this.isAddMode || !this.selectedReservationDetail?.departureDate) {
      return null;
    }

    return this.utilityService.parseCalendarDateInput(this.selectedReservationDetail.departureDate);
  }

  startDateReservationValidator(control: FormControl): { [key: string]: any } | null {
    if (!this.isAddMode || !control.value || !this.form) {
      return null;
    }

    const detail = this.selectedReservationDetail;
    if (!detail) {
      return null;
    }

    const startDate = this.utilityService.parseCalendarDateInput(control.value);
    if (!startDate) {
      return null;
    }

    startDate.setHours(0, 0, 0, 0);

    if (detail.arrivalDate) {
      const arrival = this.utilityService.parseCalendarDateInput(detail.arrivalDate);
      if (arrival) {
        const startMonthIndex = startDate.getFullYear() * 12 + startDate.getMonth();
        const arrivalMonthIndex = arrival.getFullYear() * 12 + arrival.getMonth();
        if (startMonthIndex < arrivalMonthIndex) {
          return { startDateBeforeArrivalMonth: true };
        }
      }
    }

    if (detail.departureDate) {
      const departure = this.utilityService.parseCalendarDateInput(detail.departureDate);
      if (departure) {
        departure.setHours(0, 0, 0, 0);
        if (startDate > departure) {
          return { startDateAfterDeparture: true };
        }
      }
    }

    return null;
  }

  endDateReservationValidator(control: FormControl): { [key: string]: any } | null {
    if (!this.isAddMode || !control.value || !this.form) {
      return null;
    }

    const departureDate = this.selectedReservationDetail?.departureDate;
    if (!departureDate) {
      return null;
    }

    const endDate = this.utilityService.parseCalendarDateInput(control.value);
    const departure = this.utilityService.parseCalendarDateInput(departureDate);
    if (!endDate || !departure) {
      return null;
    }

    const endMonthIndex = endDate.getFullYear() * 12 + endDate.getMonth();
    const departureMonthIndex = departure.getFullYear() * 12 + departure.getMonth();
    if (endMonthIndex > departureMonthIndex) {
      return { endDateAfterDepartureMonth: true };
    }

    return null;
  }

  endDateValidator(control: FormControl): { [key: string]: any } | null {
    if (!control.value || !this.form) {
      return null;
    }
    
    const startDate = this.form.get('startDate')?.value;
    if (!startDate) {
      return null;
    }
    
    const endDate = this.utilityService.parseCalendarDateInput(control.value);
    const start = this.utilityService.parseCalendarDateInput(startDate);
    if (!endDate || !start) {
      return null;
    }
    
    endDate.setHours(0, 0, 0, 0);
    start.setHours(0, 0, 0, 0);
    
    if (endDate < start) {
      return { endDateBeforeStartDate: true };
    }
    
    return null;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  back(formValue?: any): void {
    const queryParams = this.route.snapshot.queryParams;
    const returnTo = queryParams['returnTo'];
    let officeId = queryParams['officeId'] || formValue?.officeId;
    const reservationId = queryParams['reservationId'] || formValue?.reservationId;
    const params: string[] = [];
    
    if (!officeId && this.invoice && this.invoice.officeId) {
      officeId = this.invoice.officeId.toString();
    } 
    if (officeId) {
      params.push(`officeId=${officeId}`);
    }

    if (returnTo === 'reservation' && reservationId) {
      if (reservationId) {
        params.push(`reservationId=${reservationId}`);
      }      
      params.push(`tab=invoices`);
      const reservationUrl = params.length > 0 
        ? RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId]) + `?${params.join('&')}`
        : RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId]);
      this.router.navigateByUrl(reservationUrl);
    } else if (returnTo === 'accounting' || !returnTo) {
      if (this.companyId) {
        params.push(`companyId=${this.companyId}`);
      }
      if (params.length > 0) {
        this.router.navigateByUrl(RouterUrl.AccountingList + `?${params.join('&')}`);
      } else {
        this.router.navigateByUrl(RouterUrl.AccountingList);
      }
    } else {
      if (params.length > 0) {
        this.router.navigateByUrl(RouterUrl.AccountingList + `?${params.join('&')}`);
      } else {
        this.router.navigateByUrl(RouterUrl.AccountingList);
      }
    }
  }

  ngOnDestroy(): void {
    this.activeInvoiceLoadId++;
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  } 
  //#endregion
}
