import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, ChangeDetectorRef } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY, Subject, filter, finalize, switchMap, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../../enums/common-message-enum';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { getUserGroupNumbers } from '../../../shared/access/role-access';
import { UserGroups } from '../../../users/models/user-enums';
import { OrganizationResponse } from '../../../organizations/models/organization.model';
import { OrganizationService } from '../../../organizations/services/organization.service';
import { TransactionType, TransactionTypeLabels } from '../../models/accounting-enum';
import { TerminologyService } from '../../../organizations/services/terminology.service';
import { GlobalSelectionService } from '../../../organizations/services/global-selection.service';
import { CostCodesResponse } from '../../models/cost-codes.model';
import { BillingMonthlyDataRequest, BillingMonthlyDataResponse, InvoiceRequest, InvoiceResponse, LedgerLineListDisplay, LedgerLineRequest } from '../../models/invoice.model';
import { InvoiceService } from '../../services/invoice.service';
import { JournalEntryService } from '../../services/journal-entry.service';
import { PaymentService } from '../../services/payment.service';
import { CostCodesService } from '../../services/cost-codes.service';
import { TitleBarSelectComponent } from '../../../shared/titlebar-select/titlebar-select.component';

@Component({
    standalone: true,
    selector: 'app-billing',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule, TitleBarSelectComponent],
    templateUrl: './billing.component.html',
    styleUrl: './billing.component.scss'
})

export class BillingComponent implements OnInit, OnDestroy {
  @Input() shellMode = false;
  @Input() invoiceIdInput: string | null = null;
  @Input() organizationIdInput: string | null = null;
  @Output() backEvent = new EventEmitter<void>();
  @Output() previewEvent = new EventEmitter<InvoiceResponse>();

  private cdr = inject(ChangeDetectorRef);
  private invoiceService = inject(InvoiceService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private costCodesService = inject(CostCodesService);
  private formatter = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private organizationService = inject(OrganizationService);
  private journalEntryService = inject(JournalEntryService);
  private paymentService = inject(PaymentService);
  private terminologyService = inject(TerminologyService);
  private globalSelectionService = inject(GlobalSelectionService);

  globalOfficeId: number | null = null;
  invoiceId: string;
  invoice: InvoiceResponse;
  form: FormGroup;
  isSubmitting: boolean = false;
  isAddMode: boolean = false;
  
  organizations: OrganizationResponse[] = [];
  availableOrganizations: { value: string; label: string }[] = [];
  selectedOrganization: OrganizationResponse | null;
  billingOrganization: OrganizationResponse | null;
  
  billingCostCodes: CostCodesResponse[] = [];
  hasInitializedBillingCostCodes: boolean = false;
  debitCostCodes: CostCodesResponse[] = [];
  creditCostCodes: CostCodesResponse[] = [];
  availableCostCodes: { value: number, label: string }[] = [];
  isPaymentMode: boolean = false; // Track if we're adding a payment (from payable action)
  
  transactionTypes: { value: number, label: string }[] = TransactionTypeLabels;
  ledgerLines: LedgerLineListDisplay[] = [];
  ledgerLineDatesFormArray!: FormArray<FormControl<Date | null>>;
  originalLedgerLines: LedgerLineListDisplay[] = []; // Store original state for comparison
  originalNotes: string | null = null; // Store original notes for comparison

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['organizations']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Invoice
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyDepositTermLabels());
    this.applyDepositTermLabels();
    this.isPaymentMode = false;
    this.loadCostCodes();
    this.loadOrganizations();

