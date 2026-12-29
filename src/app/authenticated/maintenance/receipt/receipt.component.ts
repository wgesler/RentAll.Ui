import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, EventEmitter, Input, NgZone, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { RouterUrl } from '../../../app.routes';
import { AbstractControl, FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { CommonMessage } from '../../../enums/common-message-enum';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { FileDetails } from '../../documents/models/document.model';
import { FormatterService } from '../../../services/formatter-service';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { ChartOfAccountsService } from '../../accounting/services/chart-of-accounts.service';
import { ChartOfAccountResponse } from '../../accounting/models/chart-of-accounts.model';
import { PdfThumbnailService } from '../../../services/pdf-thumbnail.service';
import { UtilityService, ImageOptimizationFailedError } from '../../../services/utility.service';
import { getReceiptTypes, ReceiptType } from '../models/maintenance-enums';
import { EntityType, getPaymentTermDays } from '../../contacts/models/contact-enum';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { PropertyCodeResponse, PropertyResponse } from '../../properties/models/property.model';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';
import { PropertyService } from '../../properties/services/property.service';
import { ReceiptExtractResponse, ReceiptPrefill, ReceiptRequest, ReceiptResponse, RECEIPT_COMPANY_PROPERTY_ID, Split, isReceiptCompanyPropertyId, normalizeReceiptPropertyIdForApi } from '../models/receipt.model';
import { ReceiptService } from '../services/receipt.service';
import { JournalEntryService } from '../../accounting/services/journal-entry.service';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OfficeService } from '../../organizations/services/office.service';
import { BankCardResponse } from '../../organizations/models/bank.model';
import { WorkOrderService } from '../services/work-order.service';
import { WorkOrderSelection } from '../models/work-order.model';
import { MappingService } from '../../../services/mapping.service';
import { SearchableSelectComponent } from '../../shared/searchable-select/searchable-select.component';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { ReceiptReadingOverlayComponent } from '../../shared/receipt-reading-overlay/receipt-reading-overlay.component';
import { isWordDocumentFile, ReceiptWordFileDialogComponent } from './receipt-word-file-dialog.component';
import { Currency, getCurrencies, getCurrency, getCurrencySymbol } from '../../accounting/models/accounting-enum';
import { CurrencyDisplayService } from '../../accounting/services/currency-display.service';
import { PartialResultToast } from '../../../services/single-error-toastr.service';

@Component({
  standalone: true,
  selector: 'app-receipt',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule, SearchableSelectComponent, ReceiptReadingOverlayComponent],
  templateUrl: './receipt.component.html',
  styleUrl: './receipt.component.scss'
})
export class ReceiptComponent implements OnInit, OnChanges, OnDestroy {

  @Input() officeId: number | null = null;
  @Input() property: PropertyResponse | null = null;
  @Input() receiptId: string | null = null;
  @Input() prefill: ReceiptPrefill | null = null;
  @Input() agreementLineIdOverride: number | null = null;
  @Input() agreementLineNotesOverride: string | null = null;
  @Input() ticketId: string | null = null;
  @Input() shellContext: 'maintenance' | 'accounting' | null = null;
  @Input() preferReceiptModeOnAdd = false;
  @Input() autoBackOnSave = true;
  @Input() showInlineSaveButtons = true;
  @Input() autoSaveAttemptToken = 0;
  @Input() organizationIdOverride = '';
  @Output() backEvent = new EventEmitter<void>();
  @Output() savedEvent = new EventEmitter<ReceiptResponse>();
  @Output() savedAndNewEvent = new EventEmitter<ReceiptResponse>();
  @Output() saveValidationAttempted = new EventEmitter<void>();
  @Output() propertySelectionRequiredChange = new EventEmitter<boolean>();
  @Output() workOrderSelect = new EventEmitter<WorkOrderSelection>();

