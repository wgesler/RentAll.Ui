import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, concatMap, finalize, from, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../../enums/common-message-enum';
import { MaterialModule } from '../../../../material.module';
import { CommonService } from '../../../../services/common.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { MaintenanceListSearchRequest } from '../../../maintenance/models/maintenance-search.model';
import { AccountingOfficeResponse } from '../../../organizations/models/accounting-office.model';
import { BankCardResponse } from '../../../organizations/models/bank.model';
import { AccountingOfficeService } from '../../../organizations/services/accounting-office.service';
import { DataTableComponent } from '../../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { GenericModalComponent } from '../../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../../shared/modals/generic/models/generic-modal-data';
import { AccountType, PaymentType, PaymentTypeLabels } from '../../models/accounting-enum';
import { ChartOfAccountResponse } from '../../models/chart-of-accounts.model';
import { OwnerPaymentsRequest, OwnerStatementMonthLineListDisplay, OwnerStatementMonthLineSearchRequest, CloseOwnerStatementMonthRequest } from '../../models/owner-statement.model';
import { ChartOfAccountsService } from '../../services/chart-of-accounts.service';
import { OwnerStatementDocumentService } from '../../services/owner-statement-document.service';
import { OwnerReportsCacheService } from '../../services/owner-reports-cache.service';
import { OwnerStatementService } from '../../services/owner-statement.service';
import { ReportService } from '../../services/report.service';