    if (this.shellMode) {
      this.invoiceId = this.invoiceIdInput || 'new';
      this.isAddMode = this.invoiceId === 'new';
      this.itemsToLoad$.pipe(filter(items => items.size === 0), take(1)).subscribe(() => {
        this.buildForm();
        this.setupFormHandlers();
        if (!this.isAddMode) {
          this.getInvoice();
        } else {
          this.handleAddModeQueryParams();
        }
      });
      return;
    }
        
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((paramMap: ParamMap) => {
      if (paramMap.has('id')) {
        this.invoiceId = paramMap.get('id');
        this.isAddMode = this.invoiceId === 'new';
        
        
        // Wait for all data to load, then set up handlers and load invoice if needed
        this.itemsToLoad$.pipe(filter(items => items.size === 0),  take(1)).subscribe(() => {
          this.buildForm();
          this.setupFormHandlers();
          
          if (!this.isAddMode) {
            this.getInvoice();
          } else {
            this.handleAddModeQueryParams();
          }
        });
      }
    });
  }

  handleAddModeQueryParams(): void {
    if (this.shellMode) {
      this.processQueryParams({ organizationId: this.organizationIdInput });
      return;
    }

    // Process initial query params immediately from snapshot
    const snapshotParams = this.route.snapshot.queryParams;
    this.processQueryParams(snapshotParams);
    
    // Subscribe to future query param changes
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(queryParams => {
      this.processQueryParams(queryParams);
    });
  }

  processQueryParams(queryParams: any): void {
    const organizationIdParam = queryParams['organizationId'];

    const organizationControl = this.form?.get('organizationId');
    if (organizationControl && organizationControl.value !== organizationIdParam) {
      organizationControl.setValue(organizationIdParam ?? null, { emitEvent: false });
    }
    this.applyOrganizationSelection();
    this.setInvoiceCode(this.selectedOrganization);
  }

  getInvoice(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'invoice');
    this.invoiceService.getInvoiceByGuid(this.invoiceId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice'); })).subscribe({
      next: (response: InvoiceResponse) => {
        this.invoice = response;
        this.applyDepositTermLabels();
        this.populateForm();
        this.loadLedgerLines(false); 
        
        // Check if we should add a ledger line (from payable action)
        const addLedgerLineParam = this.route.snapshot.queryParams['addLedgerLine'];
        if (addLedgerLineParam === 'true') {         
          this.isPaymentMode = true;
          this.addLedgerLine();
        }
      },
      error: (err: HttpErrorResponse) => {
        this.isServiceError = true;
        if (err.status === 404) {
        }
      }
    });
  }

  saveInvoice(): void {
    this.isSubmitting = true;
    
    if (!this.form.valid) {
      this.form.markAllAsTouched();
      this.isSubmitting = false;
      return;
    }

    if (this.isAddMode) {
      this.performSave();
      return;
    }

    this.journalEntryService.confirmInvoiceEditIfAllowed(this.invoice?.postingStatusId, this.invoice).pipe(take(1)).subscribe(canProceed => {
      this.journalEntryService.revertFormIfHardClosedUpdateBlocked(this.invoice?.postingStatusId, canProceed, () => this.restoreDocumentAfterClosedSaveFailure());
      if (!canProceed) {
        this.isSubmitting = false;
        return;
      }

      this.performSave();
    });
  }

  onPrimaryAction(): void {
    if (!this.isAddMode && !this.isPaymentMode && !this.hasChanges()) {
      this.navigateToBillingCreate(this.invoice, this.form?.getRawValue());
      return;
    }

    this.saveInvoice();
  }

  onFooterAction(): void {
    if (this.isAddMode) {
      this.saveInvoice();
      return;
    }

    this.navigateToBillingCreate(this.invoice, this.form?.getRawValue());
  }

  performSave(): void {
    this.isSubmitting = true;

    if (this.ledgerLines.length === 0) {
      this.toastr.error('Please add at least one ledger line.', CommonMessage.Error);
      return;
    }

    // Check each ledger line for completeness
    const incompleteLines: number[] = [];
    this.ledgerLines.forEach((line, index) => {
      const hasTransactionTypeId = line.transactionTypeId !== undefined && line.transactionTypeId !== null;
      const parsedCostCodeId = line.costCodeId == null ? NaN : Number(line.costCodeId);
      const hasCostCodeId = Number.isInteger(parsedCostCodeId) && parsedCostCodeId > 0;
      const hasDescription = line.description && line.description.trim() !== '';
      const hasAmount = line.amount !== null && line.amount !== undefined && line.amount !== 0;
      
      if (!hasTransactionTypeId || !hasCostCodeId || !hasDescription || !hasAmount) {
        incompleteLines.push(index + 1);
      }
    });

    if (incompleteLines.length > 0) {
      this.toastr.error(`Ledger lines ${incompleteLines.join(', ')} are incomplete. Please enter a cost code, transaction type, description, and amount.`, CommonMessage.Error);
      this.isSubmitting = false;
      return;
    }

    const formValue = this.form.getRawValue();

    this.moveFeeLinesBeforePayments();
    this.recomputeLedgerLineNumbers();

    // Convert ledger lines from display format to request format
    const invoiceDateString = this.utilityService.toDateOnlyJsonString(formValue.invoiceDate) ?? this.utilityService.todayAsCalendarDateString();
    const ledgerLines: LedgerLineRequest[] = this.ledgerLines.map((line, index) => {
        const numericCostCodeId = line.costCodeId == null ? NaN : Number(line.costCodeId);
        const ledgerLine: LedgerLineRequest = {
          ledgerLineId: line.ledgerLineId || undefined,
          invoiceId: this.isAddMode ? undefined : this.invoiceId,
          lineNumber: line.lineNumber !== undefined ? line.lineNumber : index + 1,
          costCodeId: Number.isInteger(numericCostCodeId) && numericCostCodeId > 0 ? numericCostCodeId : undefined,
          amount: line.amount || 0,
          description: line.description || '',
          quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 1,
          unitId: line.unitId ?? 0,
          rate: line.rate ?? null,
          ledgerLineDate: this.utilityService.toDateOnlyJsonString(this.getLedgerLineDateControl(index).value) ?? line.ledgerLineDate ?? invoiceDateString,
          paymentId: line.paymentId ?? null
        };
        return ledgerLine;
      });
    
    // Capture the Invoice date
    const invoiceCode = formValue.invoiceCode || '';
    const invoicedAmount = this.calculateInvoicedAmount();
    const paidAmount = this.calculatePaidAmount();
    const invoicePeriod = (() => {
      const sd = this.utilityService.parseCalendarDateInput(formValue.startDate);
      const ed = this.utilityService.parseCalendarDateInput(formValue.endDate);
      return sd && ed ? `${this.formatter.dateOnly(sd)} - ${this.formatter.dateOnly(ed)}` : '';
    })();
    
    const recipientOrganization =
      this.selectedOrganization ||
      this.organizations.find(o => o.organizationId === formValue.organizationId) ||
      null;

    const invoiceRequest: InvoiceRequest = {
      organizationId: this.billingOrganization.organizationId || '',
      officeId: 1,
      officeName: "Denver",
      invoiceCode: invoiceCode,
      reservationId: recipientOrganization?.organizationId ?? null,
      reservationCode: recipientOrganization?.organizationCode ?? null,
      startDate: this.utilityService.toDateOnlyJsonString(formValue.startDate) ?? '',
      endDate: this.utilityService.toDateOnlyJsonString(formValue.endDate) ?? '',
      invoiceDate: invoiceDateString,
      dueDate: this.utilityService.toDateOnlyJsonString(formValue.dueDate) ?? invoiceDateString,
      accountingPeriod: this.resolveAccountingPeriodForSave(formValue),
      invoicePeriod: invoicePeriod,
      totalAmount: invoicedAmount,
      paidAmount: paidAmount,
      notes: formValue.notes || null,
      isActive: formValue.isActive !== undefined ? formValue.isActive : true,
      responsibleParty: recipientOrganization?.name ?? null,
      ledgerLines: ledgerLines
    };

    // Determine if this is add or edit mode based on invoiceId
    const isCreating = this.isAddMode;
    
    if (!isCreating) {
      invoiceRequest.invoiceId = this.invoiceId;
    }

    const save$ = isCreating
      ? this.invoiceService.createInvoice(invoiceRequest)
      : this.invoiceService.updateInvoice(invoiceRequest);

    save$.pipe(take(1), finalize(() => {this.isSubmitting = false;})).subscribe({
      next: async (savedInvoice: InvoiceResponse) => {
        const message = isCreating ? 'Invoice created successfully' : 'Invoice updated successfully';
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });

        if (savedInvoice) {
          this.invoice = {
            ...savedInvoice,
            ledgerLines: savedInvoice.ledgerLines ?? []
          };
          this.loadLedgerLines(false);
        }

        const savedInvoiceAny = (savedInvoice || {}) as any;
        const resolvedInvoiceId =
          savedInvoice?.invoiceId ||
          savedInvoiceAny?.id ||
          savedInvoiceAny?.invoiceID ||
          invoiceRequest.invoiceId ||
          this.invoiceId;

        if (resolvedInvoiceId && resolvedInvoiceId !== 'new') {
          const invoiceForNavigation = {
            ...(savedInvoiceAny || {}),
            invoiceId: resolvedInvoiceId,
            officeId: savedInvoice?.officeId ?? invoiceRequest.officeId,
            officeName: savedInvoice?.officeName ?? invoiceRequest.officeName ?? ''
          } as InvoiceResponse;

          this.navigateToBillingCreate(invoiceForNavigation, formValue);
          return;
        }

        this.toastr.warning('The invoice was saved, but it could not be opened. Please open it from the Billing list.', 'Invoice');
        this.navigateBack();
      },
      error: (err: HttpErrorResponse) => {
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
        this.toastr.error('The invoice could not be saved.' + CommonMessage.TryAgain, CommonMessage.ServiceError);
      }
    });
  }
  //#endregion

  //#region Form methods
  buildForm(): void {
    this.ledgerLineDatesFormArray = this.fb.array<FormControl<Date | null>>([]);
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Set to start of day for consistency
    
    // Calculate start date: first day of current month
    const firstDayOfCurrentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    firstDayOfCurrentMonth.setHours(0, 0, 0, 0);
    
    // Calculate end date: last day of current month
    const lastDayOfCurrentMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    lastDayOfCurrentMonth.setHours(0, 0, 0, 0);
    
    this.form = this.fb.group({
      organizationId: new FormControl(this.billingOrganization.organizationId || '', [Validators.required]),
      startDate: new FormControl(firstDayOfCurrentMonth, [Validators.required, this.endDateValidator.bind(this)]),
      endDate: new FormControl(lastDayOfCurrentMonth, [Validators.required, this.endDateValidator.bind(this)]),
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

    if (!this.isAddMode) {
      this.form.get('organizationId')?.disable({ emitEvent: false });
    } else {
      this.form.get('organizationId')?.enable({ emitEvent: false });
    }
    

    // Set up startDate change handler to validate endDate and auto-update endDate if month changes
    this.form.get('startDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((startDateValue) => {
      if (startDateValue) {
        const startDate = this.utilityService.parseCalendarDateInput(startDateValue);
        if (!startDate) {
          return;
        }
        const endDate = this.form.get('endDate')?.value;
        
        // Check if endDate exists and if it's in a different month/year than startDate
        if (endDate) {
          const currentEndDate = this.utilityService.parseCalendarDateInput(endDate);
          if (!currentEndDate) {
            return;
          }
          const startMonth = startDate.getMonth();
          const startYear = startDate.getFullYear();
          const endMonth = currentEndDate.getMonth();
          const endYear = currentEndDate.getFullYear();
          
          // If the month or year changed, update endDate to last day of startDate's month
          if (startMonth !== endMonth || startYear !== endYear) {
            const lastDayOfStartMonth = new Date(startYear, startMonth + 1, 0);
            lastDayOfStartMonth.setHours(0, 0, 0, 0);
            // Defer the update to avoid change detection errors
            setTimeout(() => {
              this.form.get('endDate')?.setValue(lastDayOfStartMonth, { emitEvent: false });
              this.syncAccountingPeriodFromStartDate(startDate);
            }, 0);
          }
        } else {
          // If no endDate, set it to last day of startDate's month
          const lastDayOfStartMonth = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
          lastDayOfStartMonth.setHours(0, 0, 0, 0);
          // Defer the update to avoid change detection errors
          setTimeout(() => {
            this.form.get('endDate')?.setValue(lastDayOfStartMonth, { emitEvent: false });
            this.syncAccountingPeriodFromStartDate(startDate);
          }, 0);
        }
      }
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

  populateForm(): void {
    if (this.invoice && this.form) {
      const { startDate, endDate } = this.utilityService.invoicePeriodStartEnd(
        this.invoice.invoicePeriod,
        this.invoice.startDate,
        this.invoice.endDate
      );
      this.form.patchValue({
        organizationId: this.invoice.reservationId ?? null,
        startDate: this.utilityService.parseCalendarDateInput(startDate),
        endDate: this.utilityService.parseCalendarDateInput(endDate),
        accountingPeriod: this.utilityService.parseCalendarDateInput(this.invoice.accountingPeriod),
        invoiceDate: this.utilityService.parseCalendarDateInput(this.invoice.invoiceDate),
        dueDate: this.utilityService.parseCalendarDateInput(this.invoice.dueDate),
        invoiceTotal: this.invoice.totalAmount || '',
        invoiceCode: this.invoice.invoiceCode || '',
        invoicedAmount: this.invoice.totalAmount.toFixed(2),
        paidAmount: (this.invoice.paidAmount || 0).toFixed(2),
        totalDue: ((this.invoice.totalAmount || 0) - (this.invoice.paidAmount || 0)).toFixed(2),
        notes: this.invoice.notes || '',
        isActive: this.invoice.isActive
      }, { emitEvent: false });
      
      // Store original notes for change detection
      this.originalNotes = this.invoice.notes || null;
      this.applyOrganizationSelection();
    } else {
      // In add mode, reset original notes
      this.originalNotes = null;
      
      // Format invoicedAmount, paidAmount, and totalDue display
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
      
      this.form.get('invoiceTotal')?.setValue('', { emitEvent: false });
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

  //#region Dropdown Methods
  get organizationTitleBarOptions(): { value: string, label: string }[] {
    return (this.organizations || []).map(organization => ({
      value: organization.organizationId,
      label: organization.name
    }));
  }

  onTitleBarOrganizationChange(value: string | number | null): void {
    if (!this.isAddMode || !this.form) {
      return;
    }
    this.onOrganizationChange(value == null || value === '' ? null : String(value));
  }

  onOrganizationChange(organizationId?: string | null): void {
    const nextOrganizationId = organizationId ?? this.form?.get('organizationId')?.value ?? null;
    this.form.get('organizationId')?.setValue(nextOrganizationId, { emitEvent: false });
    this.applyOrganizationSelection();
    this.setInvoiceCode(this.selectedOrganization);
  }

  applyOrganizationSelection(): void {
    if (!this.organizations.length) {
      return;
    }

    const selectedOrganizationId = this.form?.get('organizationId')?.value ?? null;
    this.selectedOrganization = selectedOrganizationId
      ? this.organizations.find(o => o.organizationId === selectedOrganizationId) || null
      : null;
  }
  
  filterCostCodes(): void {
    if (this.hasInitializedBillingCostCodes) {
      return;
    }

    if (!this.billingCostCodes?.length) {
      this.debitCostCodes = [];
      this.creditCostCodes = [];
      this.availableCostCodes = [];
      return;
    }

    this.debitCostCodes = this.billingCostCodes.filter(c => c.transactionTypeId !== TransactionType.Payment);
    this.creditCostCodes = this.billingCostCodes.filter(c => c.transactionTypeId === TransactionType.Payment);
    this.availableCostCodes = this.billingCostCodes.map(c => ({
      value: c.costCodeId,
      label: this.utilityService.getCostCodeDropdownLabel(c)
    }));
    this.hasInitializedBillingCostCodes = true;
  }
  
  getCostCodesForLine(_line: LedgerLineListDisplay): { value: number, label: string }[] {
    return this.availableCostCodes;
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
  loadOrganizations(): void {
    this.organizationService.getOrganizations().pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organizations'))).subscribe({
      next: (organizations) => {
        const currentUser = this.authService.getUser();
        this.organizations = (organizations || []).filter(o => o.isActive);
        this.billingOrganization = this.organizations.find(o => o.organizationId === currentUser?.organizationId) || null;
        this.availableOrganizations = this.organizations
          .filter(o => o.organizationId !== this.billingOrganization?.organizationId)
          .map(o => ({
          value: o.organizationId,
          label: o.name
        }));
        this.applyOrganizationSelection();
      },
      error: () => {
        this.organizations = [];
        this.availableOrganizations = [];
        this.billingOrganization = null;
      }
    });
  }

  loadCostCodes(): void {
    this.costCodesService.ensureCostCodesLoaded().pipe(take(1)).subscribe(() => {
      this.costCodesService.getAllCostCodes().pipe(takeUntil(this.destroy$)).subscribe(costCodes => {
        this.billingCostCodes = costCodes || [];
        this.filterCostCodes();
      });
    });
  }

  loadLedgerLines(updateTotalAmount: boolean = true): void {
    const rawLedgerLines = this.invoice?.ledgerLines || [];
    if (!this.invoice || !rawLedgerLines || rawLedgerLines.length === 0) {
      this.ledgerLines = [];
      this.originalLedgerLines = []; // Reset original state
      if (updateTotalAmount) {
        this.form.get('invoicedAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('paidAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('totalDue')?.setValue('0.00', { emitEvent: false });
      }
      return;
    }
    
    if (!this.hasInitializedBillingCostCodes) {
      return;
    }
    
    this.ledgerLines = this.mappingService.mapLedgerLines(rawLedgerLines, this.billingCostCodes);
    this.syncLedgerLineDatesFormArray();
    this.recomputeLedgerLineNumbers();
    this.ledgerLines.forEach(line => {
      if (line.isNew === undefined) {
        (line as any).isNew = false;
      }
    });
    this.normalizePaymentLineSigns();
    
    // Store original state for change detection (deep clone)
    this.originalLedgerLines = JSON.parse(JSON.stringify(this.ledgerLines));
    
    // Calculate total amount from ledger lines and update the form
    if (updateTotalAmount) {
      this.updateTotalAmount();
    }
  }
  //#endregion

  //#region Form Responders
  setupFormHandlers(): void {
    // Format initial invoicedAmount, paidAmount, and totalDue display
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

  setInvoiceCode(organization: OrganizationResponse | null): void {
    if (organization && this.form) {
      const invoiceCode = organization.organizationCode + '-' + (organization.currentInvoiceNo + 1).toString().padStart(3, '0');
      this.form.get('invoiceCode')?.setValue(invoiceCode, { emitEvent: false });
    }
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

  onCostCodeChange(index: number, costCodeId: number | null): void {
    const normalizedCostCodeId = costCodeId === null || costCodeId === undefined ? null : Number(costCodeId);
    if (normalizedCostCodeId === null) {
      this.updateLedgerLineField(index, 'costCodeId', null);
      this.updateLedgerLineField(index, 'costCode', null);
      this.updateLedgerLineField(index, 'transactionTypeId', undefined);
      this.updateLedgerLineField(index, 'transactionType', '');
    } else {
      const line = this.ledgerLines[index];
      const previousTransactionTypeId = line.transactionTypeId;
      const currentAmount = line.amount || 0;
      
      this.updateLedgerLineField(index, 'costCodeId', normalizedCostCodeId);
      const matchingCostCode = this.billingCostCodes.find(c => c.costCodeId === normalizedCostCodeId);
      if (matchingCostCode) {
        this.updateLedgerLineField(index, 'costCode', matchingCostCode.costCode);
        const newTransactionTypeId = matchingCostCode.transactionTypeId;
        this.updateLedgerLineField(index, 'transactionTypeId', newTransactionTypeId);
        const transactionType = this.transactionTypes.find(t => t.value === newTransactionTypeId);
        if (transactionType) {
          this.updateLedgerLineField(index, 'transactionType', transactionType.label);
        }
        
        const wasDebit = previousTransactionTypeId !== undefined && previousTransactionTypeId !== null && previousTransactionTypeId !== TransactionType.Payment;
        const wasCredit = previousTransactionTypeId !== undefined && previousTransactionTypeId !== null && previousTransactionTypeId === TransactionType.Payment;
        const isDebit = newTransactionTypeId !== TransactionType.Payment;
        const isCredit = newTransactionTypeId === TransactionType.Payment;
        
        if (currentAmount !== 0 && currentAmount !== null && currentAmount !== undefined) {
          let newAmount = currentAmount;
          
          if (wasDebit && isCredit) {
            newAmount = -Math.abs(currentAmount);
          } else if (wasCredit && isDebit) {
            newAmount = Math.abs(currentAmount);
          } else if (isCredit && currentAmount > 0) {
            newAmount = -Math.abs(currentAmount);
          } else if (isDebit && currentAmount < 0) {
            newAmount = Math.abs(currentAmount);
          }
          
          if (newAmount !== currentAmount) {
            this.updateLedgerLineField(index, 'amount', newAmount);
            setTimeout(() => {
              const amountInput = document.querySelector(`input[data-field="amount"][data-index="${index}"]`) as HTMLInputElement;
              if (amountInput) {
                amountInput.value = newAmount.toFixed(2);
              }
            }, 0);
          }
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
      // These amounts are stored as negative, so we sum the absolute values
      if (this.isPaymentLine(line)) {
        const amount = Math.abs(line.amount || 0);
        return sum + amount;
      }
      return sum;
    }, 0);
  }

  updateTotalAmount(): void {
    const invoicedAmount = this.calculateInvoicedAmount();
    const paidAmount = this.calculatePaidAmount();
    const totalDue = invoicedAmount - paidAmount;
    
    // Update invoicedAmount
    const invoicedControl = this.form.get('invoicedAmount');
    if (invoicedControl) {
      invoicedControl.setValue(invoicedAmount.toFixed(2), { emitEvent: false });
    }
    
    // Update paidAmount
    const paidControl = this.form.get('paidAmount');
    if (paidControl) {
      paidControl.setValue(paidAmount.toFixed(2), { emitEvent: false });
    }
    
    // Update totalDue
    const totalDueControl = this.form.get('totalDue');
    if (totalDueControl) {
      totalDueControl.setValue(totalDue.toFixed(2), { emitEvent: false });
    }
    
    // Format the display values
    setTimeout(() => {
      const invoicedInput = document.querySelector(`[formControlName="invoicedAmount"]`) as HTMLInputElement;
      if (invoicedInput && document.activeElement !== invoicedInput) {
        const formattedValue = invoicedAmount < 0 
          ? '-$' + this.formatter.currency(Math.abs(invoicedAmount))
          : '$' + this.formatter.currency(invoicedAmount);
        invoicedInput.value = formattedValue;
      }
      
      const paidInput = document.querySelector(`[formControlName="paidAmount"]`) as HTMLInputElement;
      if (paidInput && document.activeElement !== paidInput) {
        const formattedValue = paidAmount < 0 
          ? '-$' + this.formatter.currency(Math.abs(paidAmount))
          : '$' + this.formatter.currency(paidAmount);
        paidInput.value = formattedValue;
      }
      
      const totalDueInput = document.querySelector(`[formControlName="totalDue"]`) as HTMLInputElement;
      if (totalDueInput && document.activeElement !== totalDueInput) {
        const formattedValue = totalDue < 0 
          ? '-$' + this.formatter.currency(Math.abs(totalDue))
          : '$' + this.formatter.currency(totalDue);
        totalDueInput.value = formattedValue;
      }
    }, 0);
  }

  get isSaveDisabled(): boolean {
    if (this.isSubmitting || this.ledgerLines.length === 0) {
      return true;
    }
    
    if (this.isAddMode) {
      return false;
    }

    return false;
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
    
    // Check if notes have changed
    const currentNotes = this.form.get('notes')?.value || null;
    const normalizedCurrentNotes = currentNotes === '' ? null : currentNotes;
    const normalizedOriginalNotes = this.originalNotes === '' ? null : this.originalNotes;
    
    if (normalizedCurrentNotes !== normalizedOriginalNotes) {
      return true;
    }
    
    return false;
  }

  hasLedgerLinesChanged(): boolean {
    // In add mode, if there are no original lines, any lines are considered a change
    if (this.isAddMode && this.originalLedgerLines.length === 0) {
      return this.ledgerLines.length > 0;
    }
    
    // Compare current ledger lines with original
    if (this.ledgerLines.length !== this.originalLedgerLines.length) {
      return true; // Lines added or removed
    }
    
    // Deep comparison of each line
    for (let i = 0; i < this.ledgerLines.length; i++) {
      const current = this.ledgerLines[i];
      const original = this.originalLedgerLines[i];
      
      if (!original) {
        return true; // New line added
      }
      
      // Compare key fields
      if (current.ledgerLineId !== original.ledgerLineId ||
          current.lineNumber !== original.lineNumber ||
          (this.utilityService.toDateOnlyJsonString(this.getLedgerLineDateControl(i).value) ?? current.ledgerLineDate ?? '') !== (original.ledgerLineDate ?? '') ||
          current.costCodeId !== original.costCodeId ||
          current.transactionTypeId !== original.transactionTypeId ||
          current.description !== original.description ||
          current.amount !== original.amount) {
        return true; // Line modified
      }
    }
    
    return false; // No changes detected
  }
  //#endregion

  //#region Ledger Lines
  onLedgerAmountInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const line = this.ledgerLines[index];
    let value = input.value;
    
    // Check if value starts with minus sign
    const isNegative = value.startsWith('-');
    
    // Strip non-numeric characters except decimal point
    value = value.replace(/[^0-9.]/g, '');
    
    // Check if this line has a credit transaction type 
    const isCreditType = this.isPaymentLine(line);
    
    // For credit types, automatically add negative sign
    if (isCreditType && !isNegative && value !== '') {
      value = '-' + value;
    } else if (!isCreditType && isNegative) {
      // For debit types, remove negative sign if present
      value = value.replace(/^-/, '');
    } else if (isNegative) {
      // Keep negative sign if it was there
      value = '-' + value;
    }
    
    // Allow only one decimal point
    const parts = value.split('.');
    if (parts.length > 2) {
      input.value = parts[0] + '.' + parts.slice(1).join('');
    } else {
      input.value = value;
    }
  }

  onLedgerAmountFocus(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const line = this.ledgerLines[index];
    // Set initial value on focus - show raw number without formatting (same as Daily Rate)
    if (line && line.amount != null && line.amount !== undefined) {
      input.value = line.amount.toString();
      input.select(); // Select all text (same as selectAllOnFocus)
    } else {
      input.value = '';
    }
  }

  onLedgerAmountBlur(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const line = this.ledgerLines[index];
    if (line) {
      // Check if value is negative
      const isNegative = input.value.startsWith('-');
      // Parse and format exactly like formatDecimalControl, preserving negative sign
      const rawValue = input.value.replace(/[^0-9.]/g, '').trim();
      let numValue: number;
      let formattedValue: string;
      
      // Check if this line has a credit transaction type (>= StartOfCredits)
      const isCreditType = this.isPaymentLine(line);
      
      if (rawValue !== '' && rawValue !== null) {
        const parsed = parseFloat(rawValue);
        if (!isNaN(parsed)) {
          // For credit types, always make it negative; for debit types, use sign from input
          const finalValue = isCreditType ? -Math.abs(parsed) : (isNegative ? -parsed : parsed);
          // Format to 2 decimal places (same as formatDecimalControl)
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
      
      input.value = formattedValue;
      line.amount = numValue;
      this.updateTotalAmount();
    }
  }

  normalizePaymentLineSigns(): void {
    if (!this.ledgerLines || this.ledgerLines.length === 0) {
      return;
    }

    this.ledgerLines.forEach(line => {
      if (!this.isPaymentLine(line)) {
        return;
      }

      const currentAmount = line.amount ?? 0;
      if (currentAmount > 0) {
        line.amount = -Math.abs(currentAmount);
      }
    });
  }

  generateLedgerLines(): void {
    const invoiceDate = this.form.get('invoiceDate')?.value; 
    const startDate = this.form.get('startDate')?.value;
    const endDate = this.form.get('endDate')?.value;
    const organizationId = this.form.get('organizationId')?.value ?? null;
    if (!this.hasInitializedBillingCostCodes || !startDate || !endDate || !organizationId) {
      return;
    }

    const request: BillingMonthlyDataRequest = {
      invoiceCode: this.form.get('invoiceCode')?.value || '',
      organizationId: organizationId,
      invoiceDate: this.utilityService.toDateOnlyJsonString(invoiceDate) ?? this.utilityService.todayAsCalendarDateString(),
      startDate: this.utilityService.toDateOnlyJsonString(startDate) ?? '',
      endDate: this.utilityService.toDateOnlyJsonString(endDate) ?? ''
    };

    this.invoiceService.getBillingMonthlyLedgerLines(request).pipe(take(1)).subscribe({
      next: (response: BillingMonthlyDataResponse) => {
        const rawLedgerLines = response.ledgerLines || [];
        this.ledgerLines = this.mappingService.mapLedgerLines(rawLedgerLines, this.billingCostCodes);
    this.syncLedgerLineDatesFormArray();
        this.recomputeLedgerLineNumbers();
        this.normalizePaymentLineSigns();
        this.originalLedgerLines = JSON.parse(JSON.stringify(this.ledgerLines));
        this.updateTotalAmount();
      },
      error: () => {
        this.form.get('invoiceTotal')?.setValue('', { emitEvent: false });
        this.ledgerLines = [];
        this.form.get('invoicedAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('paidAmount')?.setValue('0.00', { emitEvent: false });
        this.form.get('totalDue')?.setValue('0.00', { emitEvent: false });
      }
    });
  }

  addLedgerLine(): void {
    this.recomputeLedgerLineNumbers();
    const invoiceDateString = this.utilityService.toDateOnlyJsonString(this.form?.get('invoiceDate')?.value) ?? this.utilityService.todayAsCalendarDateString();
    const newLine: LedgerLineListDisplay = {
      ledgerLineId: null, // Temporary ID, will be assigned when saved
      lineNumber: this.ledgerLines.length + 1, // Assign line number based on current array length
      costCodeId: null as number | null, // null makes dropdown show "Select Cost Code"
      costCode: null, // Will be populated when costCodeId is selected
      transactionType: '', // Empty string for display
      description: '', // Empty string makes it editable per HTML template check
      amount: undefined as any, // undefined makes it editable per HTML template check
      ledgerLineDate: invoiceDateString,
      isNew: true // Mark as new so it remains editable
    };
    // Set transactionTypeId to undefined so dropdown shows "Select Transaction Type"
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
      this.deleteLinkedPayment(String(line.paymentId));
      return;
    }

    this.ledgerLines.splice(index, 1);
    this.recomputeLedgerLineNumbers();
    this.syncLedgerLineDatesFormArray();
    this.updateTotalAmount();
  }

  deleteLinkedPayment(paymentId: string): void {
    this.paymentService.getPaymentById(paymentId).pipe(take(1), switchMap(payment => this.journalEntryService.confirmDeleteIfAllowed(payment.postingStatusId)), switchMap(canProceed => canProceed ? this.paymentService.deletePayment(paymentId).pipe(take(1)) : EMPTY)).subscribe({
      next: () => {
        this.toastr.success('Payment deleted successfully', CommonMessage.Success);
        this.getInvoice();
      },
      error: () => {
        this.toastr.error('The payment could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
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
  endDateValidator(control: FormControl): { [key: string]: any } | null {
    if (!control.value || !this.form) {
      return null;
    }
    
    const startDate = this.form.get('startDate')?.value;
    if (!startDate) {
      return null; // Don't validate if startDate is not set
    }
    
    const endDate = this.utilityService.parseCalendarDateInput(control.value);
    const start = this.utilityService.parseCalendarDateInput(startDate);
    if (!endDate || !start) {
      return null;
    }
    
    // Set hours to 0 for accurate date comparison
    endDate.setHours(0, 0, 0, 0);
    start.setHours(0, 0, 0, 0);
    
    if (endDate < start) {
      return { endDateBeforeStartDate: true };
    }
    
    return null;
  }

  navigateBack(): void {
    if (this.shellMode) {
      this.backEvent.emit();
      return;
    }
    const returnTo = this.route.snapshot.queryParams['returnTo'] || 'accounting';
    if (returnTo === 'billing') {
      this.router.navigateByUrl(RouterUrl.BillingList);
      return;
    }
    this.router.navigateByUrl(RouterUrl.AccountingList);
  }

  navigateToBillingCreate(invoiceToUse: InvoiceResponse | null | undefined, formValue?: any): void {
    if (!invoiceToUse?.invoiceId) {
      this.navigateBack();
      return;
    }

    if (this.shellMode) {
      this.previewEvent.emit(invoiceToUse);
      return;
    }

    const userGroups = this.authService.getUser()?.userGroups as Array<string | number> | undefined;
    const isSuperUser = getUserGroupNumbers(userGroups).includes(UserGroups.SuperAdmin);
    if (!isSuperUser) {
      const accountingUrl = RouterUrl.replaceTokens(RouterUrl.Accounting, [invoiceToUse.invoiceId]);
      this.router.navigateByUrl(accountingUrl);
      return;
    }

    const queryParams = this.route.snapshot.queryParams;
    const returnTo = queryParams['returnTo'] || 'billing';
    const params: string[] = [`returnTo=${returnTo}`];

    const organizationIdToUse = this.form?.get('organizationId')?.value || formValue?.organizationId || invoiceToUse.organizationId;

    if (organizationIdToUse) {
      params.push(`organizationId=${organizationIdToUse}`);
    }

    params.push(`invoiceId=${invoiceToUse.invoiceId}`);

    const billingCreateUrl = `${RouterUrl.BillingCreate}?${params.join('&')}`;
    this.router.navigateByUrl(billingCreateUrl);
  }

  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  back(): void {
    if (this.shellMode) {
      this.backEvent.emit();
      return;
    }
    const queryParams = this.route.snapshot.queryParams;
    const returnTo = queryParams['returnTo'] || 'accounting';

    if (returnTo === 'billing') {
      this.router.navigateByUrl(RouterUrl.BillingList);
      return;
    }

    this.router.navigateByUrl(RouterUrl.AccountingList);
  }

  applyDepositTermLabels(): void {
    const officeId = this.invoice?.officeId ?? this.globalOfficeId;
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

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}