  private newContactDialogService = inject(NewContactDialogService);
  private propertyService = inject(PropertyService);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private contactService = inject(ContactService);
  private workOrderService = inject(WorkOrderService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private utilityService = inject(UtilityService);
  private pdfThumbnailService = inject(PdfThumbnailService);
  private mappingService = inject(MappingService);
  protected formatter = inject(FormatterService);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private router = inject(Router);
  private journalEntryService = inject(JournalEntryService);
  private currencyDisplayService = inject(CurrencyDisplayService);
  contacts: ContactResponse[] = [];
  currencyOptions = getCurrencies();
  showInUsd = false;
  refreshExchangeRate = false;
  /** The bank's rate or USD amount as entered on this form (null: the saved rate, or today's for a new conversion). */
  enteredExchangeRate: number | null = null;
  enteredUsdAmount: number | null = null;
  todayExchangeRate: number | null = null;
  rateEditValue: string | null = null;
  usdAmountEditValue: string | null = null;
  /** Amounts in the bill's own currency, kept while a converted bill is shown in USD. */
  nativeAmountsCache: { amount: number; splits: number[] } | null = null;

  fb: FormBuilder;
  form: FormGroup;
  authService: AuthService;
  receiptService: ReceiptService;
  isAddMode: boolean = false;
  isSubmitting: boolean = false;
  pendingSaveAndNew = false;
  isReceiptContentReady = false;

  organizationId: string = '';
  selectedPropertyId: string | null = null;
  receipt: ReceiptResponse | null = null;
  receiptPreviewDataUrl: string | null = null;
  receiptFileName: string | null = null;
  receiptFileDetails: FileDetails | null = null;
  receiptPdfThumbnailUrl: string | null = null;
  receiptPdfThumbnailLoading = false;
  receiptPdfThumbnailRequestId = 0;
  hasNewReceiptUpload: boolean = false;
  isExtractingReceipt = false;
  originalReceiptPath: string | null = null;
  amountFocused = false;
  amountEditValue = '';
  focusedSplitAmountIndex: number | null = null;
  splitAmountEditValue = '';
  splitTotalValidationError = false;
  saveValidationHighlightActive = false;
  receiptFileValidationError = false;
  noReceiptAvailable = false;
  headerPropertyExplicitlySelected = false;
  splitPropertyExplicitlySelected = new Set<number>();
  isSyncingInitialSplit = false;
  receiptOfficeInitialized = false;
  propertyOptions: PropertyCodeResponse[] = [];
  allPropertyOptions: PropertyCodeResponse[] = [];
  offices: OfficeResponse[] = [];
  accountingOffices: AccountingOfficeResponse[] = [];
  receiptTypeOptions = getReceiptTypes();
  bankCardOptions: SearchableSelectOption<number>[] = [];
  showAllOrganizationBankCards = false;
  addModeBankCardPreferenceApplied = false;
  lastAppliedShellOfficeId: number | null | undefined;
  pendingAutoSaveAttempt = false;
  moreBankCardsOptionValue = -1;
  expenseAccountOptions: SearchableSelectOption<number>[] = [];
  chartOfAccounts: ChartOfAccountResponse[] = [];

  accountingCompanyPropertyId = RECEIPT_COMPANY_PROPERTY_ID;
  comparePropertyIdOption = (left: string | null | undefined, right: string | null | undefined): boolean =>
    (left || '').trim().toLowerCase() === (right || '').trim().toLowerCase();
  lastPropertyIdsValue: string[] = [];
  manualSplitAccountIndexes = new Set<number>();
  appliedPrefillKey: string | null = null;
  activeAgreementLineId: number | null = null;
  activeAgreementLineNotes: string | null = null;

  requireNonEmptyArray = (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (!Array.isArray(value) || value.filter(entry => entry != null && String(entry).trim().length > 0).length === 0) {
      return { required: true };
    }
    return null;
  };

  requireNonEmptyVendorId = (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value || '').toString().trim();
    return value ? null : { required: true };
  };

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['receipt']));
  destroy$ = new Subject<void>();

  constructor() {
    const fb = inject(FormBuilder);
    const authService = inject(AuthService);
    const receiptService = inject(ReceiptService);

    this.fb = fb;
    this.authService = authService;
    this.receiptService = receiptService;
  }

  //#region Receipt
  ngOnInit(): void {
    this.organizationId = (this.organizationIdOverride || '').trim() || this.authService.getUser()?.organizationId || '';
    this.buildForm();
    this.setupAccountingBillDateHandlers();
    this.setupHeaderToInitialSplitSyncHandlers();
    this.setupVendorSelectionHandlers();
    this.setupIsUtilityDisplayHandlers();
    this.currencyDisplayService.getShowInUsd$().pipe(takeUntil(this.destroy$)).subscribe(showInUsd => this.onShowInUsdChanged(showInUsd));
    this.applyPropertyInputToForm();

    this.splitsFormArray.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updatePropertyRequirementByReceiptType();
    });
    this.updatePropertyRequirementByReceiptType();

    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(() => this.syncPageReadyFromLoadItems());

    this.isAddMode = this.receiptId === 'new';
    this.syncSelectedPropertyIdFromForm();

    this.form.get('propertyIds')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((value) => {
      const previous = this.lastPropertyIdsValue;
      this.normalizeAccountingCompanyPropertySelection(value, previous);
      this.lastPropertyIdsValue = this.getFormPropertyIds();
      this.syncSelectedPropertyIdFromForm();
      this.applyCompanyReceiptTypeWhenCompanyPropertySelected();
      this.updatePropertyRequirementByReceiptType();
      this.syncSplitPropertySelectionsToCurrentScope();
      this.form.patchValue({ propertyCode: this.getPropertyCodesDisplay(this.getFormPropertyIds()) }, { emitEvent: false });
    });

    this.loadOffices();
    this.loadAccountingOffices();
    this.loadChartOfAccounts();
    this.loadVendors();
    this.loadPropertyCodes();
    if (this.isAddMode) {
      this.isReceiptContentReady = true;
      this.clearReceiptLoading();
      this.applyShellOfficeToReceipt();
      this.applyPrefillIfNeeded();
    } else {
      this.isReceiptContentReady = false;
      this.loadReceipt();
    }
    this.emitPropertySelectionRequiredState();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['autoSaveAttemptToken'] && Number(changes['autoSaveAttemptToken'].currentValue || 0) > 0) {
      this.pendingAutoSaveAttempt = true;
    }

    if (changes['officeId'] && (this.isAddMode || this.receiptOfficeInitialized)) {
      this.applyShellOfficeToReceipt();
    }

    if (changes['property']) {
      this.applyPropertyInputToForm();
    }

    if (changes['shellContext'] && !changes['shellContext'].firstChange) {
      this.loadChartOfAccounts();
      this.updateAccountingBillFieldValidators();
      this.updateSplitLineAccountValidators();
      this.updateSplitLinePropertyValidators();
      this.cdr.markForCheck();
    }

    if (changes['receiptId'] && !changes['receiptId'].firstChange) {
      this.isAddMode = this.receiptId === 'new';
      if (this.isAddMode) {
        this.resetForm();
        this.applyPrefillIfNeeded();
      } else {
        this.clearManualSplitAccountOverrides();
        this.addModeBankCardPreferenceApplied = false;
        this.receiptOfficeInitialized = false;
        this.lastAppliedShellOfficeId = undefined;
        this.appliedPrefillKey = null;
        this.activeAgreementLineId = null;
        this.activeAgreementLineNotes = null;
        this.receipt = null;
        this.isReceiptContentReady = false;
        this.loadReceipt();
      }
    }

    if (changes['prefill']) {
      this.applyNextPrefillIfNeeded();
    }

    if (changes['agreementLineIdOverride'] || changes['agreementLineNotesOverride']) {
      this.applyAgreementLineOverrides();
    }
  }

  saveReceiptAndNew(): void {
    this.pendingSaveAndNew = true;
    this.saveReceipt();
  }

  saveReceipt(): void {
    this.refreshExchangeRate = false;
    if (this.isReceiptDraftMode) {
      this.executeDraftSave();
      return;
    }

    const validationErrors = this.validateBeforeReceiptSubmit();
    if (validationErrors.length > 0) {
      this.pendingSaveAndNew = false;
      this.showValidationErrorToast(validationErrors);
      return;
    }

    const receiptDateValue = this.getReceiptDateForApi()!;
    const sendNewReceipt = this.hasNewReceiptUpload;
    const receiptPathValue = (this.form.get('receiptPath')?.value ?? this.receipt?.receiptPath ?? null)
      ?.toString()
      .trim() || null;
    const amountStr = this.sanitizeSignedDecimalInput(this.form.get('amount')?.value?.toString() ?? '');
    const amountValue = parseFloat(amountStr) || 0;
    const selectedPropertyIds = this.getPayloadPropertyIds();
    const payloadSplits = this.getPayloadSplitsFromForm().map(split => {
      const normalizedWorkOrderId = this.normalizeGuidOrNull(split.workOrderId);
      return {
        ...split,
        workOrderId: normalizedWorkOrderId
      };
    });
    const bankCardId = Number(this.form.get('bankCardId')?.value ?? 0);
    const isBill = bankCardId === 0;
    const vendorId = this.normalizeGuidOrNull(this.form.get('vendorId')?.value);
    const vendorName = (this.form.get('vendorName')?.value || '').toString().trim() || null;
    const payload: ReceiptRequest = {
      receiptId: this.receipt?.receiptId,
      organizationId: this.organizationId,
      officeId: this.getReceiptOfficeId() ?? 0,
      propertyIds: selectedPropertyIds,
      receiptDate: receiptDateValue,
      dueDate: this.resolveDueDateForPayload(receiptDateValue),
      accountingPeriod: this.resolveAccountingPeriodForPayload(receiptDateValue),
      billNumber: this.resolveBillNumberForPayload(),
      ticketId: this.receipt?.ticketId || this.ticketId || '',
      description: (this.form.get('description')?.value || '').trim(),
      amount: amountValue,
      currencyId: this.getFormCurrencyId(),
      paidAmount: this.receipt?.paidAmount ?? 0,
      paidDate: this.receipt?.paidDate ?? null,
      paymentDescription: this.receipt?.paymentDescription ?? null,
      bankCardId: isBill ? null : bankCardId,
      vendorId: isBill ? vendorId : null,
      vendorName: isBill ? null : vendorName,
      splits: payloadSplits,
      agreementLineId: this.activeAgreementLineId,
      receiptPath: sendNewReceipt ? null : receiptPathValue,
      noReceiptAvailable: this.noReceiptAvailable === true,
      fileDetails: sendNewReceipt ? (this.receiptFileDetails ?? null) : null,
      isUtility: !!this.form.get('isUtility')?.value,
      businessPrivate: this.resolveBusinessPrivateForSave(),
      isActive: this.form.get('isActive')?.value
    };
    this.applyCurrencyToPayload(payload);
    this.applyRateEntryToPayload(payload);

    const saveReceipt = () => {
      payload.refreshExchangeRate = this.refreshExchangeRate;
      this.isSubmitting = true;

      const save$ = this.receipt?.receiptId
        ? this.receiptService.updateReceipt(payload)
        : this.receiptService.createReceipt(payload);

      save$.pipe(take(1), finalize(() => { this.isSubmitting = false; })).subscribe({
        next: (saved: ReceiptResponse) => {
          const andNew = this.pendingSaveAndNew;
          this.pendingSaveAndNew = false;
          this.toastr.success('Receipt saved.', 'Success');
          if (andNew) {
            this.savedAndNewEvent.emit(saved);
            this.prepareFormForNewEntry();
            return;
          }

          this.receipt = saved;
          this.nativeAmountsCache = null;
          this.resetConversionEntry();
          const displaySaved = this.toFormDisplayReceipt(saved);
          this.activeAgreementLineId = this.normalizeAgreementLineId(saved.agreementLineId);
          this.activeAgreementLineNotes = this.normalizeAgreementLineNotes(saved.agreementLineNotes);
          this.isAddMode = false;
          const formPropertyIds = this.toFormPropertyIds(saved.propertyIds || [], saved.splits || []);
          this.form.patchValue({
            officeName: saved.officeName || this.property?.officeName || '',
            receiptDate: this.getReceiptDateControlValue(saved.receiptDate),
            dueDate: this.getReceiptDateControlValue(saved.dueDate || saved.receiptDate),
            accountingPeriod: this.getReceiptDateControlValue(saved.accountingPeriod || saved.receiptDate),
            propertyCode: this.getPropertyCodesDisplay(formPropertyIds) || this.property?.propertyCode || '',
            propertyIds: formPropertyIds,
            description: saved.description || '',
            amount: displaySaved.amount != null ? this.formatter.currency(displaySaved.amount) : '0.00',
            currencyId: saved.currencyId ?? Currency.Usd,
            bankCardId: saved.bankCardId ?? 0,
            vendorId: (saved.vendorId || '').trim() || null,
            vendorName: (saved.vendorName || '').trim() || null,
            billNumber: (saved.billNumber || '').trim() || null,
            receiptPath: saved.receiptPath || '',
            isUtility: saved.isUtility ?? false,
            businessPrivate: saved.businessPrivate ?? false,
            isActive: saved.isActive
          });
          this.replaceSplitLines(displaySaved.splits || []);
          this.lastPropertyIdsValue = this.getFormPropertyIds();
          this.receiptFileDetails = saved.fileDetails || this.receiptFileDetails;
          this.applyReceiptFilePreview(saved.fileDetails || null, saved.receiptPath || '');
          this.hasNewReceiptUpload = false;
          this.originalReceiptPath = saved.receiptPath ?? null;
          this.syncNoReceiptAvailableFromLoadedFile();
          this.splitTotalValidationError = false;
          this.saveValidationHighlightActive = false;
          this.receiptFileValidationError = false;
          this.savedEvent.emit(saved);
          this.afterReceiptSaved(saved);
          if (this.autoBackOnSave && (this.selectedPropertyId || this.isEmbeddedInShell)) {
            this.back();
          }
        },
        error: (err: HttpErrorResponse) => {
          this.pendingSaveAndNew = false;
          const closedDocumentMessage = this.utilityService.handleClosedDocumentSaveFailure(err, () => this.restoreDocumentAfterClosedSaveFailure());
          if (closedDocumentMessage) {
            this.toastr.error(closedDocumentMessage, 'Error');
            return;
          }
          const apiMessage = typeof err.error === 'string'
            ? err.error
            : err.error?.message || err.error?.title || err.message;
          if (typeof apiMessage === 'string' && apiMessage.includes('convert this to a PDF')) {
            this.showWordReceiptDialog();
            return;
          }
          this.toastr.error(apiMessage || 'The receipt could not be saved. Please try again later, or contact your administrator.', 'Error');
        }
      });
    };

    const datesToConfirm: { label: string; value: unknown }[] = [
      { label: 'Receipt/Bill Date', value: this.form.get('receiptDate')?.value }
    ];
    if (this.showAccountingBillFields && this.isOverallBillBankCard()) {
      datesToConfirm.push(
        { label: 'Due Date', value: this.form.get('dueDate')?.value },
        { label: 'Accounting Period', value: this.form.get('accountingPeriod')?.value }
      );
    }
    void this.formatter.confirmIfCalendarDateBeforeOneYearAgo(datesToConfirm).then(confirmed => {
      if (!confirmed) {
        this.pendingSaveAndNew = false;
        return;
      }
      if (!this.receipt?.receiptId) {
        saveReceipt();
        return;
      }
      this.continueReceiptSave(saveReceipt);
    });
  }

  continueReceiptSave(saveReceipt: () => void): void {
    this.journalEntryService.confirmUpdateIfAllowed(this.receipt?.postingStatusId).pipe(take(1)).subscribe(canProceed => {
      this.journalEntryService.revertFormIfHardClosedUpdateBlocked(this.receipt?.postingStatusId, canProceed, () => this.restoreDocumentAfterClosedSaveFailure());
      if (!canProceed) {
        this.pendingSaveAndNew = false;
        return;
      }

      saveReceipt();
    });
  }

  afterReceiptSaved(_saved: ReceiptResponse): void {
  }

  prepareFormForNewEntry(): void {
    this.receiptId = 'new';
    this.resetConversionEntry();
    this.resetForm();
  }

  showValidationErrorToast(details?: string | string[]): void {
    this.cdr.markForCheck();
    const messages = (Array.isArray(details) ? details : details ? [details] : [])
      .map(message => (message || '').trim())
      .filter(message => message.length > 0);
    const detailText = messages.length > 0
      ? ` ${messages.join('; ')}.`
      : '';
    this.toastr.error(`Please correct the highlighted fields before saving.${detailText}`, 'Error');
  }

  prepareReceiptSaveValidation(requireReceiptFile: boolean): void {
    this.updatePropertyRequirementByReceiptType();
    this.updateVendorFieldValidators();
    this.commitPendingAmountEdits();
    this.syncInitialSplitWithOverallIfNeeded();
    this.saveValidationHighlightActive = true;
    this.saveValidationAttempted.emit();
    this.form.markAllAsTouched();
    this.receiptFileValidationError = requireReceiptFile && !this.hasReceiptFileForSave();
    this.markViewForCheck();
  }

  validateBeforeReceiptSubmit(options?: { forPromote?: boolean }): string[] {
    this.syncSplitPropertiesToPrefilledCompanySelection();
    const requireReceiptFile = this.isReceiptFileRequiredForSave();
    this.prepareReceiptSaveValidation(requireReceiptFile);

    const validationErrors = this.collectReceiptSaveValidationErrors({
      requireReceiptFile,
      requirePromoteFields: true,
      requireExplicitPropertySelection: options?.forPromote
        ? this.shouldRequireExplicitPropertySelectionForPromote()
        : this.shouldRequireExplicitPropertySelectionForSave()
    });
    if (validationErrors.length > 0) {
      return validationErrors;
    }

    const amountStr = this.sanitizeSignedDecimalInput(this.form.get('amount')?.value?.toString() ?? '');
    const amountValue = parseFloat(amountStr) || 0;
    const splitTotalAmount = this.getSplitTotalAmount(this.getPayloadSplitsFromForm());
    if (this.isSplitTotalGreaterThanReceipt(splitTotalAmount, amountValue)) {
      this.splitTotalValidationError = true;
      return ['Split total cannot be greater than the receipt amount.'];
    }
    if (this.isDisplayedSplitTotalInvalid()) {
      this.splitTotalValidationError = true;
      return ['Split total must match the receipt amount.'];
    }

    this.splitTotalValidationError = false;
    return [];
  }

  collectReceiptSaveValidationErrors(options?: {
    requireReceiptFile?: boolean;
    requirePromoteFields?: boolean;
    requireExplicitPropertySelection?: boolean;
  }): string[] {
    const requireReceiptFile = options?.requireReceiptFile ?? !this.isReceiptDraftMode;
    const requirePromoteFields = options?.requirePromoteFields ?? false;
    const requireExplicitPropertySelection = options?.requireExplicitPropertySelection ?? false;
    const errors: string[] = [];

    if (!this.organizationId) {
      errors.push('Organization context is missing');
    }

    errors.push(...this.collectFormValidationErrors());

    if (!this.getReceiptDateForApi()) {
      this.form.get('receiptDate')?.markAsTouched();
      errors.push('Receipt/Bill Date is required');
    }

    if ((requirePromoteFields || this.showAccountingBillFields)
      && !this.utilityService.toDateOnlyJsonString(this.form.get('dueDate')?.value)) {
      this.form.get('dueDate')?.markAsTouched();
      errors.push('Due Date is required');
    }

    if ((requirePromoteFields || this.showAccountingBillFields)
      && !this.utilityService.toDateOnlyJsonString(this.form.get('accountingPeriod')?.value)) {
      this.form.get('accountingPeriod')?.markAsTouched();
      errors.push('Accounting Period is required');
    }

    const selectedPropertyIds = this.getPayloadPropertyIds();
    if (this.isPropertySelectionRequired() && selectedPropertyIds.length === 0) {
      this.form.get('propertyIds')?.markAsTouched();
      errors.push('At least one Property is required');
    }

    if (requirePromoteFields) {
      const officeId = this.getReceiptOfficeId();
      if (!officeId || officeId <= 0) {
        errors.push('Office is required');
      }
    }

    if (requireReceiptFile && !this.hasReceiptFileForSave()) {
      this.receiptFileValidationError = true;
      errors.push('Receipt image or PDF is required');
    }

    const payloadSplits = this.getPayloadSplitsFromForm();
    if (payloadSplits.length === 0) {
      errors.push('At least one split line is required');
    }

    const missingRequiredSplitField = this.validateRequiredSplitFields();
    if (missingRequiredSplitField) {
      errors.push(missingRequiredSplitField);
    }

    errors.push(...this.collectExplicitPropertySelectionErrors(requireExplicitPropertySelection));

    const bankCardId = Number(this.form.get('bankCardId')?.value ?? 0);
    const isBill = bankCardId === 0;
    if (!Number.isFinite(bankCardId) || bankCardId < 0) {
      this.form.get('bankCardId')?.markAsTouched();
      errors.push('Bank Card is required');
    }

    const vendorId = this.normalizeGuidOrNull(this.form.get('vendorId')?.value);
    const vendorName = (this.form.get('vendorName')?.value || '').toString().trim() || null;
    if (isBill && vendorName && !vendorId) {
      this.form.get('bankCardId')?.markAsTouched();
      errors.push('Bank Card is required to keep a typed Vendor name on the receipt.');
    } else if (isBill && !vendorId) {
      this.form.get('vendorId')?.markAsTouched();
      errors.push('Vendor is required');
    }
    if (!isBill && !vendorName) {
      this.form.get('vendorName')?.markAsTouched();
      errors.push('Vendor is required');
    }

    return Array.from(new Set(errors));
  }

  collectFormValidationErrors(): string[] {
    const errors: string[] = [];
    const fieldLabels: Record<string, string> = {
      receiptDate: 'Receipt/Bill Date',
      dueDate: 'Due Date',
      accountingPeriod: 'Accounting Period',
      propertyIds: 'Properties',
      amount: 'Amount',
      description: 'Description',
      bankCardId: 'Bank Card',
      vendorId: 'Vendor',
      vendorName: 'Vendor'
    };

    Object.entries(fieldLabels).forEach(([controlName, label]) => {
      const control = this.form.get(controlName);
      if (control?.invalid) {
        errors.push(`${label} is required`);
      }
    });

    this.splitsFormArray.controls.forEach((group, index) => {
      const splitGroup = group as FormGroup;
      const lineNumber = index + 1;
      if (splitGroup.get('amount')?.invalid) {
        errors.push(`Split line ${lineNumber}: Amount is required`);
      }
      if (splitGroup.get('description')?.invalid) {
        errors.push(`Split line ${lineNumber}: Description is required`);
      }
      if (splitGroup.get('receiptTypeId')?.invalid) {
        errors.push(`Split line ${lineNumber}: Type is required`);
      }
      if (splitGroup.get('chartOfAccountId')?.invalid) {
        errors.push(`Split line ${lineNumber}: Account is required`);
      }
      if (splitGroup.get('propertyId')?.invalid) {
        errors.push(this.getSplitPropertyValidationErrorMessage(splitGroup, lineNumber));
      }
    });

    return errors;
  }

  commitPendingAmountEdits(): void {
    if (this.amountFocused) {
      const raw = this.sanitizeSignedDecimalInput(this.amountEditValue);
      const num = parseFloat(raw) || 0;
      this.form.get('amount')?.setValue(num.toFixed(2), { emitEvent: false });
      this.amountFocused = false;
      this.amountEditValue = '';
    }

    if (this.focusedSplitAmountIndex !== null) {
      const splitIndex = this.focusedSplitAmountIndex;
      const raw = this.sanitizeSignedDecimalInput(this.splitAmountEditValue);
      const num = parseFloat(raw) || 0;
      this.splitsFormArray.at(splitIndex)?.get('amount')?.setValue(num.toFixed(2), { emitEvent: false });
      this.focusedSplitAmountIndex = null;
      this.splitAmountEditValue = '';
    }

    this.syncInitialSplitWithOverallIfNeeded();
  }

  shouldShowControlError(control: AbstractControl | null | undefined): boolean {
    if (!control) {
      return false;
    }
    return control.invalid && (control.touched || this.saveValidationHighlightActive);
  }

  shouldShowSplitControlError(splitGroup: AbstractControl, controlName: string): boolean {
    return this.shouldShowControlError((splitGroup as FormGroup).get(controlName));
  }

  hasReceiptFileForSave(): boolean {
    return !!(this.receiptFileDetails?.file)
      || !!(this.form.get('receiptPath')?.value)
      || !!(this.receipt?.receiptPath);
  }

  isReceiptFileRequiredForSave(): boolean {
    return !(this.showNoReceiptAvailable && this.noReceiptAvailable);
  }

  syncNoReceiptAvailableFromLoadedFile(): void {
    if (this.isReceiptDraftMode) {
      this.noReceiptAvailable = this.showNoReceiptAvailable && !this.hasReceiptFileForSave();
      return;
    }
    this.noReceiptAvailable = this.receipt?.noReceiptAvailable === true;
  }

  onNoReceiptAvailableChange(checked: boolean): void {
    this.noReceiptAvailable = checked;
    if (checked) {
      this.receiptFileValidationError = false;
      if (this.hasReceiptFileForSave()) {
        this.removeReceipt();
      }
    }
    this.markViewForCheck();
  }

  canChooseReceiptFile(): boolean {
    return true;
  }
  //#endregion

  //#region Build Form
  buildForm(): void {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    this.form = this.fb.group({
      officeName: new FormControl(''),
      receiptDate: new FormControl<Date | null>(today, [Validators.required]),
      dueDate: new FormControl<Date | null>(new Date(today.getTime())),
      accountingPeriod: new FormControl<Date | null>(new Date(today.getTime())),
      propertyCode: new FormControl(''),
      propertyIds: new FormControl<string[]>([], [this.requireNonEmptyArray]),
      amount: new FormControl('0.00', [Validators.required]),
      currencyId: new FormControl<number>(Currency.Usd),
      description: new FormControl('', [Validators.required]),
      bankCardId: new FormControl<number>(0, [Validators.required]),
      vendorId: new FormControl<string | null>(null),
      vendorName: new FormControl<string | null>(null),
      billNumber: new FormControl<string | null>(null),
      splits: this.fb.array([]),
      receiptPath: new FormControl(''),
      isUtility: new FormControl(false),
      businessPrivate: new FormControl(false),
      isActive: new FormControl(true)
    });
    this.ensureAtLeastOneSplit();
    this.updateAccountingBillFieldValidators();
    this.updateVendorFieldValidators();
  }

  populateForm(receipt: ReceiptResponse): void {
    this.nativeAmountsCache = null;
    this.resetConversionEntry();
    this.form.patchValue({ currencyId: receipt.currencyId ?? Currency.Usd }, { emitEvent: false });
    receipt = this.toFormDisplayReceipt(receipt);
    const formPropertyIds = this.toFormPropertyIds(receipt.propertyIds || [], receipt.splits || []);
    this.form.patchValue({
      officeName: receipt.officeName || this.property?.officeName || '',
      receiptDate: this.getReceiptDateControlValue(receipt.receiptDate),
      dueDate: this.getReceiptDateControlValue(receipt.dueDate || receipt.receiptDate),
      accountingPeriod: this.getReceiptDateControlValue(receipt.accountingPeriod || receipt.receiptDate),
      propertyCode: this.getPropertyCodesDisplay(formPropertyIds) || this.property?.propertyCode || '',
      propertyIds: formPropertyIds,
      description: receipt.description || '',
      amount: receipt.amount != null ? this.formatter.currency(receipt.amount) : '0.00',
      bankCardId: receipt.bankCardId ?? 0,
      vendorId: (receipt.vendorId || '').trim() || null,
      vendorName: (receipt.vendorName || '').trim() || null,
      billNumber: (receipt.billNumber || '').trim() || null,
      receiptPath: receipt.receiptPath || '',
      isUtility: receipt.isUtility ?? false,
      businessPrivate: receipt.businessPrivate ?? false,
      isActive: receipt.isActive
    });
    this.replaceSplitLines(receipt.splits || []);
    this.lastPropertyIdsValue = this.getFormPropertyIds();
    this.updatePropertyRequirementByReceiptType();
    this.emitPropertySelectionRequiredState();
    this.hasNewReceiptUpload = false;
    this.originalReceiptPath = receipt.receiptPath ?? null;
    this.splitTotalValidationError = false;
    this.updateAccountingBillFieldValidators();
    this.updateVendorFieldValidators();
    this.applyReceiptFilePreview(receipt.fileDetails || null, receipt.receiptPath || '');
    this.syncNoReceiptAvailableFromLoadedFile();
    this.syncSplitPropertiesToPrefilledCompanySelection();
    if (this.tracksExplicitPropertySelection) {
      this.resetExplicitPropertySelection();
    } else {
      this.headerPropertyExplicitlySelected = this.getPayloadPropertyIds().length > 0;
      this.splitPropertyExplicitlySelected = new Set(
        this.splitsFormArray.controls.map((control, index) =>
          this.isSplitPropertyValid(control as FormGroup) ? index : -1
        ).filter(index => index >= 0)
      );
    }
  }

  restoreDocumentAfterClosedSaveFailure(): void {
    if (!this.receipt) {
      return;
    }

    this.populateForm(this.receipt);
    this.cdr.markForCheck();
  }

  resetForm(): void {
    if (!this.form) {
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    this.isAddMode = this.receiptId === 'new';
    this.clearManualSplitAccountOverrides();
    this.addModeBankCardPreferenceApplied = false;
    this.receiptOfficeInitialized = false;
    this.lastAppliedShellOfficeId = undefined;
    this.receipt = null;
    this.isSubmitting = false;
    this.isReceiptContentReady = true;
    this.clearReceiptLoading();
    this.selectedPropertyId = null;
    this.activeAgreementLineId = null;
    this.activeAgreementLineNotes = null;
    this.appliedPrefillKey = null;
    this.saveValidationHighlightActive = false;
    this.receiptFileValidationError = false;
    this.noReceiptAvailable = false;
    this.splitTotalValidationError = false;
    this.pendingAutoSaveAttempt = false;
    this.receiptPreviewDataUrl = null;
    this.clearReceiptPdfPreview();
    this.receiptFileName = null;
    this.receiptFileDetails = null;
    this.hasNewReceiptUpload = false;
    this.originalReceiptPath = null;
    this.resetExplicitPropertySelection();
    this.amountFocused = false;
    this.amountEditValue = '';
    this.focusedSplitAmountIndex = null;
    this.splitAmountEditValue = '';
    this.form.reset({
      officeName: '',
      receiptDate: new Date(today.getTime()),
      dueDate: new Date(today.getTime()),
      accountingPeriod: new Date(today.getTime()),
      propertyCode: '',
      propertyIds: [],
      amount: '0.00',
      description: '',
      bankCardId: 0,
      vendorId: null,
      vendorName: null,
      billNumber: null,
      receiptPath: '',
      isUtility: false,
      businessPrivate: false,
      isActive: true
    }, { emitEvent: false });
    this.splitsFormArray.clear();
    this.ensureAtLeastOneSplit();
    this.updateSplitLineAccountValidators();
    this.updateSplitLinePropertyValidators();
    this.updateAccountingBillFieldValidators();
    this.updateVendorFieldValidators();
    this.applyShellOfficeToReceipt();
    this.applyPropertyInputToForm();
    this.applyDefaultSplitAccountsForAddMode();
    this.applyPreferredAddModeBankCardOnce();
    this.lastPropertyIdsValue = this.getFormPropertyIds();
    this.syncSelectedPropertyIdFromForm();
    this.emitPropertySelectionRequiredState();
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Data Load Methods
  loadReceipt(): void {
    if (this.isAddMode) {
      this.clearReceiptLoading();
      return;
    }

    this.isReceiptContentReady = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'receipt');
    this.receiptService.getReceipt(this.organizationId, this.receiptId).pipe(take(1), finalize(() => this.clearReceiptLoading())).subscribe({
      next: (receipt: ReceiptResponse) => this.applyLoadedReceipt(receipt),
      error: (_err: HttpErrorResponse) => {
        this.toastr.error('The receipt could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }

  applyLoadedReceipt(receipt: ReceiptResponse): void {
    this.receipt = receipt;
    this.activeAgreementLineId = this.normalizeAgreementLineId(receipt.agreementLineId);
    this.activeAgreementLineNotes = this.normalizeAgreementLineNotes(receipt.agreementLineNotes);
    this.applyAgreementLineOverrides();
    this.receiptOfficeInitialized = true;
    this.populateForm(receipt);
    this.syncSelectedPropertyIdFromForm();
    this.syncBankCardOptionsForCurrentContext();
    this.loadSplitAccountsForCurrentOffice();
    this.ensureEditModeBankCardVisible();
    this.isReceiptContentReady = true;
    this.cdr.markForCheck();
    this.tryAutoSaveValidationAttempt();
  }

  loadPropertyCodes(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: (properties) => {
            this.allPropertyOptions = (properties || []).filter(p => !!p.propertyId);
            this.applyPropertyOptionsForCurrentOffice();
            if (this.isAddMode && this.selectedPropertyId && !this.appliedPrefillKey) {
              this.form.patchValue({ propertyIds: [this.selectedPropertyId] });
            } else if (this.showAccountingCompanyPropertyOption && this.shouldDefaultToAccountingCompany() && !this.appliedPrefillKey) {
              this.applyAccountingCompanySelection();
            } else {
              this.form.patchValue({ propertyCode: this.getPropertyCodesDisplay(this.getFormPropertyIds()) });
            }
            this.lastPropertyIdsValue = this.getFormPropertyIds();
            this.updatePropertyRequirementByReceiptType();
            this.refreshDocumentExtractPrefillAfterPropertyOptionsLoaded();
          },
          error: () => {
            this.allPropertyOptions = [];
            this.propertyOptions = [];
            this.toastr.error('The properties could not be loaded. Please try again later, or contact your administrator.', 'Error');
          }
        });
      }
    });
  }

  loadOffices(): void {
    if (!this.organizationId) {
      this.offices = [];
      return;
    }

    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.cdr.markForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.cdr.markForCheck();
      }
    });
  }

  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices || [];
          this.syncBankCardOptionsForCurrentContext();
          this.applyDefaultSplitAccountsForAddMode();
          this.reapplyDocumentExtractPrefillIfNeeded();
          this.cdr.markForCheck();
        });
      },
      error: () => {
        this.accountingOffices = [];
        this.cdr.markForCheck();
      }
    });
  }

  loadVendors(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
          this.cdr.markForCheck();
        });
      },
      error: () => {
        this.cdr.markForCheck();
      }
    });
  }

  syncBankCardOptionsForCurrentContext(): void {
    if (this.isAllOfficesShellScope()) {
      this.loadOrganizationBankCardOptions();
      return;
    }

    const officeId = this.getReceiptOfficeId();
    if (this.showAllOrganizationBankCards) {
      if (officeId) {
        if (!this.bankCardOptions.length) {
          this.loadOfficeBankCardOptions(officeId);
        }
        this.appendOtherOfficeBankCardOptions();
        return;
      }
      this.loadOrganizationBankCardOptions();
      return;
    }

    if (officeId) {
      this.loadOfficeBankCardOptions(officeId);
      return;
    }

    this.bankCardOptions = [];
  }

  resetBankCardsToOfficeScope(): void {
    this.showAllOrganizationBankCards = false;
    if (this.form && !this.shouldPreservePrefillDuringOfficeScopeChange()) {
      this.form.patchValue({ bankCardId: 0 }, { emitEvent: false });
      this.onOverallBankCardChange();
    }
    this.syncBankCardOptionsForCurrentContext();
    this.cdr.markForCheck();
  }

  hasPendingDocumentExtractPrefill(): boolean {
    const prefillKey = (this.prefill?.key || '').trim();
    return !!prefillKey && prefillKey !== this.appliedPrefillKey;
  }

  shouldPreservePrefillDuringOfficeScopeChange(): boolean {
    if (!this.isAddMode) {
      return false;
    }

    if (this.hasPendingDocumentExtractPrefill()) {
      return true;
    }

    if (!this.appliedPrefillKey) {
      return false;
    }

    const bankCardId = Number(this.form.get('bankCardId')?.value ?? 0);
    const vendorId = this.normalizeGuidOrNull(this.form.get('vendorId')?.value);
    const vendorName = (this.form.get('vendorName')?.value || '').toString().trim();
    const amount = this.getReceiptAmountValue();
    const description = (this.form.get('description')?.value || '').toString().trim();
    return bankCardId > 0 || !!vendorId || vendorName.length > 0 || amount > 0 || description.length > 0;
  }

  ensureEditModeBankCardVisible(): void {
    if (this.isAddMode || !this.form) {
      return;
    }

    const selectedBankCardId = Number(this.form.get('bankCardId')?.value ?? 0);
    if (!Number.isFinite(selectedBankCardId) || selectedBankCardId <= 0) {
      return;
    }

    if (this.bankCardOptions.some(option => option.value === selectedBankCardId)) {
      return;
    }

    this.showAllOrganizationBankCards = true;
    this.syncBankCardOptionsForCurrentContext();
  }

  loadBankCardsAndVendors(): void {
    this.syncBankCardOptionsForCurrentContext();
    this.loadSplitAccountsForCurrentOffice();
    this.cdr.markForCheck();
  }

  loadChartOfAccounts(): void {
    if (!this.isAccountingShell) {
      this.expenseAccountOptions = [];
      return;
    }

    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe(() => {
      this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
        this.chartOfAccounts = accounts || [];
        this.loadSplitAccountsForCurrentOffice();
        this.cdr.markForCheck();
      });
    });
  }

  loadSplitAccountsForCurrentOffice(): void {
    if (!this.isAccountingShell) {
      this.expenseAccountOptions = [];
      return;
    }

    const officeId = this.getReceiptOfficeId();
    if (!officeId) {
      this.expenseAccountOptions = [];
      return;
    }

    this.expenseAccountOptions = this.chartOfAccounts
      .filter(account => account.officeId === officeId)
      .map(account => ({
        value: account.accountId,
        label: this.utilityService.getChartOfAccountDropdownLabel(account)
      }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));

    const splitAccountIds = this.splitsFormArray.controls
      .map(control => Number(control.get('chartOfAccountId')?.value ?? 0))
      .filter(accountId => Number.isFinite(accountId) && accountId > 0);
    const fallbackLabels = new Map<number, string>();
    (this.receipt?.splits || []).forEach(split => {
      const accountId = Number(split.chartOfAccountId ?? 0);
      if (accountId > 0 && split.chartOfAccountDisplayName) {
        fallbackLabels.set(accountId, split.chartOfAccountDisplayName.trim());
      }
    });

    splitAccountIds.forEach(accountId => {
      if (this.expenseAccountOptions.some(option => option.value === accountId)) {
        return;
      }
      const fallbackLabel = fallbackLabels.get(accountId) || `Account ${accountId}`;
      this.expenseAccountOptions = [...this.expenseAccountOptions, { value: accountId, label: fallbackLabel }]
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    });

    this.applyDefaultSplitAccountsForAddMode();
  }

  loadOfficeBankCardOptions(officeId: number | null | undefined): void {
    const parsedOfficeId = Number(officeId);
    if (!parsedOfficeId || parsedOfficeId <= 0) {
      this.bankCardOptions = [];
      return;
    }

    const accountingOffice = this.accountingOffices.find(office => Number(office.officeId) === parsedOfficeId) ?? null;
    const bankCards = this.mappingService.mapBankCardsFromResponse(accountingOffice?.bankCards);
    this.bankCardOptions = bankCards
      .filter(card => Number(card.bankCardId) > 0)
      .map(card => ({
        value: Number(card.bankCardId),
        label: this.toBankCardOptionLabel(card)
      }))
      .sort((a, b) => String(a.label).localeCompare(String(b.label), undefined, { sensitivity: 'base' }));
    this.applyPreferredAddModeBankCardOnce();
  }

  loadOrganizationBankCardOptions(): void {
    const byId = new Map<number, SearchableSelectOption<number>>();
    (this.accountingOffices || []).forEach(office => {
      const bankCards = this.mappingService.mapBankCardsFromResponse(office.bankCards);
      bankCards
        .filter(card => Number(card.bankCardId) > 0)
        .forEach(card => {
          const bankCardId = Number(card.bankCardId);
          if (!byId.has(bankCardId)) {
            byId.set(bankCardId, {
              value: bankCardId,
              label: this.toBankCardOptionLabel(card)
            });
          }
        });
    });
    this.bankCardOptions = Array.from(byId.values()).sort((a, b) =>
      String(a.label).localeCompare(String(b.label), undefined, { sensitivity: 'base' })
    );
    this.applyPreferredAddModeBankCardOnce();
  }

  appendOtherOfficeBankCardOptions(): void {
    const currentOfficeId = this.getReceiptOfficeId();
    const existingIds = new Set(this.bankCardOptions.map(option => option.value));
    const additionalOptions: SearchableSelectOption<number>[] = [];

    (this.accountingOffices || []).forEach(office => {
      const officeId = Number(office.officeId);
      if (currentOfficeId && officeId === currentOfficeId) {
        return;
      }

      const bankCards = this.mappingService.mapBankCardsFromResponse(office.bankCards);
      bankCards
        .filter(card => Number(card.bankCardId) > 0)
        .forEach(card => {
          const bankCardId = Number(card.bankCardId);
          if (!existingIds.has(bankCardId)) {
            existingIds.add(bankCardId);
            additionalOptions.push({
              value: bankCardId,
              label: this.toBankCardOptionLabel(card)
            });
          }
        });
    });

    if (additionalOptions.length > 0) {
      this.bankCardOptions = [...this.bankCardOptions, ...additionalOptions];
    }
    this.applyPreferredAddModeBankCardOnce();
  }
  //#endregion

  //#region Receipt File Methods
  openReceiptPicker(fileInput: HTMLInputElement): void {
    if (!this.canChooseReceiptFile()) {
      return;
    }
    fileInput.click();
  }

  showWordReceiptDialog(): void {
    this.dialog.open(ReceiptWordFileDialogComponent, { width: '35rem', panelClass: 'accounting-form-dialog-panel' });
  }

  async onReceiptSelected(event: Event): Promise<void> {
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file || !this.canChooseReceiptFile()) {
      return;
    }
    if (isWordDocumentFile(file)) {
      const inputElement = event.target as HTMLInputElement | null;
      if (inputElement) {
        inputElement.value = '';
      }
      this.showWordReceiptDialog();
      return;
    }

    // Show preview/thumbnail immediately from the selected file first.
    const immediatePreviewDataUrl = await this.readSelectedFilePreviewDataUrl(file);
    if (immediatePreviewDataUrl) {
      this.receiptPreviewDataUrl = immediatePreviewDataUrl;
      this.setReceiptPdfThumbnail(immediatePreviewDataUrl, file.type || '');
      this.receiptFileName = file.name;
      this.hasNewReceiptUpload = true;
      this.receiptFileValidationError = false;
      this.form.patchValue({ receiptPath: '' });
      this.cdr.detectChanges();
    }

    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      this.receiptFileDetails = payload.fileDetails;
      this.receiptPreviewDataUrl = payload.fileDetails.dataUrl;
      this.setReceiptPdfThumbnail(payload.fileDetails.dataUrl, payload.fileDetails.contentType || file.type || '');
      this.receiptFileName = payload.fileDetails.fileName;
      this.hasNewReceiptUpload = true;
      this.noReceiptAvailable = false;
      this.receiptFileValidationError = false;
      this.form.patchValue({ receiptPath: '' });
      this.cdr.detectChanges();
      await this.extractReceiptFromUpload();
    } catch (error) {
      this.receiptFileDetails = null;
      this.receiptPreviewDataUrl = null;
      this.receiptFileName = null;
      this.hasNewReceiptUpload = false;
      this.receiptFileValidationError = true;
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      } else {
        this.toastr.error(`${file.name} could not be uploaded. Please try again, or choose a different file.`, CommonMessage.Error);
      }
      this.cdr.detectChanges();
    }

    const inputElement = event.target as HTMLInputElement | null;
    if (inputElement) {
      inputElement.value = '';
    }
  }

  readSelectedFilePreviewDataUrl(file: File): Promise<string | null> {
    return new Promise(resolve => {
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      } catch {
        resolve(null);
      }
    });
  }

  removeReceipt(): void {
    this.form.patchValue({ receiptPath: null });
    if (this.receipt) {
      this.receipt.receiptPath = null;
      this.receipt.fileDetails = null;
    }
    this.receiptPreviewDataUrl = null;
    this.clearReceiptPdfPreview();
    this.receiptFileName = null;
    this.receiptFileDetails = null;
    this.hasNewReceiptUpload = false;
  }

  applyReceiptFilePreview(fileDetails: FileDetails | null, receiptPath?: string | null): void {
    this.receiptFileDetails = fileDetails;
    this.receiptFileName = fileDetails?.fileName || this.extractFileName(receiptPath || '');
    const previewDataUrl = this.normalizeReceiptPreviewDataUrl(this.resolveReceiptFileDataUrl(fileDetails));
    if (previewDataUrl) {
      this.receiptPreviewDataUrl = previewDataUrl;
      this.refreshReceiptPdfPreview(previewDataUrl);
      this.markViewForCheck();
      return;
    }

    this.receiptPreviewDataUrl = null;
    this.clearReceiptPdfPreview();
    this.receiptFileName = this.extractFileName(receiptPath || '');
  }

  resolveReceiptFileDataUrl(fileDetails: FileDetails | null | undefined): string | null {
    if (!fileDetails?.file && !fileDetails?.dataUrl) {
      return null;
    }

    const dataUrl = (fileDetails.dataUrl || '').trim();
    if (dataUrl) {
      return dataUrl;
    }

    const file = (fileDetails.file || '').trim();
    if (!file) {
      return null;
    }

    if (file.startsWith('data:')) {
      return file;
    }

    const contentType = this.inferReceiptFileContentType(
      fileDetails.fileName,
      fileDetails.contentType,
      file.startsWith('data:') ? file : null
    );
    return `data:${contentType};base64,${file}`;
  }

  inferReceiptFileContentType(
    fileName: string | null | undefined,
    contentType: string | null | undefined,
    dataUrl?: string | null
  ): string {
    const normalizedFileName = (fileName || '').trim().toLowerCase();
    const normalizedContentType = (contentType || '').trim().toLowerCase();
    const normalizedDataUrl = (dataUrl || '').trim().toLowerCase();

    if (normalizedContentType.includes('pdf') || normalizedDataUrl.includes('application/pdf')) {
      return 'application/pdf';
    }

    if (normalizedFileName.endsWith('.pdf')) {
      return 'application/pdf';
    }

    if (normalizedContentType) {
      return normalizedContentType;
    }

    const dataUrlContentType = this.utilityService.getContentTypeFromDataUrl(dataUrl || '');
    if (dataUrlContentType) {
      return dataUrlContentType.toLowerCase();
    }

    return 'application/octet-stream';
  }

  normalizeReceiptPreviewDataUrl(dataUrl: string | null | undefined): string | null {
    const normalizedDataUrl = (dataUrl || '').trim();
    if (!normalizedDataUrl) {
      return null;
    }

    if (!this.receiptPreviewLooksLikePdf(normalizedDataUrl)) {
      return normalizedDataUrl;
    }

    if (normalizedDataUrl.toLowerCase().includes('application/pdf')) {
      return normalizedDataUrl;
    }

    return normalizedDataUrl.replace(/^data:[^;]+/i, 'data:application/pdf');
  }

  receiptPreviewLooksLikePdf(dataUrl: string | null = this.receiptPreviewDataUrl): boolean {
    const normalizedDataUrl = (dataUrl || '').trim().toLowerCase();
    const contentType = this.getReceiptPreviewContentType(dataUrl);
    const fileName = (this.receiptFileName || this.receiptFileDetails?.fileName || '').trim().toLowerCase();
    const pathContentType = this.utilityService.getContentTypeFromPath(this.form?.get('receiptPath')?.value || this.receipt?.receiptPath || '');
    const base64Payload = normalizedDataUrl.includes(',') ? normalizedDataUrl.split(',')[1] : normalizedDataUrl;
    const sniffedContentType = this.utilityService.getContentTypeFromBase64(base64Payload);
    return contentType.includes('pdf')
      || normalizedDataUrl.includes('application/pdf')
      || fileName.endsWith('.pdf')
      || pathContentType === 'application/pdf'
      || sniffedContentType === 'application/pdf'
      || !!this.pdfThumbnailService.decodePdfBytes(dataUrl);
  }

  getReceiptPreviewContentType(dataUrl: string | null = this.receiptPreviewDataUrl): string {
    const previewDataUrl = (dataUrl || '').trim();
    const dataUrlMatch = previewDataUrl.match(/^data:([^;]+);/i);
    const fileName = (this.receiptFileName || this.receiptFileDetails?.fileName || '').trim().toLowerCase();
    const dataUrlType = (dataUrlMatch?.[1] || '').trim().toLowerCase();

    if (fileName.endsWith('.pdf')) {
      return 'application/pdf';
    }

    if (dataUrlType.includes('pdf')) {
      return 'application/pdf';
    }

    if (dataUrlType) {
      return dataUrlType;
    }

    const detailsContentType = (this.receiptFileDetails?.contentType || '').trim().toLowerCase();
    if (detailsContentType.includes('pdf')) {
      return 'application/pdf';
    }

    if (detailsContentType) {
      return detailsContentType;
    }

    return '';
  }

  refreshReceiptPdfPreview(dataUrl: string | null): void {
    this.clearReceiptPdfPreview();
    if (!dataUrl || !this.receiptPreviewLooksLikePdf(dataUrl)) {
      return;
    }

    const normalizedPdfDataUrl = this.pdfThumbnailService.normalizePdfDataUrl(
      this.normalizeReceiptPreviewDataUrl(dataUrl)
    );
    if (!normalizedPdfDataUrl) {
      return;
    }

    const requestId = ++this.receiptPdfThumbnailRequestId;
    this.receiptPdfThumbnailLoading = true;
    this.markViewForCheck();

    void this.pdfThumbnailService.getFirstPageDataUrl(normalizedPdfDataUrl).then(url => {
      if (requestId !== this.receiptPdfThumbnailRequestId) {
        return;
      }

      this.ngZone.run(() => {
        this.receiptPdfThumbnailUrl = url;
        this.receiptPdfThumbnailLoading = false;
        this.cdr.detectChanges();
      });
    }).catch(() => {
      if (requestId !== this.receiptPdfThumbnailRequestId) {
        return;
      }

      this.ngZone.run(() => {
        this.receiptPdfThumbnailLoading = false;
        this.cdr.detectChanges();
      });
    });
  }

  setReceiptPdfThumbnail(dataUrl: string | null, _contentType: string | null): void {
    this.refreshReceiptPdfPreview(dataUrl);
  }

  clearReceiptPdfPreview(): void {
    this.receiptPdfThumbnailUrl = null;
    this.receiptPdfThumbnailLoading = false;
    this.receiptPdfThumbnailRequestId++;
  }

  openReceiptDialog(): void {
    const imageSrc = this.receiptPreviewDataUrl;
    if (!imageSrc) {
      this.toastr.warning('This receipt does not have a file.', 'Receipt');
      return;
    }

    const receiptWindow = window.open('', '_blank');
    if (!receiptWindow) {
      this.toastr.warning('Please allow pop-ups to open receipts in a new tab.', 'Receipt');
      return;
    }

    receiptWindow.document.title = 'Receipt';
    this.renderReceiptInWindow(receiptWindow, imageSrc);
  }

  renderReceiptInWindow(receiptWindow: Window, imageSrc: string): void {
    const isPdf = /^data:application\/pdf/i.test(imageSrc);
    const renderSrc = this.toBlobObjectUrl(imageSrc) ?? imageSrc;
    const receiptDocument = receiptWindow.document;
    receiptDocument.open();
    receiptDocument.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Receipt</title>
          <style>
            html, body { height: 100%; margin: 0; background: #f5f6f8; }
            .receipt-frame { width: 100%; height: 100%; border: 0; background: #fff; }
            .receipt-image-wrap { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
            .receipt-image { max-width: 100%; max-height: 100%; object-fit: contain; }
          </style>
        </head>
        <body>
          ${isPdf
            ? '<iframe id="receipt-frame" class="receipt-frame" title="Receipt PDF"></iframe>'
            : '<div class="receipt-image-wrap"><img id="receipt-image" class="receipt-image" alt="Receipt image" /></div>'}
        </body>
      </html>
    `);
    receiptDocument.close();

    const releaseUrl = () => {
      if (renderSrc.startsWith('blob:')) {
        URL.revokeObjectURL(renderSrc);
      }
    };
    receiptWindow.addEventListener('beforeunload', releaseUrl);

    if (isPdf) {
      const frame = receiptDocument.getElementById('receipt-frame') as HTMLIFrameElement | null;
      if (frame) {
        frame.src = renderSrc;
      }
      return;
    }

    const image = receiptDocument.getElementById('receipt-image') as HTMLImageElement | null;
    if (image) {
      image.src = renderSrc;
      image.addEventListener('load', releaseUrl, { once: true });
      image.addEventListener('error', releaseUrl, { once: true });
    }
  }

  extractFileName(path: string): string | null {
    if (!path) return null;
    const parts = path.split(/[\\/]/);
    return parts.length ? parts[parts.length - 1] : null;
  }

  isReceiptPreviewPdf(): boolean {
    return this.receiptPreviewLooksLikePdf();
  }

  toBlobObjectUrl(src: string): string | null {
    if (!src || !src.startsWith('data:')) {
      return null;
    }
    try {
      const dataUrlParts = src.split(',');
      if (dataUrlParts.length < 2) {
        return null;
      }
      const header = dataUrlParts[0];
      const data = dataUrlParts.slice(1).join(',');
      const mimeMatch = header.match(/^data:([^;]+)/i);
      const mimeType = mimeMatch?.[1] || 'application/octet-stream';
      const isBase64 = /;base64/i.test(header);
      const binaryString = isBase64 ? atob(data) : decodeURIComponent(data);
      const bytes = new Uint8Array(binaryString.length);
      for (let index = 0; index < binaryString.length; index++) {
        bytes[index] = binaryString.charCodeAt(index);
      }
      const blob = new Blob([bytes], { type: mimeType });
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }
  //#endregion

  //#region Accounting Bill Date Methods
  getReceiptAmountValue(): number {
    if (this.amountFocused) {
      const raw = this.sanitizeSignedDecimalInput(this.amountEditValue);
      return parseFloat(raw) || 0;
    }

    const raw = this.sanitizeSignedDecimalInput(this.form.get('amount')?.value?.toString() ?? '');
    return parseFloat(raw) || 0;
  }

  sanitizeSignedDecimalInput(value: string): string {
    if (!value) {
      return '';
    }
    const cleaned = value.replace(/[^0-9.-]/g, '');
    const isNegative = cleaned.startsWith('-');
    const unsigned = cleaned.replace(/-/g, '');
    const parts = unsigned.split('.');
    const numericPortion = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : parts[0];
    return `${isNegative ? '-' : ''}${numericPortion}`;
  }

  getReceiptDateForApi(): string | null {
    const dateValue = this.form.get('receiptDate')?.value;
    return this.utilityService.toDateOnlyJsonString(dateValue);
  }

  resolveDueDateForPayload(receiptDate: string): string {
    if (this.isOverallBillBankCard()) {
      return this.utilityService.toDateOnlyJsonString(this.form.get('dueDate')?.value) ?? receiptDate;
    }
    return receiptDate;
  }

  resolveAccountingPeriodForPayload(receiptDate: string): string {
    if (this.isOverallBillBankCard()) {
      const explicit = this.utilityService.toDateOnlyJsonString(this.form.get('accountingPeriod')?.value);
      if (explicit) {
        return explicit;
      }
      return receiptDate;
    }
    const match = /^(\d{4})-(\d{2})/.exec(receiptDate);
    return match ? `${match[1]}-${match[2]}-01` : receiptDate;
  }

  resolveBillNumberForPayload(): string | null {
    if (!this.isOverallBillBankCard() && this.shellContext !== 'maintenance') {
      return null;
    }
    const billNumber = (this.form.get('billNumber')?.value || '').toString().trim();
    return billNumber.length > 0 ? billNumber : null;
  }

  setupAccountingBillDateHandlers(): void {
    this.form.get('receiptDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(receiptDateValue => {
      if (!this.isAccountingShell) {
        return;
      }
      if (this.showAccountingBillFields) {
        this.applyCalculatedDueDate();
      }
      if (!this.isAddMode) {
        return;
      }
      const parsedReceiptDate = this.utilityService.parseCalendarDateInput(receiptDateValue);
      if (!parsedReceiptDate) {
        return;
      }
      parsedReceiptDate.setHours(0, 0, 0, 0);
      this.form.get('accountingPeriod')?.setValue(new Date(parsedReceiptDate.getTime()), { emitEvent: false });
    });
  }

  setupHeaderToInitialSplitSyncHandlers(): void {
    this.form.get('description')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (!this.isAddMode) {
        return;
      }
      this.syncInitialSplitWithOverallIfNeeded();
    });
  }

  setupVendorSelectionHandlers(): void {
    this.form.get('vendorId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(value => {
      if (this.newContactDialogService.isNewContactOptionValue(value, EntityType.Vendor)) {
        this.form.patchValue({ vendorId: null, vendorName: null }, { emitEvent: false });
        this.openNewVendorContactDialog();
        return;
      }
      if (this.showAccountingBillFields) {
        this.applyCalculatedDueDate();
      }
    });
  }

  calculateDueDateFromPaymentTerms(
    receiptDate: Date | null | undefined,
    paymentTermsId: number | null | undefined
  ): Date | null {
    const parsedReceiptDate = this.utilityService.parseCalendarDateInput(receiptDate);
    if (!parsedReceiptDate) {
      return null;
    }
    parsedReceiptDate.setHours(0, 0, 0, 0);
    const dueDate = new Date(parsedReceiptDate.getTime());
    dueDate.setDate(dueDate.getDate() + getPaymentTermDays(paymentTermsId));
    return dueDate;
  }

  getSelectedVendorPaymentTermsId(): number | null {
    const vendorId = (this.form.get('vendorId')?.value || '').toString().trim();
    if (!vendorId) {
      return null;
    }
    const vendor = this.contacts.find(contact => String(contact.contactId || '').trim() === vendorId);
    return vendor?.paymentTermsId ?? null;
  }

  applyCalculatedDueDate(): void {
    if (!this.showAccountingBillFields) {
      return;
    }
    // Respect an explicitly populated due date; only derive from terms when empty.
    if (this.utilityService.toDateOnlyJsonString(this.form.get('dueDate')?.value)) {
      return;
    }
    const dueDate = this.calculateDueDateFromPaymentTerms(
      this.form.get('receiptDate')?.value,
      this.getSelectedVendorPaymentTermsId()
    );
    if (!dueDate) {
      return;
    }
    this.form.get('dueDate')?.setValue(dueDate, { emitEvent: false });
  }

  normalizeReceiptDate(value: string | null | undefined): string | null {
    return this.utilityService.toDateOnlyJsonString(value);
  }

  normalizeGuidOrNull(value: unknown): string | null {
    const normalized = (value || '').toString().trim();
    if (!normalized) {
      return null;
    }
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)
      ? normalized
      : null;
  }

  getReceiptDateControlValue(value: string | null | undefined): Date {
    return this.utilityService.parseCalendarDateInput(value) ?? new Date();
  }
  //#endregion

  //#region Form Response Methods
  onAmountKeydown(event: Event): void {
    this.formatter.formatDecimalOnEnter(event as KeyboardEvent, this.form.get('amount'));
  }

  getAmountDisplay(): string {
    if (this.amountFocused) {
      return this.amountEditValue;
    }
    const raw = this.sanitizeSignedDecimalInput(this.form.get('amount')?.value?.toString() ?? '');
    const num = parseFloat(raw) || 0;
    return this.amountCurrencySymbol + this.formatter.currency(num);
  }

  onAmountFocus(event: Event): void {
    const control = this.form.get('amount');
    const current = this.sanitizeSignedDecimalInput(control?.value?.toString() ?? '');
    this.amountEditValue = current || '';
    this.amountFocused = true;
    setTimeout(() => (event.target as HTMLInputElement)?.select(), 0);
  }

  onAmountBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = this.sanitizeSignedDecimalInput(input?.value ?? '');
    const num = parseFloat(raw) || 0;
    const formatted = num.toFixed(2);
    const control = this.form.get('amount');
    control?.setValue(formatted, { emitEvent: false });
    control?.markAsTouched();
    this.syncInitialSplitWithOverallIfNeeded();
    this.amountFocused = false;
    this.amountEditValue = '';
  }

  onAmountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input?.value ?? '';
    this.amountEditValue = this.sanitizeSignedDecimalInput(value);
    this.form.get('amount')?.setValue(this.amountEditValue, { emitEvent: false });
    if (this.isAddMode) {
      this.syncInitialSplitWithOverallIfNeeded();
    }
  }

  onOverallDescriptionBlur(): void {
    this.syncInitialSplitWithOverallIfNeeded();
  }
  //#endregion

  //#region Split Response Methods
  getSplitAmountDisplay(index: number): string {
    const amountControl = this.splitsFormArray.at(index)?.get('amount');
    const raw = this.sanitizeSignedDecimalInput(amountControl?.value?.toString() ?? '');
    if (this.focusedSplitAmountIndex === index) {
      return this.splitAmountEditValue;
    }
    const num = parseFloat(raw) || 0;
    return this.amountCurrencySymbol + this.formatter.currency(num);
  }

  onSplitAmountFocus(event: Event, index: number): void {
    const amountControl = this.splitsFormArray.at(index)?.get('amount');
    const current = this.sanitizeSignedDecimalInput(amountControl?.value?.toString() ?? '');
    this.focusedSplitAmountIndex = index;
    this.splitAmountEditValue = current || '';
    setTimeout(() => (event.target as HTMLInputElement)?.select(), 0);
  }

  onSplitAmountInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const value = input?.value ?? '';
    this.splitAmountEditValue = this.sanitizeSignedDecimalInput(value);
    const amountControl = this.splitsFormArray.at(index)?.get('amount');
    amountControl?.setValue(this.splitAmountEditValue, { emitEvent: false });
  }

  onSplitAmountBlur(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const raw = this.sanitizeSignedDecimalInput(input?.value ?? '');
    const num = parseFloat(raw) || 0;
    const formatted = num.toFixed(2);
    const amountControl = this.splitsFormArray.at(index)?.get('amount');
    amountControl?.setValue(formatted, { emitEvent: false });
    amountControl?.markAsTouched();
    if (this.focusedSplitAmountIndex === index) {
      this.focusedSplitAmountIndex = null;
      this.splitAmountEditValue = '';
    }
  }

  onSplitAmountKeydown(event: Event, index: number): void {
    const amountControl = this.splitsFormArray.at(index)?.get('amount');
    this.formatter.formatDecimalOnEnter(event as KeyboardEvent, amountControl);
  }

  //#region Currency Methods
  /** A saved bill entered in another currency: stored in USD with its original amounts and rate. */
  get isConvertedReceipt(): boolean {
    return !!this.receipt?.receiptId && Number(this.receipt?.exchangeRate || 0) > 0 && Number(this.receipt?.currencyId ?? Currency.Usd) !== Currency.Usd;
  }

  /** An unpaid converted bill whose currency was changed: its amounts are taken as the new currency, at today's rate. */
  get isReceiptCurrencyChanged(): boolean {
    return this.isConvertedReceipt && this.getFormCurrencyId() !== Number(this.receipt?.currencyId ?? Currency.Usd);
  }

  get isConvertedReceiptPaid(): boolean {
    return this.isConvertedReceipt && this.hasAppliedPayment;
  }

  /** A bill with a payment applied. A card receipt is paid by the card when it's saved, which doesn't lock it. */
  get hasAppliedPayment(): boolean {
    return Number(this.receipt?.paidAmount || 0) !== 0 && Number(this.receipt?.bankCardId ?? 0) <= 0;
  }

  /** Converted bills are edited in their own currency: amounts are read-only in USD view. */
  get areReceiptAmountsReadOnly(): boolean {
    return this.isConvertedReceipt && this.showInUsd;
  }

  /** Bills and card receipts can be entered in another currency; a bill's currency is locked once a payment is applied. */
  get isReceiptCurrencyEditable(): boolean {
    return !this.hasAppliedPayment;
  }

  get showReceiptCurrencyField(): boolean {
    return true;
  }

  getFormCurrencyId(): number {
    const currencyId = Number(this.form?.get('currencyId')?.value ?? Currency.Usd);
    return Number.isFinite(currencyId) ? currencyId : Currency.Usd;
  }

  get amountCurrencyId(): number {
    if (this.isConvertedReceipt) {
      return this.showInUsd ? Currency.Usd : this.getFormCurrencyId();
    }
    return this.getFormCurrencyId();
  }

  get amountCurrencySymbol(): string {
    return getCurrencySymbol(this.amountCurrencyId);
  }

  get receiptExchangeRateDisplay(): string {
    if (!this.isConvertedReceipt) {
      return '';
    }
    const rate = Number(this.receipt?.exchangeRate || 0);
    const rateText = rate >= 1 ? rate.toFixed(4) : String(Number(rate.toPrecision(4)));
    return `1 ${this.currencyCodeFor(this.receipt?.currencyId)} = ${rateText} USD${this.formatRateDate(this.receipt?.exchangeRateDate) ? ', ' + this.formatRateDate(this.receipt?.exchangeRateDate) : ''}`;
  }

  currencyCodeFor(currencyId: number | null | undefined): string {
    return getCurrency(currencyId ?? Currency.Usd).substring(0, 3) || 'USD';
  }

  formatRateDate(value: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  }

  onReceiptCurrencyChange(value: string | number | null | undefined): void {
    const currencyId = Number(value ?? Currency.Usd);
    this.form.patchValue({ currencyId: Number.isFinite(currencyId) ? currencyId : Currency.Usd }, { emitEvent: false });
    this.form.markAsDirty();
    this.resetConversionEntry();
    // A new currency on a converted bill, or any foreign currency on an unconverted one, starts from today's rate.
    if (this.isReceiptCurrencyChanged || !this.isConvertedReceipt) {
      this.loadTodayExchangeRate();
    }
    this.cdr.markForCheck();
  }

  //#region Exchange Rate Entry
  get showConversionFields(): boolean {
    return this.getFormCurrencyId() !== Currency.Usd;
  }

  /** The rate and USD amount follow the bank until a payment is applied to a bill (editing the payment re-rates it). */
  get isConversionEditable(): boolean {
    return !this.hasAppliedPayment;
  }

  /** Uses a new rate: entered, refreshed, or (for a new conversion) today's. A converted bill keeps its saved rate otherwise. */
  get usesNewExchangeRate(): boolean {
    return this.enteredExchangeRate != null || this.enteredUsdAmount != null || !this.isConvertedReceipt || this.isReceiptCurrencyChanged;
  }

  get conversionNativeTotal(): number {
    return this.getNativeAmounts().amount;
  }

  get displayedExchangeRate(): number | null {
    if (this.enteredUsdAmount != null) {
      const nativeTotal = this.conversionNativeTotal;
      return nativeTotal > 0 ? this.enteredUsdAmount / nativeTotal : null;
    }
    if (this.enteredExchangeRate != null) {
      return this.enteredExchangeRate;
    }
    if (this.isConvertedReceipt && !this.isReceiptCurrencyChanged) {
      return Number(this.receipt?.exchangeRate || 0) || null;
    }
    return this.todayExchangeRate;
  }

  get displayedUsdAmount(): number | null {
    if (this.enteredUsdAmount != null) {
      return this.enteredUsdAmount;
    }
    const rate = this.displayedExchangeRate;
    if (rate == null) {
      return null;
    }
    if (this.isConvertedReceipt && !this.usesNewExchangeRate && !this.haveNativeAmountsChanged()) {
      return Number(this.receipt?.amount || 0);
    }
    return Math.round(this.conversionNativeTotal * rate * 100) / 100;
  }

  getExchangeRateDisplay(): string {
    if (this.rateEditValue != null) {
      return this.rateEditValue;
    }
    const rate = this.displayedExchangeRate;
    return rate == null ? '' : String(Number(rate.toFixed(6)));
  }

  getUsdAmountDisplay(): string {
    if (this.usdAmountEditValue != null) {
      return this.usdAmountEditValue;
    }
    const usd = this.displayedUsdAmount;
    return usd == null ? '' : '$' + this.formatter.currency(usd);
  }

  onExchangeRateFocus(event: Event): void {
    const rate = this.displayedExchangeRate;
    this.rateEditValue = rate == null ? '' : String(Number(rate.toFixed(12)));
    setTimeout(() => (event.target as HTMLInputElement)?.select(), 0);
  }

  onExchangeRateInput(event: Event): void {
    this.rateEditValue = ((event.target as HTMLInputElement)?.value ?? '').replace(/[^0-9.]/g, '');
  }

  onExchangeRateBlur(): void {
    const rate = parseFloat(this.rateEditValue ?? '');
    const changed = Number.isFinite(rate) && rate > 0 && Math.abs(rate - Number(this.displayedExchangeRate ?? 0)) > 0.000000000001;
    if (changed) {
      this.enteredExchangeRate = rate;
      this.enteredUsdAmount = null;
      this.form.markAsDirty();
    }
    this.rateEditValue = null;
    this.cdr.markForCheck();
  }

  onUsdAmountFocus(event: Event): void {
    const usd = this.displayedUsdAmount;
    this.usdAmountEditValue = usd == null ? '' : usd.toFixed(2);
    setTimeout(() => (event.target as HTMLInputElement)?.select(), 0);
  }

  onUsdAmountInput(event: Event): void {
    this.usdAmountEditValue = this.sanitizeSignedDecimalInput((event.target as HTMLInputElement)?.value ?? '');
  }

  onUsdAmountBlur(): void {
    const usd = Math.round((parseFloat(this.usdAmountEditValue ?? '') || 0) * 100) / 100;
    const changed = usd > 0 && Math.abs(usd - Number(this.displayedUsdAmount ?? 0)) >= 0.005;
    if (changed) {
      this.enteredUsdAmount = usd;
      this.enteredExchangeRate = null;
      this.form.markAsDirty();
    }
    this.usdAmountEditValue = null;
    this.cdr.markForCheck();
  }

  onRefreshExchangeRateClick(): void {
    this.loadTodayExchangeRate(true);
  }

  /** Today's rate for the form's currency (a fresh call). As an entry it replaces the rate shown. */
  loadTodayExchangeRate(asEntry = false): void {
    const currencyId = this.getFormCurrencyId();
    if (currencyId === Currency.Usd) {
      return;
    }
    this.currencyDisplayService.getRateToUsd(currencyId).pipe(take(1), takeUntil(this.destroy$)).subscribe(rate => {
      if (rate == null) {
        this.toastr.warning(`Today's ${this.currencyCodeFor(currencyId)} to USD rate could not be loaded. Please enter the bank's rate, or it will be looked up again when you save.`, 'Exchange Rate');
        return;
      }
      if (this.getFormCurrencyId() !== currencyId) {
        return;
      }
      this.todayExchangeRate = rate;
      if (asEntry) {
        this.enteredExchangeRate = rate;
        this.enteredUsdAmount = null;
        this.form.markAsDirty();
      }
      this.cdr.markForCheck();
    });
  }

  resetConversionEntry(): void {
    this.enteredExchangeRate = null;
    this.enteredUsdAmount = null;
    this.todayExchangeRate = null;
    this.rateEditValue = null;
    this.usdAmountEditValue = null;
  }

  /** Sends the rate or USD amount from the bank; nothing when a converted bill keeps its saved rate. */
  applyRateEntryToPayload(payload: ReceiptRequest): void {
    if (payload.currencyId === Currency.Usd || !this.usesNewExchangeRate) {
      return;
    }
    if (this.enteredUsdAmount != null) {
      payload.usdAmount = this.enteredUsdAmount;
      return;
    }
    const rate = this.displayedExchangeRate;
    if (rate != null && rate > 0) {
      payload.exchangeRate = rate;
    }
  }
  //#endregion

  onShowInUsdToggleChange(showInUsd: boolean): void {
    this.currencyDisplayService.setShowInUsd(showInUsd);
  }

  /** The bill's amounts as the form shows them: its own currency for converted bills, unless ShowUSD is on. */
  toFormDisplayReceipt(receipt: ReceiptResponse): ReceiptResponse {
    const isConverted = !!receipt?.receiptId && Number(receipt?.exchangeRate || 0) > 0 && Number(receipt?.currencyId ?? Currency.Usd) !== Currency.Usd;
    if (!isConverted || this.showInUsd) {
      return receipt;
    }
    return {
      ...receipt,
      amount: this.toNativeAmount(receipt.amount, receipt.foreignAmount, receipt.exchangeRate),
      splits: (receipt.splits || []).map(split => ({ ...split, amount: this.toNativeAmount(split.amount, split.foreignAmount, receipt.exchangeRate) }))
    };
  }

  toNativeAmount(usdAmount: number | null | undefined, foreignAmount: number | null | undefined, exchangeRate: number | null | undefined): number {
    if (foreignAmount != null) {
      return Number(foreignAmount);
    }
    return Math.round((Number(usdAmount || 0) / Number(exchangeRate || 1)) * 100) / 100;
  }

  readFormAmount(control: AbstractControl | null | undefined): number {
    return parseFloat(this.sanitizeSignedDecimalInput(control?.value?.toString() ?? '')) || 0;
  }

  /** The amounts in the bill's own currency: the form in native view, the kept copy in USD view, or the saved ones. */
  getNativeAmounts(): { amount: number; splits: number[] } {
    if (!this.showInUsd || !this.isConvertedReceipt) {
      return {
        amount: this.readFormAmount(this.form.get('amount')),
        splits: this.splitsFormArray.controls.map(control => this.readFormAmount(control.get('amount')))
      };
    }
    if (this.nativeAmountsCache) {
      return this.nativeAmountsCache;
    }
    const savedSplits = this.receipt?.splits || [];
    return {
      amount: this.toNativeAmount(this.receipt?.amount, this.receipt?.foreignAmount, this.receipt?.exchangeRate),
      splits: this.splitsFormArray.controls.map(control => {
        const saved = savedSplits.find(split => Number(split.receiptSplitId || 0) > 0 && split.receiptSplitId === control.get('receiptSplitId')?.value);
        return saved
          ? this.toNativeAmount(saved.amount, saved.foreignAmount, this.receipt?.exchangeRate)
          : this.toNativeAmount(this.readFormAmount(control.get('amount')), null, this.receipt?.exchangeRate);
      })
    };
  }

  haveNativeAmountsChanged(): boolean {
    return this.haveNativeAmountsChangedFrom(this.getNativeAmounts());
  }

  /** Bills are sent in their own currency; the API converts to USD (journal entries and payments are USD only). */
  applyCurrencyToPayload(payload: ReceiptRequest): void {
    payload.currencyId = this.getFormCurrencyId();
    if (!this.isConvertedReceipt) {
      return;
    }
    const native = this.getNativeAmounts();
    payload.foreignAmount = native.amount;
    payload.splits = payload.splits.map((split, index) => ({ ...split, foreignAmount: native.splits[index] ?? null }));
  }

  /** Switches a converted bill between its own currency and USD, keeping unsaved native edits. */
  onShowInUsdChanged(showInUsd: boolean): void {
    if (this.showInUsd === showInUsd) {
      return;
    }
    if (!this.isConvertedReceipt || !this.form) {
      this.showInUsd = showInUsd;
      this.cdr.markForCheck();
      return;
    }
    const native = this.getNativeAmounts();
    this.showInUsd = showInUsd;
    const exchangeRate = Number(this.receipt?.exchangeRate || 1);
    const savedSplits = this.receipt?.splits || [];
    if (showInUsd) {
      this.nativeAmountsCache = native;
      const unchanged = !this.haveNativeAmountsChangedFrom(native);
      this.form.get('amount')?.setValue((unchanged ? Number(this.receipt?.amount || 0) : Math.round(native.amount * exchangeRate * 100) / 100).toFixed(2), { emitEvent: false });
      this.splitsFormArray.controls.forEach((control, index) => {
        const saved = savedSplits.find(split => split.receiptSplitId === control.get('receiptSplitId')?.value);
        const savedNative = saved ? this.toNativeAmount(saved.amount, saved.foreignAmount, exchangeRate) : null;
        const usd = saved && savedNative != null && Math.abs(savedNative - native.splits[index]) < 0.005
          ? Number(saved.amount)
          : Math.round(native.splits[index] * exchangeRate * 100) / 100;
        control.get('amount')?.setValue(usd.toFixed(2), { emitEvent: false });
      });
    } else {
      this.nativeAmountsCache = null;
      this.form.get('amount')?.setValue(native.amount.toFixed(2), { emitEvent: false });
      this.splitsFormArray.controls.forEach((control, index) => control.get('amount')?.setValue((native.splits[index] ?? 0).toFixed(2), { emitEvent: false }));
    }
    this.cdr.markForCheck();
  }

  haveNativeAmountsChangedFrom(native: { amount: number; splits: number[] }): boolean {
    const savedSplits = this.receipt?.splits || [];
    if (Math.abs(native.amount - this.toNativeAmount(this.receipt?.amount, this.receipt?.foreignAmount, this.receipt?.exchangeRate)) >= 0.005 || native.splits.length !== savedSplits.length) {
      return true;
    }
    return this.splitsFormArray.controls.some((control, index) => {
      const saved = savedSplits.find(split => split.receiptSplitId === control.get('receiptSplitId')?.value);
      return !saved || Math.abs(native.splits[index] - this.toNativeAmount(saved.amount, saved.foreignAmount, this.receipt?.exchangeRate)) >= 0.005;
    });
  }
  //#endregion

  get splitsFormArray(): FormArray {
    return this.form.get('splits') as FormArray;
  }

  onSplitAccountSelectionChange(splitIndex: number, value: string | number | null | undefined): void {
    const parsed = Number(value ?? 0);
    const accountId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    const row = this.splitsFormArray.at(splitIndex);
    if (this.isNonExpenseReceiptType(row?.get('receiptTypeId')?.value)) {
      row?.get('chartOfAccountId')?.setValue(null);
      row?.get('chartOfAccountId')?.markAsTouched();
      this.manualSplitAccountIndexes.delete(splitIndex);
      this.cdr.markForCheck();
      return;
    }
    row?.get('chartOfAccountId')?.setValue(accountId);
    row?.get('chartOfAccountId')?.markAsTouched();
    this.markSplitAccountAsManual(splitIndex);
    this.cdr.markForCheck();
  }

  onSplitReceiptTypeChange(splitIndex: number, selectedReceiptTypeId?: number | string | null): void {
    const row = this.splitsFormArray.at(splitIndex);
    if (!row) {
      return;
    }

    let receiptTypeId = row.get('receiptTypeId')?.value;
    if (selectedReceiptTypeId !== undefined && selectedReceiptTypeId !== null && selectedReceiptTypeId !== '') {
      const parsedReceiptTypeId = Number(selectedReceiptTypeId);
      if (Number.isFinite(parsedReceiptTypeId)) {
        receiptTypeId = parsedReceiptTypeId;
        row.get('receiptTypeId')?.setValue(parsedReceiptTypeId, { emitEvent: false });
      }
    }

    this.applyDefaultSplitAccountFromReceiptType(splitIndex, true, receiptTypeId);
    if (this.isNonExpenseReceiptType(row.get('receiptTypeId')?.value)) {
      row.get('chartOfAccountId')?.setValue(null, { emitEvent: false });
    }
    this.manualSplitAccountIndexes.delete(splitIndex);
    this.updateSplitLineAccountValidators();
    this.updateSplitLinePropertyValidators();
    this.updatePropertyRequirementByReceiptType();
    this.syncSplitPropertiesToPrefilledCompanySelection();
    if (this.tracksExplicitPropertySelection) {
      this.splitPropertyExplicitlySelected.delete(splitIndex);
    }
    this.refreshSplitWorkOrderDisplay(splitIndex);
    this.cdr.detectChanges();
  }

  refreshSplitWorkOrderDisplay(splitIndex: number): void {
    const row = this.splitsFormArray.at(splitIndex) as FormGroup | null;
    if (!row) {
      return;
    }
    const workOrderCode = String(row.get('workOrderCode')?.value ?? row.get('workOrder')?.value ?? '').trim();
    const display = this.mappingService.resolveReceiptSplitWorkOrderDisplay({
      receiptTypeId: Number(row.get('receiptTypeId')?.value ?? 0),
      workOrderId: row.get('workOrderId')?.value,
      workOrderCode,
      workOrder: workOrderCode
    }, { isUtility: this.getReceiptIsUtilityValue() });
    row.get('workOrder')?.setValue(display);
  }

  refreshAllSplitWorkOrderDisplays(): void {
    for (let index = 0; index < this.splitsFormArray.length; index++) {
      this.refreshSplitWorkOrderDisplay(index);
    }
  }

  getReceiptIsUtilityValue(): boolean {
    return this.form.get('isUtility')?.value === true;
  }

  setupIsUtilityDisplayHandlers(): void {
    this.form.get('isUtility')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshAllSplitWorkOrderDisplays();
    });
  }

  getAccountingOfficeForReceiptOffice(): AccountingOfficeResponse | null {
    const officeId = this.getReceiptOfficeId();
    if (!officeId) {
      return null;
    }
    return (this.accountingOffices || []).find(office => office.officeId === officeId) ?? null;
  }

  normalizeOptionalAccountId(value: number | null | undefined): number | null {
    const accountId = Number(value ?? 0);
    return Number.isFinite(accountId) && accountId > 0 ? accountId : null;
  }

  isNonExpenseReceiptType(receiptTypeId: number | null | undefined): boolean {
    return Number(receiptTypeId) === ReceiptType.NonExpense;
  }

  isNonExpenseSplit(splitGroup: AbstractControl | null | undefined): boolean {
    if (!splitGroup) {
      return false;
    }
    return this.isNonExpenseReceiptType((splitGroup as FormGroup).get('receiptTypeId')?.value);
  }

  clearManualSplitAccountOverrides(): void {
    this.manualSplitAccountIndexes.clear();
  }

  markSplitAccountAsManual(splitIndex: number): void {
    this.manualSplitAccountIndexes.add(splitIndex);
  }

  shiftManualSplitAccountIndexesAfterRemove(removedIndex: number): void {
    const nextManualSplitAccountIndexes = new Set<number>();
    this.manualSplitAccountIndexes.forEach(index => {
      if (index < removedIndex) {
        nextManualSplitAccountIndexes.add(index);
      } else if (index > removedIndex) {
        nextManualSplitAccountIndexes.add(index - 1);
      }
    });
    this.manualSplitAccountIndexes = nextManualSplitAccountIndexes;
  }

  resolveDefaultChartOfAccountIdForReceiptType(receiptTypeId: number | null | undefined): number | null {
    const accountingOffice = this.getAccountingOfficeForReceiptOffice();
    if (!accountingOffice) {
      return null;
    }

    switch (Number(receiptTypeId)) {
      case ReceiptType.NonExpense:
        return null;
      case ReceiptType.Tenant:
        return this.normalizeOptionalAccountId(accountingOffice.defaultTenantExpAccountId);
      case ReceiptType.Owner:
        return this.normalizeOptionalAccountId(accountingOffice.defaultOwnerExpAccountId);
      case ReceiptType.Company:
        return this.normalizeOptionalAccountId(accountingOffice.defaultCompanyExpAccountId);
      case ReceiptType.Departure:
        return this.normalizeOptionalAccountId(accountingOffice.defaultDepartureExpAccountId);
      default:
        return null;
    }
  }

  applyDefaultSplitAccountFromReceiptType(splitIndex: number, force = false, receiptTypeId?: number | null): void {
    const row = this.splitsFormArray.at(splitIndex);
    if (!row) {
      return;
    }

    const currentAccountId = Number(row.get('chartOfAccountId')?.value ?? 0);
    if (!force && Number.isFinite(currentAccountId) && currentAccountId > 0) {
      return;
    }

    const accountId = this.resolveDefaultChartOfAccountIdForReceiptType(receiptTypeId ?? row.get('receiptTypeId')?.value);
    if (!accountId) {
      if (force) {
        row.get('chartOfAccountId')?.setValue(null, { emitEvent: false });
        this.cdr.markForCheck();
      }
      return;
    }

    row.get('chartOfAccountId')?.setValue(accountId, { emitEvent: false });
    this.cdr.markForCheck();
  }

  applyDefaultSplitAccountsForAddMode(): void {
    for (let splitIndex = 0; splitIndex < this.splitsFormArray.length; splitIndex++) {
      const row = this.splitsFormArray.at(splitIndex);
      const currentAccountId = Number(row?.get('chartOfAccountId')?.value ?? 0);
      if (Number.isFinite(currentAccountId) && currentAccountId > 0) {
        continue;
      }

      this.applyDefaultSplitAccountFromReceiptType(splitIndex);
    }
  }

  addSplitLine(): void {
    this.splitsFormArray.push(this.createSplitFormGroup());
    this.updateSplitLineAccountValidators();
    this.updateSplitLinePropertyValidators();
    this.applyDefaultSplitAccountFromReceiptType(this.splitsFormArray.length - 1);
    this.syncSplitPropertiesToPrefilledCompanySelection();
    this.applyBillDescriptionToAllSplitLines();
  }

  removeSplitLine(index: number): void {
    if (this.splitsFormArray.length <= 1 || index < 0 || index >= this.splitsFormArray.length) {
      return;
    }
    this.shiftManualSplitAccountIndexesAfterRemove(index);
    this.reindexSplitPropertyExplicitSelection(index);
    this.splitsFormArray.removeAt(index);
    if (this.focusedSplitAmountIndex !== null) {
      if (this.focusedSplitAmountIndex === index) {
        this.focusedSplitAmountIndex = null;
        this.splitAmountEditValue = '';
      } else if (this.focusedSplitAmountIndex > index) {
        this.focusedSplitAmountIndex = this.focusedSplitAmountIndex - 1;
      }
    }
    this.ensureAtLeastOneSplit();
  }

  getDisplayedSplitTotal(): number {
    return this.getSplitTotalAmount(this.getPayloadSplitsFromForm());
  }

  isDisplayedSplitTotalInvalid(): boolean {
    return this.utilityService.isSplitTotalOutOfBalanceWithDocumentAmount(
      this.getDisplayedSplitTotal(),
      this.getReceiptAmountValue()
    );
  }

  createSplitFormGroup(split?: Partial<Split>): FormGroup {
    const amount = Number(split?.amount);
    const normalizedReceiptTypeId = split?.receiptTypeId
      ?? (this.isAccountingCompanySelected() || (this.isAccountingShell && this.isAddMode) ? ReceiptType.Company : ReceiptType.Tenant);
    const normalizedWorkOrderCode = (split?.workOrderCode || split?.workOrder || '').trim();
    const workOrderDisplay = this.mappingService.resolveReceiptSplitWorkOrderDisplay({
      receiptTypeId: normalizedReceiptTypeId,
      workOrderId: split?.workOrderId ?? null,
      workOrderCode: normalizedWorkOrderCode,
      workOrder: normalizedWorkOrderCode
    }, { isUtility: this.getReceiptIsUtilityValue() });
    const rawSplit = split as (Partial<Split> & Record<string, unknown>) | undefined;
    const normalizedPropertyId = this.normalizeSplitPropertyId(
      split?.propertyId
      ?? (rawSplit?.['PropertyId'] as string | null | undefined)
      ?? null
    );
    const isFirstSplitOnAccountingCreate = this.isAccountingShell && this.isAddMode && !split && this.splitsFormArray.length === 0;
    const isNewSplitLine = split === undefined;
    const resolvedPropertyId = isFirstSplitOnAccountingCreate
      ? null
      : (isNewSplitLine
        ? (normalizedPropertyId ?? this.getDefaultSplitPropertyId())
        : normalizedPropertyId);
    const normalizedChartOfAccountId = Number(
      rawSplit?.chartOfAccountId
      ?? rawSplit?.['ChartOfAccountId']
      ?? 0
    );
    const isNonExpenseSplit = this.isNonExpenseReceiptType(normalizedReceiptTypeId);
    const resolvedChartOfAccountId = Number.isFinite(normalizedChartOfAccountId) && normalizedChartOfAccountId > 0
      ? (isNonExpenseSplit ? null : normalizedChartOfAccountId)
      : (isNonExpenseSplit ? null : this.resolveDefaultChartOfAccountIdForReceiptType(normalizedReceiptTypeId));
    return this.fb.group({
      receiptSplitId: new FormControl(split?.receiptSplitId ?? null),
      amount: new FormControl(Number.isFinite(amount) ? amount.toFixed(2) : '', [Validators.required]),
      description: new FormControl(this.resolveSplitDescriptionFromSplit(split), [Validators.required]),
      propertyId: new FormControl<string | null>(resolvedPropertyId),
      workOrderId: new FormControl(split?.workOrderId ?? null),
      workOrderCode: new FormControl(normalizedWorkOrderCode),
      workOrder: new FormControl(workOrderDisplay),
      chartOfAccountId: new FormControl(resolvedChartOfAccountId),
      agreementLineId: new FormControl<number | null>(Number(split?.agreementLineId) > 0 ? Number(split?.agreementLineId) : null),
      receiptTypeId: new FormControl(normalizedReceiptTypeId, [Validators.required])
    });
  }

  validateRequiredSplitFields(): string | null {
    for (let i = 0; i < this.splitsFormArray.length; i++) {
      const row = this.splitsFormArray.at(i) as FormGroup;
      row.markAllAsTouched();

      const amountRaw = this.sanitizeSignedDecimalInput(row.get('amount')?.value?.toString() ?? '').trim();
      const description = (row.get('description')?.value || '').trim();
      const receiptTypeId = row.get('receiptTypeId')?.value;

      if (!amountRaw) return `Split line ${i + 1}: Amount is required.`;
      if (!description) return `Split line ${i + 1}: Description is required.`;
      if (receiptTypeId === null || receiptTypeId === undefined || receiptTypeId === '') return `Split line ${i + 1}: Type is required.`;
      if (!this.isSplitPropertyValid(row)) {
        const propertyControl = row.get('propertyId');
        propertyControl?.setErrors({ required: true });
        propertyControl?.markAsTouched();
        return this.getSplitPropertyValidationErrorMessage(row, i + 1);
      }
      row.get('propertyId')?.setErrors(null);
      if (this.showSplitAccountColumn) {
        const chartOfAccountId = Number(row.get('chartOfAccountId')?.value ?? 0);
        const isNonExpense = this.isNonExpenseReceiptType(receiptTypeId);
        if (!isNonExpense && (!Number.isFinite(chartOfAccountId) || chartOfAccountId <= 0)) {
          return `Split line ${i + 1}: Account is required.`;
        }
      }
    }

    return null;
  }

  isSplitPropertyValid(row: FormGroup): boolean {
    const rawPropertyId = row.get('propertyId')?.value;
    if (this.normalizeSplitPropertyId(rawPropertyId)) {
      return true;
    }

    return isReceiptCompanyPropertyId(rawPropertyId);
  }

  get tracksExplicitPropertySelection(): boolean {
    return false;
  }

  shouldRequireExplicitPropertySelectionForSave(): boolean {
    return false;
  }

  shouldRequireExplicitPropertySelectionForPromote(): boolean {
    return this.shouldRequireExplicitPropertySelectionForSave();
  }

  markExplicitPropertySelectionFromFormIfPresent(): void {
    if (!this.tracksExplicitPropertySelection) {
      return;
    }

    if (this.getSelectedPropertyIds().length > 0) {
      this.headerPropertyExplicitlySelected = true;
    }

    this.splitsFormArray.controls.forEach((control, index) => {
      if (this.normalizeSplitPropertyId((control as FormGroup).get('propertyId')?.value)) {
        this.splitPropertyExplicitlySelected.add(index);
      }
    });
  }

  resetExplicitPropertySelection(): void {
    this.headerPropertyExplicitlySelected = false;
    this.splitPropertyExplicitlySelected.clear();
  }

  onSplitPropertySelectionChange(splitIndex: number): void {
    this.splitPropertyExplicitlySelected.add(splitIndex);
    this.markViewForCheck();
  }

  collectExplicitPropertySelectionErrors(requireExplicitPropertySelection = false): string[] {
    if (!requireExplicitPropertySelection) {
      return [];
    }

    this.markExplicitPropertySelectionFromFormIfPresent();

    const errors: string[] = [];
    const selectedPropertyIds = this.getPayloadPropertyIds();
    if (!this.headerPropertyExplicitlySelected || selectedPropertyIds.length === 0) {
      this.form.get('propertyIds')?.markAsTouched();
      errors.push('Properties must be selected');
    }

    for (let i = 0; i < this.splitsFormArray.length; i++) {
      const row = this.splitsFormArray.at(i) as FormGroup;
      const propertyControl = row.get('propertyId');
      if (!this.splitPropertyExplicitlySelected.has(i) || !this.isSplitPropertyValid(row)) {
        propertyControl?.setErrors({ required: true });
        propertyControl?.markAsTouched();
        errors.push(this.getSplitPropertyValidationErrorMessage(row, i + 1));
      } else {
        propertyControl?.setErrors(null);
      }
    }

    return errors;
  }

  syncSplitPropertiesToPrefilledCompanySelection(): void {
    if (!this.isAccountingCompanySelected()) {
      return;
    }

    this.splitsFormArray.controls.forEach(control => {
      const row = control as FormGroup;
      if (Number(row.get('receiptTypeId')?.value ?? 0) !== ReceiptType.Company) {
        return;
      }

      const rawPropertyId = row.get('propertyId')?.value;
      if (this.normalizeSplitPropertyId(rawPropertyId) || isReceiptCompanyPropertyId(rawPropertyId)) {
        return;
      }

      row.get('propertyId')?.setValue(RECEIPT_COMPANY_PROPERTY_ID, { emitEvent: false });
    });
    this.updateSplitLinePropertyValidators();
  }

  reindexSplitPropertyExplicitSelection(removedIndex: number): void {
    const next = new Set<number>();
    this.splitPropertyExplicitlySelected.forEach(index => {
      if (index < removedIndex) {
        next.add(index);
      } else if (index > removedIndex) {
        next.add(index - 1);
      }
    });
    this.splitPropertyExplicitlySelected = next;
  }

  getSplitPropertyValidationErrorMessage(row: FormGroup, lineNumber: number): string {
    const receiptTypeId = Number(row.get('receiptTypeId')?.value ?? 0);
    if (receiptTypeId === ReceiptType.Company) {
      return `Split line ${lineNumber}: Select Company or a property.`;
    }
    return `Split line ${lineNumber}: Property is required.`;
  }

  ensureAtLeastOneSplit(): void {
    if (this.splitsFormArray.length > 0) {
      return;
    }
    this.splitsFormArray.push(this.createSplitFormGroup());
  }

  replaceSplitLines(splits: Split[]): void {
    this.clearManualSplitAccountOverrides();
    this.splitsFormArray.clear();
    (splits || []).forEach(split => this.splitsFormArray.push(this.createSplitFormGroup(split)));
    this.ensureAtLeastOneSplit();
    this.backfillFirstSplitDescriptionFromHeaderIfNeeded();
    this.applyDefaultSplitAccountsForAddMode();
    this.updateSplitLineAccountValidators();
    this.updateSplitLinePropertyValidators();
    this.updatePropertyRequirementByReceiptType();
  }

  resolveSplitDescriptionFromSplit(split?: Partial<Split>): string {
    const rawSplit = split as (Partial<Split> & Record<string, unknown>) | undefined;
    return String(rawSplit?.description ?? rawSplit?.['Description'] ?? '').trim();
  }

  backfillFirstSplitDescriptionFromHeaderIfNeeded(): void {
    if (!this.isAddMode || this.splitsFormArray.length !== 1) {
      return;
    }

    const headerDescription = (this.form.get('description')?.value || '').trim();
    if (!headerDescription) {
      return;
    }

    const firstSplitGroup = this.splitsFormArray.at(0) as FormGroup | undefined;
    const splitDescriptionControl = firstSplitGroup?.get('description');
    if (!splitDescriptionControl) {
      return;
    }

    const splitDescription = (splitDescriptionControl.value || '').trim();
    if (splitDescription) {
      return;
    }

    splitDescriptionControl.setValue(headerDescription, { emitEvent: false });
    splitDescriptionControl.updateValueAndValidity({ emitEvent: false });
  }

  getDraftPayloadSplitsFromForm(): Split[] {
    return this.getPayloadSplitsFromForm().map((split, index) => {
      const row = this.splitsFormArray.at(index) as FormGroup | undefined;
      const rawPropertyId = row?.get('propertyId')?.value;
      if (isReceiptCompanyPropertyId(rawPropertyId)) {
        return { ...split, propertyId: RECEIPT_COMPANY_PROPERTY_ID };
      }
      if (!split.propertyId && Number(split.receiptTypeId) === ReceiptType.Company && this.isAccountingCompanySelected()) {
        return { ...split, propertyId: RECEIPT_COMPANY_PROPERTY_ID };
      }
      return split;
    });
  }

  getPayloadSplitsFromForm(): Split[] {
    // Maintenance preserves existing split account values when present; accounting sends them for bill and card modes.
    const includeChartOfAccount = true;
    return this.splitsFormArray.controls.map(control => {
      const amountRaw = this.sanitizeSignedDecimalInput(control.get('amount')?.value?.toString() ?? '');
      const chartOfAccountId = Number(control.get('chartOfAccountId')?.value ?? 0);
      const receiptTypeId = Number(control.get('receiptTypeId')?.value ?? 0);
      const isNonExpense = this.isNonExpenseReceiptType(receiptTypeId);
      return {
        receiptSplitId: control.get('receiptSplitId')?.value ?? null,
        amount: parseFloat(amountRaw) || 0,
        description: (control.get('description')?.value || '').trim(),
        propertyId: this.normalizeSplitPropertyId(control.get('propertyId')?.value ?? null),
        workOrderId: (control.get('workOrderId')?.value || '').toString().trim() || null,
        workOrderCode: (control.get('workOrderCode')?.value || '').trim(),
        workOrder: (control.get('workOrderCode')?.value || '').trim(),
        chartOfAccountId: includeChartOfAccount && !isNonExpense && Number.isFinite(chartOfAccountId) && chartOfAccountId > 0
          ? chartOfAccountId
          : null,
        agreementLineId: Number(control.get('agreementLineId')?.value) > 0 ? Number(control.get('agreementLineId')?.value) : null,
        receiptTypeId: receiptTypeId
      };
    });
  }

  syncInitialSplitWithOverallIfNeeded(): void {
    if (!this.isAddMode || this.isSyncingInitialSplit || this.splitsFormArray.length !== 1) {
      return;
    }

    const splitGroup = this.splitsFormArray.at(0) as FormGroup;
    const splitAmountControl = splitGroup.get('amount');
    const splitDescriptionControl = splitGroup.get('description');
    const splitAmountRaw = this.sanitizeSignedDecimalInput(splitAmountControl?.value?.toString() ?? '').trim();
    const splitAmountValue = parseFloat(splitAmountRaw);
    const splitDescription = (splitDescriptionControl?.value || '').trim();
    const hasRealWorkOrder = !!(
      (splitGroup.get('workOrderId')?.value || '').toString().trim()
      || (splitGroup.get('workOrderCode')?.value || '').toString().trim()
    );
    if (hasRealWorkOrder) {
      return;
    }

    const overallAmount = this.getReceiptAmountValue().toFixed(2);
    const overallDescription = (this.form.get('description')?.value || '').trim();
    const patch: { amount?: string; description?: string } = {};

    const isSplitAmountEmptyOrZero = !splitAmountRaw || !Number.isFinite(splitAmountValue) || Math.abs(splitAmountValue) < 0.000001;
    const hasUserEditedSplitAmount = splitAmountControl?.dirty === true;
    const shouldSyncSplitAmountToOverall = isSplitAmountEmptyOrZero || !hasUserEditedSplitAmount;
    if (shouldSyncSplitAmountToOverall && overallAmount) {
      patch.amount = overallAmount;
    }
    const hasUserEditedSplitDescription = splitDescriptionControl?.dirty === true;
    const shouldSyncSplitDescription = !splitDescription || !hasUserEditedSplitDescription;
    if (shouldSyncSplitDescription && overallDescription) {
      patch.description = overallDescription;
    }
    if (Object.keys(patch).length === 0) {
      return;
    }

    this.isSyncingInitialSplit = true;
    splitGroup.patchValue(patch, { emitEvent: false });
    splitAmountControl?.updateValueAndValidity({ emitEvent: false });
    splitDescriptionControl?.updateValueAndValidity({ emitEvent: false });
    this.isSyncingInitialSplit = false;
    this.cdr.markForCheck();
  }

  applyDescriptionToHeaderAndFirstSplitLine(description?: string | null): void {
    if (!this.form) {
      return;
    }

    const normalizedDescription = (description ?? this.form.get('description')?.value ?? '').toString().trim();
    if (!normalizedDescription) {
      return;
    }

    this.form.patchValue({ description: normalizedDescription }, { emitEvent: false });
    this.ensureAtLeastOneSplit();
    const firstSplitGroup = this.splitsFormArray.at(0) as FormGroup | undefined;
    if (!firstSplitGroup) {
      return;
    }

    this.isSyncingInitialSplit = true;
    firstSplitGroup.get('description')?.setValue(normalizedDescription, { emitEvent: false });
    firstSplitGroup.get('description')?.updateValueAndValidity({ emitEvent: false });
    this.isSyncingInitialSplit = false;
  }

  applyBillDescriptionToAllSplitLines(): void {
    if (!this.isOverallBillBankCard() || !this.splitsFormArray || this.splitsFormArray.length === 0) {
      return;
    }

    const overallDescription = (this.form.get('description')?.value || '').trim();
    if (!overallDescription) {
      return;
    }

    this.splitsFormArray.controls.forEach(control => {
      control.get('description')?.setValue(overallDescription, { emitEvent: false });
    });
  }

  getSplitTotalAmount(splits: Split[]): number {
    return this.utilityService.sumCurrencyAmounts((splits || []).map(split => split.amount));
  }

  isSplitTotalGreaterThanReceipt(splitTotal: number, receiptAmount: number): boolean {
    return this.utilityService.isSplitTotalGreaterThanDocumentAmount(splitTotal, receiptAmount);
  }
 
  normalizeSplits(splits: Split[]): Split[] {
    return (splits || []).map(split => {
      const chartOfAccountId = this.isNonExpenseReceiptType(split.receiptTypeId)
        ? null
        : this.mappingService.readSplitChartOfAccountId(split);
      return {
        receiptSplitId: split.receiptSplitId ?? null,
        amount: Number(split.amount) || 0,
        description: (split.description || '').trim(),
        propertyId: this.normalizeSplitPropertyId(split.propertyId ?? null),
        workOrderId: (split.workOrderId || '').toString().trim() || null,
        workOrderCode: (split.workOrderCode || split.workOrder || '').trim(),
        workOrder: (split.workOrderCode || split.workOrder || '').trim(),
        chartOfAccountId,
        receiptTypeId: split.receiptTypeId ?? 0
      };
    });
  }

  getSplitWorkOrderDisplay(splitIndex: number): string {
    return (this.splitsFormArray.at(splitIndex)?.get('workOrder')?.value || '').toString().trim();
  }

  isSplitWorkOrderMissing(splitIndex: number): boolean {
    return this.mappingService.isReceiptWorkOrderMissingDisplay(this.getSplitWorkOrderDisplay(splitIndex));
  }

  isSplitWorkOrderClickable(splitIndex: number): boolean {
    const display = this.getSplitWorkOrderDisplay(splitIndex);
    if (!display) {
      return false;
    }
    return this.isSplitWorkOrderMissing(splitIndex) || this.isSplitWorkOrderReal(splitIndex);
  }

  isSplitWorkOrderReal(splitIndex: number): boolean {
    const row = this.splitsFormArray.at(splitIndex);
    const workOrderId = (row?.get('workOrderId')?.value || '').toString().trim();
    if (workOrderId.length > 0) {
      return true;
    }
    return this.getSplitWorkOrderCode(splitIndex).length > 0;
  }

  openWorkOrderFromSplit(event: Event, splitIndex: number): void {
    event.stopPropagation();
    event.preventDefault();

    if (this.isSplitWorkOrderMissing(splitIndex)) {
      this.openMissingWorkOrderFromSplit(splitIndex);
      return;
    }

    const targetWorkOrderId = (this.splitsFormArray.at(splitIndex)?.get('workOrderId')?.value || '').toString().trim();
    const targetWorkOrderCode = this.getSplitWorkOrderCode(splitIndex);
    if (!targetWorkOrderId && !targetWorkOrderCode) {
      return;
    }

    const officeId = this.getReceiptOfficeId();
    const shellSelection = this.buildShellWorkOrderSelectionBase();

    this.workOrderService.resolveWorkOrderForLink({
      workOrderId: targetWorkOrderId || null,
      workOrderCode: targetWorkOrderCode || null,
      officeId
    }).pipe(take(1)).subscribe({
      next: matchingWorkOrder => {
        if (!matchingWorkOrder) {
          const label = targetWorkOrderCode || targetWorkOrderId;
          this.toastr.warning(`${label} could not be found.`, 'Work Order');
          return;
        }

        const workOrderId = String(matchingWorkOrder.workOrderId || '').trim();
        const resolvedPropertyId = (matchingWorkOrder.propertyId || '').trim();
        if (!workOrderId || !resolvedPropertyId) {
          this.toastr.error('The work order could not be opened. Please refresh the page and try again.', 'Work Order');
          return;
        }

        this.emitWorkOrderSelection({
          workOrderId,
          propertyId: resolvedPropertyId,
          officeId,
          workOrder: matchingWorkOrder,
          ...shellSelection
        });
      },
      error: () => {
        this.toastr.error('The work order could not be loaded. Please try again later, or contact your administrator.', 'Work Order');
      }
    });
  }

  openMissingWorkOrderFromSplit(splitIndex: number): void {
    const receiptId = String(this.receipt?.receiptId ?? this.receiptId ?? '').trim();
    if (!receiptId || receiptId === 'new') {
      this.toastr.warning('Please save the receipt before creating a work order.', 'Work Order');
      return;
    }

    const row = this.splitsFormArray.at(splitIndex);
    const receiptSplitId = row?.get('receiptSplitId')?.value;
    const splitKey = this.mappingService.buildReceiptSplitKey(receiptId, splitIndex, receiptSplitId);
    const propertyId = this.getSplitPropertyId(splitIndex);
    if (!propertyId) {
      this.toastr.error('The work order could not be opened. Please refresh the page and try again.', 'Work Order');
      return;
    }

    this.emitWorkOrderSelection({
      workOrderId: 'new',
      propertyId,
      officeId: this.getReceiptOfficeId(),
      prefilledReceiptId: receiptId,
      prefilledReceiptSplitKey: splitKey,
      ...this.buildShellWorkOrderSelectionBase()
    });
  }

  getSplitPropertyId(splitIndex: number): string | null {
    const row = this.splitsFormArray.at(splitIndex);
    const splitPropertyId = this.normalizeSplitPropertyId(row?.get('propertyId')?.value);
    if (splitPropertyId) {
      return splitPropertyId;
    }
    return this.getSelectedPropertyIds().find(id => (id || '').trim().length > 0)
      || (this.selectedPropertyId || '').trim()
      || (this.property?.propertyId || '').trim()
      || null;
  }

  buildShellWorkOrderSelectionBase(): Pick<WorkOrderSelection, 'returnToReceiptDetail' | 'returnReceiptId'> {
    if (!this.isEmbeddedInShell) {
      return {};
    }
    const returnReceiptId = String(this.receipt?.receiptId ?? this.receiptId ?? '').trim() || null;
    return {
      returnToReceiptDetail: !!returnReceiptId && returnReceiptId !== 'new',
      returnReceiptId
    };
  }

  emitWorkOrderSelection(selection: WorkOrderSelection): void {
    if (this.isEmbeddedInShell) {
      this.workOrderSelect.emit(selection);
      return;
    }

    const propertyId = (selection.propertyId || '').trim();
    const workOrderId = (selection.workOrderId || '').trim();
    if (!propertyId || !workOrderId) {
      this.toastr.error('The work order could not be opened. Please refresh the page and try again.', 'Work Order');
      return;
    }

    this.router.navigate(['/' + RouterUrl.replaceTokens(RouterUrl.Maintenance, [propertyId])], {
      queryParams: {
        tab: 3,
        workOrderId,
        ...(selection.prefilledReceiptId ? { receiptId: selection.prefilledReceiptId } : {}),
        ...(selection.prefilledReceiptSplitKey ? { receiptSplitKey: selection.prefilledReceiptSplitKey } : {})
      }
    });
  }

  getSplitWorkOrderCode(splitIndex: number): string {
    const row = this.splitsFormArray.at(splitIndex);
    const workOrderDisplay = (row?.get('workOrder')?.value || '').toString().trim();
    if (this.mappingService.isReceiptWorkOrderMissingDisplay(workOrderDisplay)) {
      return '';
    }
    const rawWorkOrder = (
      row?.get('workOrderCode')?.value
      || row?.get('workOrder')?.value
      || ''
    ).toString().trim();
    if (!rawWorkOrder) {
      return '';
    }
    return rawWorkOrder
      .split(',')
      .map(code => code.trim())
      .find(code => code.length > 0) || '';
  }
  //#endregion

  //#region Bank Card Methods
  isOverallBillBankCard(): boolean {
    const rawValue = this.form.get('bankCardId')?.value;
    return Number(rawValue ?? 0) === 0;
  }

  get showVendorNameField(): boolean {
    return this.isReceiptDraftMode || !this.isOverallBillBankCard();
  }

  onOverallBankCardChange(): void {
    if (this.isOverallBillBankCard()) {
      this.applyCalculatedDueDate();
    } else {
      const patchValue: { vendorId: null; billNumber?: null } = { vendorId: null };
      if (this.isAccountingShell) {
        patchValue.billNumber = null;
      }
      this.form.patchValue(patchValue, { emitEvent: false });
    }
    this.updateSplitLineAccountValidators();
    this.updateSplitLinePropertyValidators();
    this.updateAccountingBillFieldValidators();
    this.updateVendorFieldValidators();
    this.loadSplitAccountsForCurrentOffice();
    this.cdr.markForCheck();
  }

  onOverallBankCardSelectionChange(value: string | number | null | undefined): void {
    const normalized = Number(value ?? 0);
    if (normalized === this.moreBankCardsOptionValue) {
      this.showAllOrganizationBankCards = true;
      this.syncBankCardOptionsForCurrentContext();
      this.cdr.markForCheck();
      return;
    }

    this.form.patchValue({
      bankCardId: Number.isFinite(normalized) ? normalized : 0
    }, { emitEvent: false });
    this.onOverallBankCardChange();
  }
  
  get overallBankCardOptions(): SearchableSelectOption<number>[] {
    const options: SearchableSelectOption<number>[] = [{ value: 0, label: 'Bill' }, ...(this.bankCardOptions || [])];
    if (!this.showAllOrganizationBankCards && !this.isAllOfficesShellScope() && this.getReceiptOfficeId()) {
      options.push({ value: this.moreBankCardsOptionValue, label: 'More...' });
    }
    return options;
  }

  toBankCardOptionLabel(card: BankCardResponse): string {
    return (card?.displayName || '').trim() || this.mappingService.mapBankCardDisplay(card);
  }

  applyPreferredAddModeBankCardOnce(): void {
    if (this.addModeBankCardPreferenceApplied || !this.preferReceiptModeOnAdd || !this.isAccountingShell || !this.isAddMode || !this.form) {
      return;
    }

    const currentBankCardId = Number(this.form.get('bankCardId')?.value ?? 0);
    if (Number.isFinite(currentBankCardId) && currentBankCardId > 0) {
      this.addModeBankCardPreferenceApplied = true;
      return;
    }

    const preferredBankCardId = this.bankCardOptions
      .map(option => Number(option.value ?? 0))
      .find(bankCardId => Number.isFinite(bankCardId) && bankCardId > 0);
    if (!preferredBankCardId) {
      return;
    }

    this.form.patchValue({ bankCardId: preferredBankCardId }, { emitEvent: false });
    this.onOverallBankCardChange();
    this.addModeBankCardPreferenceApplied = true;
  }
  //#endregion

  //#region Account Methods
  get isAccountingShell(): boolean {
    return this.shellContext === 'accounting';
  }

  resolveBusinessPrivateForSave(): boolean {
    if (this.isAccountingShell) {
      return this.form.get('businessPrivate')?.value === true;
    }
    return this.receipt?.businessPrivate === true;
  }

  get showSplitAccountColumn(): boolean {
    return this.isAccountingShell;
  }

  get showAccountingBillFields(): boolean {
    return this.showSplitAccountColumn;
  }

  updateAccountingBillFieldValidators(): void {
    const dueDateControl = this.form.get('dueDate');
    const accountingPeriodControl = this.form.get('accountingPeriod');
    if (!dueDateControl || !accountingPeriodControl) {
      return;
    }
    if (this.showAccountingBillFields) {
      dueDateControl.setValidators([Validators.required]);
      accountingPeriodControl.setValidators([Validators.required]);
    } else {
      dueDateControl.clearValidators();
      accountingPeriodControl.clearValidators();
    }
    dueDateControl.updateValueAndValidity({ emitEvent: false });
    accountingPeriodControl.updateValueAndValidity({ emitEvent: false });
  }

  updateSplitLineAccountValidators(): void {
    this.splitsFormArray.controls.forEach(control => {
      const accountControl = control.get('chartOfAccountId');
      if (!accountControl) {
        return;
      }
      if (this.showSplitAccountColumn && !this.isNonExpenseReceiptType(control.get('receiptTypeId')?.value)) {
        accountControl.setValidators([Validators.required]);
      } else {
        accountControl.clearValidators();
        if (this.showSplitAccountColumn && this.isNonExpenseReceiptType(control.get('receiptTypeId')?.value)) {
          accountControl.setValue(null, { emitEvent: false });
        }
      }
      accountControl.updateValueAndValidity({ emitEvent: false });
    });
  }

  updateSplitLinePropertyValidators(): void {
    this.splitsFormArray.controls.forEach(control => {
      const row = control as FormGroup;
      const propertyControl = row.get('propertyId');
      if (!propertyControl) {
        return;
      }
      propertyControl.setValidators([
        () => this.isSplitPropertyValid(row) ? null : { required: true }
      ]);
      propertyControl.updateValueAndValidity({ emitEvent: false });
    });
  }
  //#endregion

  //#region Vendor Methods
  get vendorContactsForOffice(): ContactResponse[] {
    if (this.isAllOfficesShellScope()) {
      return this.contacts
        .filter(contact => contact.entityTypeId === EntityType.Vendor);
    }

    const officeId = this.getReceiptOfficeId();
    if (!officeId) {
      return [];
    }

    return this.contacts
      .filter(contact =>
        contact.entityTypeId === EntityType.Vendor
        && this.utilityService.contactHasOfficeAccess(contact, officeId));
  }

  get vendorOptions(): SearchableSelectOption<string>[] {
    if (this.isAllOfficesShellScope()) {
      const byId = new Map<string, SearchableSelectOption<string>>();
      this.vendorContactsForOffice.forEach(contact => {
        const contactId = String(contact.contactId || '').trim();
        if (!contactId || byId.has(contactId)) {
          return;
        }
        byId.set(contactId, {
          value: contactId,
          label: this.utilityService.getVendorDropdownLabel(contact)
        });
      });

      return [
        this.newContactDialogService.buildSearchableSelectOption(EntityType.Vendor),
        ...Array.from(byId.values()).sort((left, right) =>
          left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }))
      ];
    }

    return [
      this.newContactDialogService.buildSearchableSelectOption(EntityType.Vendor),
      ...this.vendorContactsForOffice.map(contact => ({
        value: String(contact.contactId || ''),
        label: this.utilityService.getVendorDropdownLabel(contact)
      })).filter(option => option.value.trim().length > 0)
    ];
  }

  get overallVendorOptions(): SearchableSelectOption<string>[] {
    return [{ value: '', label: '' }, ...this.vendorOptions];
  }

  onOverallVendorSelectionChange(value: string | null | undefined): void {
    const control = this.form.get('vendorId');
    const normalized = value == null || value === '' ? null : String(value);
    control?.setValue(normalized);
    control?.markAsTouched();
    control?.markAsDirty();
    if (normalized && !this.newContactDialogService.isNewContactOptionValue(normalized, EntityType.Vendor)) {
      this.form.patchValue({ vendorName: null }, { emitEvent: false });
    }
  }

  openNewVendorContactDialog(): void {
    this.newContactDialogService.openNewContactDialog({
      entityTypeId: EntityType.Vendor,
      preselectPropertyOfficeId: this.getReceiptOfficeId()
    }).pipe(take(1)).subscribe((result?: { saved?: boolean; contactId?: string }) => {
      if (!result?.saved || !result.contactId) {
        return;
      }
      this.form.patchValue({
        vendorId: result.contactId,
        vendorName: null
      }, { emitEvent: false });
      this.applyCalculatedDueDate();
      this.cdr.markForCheck();
    });
  }
  //#endregion

  //#region Property Selection Methods
  applyPropertyInputToForm(): void {
    if (this.property?.propertyId && !isReceiptCompanyPropertyId(this.property.propertyId)) {
      this.selectedPropertyId = this.property.propertyId;
    } else if (isReceiptCompanyPropertyId(this.property?.propertyId)) {
      this.selectedPropertyId = null;
    }
    if (!this.form) {
      const propertyOfficeId = this.normalizeOfficeId(this.property?.officeId);
      if (propertyOfficeId) {
        this.setReceiptOfficeId(propertyOfficeId);
      }
      return;
    }
    if (!this.isAddMode) {
      return;
    }
    if (this.showAccountingCompanyPropertyOption
      && (!this.property?.propertyId || isReceiptCompanyPropertyId(this.property.propertyId))
      && this.shouldDefaultToAccountingCompany()) {
      this.applyAccountingCompanySelection();
      return;
    }
    const currentFormPropertyIds = this.getFormPropertyIds();
    const selectedPropertyIds = this.getSelectedPropertyIds();
    if (selectedPropertyIds.length > 0) {
      const officeName = this.getOfficeNameForOfficeId(this.getReceiptOfficeId()) || this.property?.officeName || '';
      this.form.patchValue({
        officeName,
        propertyCode: this.getPropertyCodesDisplay(currentFormPropertyIds)
      }, { emitEvent: false });
      this.lastPropertyIdsValue = currentFormPropertyIds;
      return;
    }
    if (!this.selectedPropertyId) {
      return;
    }
    const officeName = this.getOfficeNameForOfficeId(this.getReceiptOfficeId()) || this.property?.officeName || '';
    this.form.patchValue({
      officeName,
      propertyCode: this.property?.propertyCode || this.getPropertyCodesDisplay([this.selectedPropertyId]),
      propertyIds: [this.selectedPropertyId]
    }, { emitEvent: false });
    this.lastPropertyIdsValue = this.getFormPropertyIds();
  }

  syncSelectedPropertyIdFromForm(): void {
    const fromForm = this.getSelectedPropertyIds()[0] ?? null;
    this.selectedPropertyId = fromForm ?? (this.isAccountingCompanySelected() ? null : this.property?.propertyId ?? null);
  }

  get showAccountingCompanyPropertyOption(): boolean {
    return this.shellContext === 'accounting';
  }

  isAccountingCompanySelected(): boolean {
    return this.getFormPropertyIds().some(propertyId => isReceiptCompanyPropertyId(propertyId));
  }

  shouldDefaultToAccountingCompany(): boolean {
    if (!this.showAccountingCompanyPropertyOption) {
      return false;
    }
    if (this.getSelectedPropertyIds().length > 0) {
      return false;
    }
    return this.isAddMode || this.getFormPropertyIds().length === 0;
  }

  applyAccountingCompanySelection(): void {
    this.form.patchValue({
      propertyIds: [RECEIPT_COMPANY_PROPERTY_ID],
      propertyCode: 'Company'
    }, { emitEvent: false });
    this.lastPropertyIdsValue = [RECEIPT_COMPANY_PROPERTY_ID];
    this.selectedPropertyId = null;
    this.applyCompanyReceiptTypeWhenCompanyPropertySelected();
    this.syncSplitPropertiesToPrefilledCompanySelection();
    this.updatePropertyRequirementByReceiptType();
    if (this.tracksExplicitPropertySelection) {
      this.resetExplicitPropertySelection();
    }
  }

  applyCompanyReceiptTypeWhenCompanyPropertySelected(): void {
    if (!this.form || !this.isAccountingCompanySelected()) {
      return;
    }

    for (let splitIndex = 0; splitIndex < this.splitsFormArray.length; splitIndex++) {
      const row = this.splitsFormArray.at(splitIndex) as FormGroup;
      const currentType = Number(row.get('receiptTypeId')?.value);
      if (currentType === ReceiptType.Company) {
        continue;
      }
      if (!this.isAddMode && currentType !== ReceiptType.Tenant) {
        continue;
      }

      row.get('receiptTypeId')?.setValue(ReceiptType.Company, { emitEvent: false });
      this.applyDefaultSplitAccountFromReceiptType(splitIndex, true);
    }
  }

  normalizeAccountingCompanyPropertySelection(current: string[] | null | undefined, previous: string[]): void {
    // Company should be a normal multi-select option in accounting. Do not force exclusive selection.
    void current;
    void previous;
  }

  toFormPropertyIds(propertyIds: string[] | null | undefined, splits?: Split[] | null): string[] {
    const normalizedIds = (propertyIds || [])
      .map(propertyId => normalizeReceiptPropertyIdForApi(propertyId))
      .filter((propertyId): propertyId is string => !!propertyId);
    const hasCompanyInIds = normalizedIds.some(propertyId => isReceiptCompanyPropertyId(propertyId));
    const realIds = normalizedIds.filter(propertyId => !isReceiptCompanyPropertyId(propertyId));
    const hasCompanySplit = (splits || []).some(split => !this.normalizeSplitPropertyId(split.propertyId ?? null));
    if (this.showAccountingCompanyPropertyOption && !hasCompanyInIds && (realIds.length === 0 || hasCompanySplit)) {
      return [RECEIPT_COMPANY_PROPERTY_ID, ...realIds];
    }
    return normalizedIds;
  }

  getFormPropertyIds(): string[] {
    if (!this.form) {
      return [];
    }
    const value = this.form.get('propertyIds')?.value;
    if (!Array.isArray(value)) {
      return [];
    }
    return value.map(propertyId => (propertyId || '').toString().trim()).filter(propertyId => propertyId.length > 0);
  }

  getPayloadPropertyIds(): string[] {
    return this.getFormPropertyIds()
      .map(propertyId => normalizeReceiptPropertyIdForApi(propertyId))
      .filter((propertyId): propertyId is string => !!propertyId);
  }

  isPropertySelectionRequired(): boolean {
    return this.getFormPropertyIds().length === 0;
  }

  updatePropertyRequirementByReceiptType(): void {
    const propertyIdsControl = this.form.get('propertyIds');
    if (!propertyIdsControl) {
      return;
    }
    if (this.isPropertySelectionRequired()) {
      propertyIdsControl.setValidators([this.requireNonEmptyArray]);
    } else {
      propertyIdsControl.clearValidators();
      propertyIdsControl.setErrors(null);
    }
    propertyIdsControl.updateValueAndValidity({ emitEvent: false });
    this.emitPropertySelectionRequiredState();
  }

  updateVendorFieldValidators(): void {
    const vendorIdControl = this.form.get('vendorId');
    const vendorNameControl = this.form.get('vendorName');
    if (!vendorIdControl || !vendorNameControl) {
      return;
    }

    if (this.showVendorNameField) {
      vendorNameControl.setValidators([Validators.required]);
      vendorIdControl.clearValidators();
    } else {
      vendorIdControl.setValidators([this.requireNonEmptyVendorId]);
      vendorNameControl.clearValidators();
    }

    vendorIdControl.updateValueAndValidity({ emitEvent: false });
    vendorNameControl.updateValueAndValidity({ emitEvent: false });
  }

  emitPropertySelectionRequiredState(): void {
    this.propertySelectionRequiredChange.emit(this.isPropertySelectionRequired());
  }

  getSelectedPropertyIds(): string[] {
    return this.getFormPropertyIds()
      .filter(propertyId => !isReceiptCompanyPropertyId(propertyId));
  }

  getSplitPropertyOptions(splitIndex?: number): Array<{ value: string; label: string }> {
    const codeLookup = new Map(
      (this.propertyOptions || []).map(property => [property.propertyId, (property.propertyCode || '').trim()])
    );

    const selectedPropertyIds = this.getSelectedPropertyIds()
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0);
    let options: Array<{ value: string; label: string }>;
    if (selectedPropertyIds.length > 0) {
      options = selectedPropertyIds.map(propertyId => ({
        value: propertyId,
        label: codeLookup.get(propertyId) || propertyId
      }));
    } else {
      options = (this.propertyOptions || [])
        .map(property => ({
          value: (property.propertyId || '').trim(),
          label: (property.propertyCode || '').trim()
        }))
        .filter(option => option.value.length > 0);
    }

    const row = splitIndex != null ? this.splitsFormArray.at(splitIndex) as FormGroup | null : null;
    const isCompanySplit = Number(row?.get('receiptTypeId')?.value ?? 0) === ReceiptType.Company;
    if (isCompanySplit && !options.some(option => isReceiptCompanyPropertyId(option.value))) {
      options = [{ value: RECEIPT_COMPANY_PROPERTY_ID, label: 'Company' }, ...options];
    }

    return options;
  }

  getSplitNullPropertyOptionLabel(): string {
    return (this.isAccountingShell || this.isAccountingCompanySelected())
      ? 'Company'
      : 'Select Property';
  }

  getDefaultSplitPropertyId(): string | null {
    const selectedPropertyIds = this.getSelectedPropertyIds()
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0);
    if (selectedPropertyIds.length > 0) {
      return selectedPropertyIds[0];
    }
    return null;
  }

  normalizeSplitPropertyId(propertyId: string | null | undefined): string | null {
    const normalizedPropertyId = (propertyId || '').trim();
    if (!normalizedPropertyId || isReceiptCompanyPropertyId(normalizedPropertyId)) {
      return null;
    }
    return normalizedPropertyId;
  }

  syncSplitPropertySelectionsToCurrentScope(): void {
    if (!this.splitsFormArray || this.splitsFormArray.length === 0) {
      return;
    }

    const availablePropertyIds = new Set(
      this.getSplitPropertyOptions()
        .map(option => option.value)
        .filter(propertyId => propertyId.length > 0)
    );
    const defaultPropertyId = this.getDefaultSplitPropertyId();

    if (availablePropertyIds.size === 0 && !defaultPropertyId) {
      return;
    }

    this.splitsFormArray.controls.forEach(control => {
      const currentPropertyId = this.normalizeSplitPropertyId(control.get('propertyId')?.value ?? null);
      if (!currentPropertyId) {
        return;
      }
      if (availablePropertyIds.has(currentPropertyId)) {
        return;
      }
      control.get('propertyId')?.setValue(defaultPropertyId ?? null, { emitEvent: false });
    });
  }

  getPropertyCodesDisplay(propertyIds: string[] | null | undefined): string {
    const ids = propertyIds || [];
    const hasCompany = ids.some(propertyId => isReceiptCompanyPropertyId(propertyId));
    const codeLookup = new Map(
      (this.propertyOptions || []).map(property => [property.propertyId, (property.propertyCode || '').trim()])
    );
    const realPropertyLabels = ids
      .filter(propertyId => !isReceiptCompanyPropertyId(propertyId))
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)
      .map(propertyId => codeLookup.get(propertyId) || propertyId)
      .join(', ');
    if (!hasCompany) {
      return realPropertyLabels;
    }
    return realPropertyLabels ? `Company, ${realPropertyLabels}` : 'Company';
  }
  //#endregion 

  //#region Load-state helpers
  clearReceiptLoading(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipt');
    this.syncPageReadyFromLoadItems();
  }

  syncPageReadyFromLoadItems(): void {
    this.isPageReady = this.itemsToLoad$.value.size === 0;
    this.markViewForCheck();
  }
  //#endregion

  //#region OfficeId Methods
  isAllOfficesShellScope(): boolean {
    return this.normalizeOfficeId(this.officeId) === null;
  }

  applyShellOfficeToReceipt(): void {
    const shellOfficeId = this.normalizeOfficeId(this.officeId);
    const shellOfficeChanged = this.lastAppliedShellOfficeId !== shellOfficeId;
    if (!shellOfficeId) {
      const propertyOfficeId = this.normalizeOfficeId(this.property?.officeId);
      if (propertyOfficeId) {
        this.setReceiptOfficeId(propertyOfficeId);
      } else if (this.isAddMode && this.form && shellOfficeChanged) {
        this.resetBankCardsToOfficeScope();
      }
      this.lastAppliedShellOfficeId = shellOfficeId;
      if (!this.form) {
        return;
      }
      this.loadBankCardsAndVendors();
      return;
    }
    this.setReceiptOfficeId(shellOfficeId);
    if (this.isAddMode && this.form && shellOfficeChanged) {
      this.resetBankCardsToOfficeScope();
    }
    this.lastAppliedShellOfficeId = shellOfficeId;
    if (!this.form) {
      return;
    }
    this.loadBankCardsAndVendors();
  }

  setReceiptOfficeId(officeId: number): void {
    const previousOfficeId = this.normalizeOfficeId(this.receipt?.officeId);
    const nextOfficeId = this.normalizeOfficeId(officeId) ?? officeId;
    const officeName = this.getOfficeNameForOfficeId(nextOfficeId) || '';
    if (!this.receipt) {
      this.receipt = this.createDraftReceipt(nextOfficeId, officeName);
    } else {
      this.receipt.officeId = nextOfficeId;
      if (officeName) {
        this.receipt.officeName = officeName;
      }
    }
    if (!this.form) {
      return;
    }
    this.form.patchValue({ officeName: this.receipt.officeName || officeName }, { emitEvent: false });
    this.applyPropertyOptionsForCurrentOffice();
    if (previousOfficeId !== this.normalizeOfficeId(nextOfficeId) && !this.shouldPreservePrefillDuringOfficeScopeChange()) {
      this.resetBankCardsToOfficeScope();
    }
  }

  getReceiptOfficeId(): number | null {
    const officeId = Number(this.receipt?.officeId ?? this.officeId ?? 0);
    return Number.isFinite(officeId) && officeId > 0 ? officeId : null;
  }

  normalizeOfficeId(value: number | null | undefined): number | null {
    const officeId = Number(value ?? 0);
    return Number.isFinite(officeId) && officeId > 0 ? officeId : null;
  }

  normalizeAgreementLineId(value: number | string | null | undefined): number | null {
    const agreementLineId = Number(value ?? 0);
    return Number.isFinite(agreementLineId) && agreementLineId > 0 ? Math.trunc(agreementLineId) : null;
  }

  normalizeAgreementLineNotes(value: string | null | undefined): string | null {
    const notes = String(value || '').trim();
    return notes.length > 0 ? notes : null;
  }

  get agreementLineNotesTooltip(): string {
    return this.activeAgreementLineNotes || '';
  }

  get hasAgreementLineNotes(): boolean {
    return !!this.activeAgreementLineNotes;
  }

  createDraftReceipt(officeId: number, officeName: string): ReceiptResponse {
    return {
      receiptId: '',
      receiptCode: '',
      organizationId: this.organizationId,
      officeId,
      officeName,
      propertyIds: [],
      receiptDate: '',
      dueDate: '',
      accountingPeriod: '',
      ticketId: this.ticketId || '',
      description: '',
      amount: 0,
      splits: [],
      isUtility: false,
      businessPrivate: false,
      isActive: true,
      modifiedOn: '',
      modifiedBy: ''
    };
  }

  getOfficeNameForOfficeId(officeId: number | null): string {
    if (!officeId) {
      return '';
    }
    if (this.receipt?.officeId === officeId && (this.receipt.officeName || '').trim()) {
      return this.receipt.officeName.trim();
    }
    const fromPropertyRow = this.propertyOptions.find(row => row.officeId === officeId);
    if ((fromPropertyRow?.officeName || '').trim()) {
      return fromPropertyRow.officeName.trim();
    }
    const fromOffice = this.offices.find(row => row.officeId === officeId);
    if ((fromOffice?.name || '').trim()) {
      return fromOffice.name.trim();
    }
    return (this.property?.officeName || '').trim();
  }

  applyPropertyOptionsForCurrentOffice(): void {
    const source = this.allPropertyOptions || [];
    if (source.length === 0) {
      this.propertyOptions = [];
      return;
    }

    const receiptOfficeId = this.getReceiptOfficeId();
    if (this.isAllOfficesShellScope() || !receiptOfficeId) {
      this.propertyOptions = source;
      return;
    }

    this.propertyOptions = source.filter(property => Number(property.officeId) === receiptOfficeId);
  }
  //#endregion
  
  //#region Utility Methods
  markViewForCheck(): void {
    if (this.destroy$.closed) {
      return;
    }
    this.cdr.markForCheck();
  }

  get isEmbeddedInShell(): boolean {
    return this.shellContext === 'maintenance' || this.shellContext === 'accounting';
  }

  get showNoReceiptAvailable(): boolean {
    return this.isEmbeddedInShell && this.authService.isAdmin();
  }

  get isReceiptDraftMode(): boolean {
    return false;
  }

  get shouldShowReceiptLoading(): boolean {
    return (!this.isPageReady || !this.isReceiptContentReady) && !!this.receiptId && !this.isAddMode;
  }

  get loadingReceiptMessage(): string {
    return 'Loading receipt...';
  }

  get receiptCodeFieldLabel(): string {
    return 'Receipt Code';
  }

  get receiptCodeDisplayValue(): string {
    return this.isAddMode ? '' : (this.receipt?.receiptCode || '');
  }

  get showSaveAndNewButton(): boolean {
    return true;
  }

  get primarySaveButtonLabel(): string {
    return 'Save';
  }

  get showDraftManagementActions(): boolean {
    return false;
  }

  get isDraftPromoted(): boolean {
    return false;
  }

  get promotedReceiptCodeDisplay(): string {
    return '';
  }

  executeDraftSave(): void {
  }

  promoteReceiptDraft(): void {
  }

  deleteReceiptDraft(): void {
  }

  get isPromotingReceiptDraft(): boolean {
    return false;
  }

  get isDeletingReceiptDraft(): boolean {
    return false;
  }

  tryAutoSaveValidationAttempt(): void {
    if (!this.pendingAutoSaveAttempt || this.isAddMode || !this.receipt?.receiptId) {
      return;
    }
    this.pendingAutoSaveAttempt = false;
    queueMicrotask(() => {
      this.saveReceipt();
    });
  }

  async extractReceiptFromUpload(): Promise<void> {
    if (!this.isAddMode || !this.receiptFileDetails || !this.organizationId || this.isExtractingReceipt) {
      return;
    }

    this.isExtractingReceipt = true;
    try {
      const extraction = await this.receiptService.extractReceipt(
        this.organizationId,
        this.receiptFileDetails,
        this.getReceiptOfficeId()
      ).pipe(take(1)).toPromise();
      if (!extraction) {
        return;
      }

      this.applyDocumentExtractPrefill(extraction);
      const warningCount = (extraction.warnings || []).length;
      if (warningCount > 0) {
        this.toastr.warning('The receipt was read. Please review the highlighted items.', 'Receipt');
      } else {
        this.toastr.success('Receipt details were filled from the uploaded document.', CommonMessage.Success);
      }
    } catch {
      this.toastr.warning('The receipt was uploaded, but it could not be read automatically. Please enter the details by hand.', 'Receipt', PartialResultToast);
    } finally {
      this.isExtractingReceipt = false;
      this.cdr.detectChanges();
    }
  }

  applyDocumentExtractPrefill(extraction: ReceiptExtractResponse): void {
    if (!this.form) {
      return;
    }

    const matchedPropertyIds = (extraction.propertyIds || [])
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0);
    const propertyIds = matchedPropertyIds.length > 0
      ? matchedPropertyIds
      : [RECEIPT_COMPANY_PROPERTY_ID];

    this.prefill = {
      key: extraction.key || `document-intelligence-${Date.now()}`,
      officeId: extraction.officeId && extraction.officeId > 0 ? extraction.officeId : this.getReceiptOfficeId(),
      propertyIds,
      receiptDate: extraction.receiptDate ?? null,
      dueDate: extraction.dueDate ?? extraction.receiptDate ?? null,
      accountingPeriod: extraction.accountingPeriod ?? extraction.receiptDate ?? null,
      description: extraction.description ?? null,
      amount: extraction.amount ?? null,
      bankCardId: extraction.bankCardId ?? null,
      cardPaymentDetected: extraction.cardPaymentDetected === true,
      vendorName: extraction.vendorName ?? null,
      billNumber: extraction.billNumber ?? null,
      split: extraction.split ?? null
    };
    this.appliedPrefillKey = null;
    this.applyPrefillIfNeeded();
  }

  isReceiptTextEmpty(value: unknown): boolean {
    return !(value ?? '').toString().trim();
  }

  isReceiptAmountEmpty(value: unknown): boolean {
    const raw = this.sanitizeSignedDecimalInput((value ?? '').toString()).trim();
    if (!raw) {
      return true;
    }
    const amount = parseFloat(raw);
    return !Number.isFinite(amount) || Math.abs(amount) < 0.000001;
  }

  isReceiptBankCardEmpty(value: unknown): boolean {
    const bankCardId = Number(value ?? 0);
    return !Number.isFinite(bankCardId) || bankCardId <= 0;
  }

  isReceiptDateUnentered(value: unknown, treatTodayAsEmpty: boolean): boolean {
    if (value == null || value === '') {
      return true;
    }
    if (!treatTodayAsEmpty) {
      return false;
    }
    const parsed = value instanceof Date ? value : this.utilityService.parseCalendarDateInput(value as string);
    if (!parsed) {
      return true;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const compare = new Date(parsed.getTime());
    compare.setHours(0, 0, 0, 0);
    return compare.getTime() === today.getTime();
  }

  hasEnteredSplitData(): boolean {
    return this.splitsFormArray.controls.some(control => {
      const row = control as FormGroup;
      if (!this.isReceiptAmountEmpty(row.get('amount')?.value)) {
        return true;
      }
      if (!this.isReceiptTextEmpty(row.get('description')?.value)) {
        return true;
      }
      return !this.isReceiptTextEmpty(row.get('workOrderId')?.value) || !this.isReceiptTextEmpty(row.get('workOrderCode')?.value);
    });
  }

  applyPrefillIfNeeded(): void {
    if (!this.isAddMode || !this.prefill || !this.form) {
      return;
    }

    const prefillKey = (this.prefill.key || '').trim();
    if (!prefillKey) {
      return;
    }

    const isFirstApply = prefillKey !== this.appliedPrefillKey;
    this.appliedPrefillKey = prefillKey;

    const officeId = this.normalizeOfficeId(this.prefill.officeId);
    if (officeId && !this.getReceiptOfficeId()) {
      this.setReceiptOfficeId(officeId);
    }
    if (!this.activeAgreementLineId) {
      this.activeAgreementLineId = this.normalizeAgreementLineId(this.prefill.agreementLineId);
    }
    if (!this.activeAgreementLineNotes) {
      this.activeAgreementLineNotes = this.normalizeAgreementLineNotes(this.prefill.agreementLineNotes);
    }
    this.applyAgreementLineOverrides();

    const propertyIds = (this.prefill.propertyIds || []).map(propertyId => (propertyId || '').trim()).filter(propertyId => propertyId.length > 0);
    const realPropertyIds = propertyIds.filter(propertyId => !isReceiptCompanyPropertyId(propertyId));
    const hasEnteredProperty = this.headerPropertyExplicitlySelected || this.getSelectedPropertyIds().length > 0;
    if (!hasEnteredProperty) {
      if (realPropertyIds.length > 0) {
        this.form.patchValue({ propertyIds: realPropertyIds, propertyCode: this.getPropertyCodesDisplay(realPropertyIds) }, { emitEvent: false });
        this.lastPropertyIdsValue = realPropertyIds;
      } else if (this.getFormPropertyIds().length === 0) {
        this.applyAccountingCompanySelection();
      }
    }

    const parsedAmount = Number(this.prefill.amount ?? 0);
    const amount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
    const splitPrefill = this.prefill.split || null;
    const description = (this.prefill.description || splitPrefill?.description || '').trim();
    const vendorId = (this.prefill.vendorId || '').trim() || null;
    const vendorName = (this.prefill.vendorName || '').trim() || null;
    const bankCardId = Number(this.prefill.bankCardId ?? 0);
    const enteredVendorId = this.form.get('vendorId')?.value;
    const enteredVendorName = this.form.get('vendorName')?.value;
    const enteredBillNumber = this.form.get('billNumber')?.value;
    const patch: { receiptDate?: Date; dueDate?: Date; accountingPeriod?: Date; description?: string; amount?: string; bankCardId?: number; vendorId?: string | null; vendorName?: string | null; billNumber?: string | null; businessPrivate?: boolean } = {};

    if (this.isReceiptDateUnentered(this.form.get('receiptDate')?.value, isFirstApply) && this.prefill.receiptDate) {
      patch.receiptDate = this.getReceiptDateControlValue(this.prefill.receiptDate);
    }
    if (this.isReceiptDateUnentered(this.form.get('dueDate')?.value, isFirstApply) && (this.prefill.dueDate || this.prefill.receiptDate)) {
      patch.dueDate = this.getReceiptDateControlValue(this.prefill.dueDate || this.prefill.receiptDate || null);
    }
    if (this.isReceiptDateUnentered(this.form.get('accountingPeriod')?.value, isFirstApply) && (this.prefill.accountingPeriod || this.prefill.receiptDate)) {
      patch.accountingPeriod = this.getReceiptDateControlValue(this.prefill.accountingPeriod || this.prefill.receiptDate || null);
    }
    if (this.isReceiptTextEmpty(this.form.get('description')?.value) && description) {
      patch.description = description;
    }
    if (this.isReceiptAmountEmpty(this.form.get('amount')?.value) && amount > 0) {
      patch.amount = amount.toFixed(2);
    }
    if (isFirstApply && Number(this.prefill.currencyId ?? 0) > 0) {
      this.form.patchValue({ currencyId: Number(this.prefill.currencyId) }, { emitEvent: false });
      this.loadTodayExchangeRate();
    }
    if (this.isReceiptBankCardEmpty(this.form.get('bankCardId')?.value) && Number.isFinite(bankCardId) && bankCardId > 0) {
      patch.bankCardId = bankCardId;
    }
    if (this.isReceiptTextEmpty(enteredVendorId) && this.isReceiptTextEmpty(enteredVendorName)) {
      if (vendorId) {
        patch.vendorId = vendorId;
        patch.vendorName = null;
      } else if (vendorName) {
        patch.vendorId = null;
        patch.vendorName = vendorName;
      }
    }
    if (this.isReceiptTextEmpty(enteredBillNumber) && (this.prefill.billNumber || '').trim()) {
      patch.billNumber = (this.prefill.billNumber || '').trim();
    }
    if (this.prefill.businessPrivate === true && this.form.get('businessPrivate')?.value !== true) {
      patch.businessPrivate = true;
    }
    if (Object.keys(patch).length > 0) {
      this.form.patchValue(patch, { emitEvent: false });
    }

    const filledDescription = typeof patch.description === 'string';
    const groupedSplitPrefills = this.prefill.splits || [];
    if (!this.hasEnteredSplitData() && groupedSplitPrefills.length > 0) {
      this.replaceSplitLines(groupedSplitPrefills.map(groupedSplit => {
        const groupedChartOfAccountId = Number(groupedSplit.chartOfAccountId ?? 0);
        return {
          amount: Number(groupedSplit.amount ?? 0),
          description: (groupedSplit.description || '').trim(),
          receiptTypeId: Number(groupedSplit.receiptTypeId ?? ReceiptType.Owner),
          chartOfAccountId: Number.isFinite(groupedChartOfAccountId) && groupedChartOfAccountId > 0 ? groupedChartOfAccountId : null,
          propertyId: groupedSplit.propertyId ?? null,
          agreementLineId: groupedSplit.agreementLineId ?? null
        } as Split;
      }));
    } else if (!this.hasEnteredSplitData() && (splitPrefill || typeof patch.amount === 'string' || filledDescription)) {
      const splitAmount = Number(splitPrefill?.amount ?? amount);
      const splitChartOfAccountId = Number(splitPrefill?.chartOfAccountId ?? 0);
      const splitReceiptTypeId = Number(splitPrefill?.receiptTypeId ?? 1);
      this.replaceSplitLines([{
        amount: Number.isFinite(splitAmount) ? splitAmount : amount,
        description: filledDescription ? description : (this.form.get('description')?.value || '').trim(),
        receiptTypeId: Number.isFinite(splitReceiptTypeId) ? splitReceiptTypeId : 1,
        chartOfAccountId: Number.isFinite(splitChartOfAccountId) && splitChartOfAccountId > 0 ? splitChartOfAccountId : null,
        propertyId: splitPrefill?.propertyId ?? null,
        agreementLineId: splitPrefill?.agreementLineId ?? null
      } as Split]);
    } else {
      this.applySplitPrefillToEmptyFirstLine(splitPrefill);
    }

    if (typeof patch.bankCardId === 'number') {
      this.onOverallBankCardChange();
      if (!this.isReceiptTextEmpty(enteredVendorId) || !this.isReceiptTextEmpty(enteredVendorName)) {
        this.form.patchValue({ vendorId: enteredVendorId, vendorName: enteredVendorName }, { emitEvent: false });
      } else if (this.isOverallBillBankCard()) {
        if (vendorId) {
          this.form.patchValue({ vendorId, vendorName: null }, { emitEvent: false });
        } else if (vendorName) {
          this.form.patchValue({ vendorId: null, vendorName }, { emitEvent: false });
        }
      } else if (vendorName && this.isReceiptTextEmpty(this.form.get('vendorName')?.value)) {
        this.form.patchValue({ vendorId: null, vendorName }, { emitEvent: false });
      }
      if (!this.isReceiptTextEmpty(enteredBillNumber)) {
        this.form.patchValue({ billNumber: enteredBillNumber }, { emitEvent: false });
      }
    }
    this.updateVendorFieldValidators();
    this.syncInitialSplitWithOverallIfNeeded();
    this.updatePropertyRequirementByReceiptType();
    this.lastPropertyIdsValue = this.getFormPropertyIds();
    this.syncSelectedPropertyIdFromForm();
    this.applyCompanyReceiptTypeWhenCompanyPropertySelected();
    if (filledDescription) {
      this.backfillFirstSplitDescriptionFromHeaderIfNeeded();
    }
    this.syncSplitPropertiesToPrefilledCompanySelection();
    this.markViewForCheck();
  }

  applySplitPrefillToEmptyFirstLine(splitPrefill: ReceiptPrefill['split']): void {
    if (!splitPrefill || this.splitsFormArray.length !== 1) {
      return;
    }

    const row = this.splitsFormArray.at(0) as FormGroup | undefined;
    if (!row) {
      return;
    }

    const splitPatch: { amount?: string; description?: string; chartOfAccountId?: number; propertyId?: string; agreementLineId?: number } = {};
    const splitAmount = Number(splitPrefill.amount ?? 0);
    if (this.isReceiptAmountEmpty(row.get('amount')?.value) && Number.isFinite(splitAmount) && splitAmount > 0) {
      splitPatch.amount = splitAmount.toFixed(2);
    }
    if (this.isReceiptTextEmpty(row.get('description')?.value) && (splitPrefill.description || '').trim()) {
      splitPatch.description = (splitPrefill.description || '').trim();
    }
    const splitChartOfAccountId = Number(splitPrefill.chartOfAccountId ?? 0);
    if (!(Number(row.get('chartOfAccountId')?.value ?? 0) > 0) && Number.isFinite(splitChartOfAccountId) && splitChartOfAccountId > 0) {
      splitPatch.chartOfAccountId = splitChartOfAccountId;
    }
    const splitAgreementLineId = Number(splitPrefill.agreementLineId ?? 0);
    if (!(Number(row.get('agreementLineId')?.value ?? 0) > 0) && splitAgreementLineId > 0) {
      splitPatch.agreementLineId = splitAgreementLineId;
    }
    const splitPropertyId = (splitPrefill.propertyId || '').trim();
    if (splitPropertyId && !this.normalizeSplitPropertyId(row.get('propertyId')?.value) && !isReceiptCompanyPropertyId(row.get('propertyId')?.value)) {
      splitPatch.propertyId = splitPropertyId;
    }
    if (Object.keys(splitPatch).length > 0) {
      row.patchValue(splitPatch, { emitEvent: false });
    }
  }

  reapplyDocumentExtractPrefillIfNeeded(): void {
    if (!this.isAddMode || !this.prefill || !this.form) {
      return;
    }

    const prefillKey = (this.prefill.key || '').trim();
    if (!prefillKey) {
      return;
    }

    this.applyPrefillIfNeeded();
  }

  refreshDocumentExtractPrefillAfterPropertyOptionsLoaded(): void {
    if (!this.isAddMode || !this.prefill || !this.form) {
      return;
    }

    this.reapplyDocumentExtractPrefillIfNeeded();
  }

  applyNextPrefillIfNeeded(): void {
    if (!this.prefill) {
      return;
    }
    const prefillKey = (this.prefill.key || '').trim();
    if (!prefillKey || prefillKey === this.appliedPrefillKey) {
      return;
    }
    if (!this.isAddMode && this.isEmbeddedInShell && this.receiptId === 'new') {
      this.resetForm();
    }
    this.applyPrefillIfNeeded();
  }

  applyAgreementLineOverrides(): void {
    const overrideAgreementLineId = this.normalizeAgreementLineId(this.agreementLineIdOverride);
    const overrideAgreementLineNotes = this.normalizeAgreementLineNotes(this.agreementLineNotesOverride);
    if (overrideAgreementLineId) {
      this.activeAgreementLineId = overrideAgreementLineId;
    }
    if (overrideAgreementLineNotes) {
      this.activeAgreementLineNotes = overrideAgreementLineNotes;
    }
  }

  back(): void {
    if (this.isEmbeddedInShell) {
      this.backEvent.emit();
      return;
    }

    if (this.selectedPropertyId) {
      const maintenanceUrl = RouterUrl.replaceTokens(RouterUrl.Maintenance, [this.selectedPropertyId]);
      this.router.navigate(['/' + maintenanceUrl], { queryParams: { tab: 2 } });
      return;
    }

    this.router.navigateByUrl(RouterUrl.MaintenanceList);
  }

  ngOnDestroy(): void {
    this.clearReceiptPdfPreview();
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