@Component({
  selector: 'app-owner-statement-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective],
  templateUrl: './owner-statement-list.component.html',
  styleUrls: ['./owner-statement-list.component.scss', '../owner-report/owner-report.component.scss', '../../invoices/invoice-list/invoice-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OwnerStatementListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() searchRequest?: MaintenanceListSearchRequest | null;
  @Input() refreshTrigger = 0;
  @Input() isLoading = false;
  @Output() viewStatement = new EventEmitter<OwnerStatementMonthLineListDisplay>();
  @Output() ownersPaid = new EventEmitter<void>();

  private commonService = inject(CommonService);
  private ownerReportsCacheService = inject(OwnerReportsCacheService);
  private ownerStatementService = inject(OwnerStatementService);
  private ownerStatementDocumentService = inject(OwnerStatementDocumentService);
  private reportService = inject(ReportService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private formatter = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);

  isPayingOwners = false;
  isClosingMonth = false;
  isDownloadingOwnerStatements = false;
  showPaid = true;
  showPaymentForm = false;
  paymentDate: Date | null = new Date();
  paymentDescription = '';
  paymentAmount = 0;
  paymentAmountDisplay = '$0.00';
  selectedPaymentTypeId = PaymentType.Check;
  selectedPaymentChartOfAccountId: number | null = null;
  selectedPaymentCreditCardId: number | null = null;
  paymentChartOfAccounts: { value: number; label: string }[] = [];
  paymentCreditCardOptions: { value: number; label: string; chartOfAccountId: number }[] = [];
  paymentTypeOptions = PaymentTypeLabels.filter(type => type.value !== PaymentType.SecurityDeposit);
  allChartOfAccounts: ChartOfAccountResponse[] = [];
  accountingOffices: AccountingOfficeResponse[] = [];
  companyName = '';
  noDataMessage = 'Press Go to run the report.';
  awaitingGoRun = false;
  allLines: OwnerStatementMonthLineListDisplay[] = [];
  lines: OwnerStatementMonthLineListDisplay[] = [];
  selectedOwnerStatementLines: OwnerStatementMonthLineListDisplay[] = [];
  customToBePaidByLineId = new Map<string, string>();
  ownerStatementBaseColumns: ColumnSet = {
    ownerName: { displayAs: 'Owner', wrap: false, maxWidth: '35ch' },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch' },
    monthDisplay: { displayAs: 'Period', wrap: false, maxWidth: '20ch', alignment: 'center' },
    startingBalance: { displayAs: 'Starting', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    income: { displayAs: 'Income', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    expenses: { displayAs: 'Expenses', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    ownerPayment: { displayAs: 'Owed', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    ownerPaymentPaid: { displayAs: 'Paid', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    endingBalance: { displayAs: 'Balance', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' }
  };
  ownerStatementToBePaidColumn: ColumnSet = {
    toBePaid: {
      displayAs: 'To Be Paid',
      wrap: false,
      maxWidth: '16ch',
      alignment: 'right',
      headerAlignment: 'right',
      editableType: 'text',
      suppressRowClick: true
    }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set());
  destroy$ = new Subject<void>();

  //#region Owner-Statement-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadOrganization();
    this.loadChartOfAccounts();
    this.loadAccountingOffices();
    this.loadOwnerStatementList();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isLoading'] || changes['refreshTrigger'] || changes['searchRequest']) {
      this.loadOwnerStatementList();
    }
  }

  onViewStatement(row: OwnerStatementMonthLineListDisplay): void {
    this.viewStatement.emit(row);
  }

  printOwnerStatement(row: OwnerStatementMonthLineListDisplay): void {
    if (!row?.ownerStatementLineId) {
      return;
    }

    this.ownerStatementDocumentService.printOwnerStatement(row).pipe(take(1)).subscribe({
      error: (err: Error) => {
        this.toastr.error(err?.message || 'The owner statement could not be printed. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  downloadOwnerStatement(row: OwnerStatementMonthLineListDisplay): void {
    if (!row?.ownerStatementLineId) {
      return;
    }

    this.ownerStatementDocumentService.downloadOwnerStatementPdf(row).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Owner statement downloaded.', CommonMessage.Success);
      },
      error: (err: Error) => {
        this.toastr.error(err?.message || 'The owner statement could not be downloaded. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  onSelectionSet(selection: SelectionModel<unknown>): void {
    this.selectedOwnerStatementLines = (selection?.selected ?? []) as OwnerStatementMonthLineListDisplay[];
    this.syncToBePaidColumns();
    if (this.showPaymentForm) {
      this.syncPaymentAmountFromOwnerSelection();
      this.refreshPaymentAccountsForResolvedOffice();
    }
    this.markViewForCheck();
  }

  onInlineToBePaidChange(row: OwnerStatementMonthLineListDisplay & { __changedInlineColumn?: string }): void {
    if (row.__changedInlineColumn !== 'toBePaid') {
      return;
    }

    const amount = this.mappingService.parseCurrencyValue(row.toBePaid);
    row.toBePaid = this.formatter.currencyUsd(amount);
    this.customToBePaidByLineId.set(row.ownerStatementLineId, row.toBePaid);
    if (this.showPaymentForm) {
      this.syncPaymentAmountFromOwnerSelection();
    }
    this.markViewForCheck();
  }

  syncToBePaidColumns(): void {
    const selectedLineIds = new Set(
      this.selectedOwnerStatementLines.map(line => line.ownerStatementLineId)
    );

    for (const line of this.lines) {
      const isSelected = selectedLineIds.has(line.ownerStatementLineId);
      line.toBePaidReadOnly = !isSelected;

      if (!isSelected) {
        line.toBePaid = '';
        line.toBePaidEditing = false;
        continue;
      }

      const customAmount = this.customToBePaidByLineId.get(line.ownerStatementLineId);
      line.toBePaid = customAmount ?? line.ownerPayment;
    }
  }

  closeOwnerStatementMonth(): void {
    const request = this.mappingService.mapOwnerStatementMonthLineSearchRequest(this.searchRequest);
    if (request.officeIds.length === 0) {
      this.toastr.warning('Please select at least one office before closing the month.', 'Close Month');
      return;
    }

    if (!request.endDate) {
      this.toastr.warning('Please run the report for a specific month before closing.', 'Close Month');
      return;
    }

    if (this.allLines.length === 0) {
      this.toastr.warning('There are no owner statements to close.', 'Close Month');
      return;
    }

    const periodLabel = this.headerPeriodLine;
    const propertyCount = this.allLines.length;
    const dialogData: GenericModalData = {
      title: 'Close Month',
      message: `Soft close ${periodLabel} for all ${propertyCount} propert${propertyCount === 1 ? 'y' : 'ies'}? Owner AP journal entries through this month will be locked. Statement starting balances always come from the live owner payable ledger.`,
      icon: 'warning' as any,
      iconColor: 'warn',
      no: 'Cancel',
      yes: 'OK',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false,
      hideClose: true
    };

    const dialogRef = this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (result !== true) {
        return;
      }

      this.executeCloseOwnerStatementMonth(request);
    });
  }

  executeCloseOwnerStatementMonth(request: OwnerStatementMonthLineSearchRequest): void {
    const closeRequest: CloseOwnerStatementMonthRequest = {
      startDate: request.startDate ?? null,
      endDate: request.endDate!,
      lines: this.allLines.map(line => ({
        propertyId: line.propertyId,
        officeId: line.officeId,
        propertyCode: line.propertyCode,
        ownerId: line.ownerId || null,
        ownerNameLine: line.ownerName,
        closingBalance: this.mappingService.parseCurrencyValue(line.endingBalance)
      }))
    };

    this.isClosingMonth = true;
    this.markViewForCheck();
    this.reportService.closeOwnerStatementMonth(closeRequest).pipe(
      take(1),
      finalize(() => {
        this.isClosingMonth = false;
        this.markViewForCheck();
      })
    ).subscribe({
      next: (result) => {
        this.toastr.success(
          `Soft close queued for ${result.propertiesProcessed ?? 0} propert${(result.propertiesProcessed ?? 0) === 1 ? 'y' : 'ies'}. Owner AP entries through the closed month will be locked.`,
          CommonMessage.Success
        );
        this.loadOwnerStatementList();
      },
      error: (err: HttpErrorResponse) => {
        const message = typeof err.error === 'string'
          ? err.error
          : (err.error?.message || err.message || 'The owner statement month could not be closed. Please try again later, or contact your administrator.');
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  downloadSelectedOwnerStatements(): void {
    if (this.selectedOwnerStatementLines.length === 0) {
      this.toastr.warning('Please select one or more owner statements to download.', 'Download');
      return;
    }

    const lineCount = this.selectedOwnerStatementLines.length;
    this.isDownloadingOwnerStatements = true;
    this.markViewForCheck();
    from(this.selectedOwnerStatementLines).pipe(
      concatMap(line => this.ownerStatementDocumentService.downloadOwnerStatementPdf(line).pipe(take(1))),
      finalize(() => {
        this.isDownloadingOwnerStatements = false;
        this.markViewForCheck();
      })
    ).subscribe({
      complete: () => {
        this.toastr.success(`Downloaded ${lineCount} owner statement(s).`, CommonMessage.Success);
        this.markViewForCheck();
      },
      error: (err: Error) => {
        this.toastr.error(err?.message || 'The owner statements could not be downloaded. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onPayOwners(): void {
    this.openApplyPaymentDialog();
  }

  openApplyPaymentDialog(): void {
    this.paymentDate = this.utilityService.parseCalendarDateInput(this.searchRequest?.endDate) ?? this.paymentDate ?? new Date();
    this.selectedPaymentChartOfAccountId = null;
    this.selectedPaymentCreditCardId = null;
    this.refreshPaymentAccountsForResolvedOffice();
    this.showPaymentForm = true;
    this.syncPaymentAmountFromOwnerSelection();
    this.markViewForCheck();
  }

  cancelPaymentForm(): void {
    this.showPaymentForm = false;
    this.clearPaymentForm();
    this.markViewForCheck();
  }

  submitPayment(): void {
    if (this.isPayingOwners || !this.isPaymentFormValid) {
      return;
    }

    const paymentRequest = this.buildOwnerPaymentsRequest(this.selectedOwnerStatementLines);
    if (!paymentRequest) {
      return;
    }

    this.isPayingOwners = true;
    this.markViewForCheck();
    this.ownerStatementService.applyOwnerPayments(paymentRequest).pipe(
      take(1),
      finalize(() => {
        this.isPayingOwners = false;
        this.markViewForCheck();
      })
    ).subscribe({
      next: () => {
        const paymentCount = paymentRequest.payments.length;
        const paymentLabel = paymentCount === 1 ? 'owner payment' : 'owner payments';
        this.toastr.success(`${paymentCount} ${paymentLabel} applied`, CommonMessage.Success);
        this.selectedOwnerStatementLines = [];
        this.customToBePaidByLineId.clear();
        this.syncToBePaidColumns();
        this.clearPaymentForm();
        this.ownersPaid.emit();
        this.markViewForCheck();
      },
      error: (error: HttpErrorResponse) => {
        const message = this.utilityService.extractApiErrorMessage(error);
        this.toastr.error(message || 'The owner payments could not be applied. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  buildOwnerPaymentsRequest(lines: OwnerStatementMonthLineListDisplay[]): OwnerPaymentsRequest | null {
    const paymentDate = this.utilityService.toDateOnlyJsonString(this.paymentDate)
      ?? this.utilityService.toDateOnlyJsonString(this.searchRequest?.endDate)
      ?? this.utilityService.todayAsCalendarDateString();
    const chartOfAccountId = this.resolveSelectedPaymentChartOfAccountId();
    if (chartOfAccountId == null) {
      this.toastr.warning(this.isCreditCardPaymentTypeSelected ? 'Please select a credit card.' : 'Please select a bank account.', 'Owner Payments');
      return null;
    }

    const officeIds = [...new Set(lines.map(line => line.officeId).filter(officeId => officeId > 0))];
    if (officeIds.length > 1) {
      this.toastr.warning('Please select owners from one office only.', 'Owner Payments');
      return null;
    }

    const request = this.mappingService.mapOwnerPaymentsRequest(
      lines,
      paymentDate,
      this.selectedPaymentTypeId,
      chartOfAccountId,
      this.paymentDescription
    );

    if (request.payments.length === 0) {
      this.toastr.warning('The selected lines do not have an amount to pay.', CommonMessage.Error);
      return null;
    }

    const selectedTotal = request.payments.reduce((sum, payment) => sum + payment.amount, 0);
    if (!this.utilityService.areCurrencyAmountsEqual(selectedTotal, this.paymentAmount)) {
      this.toastr.warning('The owner amounts must equal the payment amount.', 'Owner Payments');
      return null;
    }

    return request;
  }

  syncPaymentAmountFromOwnerSelection(): void {
    if (!this.showPaymentForm) {
      return;
    }

    const total = this.selectedOwnerStatementLines.reduce((sum, line) => {
      return sum + this.mappingService.parseCurrencyValue(line.toBePaid || line.ownerPayment);
    }, 0);
    this.paymentAmount = this.roundCurrencyValue(total);
    this.paymentAmountDisplay = this.formatPaymentAmountDisplay(this.paymentAmount);
  }

  get resolvedPaymentOfficeId(): number | null {
    return this.resolvePaymentOfficeId();
  }

  resolvePaymentOfficeId(): number | null {
    const selectedOfficeIds = [...new Set(
      this.selectedOwnerStatementLines
        .map(line => line.officeId)
        .filter(officeId => Number.isFinite(officeId) && officeId > 0)
    )];
    if (selectedOfficeIds.length === 1) {
      return selectedOfficeIds[0];
    }

    const requestOfficeIds = (this.searchRequest?.officeIds ?? []).filter(officeId => officeId > 0);
    if (requestOfficeIds.length === 1) {
      return requestOfficeIds[0];
    }
    if (selectedOfficeIds.length > 0) {
      return selectedOfficeIds[0];
    }
    if (requestOfficeIds.length > 0) {
      return requestOfficeIds[0];
    }
    return null;
  }

  get isCreditCardPaymentTypeSelected(): boolean {
    return Number(this.selectedPaymentTypeId) === PaymentType.CreditCard;
  }

  get isPaymentFormValid(): boolean {
    const hasPaymentDate = this.utilityService.toDateOnlyJsonString(this.paymentDate) !== null;
    const hasPaymentAccount = this.resolveSelectedPaymentChartOfAccountId() != null;
    return hasPaymentDate && hasPaymentAccount && this.paymentAmount !== 0;
  }

  refreshPaymentAccountsForResolvedOffice(): void {
    this.refreshPaymentChartOfAccountsForResolvedOffice();
    this.refreshPaymentCreditCardOptionsForResolvedOffice();
  }

  refreshPaymentChartOfAccountsForResolvedOffice(): void {
    const officeId = this.resolvePaymentOfficeId();
    if (!officeId) {
      this.paymentChartOfAccounts = [];
      this.selectedPaymentChartOfAccountId = null;
      return;
    }

    this.paymentChartOfAccounts = this.allChartOfAccounts
      .filter(account => account.officeId === officeId)
      .filter(account => Number(account.accountTypeId) === AccountType.Bank)
      .sort((left, right) =>
        this.utilityService.getChartOfAccountDropdownLabel(left).localeCompare(
          this.utilityService.getChartOfAccountDropdownLabel(right),
          undefined,
          { sensitivity: 'base' }
        )
      )
      .map(account => ({
        value: Number(account.accountId),
        label: this.utilityService.getChartOfAccountDropdownLabel(account)
      }));

    const hasValidSelection =
      this.selectedPaymentChartOfAccountId != null
      && this.paymentChartOfAccounts.some(account => account.value === this.selectedPaymentChartOfAccountId);
    if (hasValidSelection) {
      return;
    }

    const defaultOwnerEscrowAccountId = this.resolveDefaultOwnerEscrowBankAccountId(officeId);
    if (
      defaultOwnerEscrowAccountId != null
      && this.paymentChartOfAccounts.some(account => account.value === defaultOwnerEscrowAccountId)
    ) {
      this.selectedPaymentChartOfAccountId = defaultOwnerEscrowAccountId;
      return;
    }

    this.selectedPaymentChartOfAccountId = this.paymentChartOfAccounts[0]?.value ?? null;
  }

  resolveDefaultOwnerEscrowBankAccountId(officeId: number): number | null {
    const office = (this.accountingOffices || []).find(item => Number(item.officeId) === Number(officeId)) || null;
    const defaultOwnerEscrowAccountId = Number(office?.defaultEscrowOwnersAccountId ?? 0);
    if (!Number.isFinite(defaultOwnerEscrowAccountId) || defaultOwnerEscrowAccountId <= 0) {
      return null;
    }
    return defaultOwnerEscrowAccountId;
  }

  refreshPaymentCreditCardOptionsForResolvedOffice(): void {
    const officeId = this.resolvePaymentOfficeId();
    const options = new Map<number, { value: number; label: string; chartOfAccountId: number }>();
    const addOfficeCards = (targetOfficeId: number): void => {
      const office = (this.accountingOffices || []).find(item => Number(item.officeId) === targetOfficeId) || null;
      const mappedCards = this.mappingService.mapBankCardsFromResponse(office?.bankCards as BankCardResponse[]);
      mappedCards.forEach(card => {
        const bankCardId = Number(card.bankCardId ?? 0);
        const chartOfAccountId = Number(card.chartOfAccountId ?? 0);
        if (!Number.isFinite(bankCardId) || bankCardId <= 0 || !Number.isFinite(chartOfAccountId) || chartOfAccountId <= 0) {
          return;
        }
        if (!options.has(bankCardId)) {
          options.set(bankCardId, {
            value: bankCardId,
            label: (card.displayName || '').trim() || this.mappingService.mapBankCardDisplay(card),
            chartOfAccountId
          });
        }
      });
    };

    if (officeId) {
      addOfficeCards(officeId);
    } else {
      (this.accountingOffices || []).forEach(office => addOfficeCards(Number(office.officeId)));
    }

    this.paymentCreditCardOptions = Array.from(options.values())
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }));

    const hasValidSelection =
      this.selectedPaymentCreditCardId != null
      && this.paymentCreditCardOptions.some(option => option.value === this.selectedPaymentCreditCardId);
    this.selectedPaymentCreditCardId = hasValidSelection
      ? this.selectedPaymentCreditCardId
      : this.paymentCreditCardOptions[0]?.value ?? null;
  }

  onPaymentTypeChange(paymentTypeId: number): void {
    this.selectedPaymentTypeId = Number(paymentTypeId);
    if (this.isCreditCardPaymentTypeSelected) {
      this.refreshPaymentCreditCardOptionsForResolvedOffice();
    }
    this.markViewForCheck();
  }

  onPaymentChartOfAccountChange(accountId: number | null): void {
    this.selectedPaymentChartOfAccountId = accountId;
    this.markViewForCheck();
  }

  resolveSelectedPaymentChartOfAccountId(): number | null {
    if (this.isCreditCardPaymentTypeSelected) {
      const selectedCard = this.paymentCreditCardOptions.find(option => option.value === this.selectedPaymentCreditCardId) || null;
      return selectedCard?.chartOfAccountId ?? null;
    }
    return this.selectedPaymentChartOfAccountId ?? null;
  }

  formatPaymentAmountDisplay(amount: number): string {
    return amount < 0
      ? '-$' + this.formatter.currency(-amount)
      : '$' + this.formatter.currency(amount);
  }

  roundCurrencyValue(amount: number): number {
    if (!Number.isFinite(amount)) {
      return 0;
    }
    return Math.round(amount * 100) / 100;
  }

  onPaymentAmountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/[^0-9.-]/g, '');
    const hasLeadingMinus = value.startsWith('-');
    const unsignedValue = value.replace(/-/g, '');
    const normalizedValue = hasLeadingMinus ? `-${unsignedValue}` : unsignedValue;
    const parts = normalizedValue.split('.');
    input.value = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalizedValue;
    this.paymentAmountDisplay = input.value;
  }

  onPaymentAmountBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.replace(/[^0-9.-]/g, '').trim();
    const parsed = rawValue ? parseFloat(rawValue) : NaN;
    this.paymentAmount = this.roundCurrencyValue(isNaN(parsed) ? 0 : parsed);
    this.paymentAmountDisplay = this.formatPaymentAmountDisplay(this.paymentAmount);
    input.value = this.paymentAmountDisplay;
    this.markViewForCheck();
  }

  onPaymentAmountFocus(event: Event): void {
    const input = event.target as HTMLInputElement;
    input.value = this.paymentAmount.toString();
    input.select();
  }

  onPaymentAmountEnter(event: Event): void {
    const input = event.target as HTMLInputElement;
    input.blur();
  }

  clearPaymentForm(): void {
    this.showPaymentForm = false;
    this.selectedPaymentTypeId = PaymentType.Check;
    this.selectedPaymentChartOfAccountId = null;
    this.selectedPaymentCreditCardId = null;
    this.paymentDescription = '';
    this.paymentDate = this.utilityService.parseCalendarDateInput(this.searchRequest?.endDate) ?? new Date();
    this.paymentAmount = 0;
    this.paymentAmountDisplay = this.formatPaymentAmountDisplay(0);
    this.refreshPaymentAccountsForResolvedOffice();
  }
  //#endregion

  //#region Data Load Methods
  loadOrganization(): void {
    const cachedOrganization = this.commonService.getOrganizationValue();
    if (cachedOrganization?.name) {
      this.companyName = cachedOrganization.name.trim();
    }

    this.commonService.getOrganization().pipe(takeUntil(this.destroy$)).subscribe(organization => {
      this.companyName = organization?.name?.trim() || '';
      this.markViewForCheck();
    });
  }

  loadChartOfAccounts(): void {
    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
          this.allChartOfAccounts = accounts || [];
          this.refreshPaymentAccountsForResolvedOffice();
          this.markViewForCheck();
        });
      },
      error: () => {
        this.allChartOfAccounts = [];
        this.markViewForCheck();
      }
    });
  }

  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices || [];
          this.refreshPaymentAccountsForResolvedOffice();
          this.markViewForCheck();
        });
      },
      error: () => {
        this.accountingOffices = [];
        this.markViewForCheck();
      }
    });
  }

  loadOwnerStatementList(): void {
    const request = this.mappingService.mapOwnerStatementMonthLineSearchRequest(this.searchRequest);
    if (request.officeIds.length === 0) {
      this.allLines = [];
      this.lines = [];
      this.isServiceError = false;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ownerStatementMonthLines');
      this.markViewForCheck();
      return;
    }

    if (!this.matchesCachedOwnerReportsBundle()) {
      this.awaitingGoRun = true;
      this.allLines = [];
      this.lines = [];
      this.noDataMessage = 'Press Go to run the report.';
      this.isServiceError = false;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ownerStatementMonthLines');
      this.markViewForCheck();
      return;
    }

    const cashReport = this.ownerReportsCacheService.getCashReport();
    if (!cashReport) {
      this.awaitingGoRun = true;
      this.allLines = [];
      this.lines = [];
      this.noDataMessage = 'Press Go to run the report.';
      this.isServiceError = false;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ownerStatementMonthLines');
      this.markViewForCheck();
      return;
    }

    this.awaitingGoRun = false;
    this.noDataMessage = 'No owner statement lines matched the current filters.';
    this.isServiceError = false;
    let monthLines = this.mappingService.mapOwnerCashReportToMonthLines(cashReport, request);
    const propertyId = (request.propertyId || '').trim();
    if (propertyId) {
      monthLines = monthLines.filter(line => (line.propertyId || '').trim() === propertyId);
    }
    this.allLines = this.mappingService.mapOwnerStatementMonthLineDisplays(monthLines);
    this.customToBePaidByLineId.clear();
    this.applyShowPaidFilter();
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ownerStatementMonthLines');
    this.markViewForCheck();
  }

  onShowPaidToggleChange(event: MatSlideToggleChange): void {
    this.showPaid = event.checked;
    this.applyShowPaidFilter();
    this.markViewForCheck();
  }

  applyShowPaidFilter(): void {
    this.lines = this.showPaid
      ? [...this.allLines]
      : this.allLines.filter(line => !this.mappingService.isOwnerOwedFullyPaid(
        this.mappingService.parseCurrencyValue(line.ownerPayment),
        this.mappingService.parseCurrencyValue(line.ownerPaymentPaid)
      ));
    const visibleLineIds = new Set(this.lines.map(line => line.ownerStatementLineId));
    this.selectedOwnerStatementLines = this.selectedOwnerStatementLines.filter(line => visibleLineIds.has(line.ownerStatementLineId));
    this.syncToBePaidColumns();
  }

  //#endregion

  //#region Total Row Methods
  get totalsRow(): { [key: string]: string } | undefined {
    if (this.lines.length === 0) {
      return undefined;
    }

    return {
      startingBalance: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('startingBalance')),
      income: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('income')),
      expenses: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('expenses')),
      ...(this.showToBePaidColumn
        ? { toBePaid: this.formatter.currencyUsd(this.getOwnerStatementToBePaidSum()) }
        : { ownerPayment: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('ownerPayment')) }),
      ownerPaymentPaid: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('ownerPaymentPaid')),
      endingBalance: this.formatter.currencyUsd(this.getOwnerStatementAmountSum('endingBalance'))
    };
  }

  getOwnerStatementAmountSum(columnName: 'startingBalance' | 'income' | 'expenses' | 'ownerPayment' | 'ownerPaymentPaid' | 'endingBalance'): number {
    return this.lines.reduce((sum, line) => sum + this.mappingService.parseCurrencyValue(line[columnName]), 0);
  }

  getOwnerStatementToBePaidSum(): number {
    return this.lines.reduce((sum, line) => {
      if (!(line.toBePaid || '').trim()) {
        return sum;
      }
      return sum + this.mappingService.parseCurrencyValue(line.toBePaid);
    }, 0);
  }

  matchesCachedOwnerReportsBundle(): boolean {
    if (!this.ownerReportsCacheService.isBundleLoaded()) {
      return false;
    }

    const request = this.mappingService.mapOwnerReportSearchRequest(this.searchRequest);
    return this.ownerReportsCacheService.matchesOwnerReportBundleScope({
      officeIds: request.officeIds,
      propertyId: null,
      startDate: request.startDate ?? null,
      endDate: request.endDate ?? null
    });
  }
  //#endregion

  //#region Get Methods
  get showToBePaidColumn(): boolean {
    return this.selectedOwnerStatementLines.length > 0;
  }

  get ownerStatementDisplayedColumns(): ColumnSet {
    if (!this.showToBePaidColumn) {
      return this.ownerStatementBaseColumns;
    }

    const { ownerPayment, ownerPaymentPaid, endingBalance, ...leadingColumns } = this.ownerStatementBaseColumns;
    return {
      ...leadingColumns,
      ...this.ownerStatementToBePaidColumn,
      ownerPaymentPaid,
      endingBalance
    };
  }

  get reportTitle(): string {
    return 'Owner Statements';
  }

  get headerEntityLine(): string {
    const officeLabel = this.getHeaderOfficeLabel();
    return this.mappingService.buildReportEntityLine(this.companyName, officeLabel);
  }

  get headerPeriodLine(): string {
    const startDate = this.searchRequest?.startDate ?? null;
    const endDate = this.searchRequest?.endDate ?? null;
    const periodLabel = this.mappingService.buildFinancialReportPeriodLabel(startDate, endDate, false);
    return periodLabel || 'All Dates';
  }
  //#endregion

  //#region Helper Methods
  getHeaderOfficeLabel(): string {
    const officeNames = [...new Set(
      this.lines
        .map(line => (line.officeName || '').trim())
        .filter(name => !!name)
    )];
    if (officeNames.length === 1) {
      return officeNames[0];
    }
    if (officeNames.length > 1) {
      return 'All Offices';
    }
    const requestedOfficeCount = (this.searchRequest?.officeIds || []).filter(id => id > 0).length;
    if (requestedOfficeCount > 1) {
      return 'All Offices';
    }
    return '';
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
