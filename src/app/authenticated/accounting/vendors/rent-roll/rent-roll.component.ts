import { CommonModule } from '@angular/common';
import { SelectionModel } from '@angular/cdk/collections';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, Subject, finalize, forkJoin, take, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';
import { RouterUrl } from '../../../../app.routes';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { ChartOfAccountsService } from '../../services/chart-of-accounts.service';
import { CurrencyDisplayService } from '../../services/currency-display.service';
import { Currency, getCurrency } from '../../models/accounting-enum';
import { ChartOfAccountResponse } from '../../models/chart-of-accounts.model';
import { ReceiptService } from '../../../maintenance/services/receipt.service';
import { ReceiptResponse, ReceiptSelection, ReceiptRequest, isReceiptCompanyPropertyId, RECEIPT_COMPANY_PROPERTY_ID } from '../../../maintenance/models/receipt.model';
import { MaintenanceListSearchRequest } from '../../../maintenance/models/maintenance-search.model';
import { DataTableFilterActionsDirective } from '../../../shared/data-table/data-table-filter-actions.directive';
import { ReceiptType, getReceiptType } from '../../../maintenance/models/maintenance-enums';
import { DataTableComponent } from '../../../shared/data-table/data-table.component';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { PropertyAgreementLineResponse } from '../../../properties/models/property-agreement.model';
import { PropertyAgreementLineRequest, PropertyAgreementRequest } from '../../../properties/models/property-agreement.model';
import { PropertyAgreementService } from '../../../properties/services/property-agreement.service';
import { ManagementFeeType, OwnerPaymentType } from '../../../properties/models/property-enums';
import { RentRollCreateBillRequest, RentRollEditLineDialogData, RentRollEditLineDialogResult, RentRollLinkBillDialogData, RentRollLinkBillDialogResult, RentRollPropertyAgreement, RentRollRow, RentRollRowDisplay } from '../../models/rent-roll.model';
import { RentRollEditLineDialogComponent } from './rent-roll-edit-line-dialog.component';
import { RentRollLinkBillDialogComponent } from './rent-roll-link-bill-dialog.component';

@Component({
  selector: 'app-rent-roll',
  standalone: true,
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective],
  templateUrl: './rent-roll.component.html',
  styleUrl: './rent-roll.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RentRollComponent implements OnInit, OnChanges, OnDestroy {

  @Input() officeId: number | null = null;
  @Input() propertyId: string | null = null;
  @Input() searchDateRange: { startDate: string | null; endDate: string | null } = { startDate: null, endDate: null };
  @Input() refreshTrigger = 0;
  @Output() createBill = new EventEmitter<RentRollCreateBillRequest>();
  @Output() createBills = new EventEmitter<RentRollCreateBillRequest[]>();
  @Output() openBill = new EventEmitter<ReceiptSelection>();

  private authService = inject(AuthService);
  private propertyAgreementService = inject(PropertyAgreementService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private formatter = inject(FormatterService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private receiptService = inject(ReceiptService);
  private dialog = inject(MatDialog);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private currencyDisplayService = inject(CurrencyDisplayService);

  isAdmin = false;
  canSkipRentRollLine = false;
  skippedRentRollKeys = new Set<string>();
  rentRollRows: RentRollRow[] = [];
  rentRollRowsDisplayAll: RentRollRowDisplay[] = [];
  rentRollRowsDisplay: RentRollRowDisplay[] = [];
  selectedRentRollRows: RentRollRowDisplay[] = [];
  groupItems = false;
  showCreatedBills = false;
  showInUsd = false;
  rateToUsdByCurrencyId = new Map<number, number | null | undefined>();
  cardReceiptRateByCurrencyId = new Map<number, number>();
  rentRollTotalAmount = 0;
  propertyAgreements: RentRollPropertyAgreement[] = [];
  chartOfAccounts: ChartOfAccountResponse[] = [];
  existingBillByMatchKey = new Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }>();
  existingBillByAgreementLinePeriodKey = new Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }>();
  loadSequence = 0;

  rentRollDisplayedColumns: ColumnSet = {
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch', sortType: 'natural' },
    vendorName: { displayAs: 'Vendor', wrap: true, maxWidth: '25ch' },
    chartOfAccountDisplay: { displayAs: 'Chart of Account', wrap: true, maxWidth: '25ch' },
    isRent: { displayAs: 'Is Rent', wrap: false, maxWidth: '10ch', alignment: 'center', headerAlignment: 'center', isCheckbox: true, checkboxEditable: false },
    receiptType: { displayAs: 'Type', wrap: false, maxWidth: '13ch' },
    billDateDisplay: { displayAs: 'Bill Date', wrap: false, maxWidth: '14ch', alignment: 'center', headerAlignment: 'center' },
    dueDateDisplay: { displayAs: 'Due Date', wrap: false, maxWidth: '14ch', alignment: 'center', headerAlignment: 'center' },
    depositAmountDisplay: { displayAs: 'Deposit', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    oneTimeAmountDisplay: { displayAs: 'One Time', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    monthlyAmountDisplay: { displayAs: 'Monthly', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    dailyAmountDisplay: { displayAs: 'Daily', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    totalAmountDisplay: { displayAs: 'Total', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['rentRoll']));
  destroy$ = new Subject<void>();

  //#region Rent Roll
  ngOnInit(): void {
    this.isAdmin = this.authService.isAdmin();
    this.canSkipRentRollLine = this.authService.isOrgAdmin();
    if (this.rentRollDisplayedColumns['isRent']) {
      this.rentRollDisplayedColumns['isRent'].checkboxEditable = this.isAdmin;
    }
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.currencyDisplayService.getShowInUsd$().pipe(takeUntil(this.destroy$)).subscribe(showInUsd => {
      this.showInUsd = showInUsd;
      if (this.propertyAgreements.length > 0) {
        this.rebuildRentRollRowsFromCachedAgreements();
      }
      this.markViewForCheck();
    });
    this.initializeChartOfAccounts();
    this.loadRentRoll();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['officeId'] || changes['propertyId'] || changes['refreshTrigger']) {
      this.loadRentRoll();
      return;
    }

    if (changes['searchDateRange']) {
      this.rebuildRentRollRowsFromCachedAgreements();
      this.loadExistingBillsForDateRange(this.loadSequence);
    }
  }

  loadRentRoll(): void {
    const currentLoadSequence = ++this.loadSequence;
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'rentRoll');

    this.propertyAgreementService.getPropertyAgreementRentRollByOfficeIds().pipe(
      take(1),
      takeUntil(this.destroy$),
      finalize(() => {
        if (this.shouldIgnoreLoadResult(currentLoadSequence)) {
          return;
        }
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'rentRoll');
        this.markViewForCheck();
      })
    ).subscribe({
      next: propertyAgreements => {
        if (this.shouldIgnoreLoadResult(currentLoadSequence)) {
          return;
        }
        this.propertyAgreements = this.filterPropertyAgreementsByProperty(this.filterPropertyAgreementsByOffice(propertyAgreements || []));
        this.rebuildRentRollRowsFromCachedAgreements();
        this.loadExistingBillsForDateRange(currentLoadSequence);
        this.markViewForCheck();
      },
      error: () => {
        if (this.shouldIgnoreLoadResult(currentLoadSequence)) {
          return;
        }
        this.isServiceError = true;
        this.propertyAgreements = [];
        this.rentRollRows = [];
        this.rentRollRowsDisplayAll = [];
        this.rentRollRowsDisplay = [];
        this.existingBillByMatchKey.clear();
        this.existingBillByAgreementLinePeriodKey.clear();
        this.selectedRentRollRows = [];
        this.rentRollTotalAmount = 0;
        this.markViewForCheck();
      }
    });
  }

  filterPropertyAgreementsByOffice(propertyAgreements: RentRollPropertyAgreement[]): RentRollPropertyAgreement[] {
    if (this.officeId == null) {
      return propertyAgreements;
    }
    // Company lines carry their own office like property lines, so they are filtered the same way.
    return propertyAgreements.filter(propertyAgreement => propertyAgreement.officeId === this.officeId);
  }

  /** Top bar Properties: one property, or Company for the lines with no property. */
  filterPropertyAgreementsByProperty(propertyAgreements: RentRollPropertyAgreement[]): RentRollPropertyAgreement[] {
    const selectedPropertyId = (this.propertyId || '').trim().toLowerCase();
    if (!selectedPropertyId) {
      return propertyAgreements;
    }
    return propertyAgreements.filter(propertyAgreement => isReceiptCompanyPropertyId(selectedPropertyId)
      ? isReceiptCompanyPropertyId(propertyAgreement.propertyId)
      : (propertyAgreement.propertyId || '').trim().toLowerCase() === selectedPropertyId);
  }

  rebuildRentRollRowsFromCachedAgreements(): void {
    this.rentRollRows = this.mappingService.mapRentRollRowsFromAgreements(this.propertyAgreements, this.searchDateRange);
    this.rentRollRowsDisplayAll = this.rentRollRows.map(row => ({
      propertyId: row.propertyId,
      agreementLineId: row.agreementLineId,
      billDate: row.billDate,
      propertyCode: row.propertyCode || '',
      vendorName: row.vendorName || '—',
      chartOfAccountDisplay: this.getChartOfAccountDisplay(row),
      terms: row.terms || '—',
      billDateDisplay: this.getBillDateDisplayForRow(row),
      dueDateDisplay: this.getDueDateDisplayForRow(row),
      depositAmountDisplay: this.getRentRollAmountDisplay(row.depositAmount, row.currencyId),
      oneTimeAmountDisplay: this.getRentRollAmountDisplay(row.oneTimeAmount, row.currencyId),
      monthlyAmountDisplay: this.getRentRollAmountDisplay(row.monthlyAmount, row.currencyId),
      dailyAmountDisplay: this.getRentRollAmountDisplay(row.dailyAmount, row.currencyId),
      totalAmountDisplay: this.getRentRollAmountDisplay(row.totalAmount, row.currencyId),
      depositAmountValue: Number(row.depositAmount || 0),
      oneTimeAmountValue: Number(row.oneTimeAmount || 0),
      monthlyAmountValue: Number(row.monthlyAmount || 0),
      dailyAmountValue: Number(row.dailyAmount || 0),
      totalAmountValue: Number(row.totalAmount || 0),
      currencyId: row.currencyId ?? Currency.Usd,
      isRent: !!row.isRent,
      receiptTypeId: row.receiptTypeId,
      receiptType: getReceiptType(row.receiptTypeId),
      notes: row.notes || '',
      hasExistingBill: this.hasExistingBillForRow(row),
      invoiceDisabled: false,
      skipDisabled: !this.canSkipRentRollLine || !this.getRentRollSkipKey(row)
    }));
    this.applyCreatedBillVisibilityFilter();
    this.rentRollTotalAmount = this.mappingService.sumRentRollTotal(this.rentRollRows);
    this.loadRentRollRatesToUsd();
  }

  get rentRollTotalsRow(): { [columnName: string]: string } | undefined {
    const visibleRows = this.getVisibleRentRollDisplayRows();
    if (visibleRows.length === 0) {
      return undefined;
    }
    return {
      propertyCode: 'Grand Total',
      totalAmountDisplay: this.getRentRollTotalDisplay(visibleRows)
    };
  }

  /** Each line in its agreement currency; with ShowUSD, in US dollars at today's rate (its own currency until the rate loads). */
  getRentRollAmountDisplay(value: number, currencyId: number | null | undefined): string {
    const numericValue = Number(value || 0);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      return '—';
    }
    const lineCurrencyId = Number(currencyId ?? Currency.Usd);
    const rate = this.getRentRollRateToUsd(lineCurrencyId);
    if (this.showInUsd && rate != null) {
      return this.formatter.currencyUsd(numericValue * rate);
    }
    return this.formatter.currencyWithSymbol(numericValue, lineCurrencyId);
  }

  getRentRollTotalDisplay(rows: RentRollRowDisplay[]): string {
    const currencyIds = [...new Set(rows.map(row => Number(row.currencyId ?? Currency.Usd)))];
    if (this.showInUsd && currencyIds.every(id => this.getRentRollRateToUsd(id) != null)) {
      const usdTotal = rows.reduce((sum, row) => sum + Number(row.totalAmountValue || 0) * (this.getRentRollRateToUsd(Number(row.currencyId ?? Currency.Usd)) ?? 1), 0);
      return usdTotal > 0 ? this.formatter.currencyUsd(usdTotal) : '—';
    }
    if (currencyIds.length > 1) {
      return 'Mixed currencies';
    }
    const total = rows.reduce((sum, row) => sum + Number(row.totalAmountValue || 0), 0);
    return this.getRentRollAmountDisplay(total, currencyIds[0]);
  }

  getRentRollRateToUsd(currencyId: number): number | null {
    return currencyId === Currency.Usd ? 1 : (this.rateToUsdByCurrencyId.get(currencyId) ?? null);
  }

  /** ShowUSD: today's rate for each agreement currency on the rent roll, loaded once each. */
  loadRentRollRatesToUsd(): void {
    if (!this.showInUsd) {
      return;
    }
    const missingCurrencyIds = [...new Set(this.rentRollRows.map(row => Number(row.currencyId ?? Currency.Usd)))]
      .filter(id => id !== Currency.Usd && !this.rateToUsdByCurrencyId.has(id));
    missingCurrencyIds.forEach(currencyId => {
      this.rateToUsdByCurrencyId.set(currencyId, undefined);
      this.currencyDisplayService.getRateToUsd(currencyId).pipe(take(1), takeUntil(this.destroy$)).subscribe(rate => {
        this.rateToUsdByCurrencyId.set(currencyId, rate);
        this.rebuildRentRollRowsFromCachedAgreements();
        this.markViewForCheck();
      });
    });
  }

  onShowInUsdToggleChange(showInUsd: boolean): void {
    this.currencyDisplayService.setShowInUsd(showInUsd);
  }

  onCreateBill(rowDisplay: RentRollRowDisplay): void {
    const row = this.resolveRentRollRow(rowDisplay);
    if (!row) {
      return;
    }
    if (!this.hasAgreementLineIdentifier(row)) {
      this.toastr.error('Unable to create bill: missing agreement line identifier.', 'Error');
      return;
    }
    const existingBill = this.getExistingBillMatchForRow(row);
    if (existingBill?.receiptId) {
      this.openBill.emit({
        receiptId: existingBill.receiptId,
        officeId: existingBill.officeId ?? row.officeId ?? null,
        propertyId: existingBill.propertyId || row.propertyId || null,
        agreementLineId: this.toAgreementLineIdNumber(row.agreementLineId),
        notes: (row.notes || '').trim() || null
      });
      return;
    }
    this.ensureCardReceiptRates([row], () => {
      const request = this.buildCreateBillRequest(row, rowDisplay);
      if (!request) {
        return;
      }
      this.createBill.emit(request);
    });
  }

  onSelectionSet(selection: SelectionModel<unknown> | null | undefined): void {
    const selected = Array.isArray(selection?.selected) ? selection.selected : [];
    this.selectedRentRollRows = selected
      .filter(item => !!item)
      .map(item => item as RentRollRowDisplay);
    this.markViewForCheck();
  }

  onCreateSelectedBills(): void {
    const selectedRows = this.selectedRentRollRows
      .map(rowDisplay => ({ rowDisplay, row: this.resolveRentRollRow(rowDisplay) }))
      .filter((item): item is { rowDisplay: RentRollRowDisplay; row: RentRollRow } => !!item.row)
      .filter(item => !this.hasExistingBillForRow(item.row));
    this.ensureCardReceiptRates(selectedRows.map(item => item.row), () => this.createSelectedBills(selectedRows));
  }

  createSelectedBills(selectedRows: { rowDisplay: RentRollRowDisplay; row: RentRollRow }[]): void {
    const uniqueAgreementLines = new Set<string>();
    let skippedMissingAgreementLineCount = 0;
    const requests: RentRollCreateBillRequest[] = [];
    const requestRows: { request: RentRollCreateBillRequest; row: RentRollRow }[] = [];

    selectedRows.forEach(item => {
      if (!this.hasAgreementLineIdentifier(item.row)) {
        skippedMissingAgreementLineCount++;
        return;
      }
      const agreementLineSelectionKey = this.buildAgreementLineSelectionKey(item.row);
      if (uniqueAgreementLines.has(agreementLineSelectionKey)) {
        return;
      }
      uniqueAgreementLines.add(agreementLineSelectionKey);
      const request = this.buildCreateBillRequest(item.row, item.rowDisplay);
      if (request) {
        requests.push(request);
        requestRows.push({ request, row: item.row });
      }
    });

    if (skippedMissingAgreementLineCount > 0) {
      this.toastr.warning(
        `Skipped ${skippedMissingAgreementLineCount} selected row${skippedMissingAgreementLineCount === 1 ? '' : 's'} with no agreement line id.`,
        'Create Bills'
      );
    }

    if (requests.length === 0) {
      this.toastr.info('All selected rows already have bills in the selected date range.', 'No New Bills');
      return;
    }
    this.createBills.emit(this.groupItems && this.showGroupItems ? this.buildGroupedCreateBillRequests(requestRows) : requests);
  }

  /** Group Items: one bill per vendor, bank card, office, currency, company/property and billing month, with a split per row. */
  buildGroupedCreateBillRequests(requestRows: { request: RentRollCreateBillRequest; row: RentRollRow }[]): RentRollCreateBillRequest[] {
    const groups = new Map<string, { request: RentRollCreateBillRequest; row: RentRollRow }[]>();
    requestRows.forEach(item => {
      const key = [(item.request.vendorId || '').trim().toLowerCase(), (item.request.vendorName || '').trim().toLowerCase(), item.request.bankCardId ?? 0, item.request.officeId ?? '', item.request.currencyId ?? Currency.Usd, isReceiptCompanyPropertyId(item.request.propertyId) ? 'company' : 'property', (item.request.billDate || '').slice(0, 7)].join('|');
      groups.set(key, [...(groups.get(key) || []), item]);
    });

    return [...groups.values()].map(groupRows => {
      const first = groupRows[0].request;
      if (groupRows.length === 1) {
        return first;
      }
      const amount = groupRows.reduce((sum, item) => sum + Number(item.request.amount || 0), 0);
      return {
        ...first,
        agreementLineId: null,
        notes: null,
        billDate: this.getEarliestDate(groupRows.map(item => item.request.billDate)),
        dueDate: this.getEarliestDate(groupRows.map(item => item.request.dueDate)),
        amount: this.utilityService.roundCurrency(amount),
        description: (first.vendorName || '').trim() || first.description,
        splits: groupRows.map(item => ({
          propertyId: item.request.propertyId,
          agreementLineId: item.request.agreementLineId,
          amount: Number(item.request.amount || 0),
          description: item.row.propertyCode && !item.request.description.includes(item.row.propertyCode) ? `${item.request.description} - ${item.row.propertyCode}` : item.request.description,
          receiptTypeId: item.request.receiptTypeId,
          chartOfAccountId: item.request.chartOfAccountId
        }))
      };
    });
  }

  getEarliestDate(dates: (string | null)[]): string | null {
    return dates.filter((date): date is string => !!date).sort()[0] ?? null;
  }

  onAddAgreementLineFromTop(): void {
    const selectedRow = this.selectedRentRollRows.length > 0
      ? this.resolveRentRollRow(this.selectedRentRollRows[0])
      : null;
    const fallbackRow = this.rentRollRowsDisplay.length > 0
      ? this.resolveRentRollRow(this.rentRollRowsDisplay[0])
      : null;
    this.openAddAgreementLineDialog(selectedRow || fallbackRow);
  }

  get showGroupItems(): boolean {
    return this.selectedRentRollRows.length > 1;
  }

  get isCreateBillsTopButtonDisabled(): boolean {
    if (this.selectedRentRollRows.length === 0) {
      return true;
    }
    return !this.selectedRentRollRows.some(rowDisplay => {
      const row = this.resolveRentRollRow(rowDisplay);
      return !!row && !this.hasExistingBillForRow(row);
    });
  }

  onToggleShowCreatedBills(): void {
    this.showCreatedBills = !this.showCreatedBills;
    this.applyCreatedBillVisibilityFilter();
    this.markViewForCheck();
  }

  onSkipRentRollRow(rowDisplay: RentRollRowDisplay): void {
    if (!this.canSkipRentRollLine) {
      return;
    }
    const row = this.resolveRentRollRow(rowDisplay);
    if (!row) {
      return;
    }
    const skipKey = this.getRentRollSkipKey(row);
    const agreementLineId = this.toAgreementLineIdNumber(row.agreementLineId);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDateForDisplay());
    if (!skipKey || !agreementLineId || !billPeriod) {
      this.toastr.warning('Unable to skip this line. Agreement line and bill period are required.', 'Skip');
      return;
    }
    this.skippedRentRollKeys.add(skipKey);
    this.applyCreatedBillVisibilityFilter();
    this.markViewForCheck();
    this.toastr.success(`Skipped agreement line for ${billPeriod}.`, 'Skip');
  }

  isRentRollRowSkipped(row: RentRollRow | RentRollRowDisplay): boolean {
    const skipKey = this.getRentRollSkipKey(row);
    return !!skipKey && this.skippedRentRollKeys.has(skipKey);
  }

  getRentRollSkipKey(row: RentRollRow | RentRollRowDisplay): string | null {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = this.toAgreementLineIdNumber(row.agreementLineId);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDateForDisplay());
    if (!propertyId || !agreementLineId || !billPeriod) {
      return null;
    }
    return this.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
  }

  onEditAgreementLine(rowDisplay: RentRollRowDisplay): void {
    const row = this.resolveRentRollRow(rowDisplay);
    if (!row) {
      return;
    }
    const dialogRef = this.dialog.open(RentRollEditLineDialogComponent, {
      width: '88rem',
      data: {
        isEdit: true,
        propertyCode: row.propertyCode,
        officeId: row.officeId,
        vendorId: row.vendorId,
        vendorName: row.vendorName,
        bankCardId: row.bankCardId,
        terms: row.terms,
        chartOfAccountId: row.chartOfAccountId,
        startDate: row.startDate,
        endDate: row.endDate,
        depositAmount: row.depositAmount,
        oneTimeAmount: row.oneTimeAmount,
        monthlyAmount: row.monthlyAmount,
        dailyAmount: row.dailyAmount,
        currencyId: row.currencyId ?? Currency.Usd,
        isRent: row.isRent,
        receiptTypeId: row.receiptTypeId,
        notes: row.notes
      }
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (!result) {
        return;
      }
      this.updateAgreementLine(row, {
        officeId: result.officeId ?? row.officeId ?? null,
        vendorId: result.vendorId,
        vendorName: result.vendorName,
        bankCardId: result.bankCardId,
        chartOfAccountId: result.chartOfAccountId,
        startDate: result.startDate,
        endDate: result.endDate,
        deposit: result.deposit,
        oneTime: result.oneTime,
        monthly: result.monthly,
        daily: result.daily,
        currencyId: result.currencyId,
        isRent: result.isRent,
        receiptTypeId: result.receiptTypeId,
        notes: result.notes,
        title: null
      }, {
        vendorName: result.vendorName,
        terms: result.terms
      });
    });
  }

  onLinkBill(rowDisplay: RentRollRowDisplay): void {
    const row = this.resolveRentRollRow(rowDisplay);
    if (!row || !this.hasAgreementLineIdentifier(row)) {
      return;
    }

    const dialogRef = this.dialog.open(RentRollLinkBillDialogComponent, {
      width: '88rem',
      data: {
        officeId: row.officeId ?? this.officeId ?? null,
        propertyId: row.propertyId,
        propertyCode: row.propertyCode,
        vendorId: row.vendorId,
        vendorName: row.vendorName,
        agreementLineId: row.agreementLineId || '',
        billDate: row.billDate,
        searchDateRange: this.searchDateRange
      } as RentRollLinkBillDialogData
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe((result: RentRollLinkBillDialogResult | undefined) => {
      const receiptId = (result?.receiptId || '').trim();
      const agreementLineId = this.toAgreementLineIdNumber(row.agreementLineId);
      if (!receiptId || !agreementLineId) {
        return;
      }

      this.receiptService.getReceiptById(receiptId).pipe(take(1)).subscribe({
        next: receipt => {
          if (!receipt) {
            this.toastr.error('Unable to load the selected bill.', 'Error');
            return;
          }
          if ((receipt.splits || []).some(split => this.toAgreementLineIdNumber(split.agreementLineId) === agreementLineId)) {
            this.toastr.info('This bill is already linked to this rent roll line.', 'Link Bill');
            return;
          }
          this.linkBillToAgreementLine(receipt, agreementLineId).pipe(take(1)).subscribe({
            next: () => {
              this.toastr.success('Bill linked to rent roll line.', 'Success');
              this.loadExistingBillsForDateRange(this.loadSequence);
            },
            error: () => {
              this.toastr.error('Unable to link bill to rent roll line.', 'Error');
            }
          });
        },
        error: () => {
          this.toastr.error('Unable to load the selected bill.', 'Error');
        }
      });
    });
  }

  linkBillToAgreementLine(receipt: ReceiptResponse, agreementLineId: number) {
    // The whole bill as loaded (currency and original amounts included), with only the agreement line changed.
    const updateRequest: ReceiptRequest = { ...this.mappingService.mapReceiptUpdateRequest(receipt), agreementLineId };
    return this.receiptService.updateReceipt(updateRequest);
  }

  openAddAgreementLineDialog(row: RentRollRow | null): void {
    const dialogRef = this.dialog.open(RentRollEditLineDialogComponent, {
      width: '88rem',
      data: {
        propertyId: row?.propertyId ?? null,
        propertyCode: row?.propertyCode || '',
        allowPropertySelection: true,
        // The top bar's office first; a row's office only when the top bar is on All Offices.
        officeId: this.officeId ?? row?.officeId ?? null,
        vendorId: null,
        vendorName: '',
        bankCardId: null,
        terms: 'Due on receipt',
        chartOfAccountId: null,
        startDate: null,
        endDate: null,
        depositAmount: 0,
        oneTimeAmount: 0,
        monthlyAmount: 0,
        dailyAmount: 0,
        currencyId: Currency.Usd,
        isRent: false,
        receiptTypeId: ReceiptType.Company,
        notes: ''
      } as RentRollEditLineDialogData
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (!result) {
        return;
      }
      this.createAgreementLine(result);
    });
  }

  createAgreementLine(result: RentRollEditLineDialogResult): void {
    const propertyId = (result.propertyId || '').trim();
    if (!propertyId) {
      this.toastr.error('Unable to add agreement line: missing property.', 'Error');
      return;
    }
    if (!result.officeId) {
      this.toastr.error('Unable to add agreement line: missing office.', 'Error');
      return;
    }

    const newLine: PropertyAgreementLineRequest = {
      agreementLineId: null,
      propertyId: isReceiptCompanyPropertyId(propertyId) ? RECEIPT_COMPANY_PROPERTY_ID : propertyId,
      officeId: result.officeId ?? null,
      title: null,
      vendorId: result.vendorId ?? null,
      vendorName: result.vendorName || null,
      bankCardId: result.bankCardId ?? null,
      chartOfAccountId: result.chartOfAccountId ?? null,
      startDate: result.startDate ?? null,
      endDate: result.endDate ?? null,
      deposit: result.deposit ?? 0,
      oneTime: result.oneTime ?? 0,
      monthly: result.monthly ?? 0,
      daily: result.daily ?? 0,
      currencyId: result.currencyId ?? Currency.Usd,
      isRent: !!result.isRent,
      receiptTypeId: result.receiptTypeId,
      notes: (result.notes || '').trim() || null
    };

    if (isReceiptCompanyPropertyId(propertyId)) {
      this.propertyAgreementService.createRentRollAgreementLine(newLine).pipe(take(1)).subscribe({
        next: () => {
          this.toastr.success('Agreement line added.', 'Success');
          this.loadRentRoll();
        },
        error: () => {
          this.toastr.error('Unable to add company agreement line.', 'Error');
        }
      });
      return;
    }

    this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(take(1)).subscribe({
      next: agreement => {
        if (!agreement) {
          const createPayload: PropertyAgreementRequest = {
            propertyId,
            managementFeeTypeId: ManagementFeeType.FlatRate,
            flatRateAmount: 0,
            ownerPaymentTypeId: OwnerPaymentType.Ach,
            agreementLines: [newLine]
          };
          this.propertyAgreementService.createPropertyAgreement(createPayload).pipe(take(1)).subscribe({
            next: () => {
              this.toastr.success('Agreement line added.', 'Success');
              this.loadRentRoll();
            },
            error: () => {
              this.toastr.error('Unable to create property agreement and add line.', 'Error');
            }
          });
          return;
        }

        const existingLines = [...(agreement.agreementLines || [])];
        const updatePayload: PropertyAgreementRequest = {
          ...agreement,
          agreementLines: [...existingLines, newLine]
        };

        this.propertyAgreementService.updatePropertyAgreement(updatePayload).pipe(take(1)).subscribe({
          next: () => {
            this.toastr.success('Agreement line added.', 'Success');
            this.loadRentRoll();
          },
          error: () => {
            this.toastr.error('Unable to add agreement line.', 'Error');
          }
        });
      },
      error: () => {
        this.toastr.error('Unable to load property agreement.', 'Error');
      }
    });
  }

  onRentRollCheckboxChange(event: RentRollRowDisplay & { __changedCheckboxColumn?: string; __checkboxValue?: boolean }): void {
    if (!this.isAdmin) {
      return;
    }
    const changedCheckboxColumn = String(event.__changedCheckboxColumn || '').trim();
    if (changedCheckboxColumn !== 'isRent') {
      return;
    }
    const row = this.resolveRentRollRow(event);
    if (!row) {
      return;
    }
    const nextIsRent = event.__checkboxValue === true;
    if (nextIsRent === !!row.isRent) {
      return;
    }
    this.updateAgreementLine(row, {
      vendorId: row.vendorId,
      chartOfAccountId: row.chartOfAccountId,
      startDate: row.startDate,
      endDate: row.endDate,
      deposit: row.depositAmount,
      oneTime: row.oneTimeAmount,
      monthly: row.monthlyAmount,
      daily: row.dailyAmount,
      isRent: nextIsRent,
      receiptTypeId: row.receiptTypeId,
      notes: row.notes || null,
      title: row.title || null
    }, {
      vendorName: row.vendorName,
      terms: row.terms
    });
  }

  onDeleteAgreementLine(rowDisplay: RentRollRowDisplay): void {
    const row = this.resolveRentRollRow(rowDisplay);
    if (!row) {
      return;
    }
    this.deleteAgreementLine(row);
  }

  onPropertyCodeClick(rowDisplay: RentRollRowDisplay): void {
    const propertyId = (rowDisplay?.propertyId || '').trim();
    if (!propertyId || isReceiptCompanyPropertyId(propertyId)) {
      return;
    }
    this.router.navigateByUrl(RouterUrl.replaceTokens(RouterUrl.Property, [propertyId]));
  }

  resolveRentRollRow(rowDisplay: RentRollRowDisplay): RentRollRow | null {
    const propertyId = (rowDisplay?.propertyId || '').trim();
    const agreementLineId = rowDisplay?.agreementLineId;
    const billDate = (rowDisplay?.billDate || '').trim() || null;
    const match = this.rentRollRows.find(row =>
      row.propertyId === propertyId
      && (row.agreementLineId ?? null) === (agreementLineId ?? null)
      && ((row.billDate || '').trim() || null) === billDate
    );
    return match || null;
  }

  buildCreateBillRequest(row: RentRollRow, rowDisplay?: RentRollRowDisplay): RentRollCreateBillRequest | null {
    const description = (row.vendorName || '').trim() || `Rent Roll - ${row.propertyCode}`;
    const dueDate = this.resolveDueDateForRow(row);
    const amount = Number(rowDisplay?.totalAmountValue ?? row.totalAmount ?? 0);
    return {
      propertyId: row.propertyId,
      officeId: row.officeId,
      agreementLineId: row.agreementLineId,
      notes: row.notes || null,
      billDate: row.billDate,
      dueDate,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      bankCardId: row.bankCardId ?? null,
      chartOfAccountId: row.chartOfAccountId,
      receiptTypeId: row.receiptTypeId,
      terms: row.terms,
      description,
      amount: this.toCardReceiptAmount(row, Number.isFinite(amount) ? amount : Number(row.totalAmount || 0)),
      currencyId: this.isForeignCardRow(row) ? Currency.Usd : (row.currencyId ?? Currency.Usd)
    };
  }

  /** Card receipts are USD only: a foreign agreement line paid by card is converted at today's rate (the amount stays editable). */
  isForeignCardRow(row: RentRollRow): boolean {
    return Number(row.bankCardId ?? 0) > 0 && Number(row.currencyId ?? Currency.Usd) !== Currency.Usd;
  }

  toCardReceiptAmount(row: RentRollRow, amount: number): number {
    if (!this.isForeignCardRow(row)) {
      return amount;
    }
    const rate = this.cardReceiptRateByCurrencyId.get(Number(row.currencyId)) ?? this.getRentRollRateToUsd(Number(row.currencyId)) ?? 1;
    return Math.round(amount * rate * 100) / 100;
  }

  /** Gets today's rate for the currencies of card rows before their bills are built; nothing is created if a rate can't be retrieved. */
  ensureCardReceiptRates(rows: RentRollRow[], proceed: () => void): void {
    const currencyIds = [...new Set(rows.filter(row => this.isForeignCardRow(row)).map(row => Number(row.currencyId)))]
      .filter(currencyId => !this.cardReceiptRateByCurrencyId.has(currencyId));
    if (currencyIds.length === 0) {
      proceed();
      return;
    }
    forkJoin(currencyIds.map(currencyId => this.currencyDisplayService.getRateToUsd(currencyId).pipe(take(1)))).pipe(takeUntil(this.destroy$)).subscribe(rates => {
      const missingIndex = rates.findIndex(rate => rate == null);
      if (missingIndex >= 0) {
        const code = getCurrency(currencyIds[missingIndex]).substring(0, 3);
        this.toastr.error(`Card receipts are in USD, and today's ${code} to USD rate couldn't be retrieved. No bills were created.`, 'Create Bills');
        return;
      }
      currencyIds.forEach((currencyId, index) => this.cardReceiptRateByCurrencyId.set(currencyId, Number(rates[index])));
      proceed();
    });
  }

  initializeChartOfAccounts(): void {
    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe(() => {
      this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
        this.chartOfAccounts = accounts || [];
        this.rebuildRentRollRowsFromCachedAgreements();
        this.markViewForCheck();
      });
    });
  }

  getChartOfAccountDisplay(row: RentRollRow): string {
    if (row.chartOfAccountId == null) {
      return '—';
    }
    const matchingAccount = this.chartOfAccounts.find(account =>
      account.accountId === row.chartOfAccountId
      && (row.officeId == null || account.officeId === row.officeId)
    ) || this.chartOfAccounts.find(account => account.accountId === row.chartOfAccountId);
    return this.utilityService.getChartOfAccountDropdownLabel(matchingAccount ?? null, row.chartOfAccountId) || '—';
  }

  applyCreatedBillVisibilityFilter(): void {
    this.rentRollRowsDisplay = this.getVisibleRentRollDisplayRows();
    this.selectedRentRollRows = [];
  }

  getVisibleRentRollRows(): RentRollRow[] {
    const rows = this.showCreatedBills
      ? this.rentRollRows
      : this.rentRollRows.filter(row => !this.hasExistingBillForRow(row));
    return rows.filter(row => !this.isRentRollRowSkipped(row));
  }

  getVisibleRentRollDisplayRows(): RentRollRowDisplay[] {
    const rows = this.showCreatedBills
      ? this.rentRollRowsDisplayAll
      : this.rentRollRowsDisplayAll.filter(row => !row.hasExistingBill);
    return rows.filter(row => !this.isRentRollRowSkipped(row));
  }

  loadExistingBillsForDateRange(loadSequence: number): void {
    const request = this.buildBillSearchRequest();
    if (!request) {
      this.existingBillByMatchKey.clear();
      this.existingBillByAgreementLinePeriodKey.clear();
      this.rebuildRentRollRowsFromCachedAgreements();
      this.markViewForCheck();
      return;
    }

    this.receiptService.searchReceipts(request).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: receipts => {
        if (this.shouldIgnoreLoadResult(loadSequence)) {
          return;
        }
        this.existingBillByMatchKey = this.buildExistingBillMatchKeys(receipts || []);
        this.existingBillByAgreementLinePeriodKey = this.buildExistingBillByAgreementLinePeriodKeys(receipts || []);
        this.rebuildRentRollRowsFromCachedAgreements();
        this.markViewForCheck();
      },
      error: () => {
        if (this.shouldIgnoreLoadResult(loadSequence)) {
          return;
        }
        this.existingBillByMatchKey.clear();
        this.existingBillByAgreementLinePeriodKey.clear();
        this.rebuildRentRollRowsFromCachedAgreements();
        this.markViewForCheck();
      }
    });
  }

  buildBillSearchRequest(): MaintenanceListSearchRequest | null {
    const officeIds = this.resolveOfficeIdsForBillSearch();
    if (officeIds.length === 0) {
      return null;
    }
    return {
      officeIds,
      startDate: this.searchDateRange.startDate ?? null,
      endDate: this.searchDateRange.endDate ?? null,
      // Bills and card charges both settle a rent roll line, so search all receipts (no receiptKind).
      includeInactive: false
    };
  }

  resolveOfficeIdsForBillSearch(): number[] {
    const explicitOfficeId = Number(this.officeId || 0);
    if (Number.isFinite(explicitOfficeId) && explicitOfficeId > 0) {
      return [explicitOfficeId];
    }
    const officeIds = new Set<number>();
    (this.propertyAgreements || []).forEach(agreement => {
      const officeId = Number(agreement.officeId || 0);
      if (Number.isFinite(officeId) && officeId > 0) {
        officeIds.add(officeId);
      }
    });
    return Array.from(officeIds.values());
  }

  buildExistingBillMatchKeys(receipts: ReceiptResponse[]): Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }> {
    const keys = new Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }>();
    (receipts || []).forEach(receipt => {
      const vendorId = (receipt.vendorId || '').trim().toLowerCase();
      const propertyIds = (receipt.propertyIds || []).map(propertyId => (propertyId || '').trim()).filter(id => !!id);
      if (!vendorId || propertyIds.length === 0) {
        return;
      }

      (receipt.splits || []).forEach(split => {
        const chartOfAccountId = Number(split.chartOfAccountId || 0);
        const amountCents = Math.round(Number(split.amount || 0) * 100);
        const billPeriod = this.resolveBillMatchPeriod(receipt.receiptDate);
        if (!Number.isFinite(chartOfAccountId) || chartOfAccountId <= 0 || !Number.isFinite(amountCents) || amountCents <= 0) {
          return;
        }
        if (!billPeriod) {
          return;
        }
        propertyIds.forEach(propertyId => {
          const key = this.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
          if (!keys.has(key)) {
            keys.set(key, {
              billDate: receipt.receiptDate ?? null,
              dueDate: receipt.dueDate ?? null,
              receiptId: receipt.receiptId ?? null,
              officeId: receipt.officeId ?? null,
              propertyId: propertyId ?? null
            });
          }
        });
      });
    });
    return keys;
  }

  hasExistingBillForRow(row: RentRollRow): boolean {
    const agreementLineMatch = this.getExistingBillByAgreementLineMatchForRow(row);
    if (agreementLineMatch) {
      return true;
    }

    const propertyId = (row.propertyId || '').trim();
    const vendorId = (row.vendorId || '').trim().toLowerCase();
    const chartOfAccountId = Number(row.chartOfAccountId || 0);
    const amountCents = Math.round(Number(row.totalAmount || 0) * 100);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDateForDisplay());
    if (!propertyId || !vendorId || chartOfAccountId <= 0 || amountCents <= 0 || !billPeriod) {
      return false;
    }
    const key = this.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
    return this.existingBillByMatchKey.has(key);
  }

  buildBillMatchKey(propertyId: string, vendorId: string, chartOfAccountId: number, amountCents: number, billPeriod: string): string {
    return `${propertyId.trim().toLowerCase()}|${vendorId.trim().toLowerCase()}|${chartOfAccountId}|${amountCents}|${billPeriod.trim()}`;
  }

  getBillDateDisplayForRow(row: RentRollRow): string {
    const match = this.getExistingBillMatchForRow(row);
    const rawDate = match?.billDate ?? row.billDate ?? this.resolveDefaultBillDateForDisplay();
    return this.formatter.formatDateString(rawDate) || '—';
  }

  getDueDateDisplayForRow(row: RentRollRow): string {
    const match = this.getExistingBillMatchForRow(row);
    const rawDate = match?.dueDate ?? this.resolveDueDateForRow(row);
    return this.formatter.formatDateString(rawDate) || '—';
  }

  getExistingBillMatchForRow(row: RentRollRow): { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null } | null {
    const agreementLineMatch = this.getExistingBillByAgreementLineMatchForRow(row);
    if (agreementLineMatch) {
      return agreementLineMatch;
    }

    const propertyId = (row.propertyId || '').trim();
    const vendorId = (row.vendorId || '').trim().toLowerCase();
    const chartOfAccountId = Number(row.chartOfAccountId || 0);
    const amountCents = Math.round(Number(row.totalAmount || 0) * 100);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDateForDisplay());
    if (!propertyId || !vendorId || chartOfAccountId <= 0 || amountCents <= 0 || !billPeriod) {
      return null;
    }
    const key = this.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
    return this.existingBillByMatchKey.get(key) || null;
  }

  buildExistingBillByAgreementLinePeriodKeys(receipts: ReceiptResponse[]): Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }> {
    const keys = new Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }>();
    (receipts || []).forEach(receipt => {
      // The bill's own agreement line, plus each split's (Group Items bills link every row through its split).
      const agreementLineIds = [...new Set([receipt.agreementLineId, ...(receipt.splits || []).map(split => split.agreementLineId)]
        .map(id => this.toAgreementLineIdNumber(id))
        .filter((id): id is number => !!id))];
      const billPeriod = this.resolveBillMatchPeriod(receipt.receiptDate);
      const propertyIds = (receipt.propertyIds || []).map(propertyId => (propertyId || '').trim()).filter(id => !!id);
      if (agreementLineIds.length === 0 || !billPeriod || propertyIds.length === 0) {
        return;
      }

      agreementLineIds.forEach(agreementLineId => propertyIds.forEach(propertyId => {
        const key = this.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
        if (!keys.has(key)) {
          keys.set(key, {
            billDate: receipt.receiptDate ?? null,
            dueDate: receipt.dueDate ?? null,
            receiptId: receipt.receiptId ?? null,
            officeId: receipt.officeId ?? null,
            propertyId: propertyId ?? null
          });
        }
      }));
    });
    return keys;
  }

  getExistingBillByAgreementLineMatchForRow(row: RentRollRow): { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null } | null {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = this.toAgreementLineIdNumber(row.agreementLineId);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDateForDisplay());
    if (!propertyId || !agreementLineId || !billPeriod) {
      return null;
    }

    const key = this.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
    return this.existingBillByAgreementLinePeriodKey.get(key) || null;
  }

  buildAgreementLinePeriodKey(propertyId: string, agreementLineId: number, billPeriod: string): string {
    return `${propertyId.trim().toLowerCase()}|${agreementLineId}|${billPeriod.trim()}`;
  }

  resolveDefaultBillDateForDisplay(): string | null {
    return this.searchDateRange.endDate || this.searchDateRange.startDate || this.utilityService.formatDateOnlyForApi(new Date());
  }

  resolveDueDateForRow(row: RentRollRow): string | null {
    const billDate = this.normalizeDateOnlyString(row.billDate) || this.normalizeDateOnlyString(this.resolveDefaultBillDateForDisplay());
    if (!billDate) {
      return null;
    }
    if (row.isRent) {
      const billDateValue = this.utilityService.parseDateOnlyStringToDate(billDate);
      if (!billDateValue) {
        return billDate;
      }
      const startDate = this.utilityService.parseDateOnlyStringToDate(row.startDate);
      const isMoveInMonth = !!startDate
        && startDate.getFullYear() === billDateValue.getFullYear()
        && startDate.getMonth() === billDateValue.getMonth();
      if (isMoveInMonth && startDate.getDate() > 1) {
        return billDate;
      }
      const firstOfMonth = new Date(billDateValue.getFullYear(), billDateValue.getMonth(), 1);
      return this.utilityService.formatDateOnlyForApi(firstOfMonth) || billDate;
    }
    const netDays = this.resolveNetDaysFromTerms(row.terms);
    if (netDays <= 0) {
      return billDate;
    }
    const billDateValue = this.utilityService.parseDateOnlyStringToDate(billDate);
    if (!billDateValue) {
      return billDate;
    }
    const dueDateValue = this.utilityService.addCalendarDaysToDate(billDateValue, netDays);
    return this.utilityService.formatDateOnlyForApi(dueDateValue || billDateValue) || billDate;
  }

  resolveNetDaysFromTerms(terms: string | null | undefined): number {
    const normalizedTerms = String(terms || '').trim();
    if (!normalizedTerms) {
      return 0;
    }
    const netMatch = /\bnet\s*-?\s*(\d+)\b/i.exec(normalizedTerms);
    if (!netMatch) {
      return 0;
    }
    const days = Number(netMatch[1]);
    if (!Number.isFinite(days) || days <= 0) {
      return 0;
    }
    return Math.trunc(days);
  }

  normalizeDateOnlyString(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    const parsed = this.utilityService.parseDateOnlyStringToDate(value);
    if (!parsed) {
      return null;
    }
    return this.utilityService.formatDateOnlyForApi(parsed);
  }

  toAgreementLineIdNumber(value: string | number | null | undefined): number | null {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return Math.trunc(parsed);
  }

  hasAgreementLineIdentifier(row: RentRollRow): boolean {
    const agreementLineId = String(row?.agreementLineId || '').trim();
    return agreementLineId.length > 0;
  }

  buildAgreementLineSelectionKey(row: RentRollRow): string {
    const propertyId = String(row?.propertyId || '').trim().toLowerCase();
    const agreementLineId = String(row?.agreementLineId || '').trim().toLowerCase();
    return `${propertyId}|${agreementLineId}`;
  }

  resolveBillMatchPeriod(value: string | null | undefined): string | null {
    const normalizedDate = this.normalizeDateOnlyString(value);
    if (!normalizedDate) {
      return null;
    }
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(normalizedDate);
    if (!match) {
      return null;
    }
    return `${match[1]}-${match[2]}`;
  }

  updateAgreementLine(
    row: RentRollRow,
    updates: PropertyAgreementLineRequest,
    optimisticDisplayUpdates?: { vendorName?: string; terms?: string }
  ): void {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = row.agreementLineId;
    if (!propertyId || !agreementLineId) {
      return;
    }

    const propertyAgreementsSnapshot = this.clonePropertyAgreements();
    this.applyOptimisticAgreementLineUpdate(row, updates, optimisticDisplayUpdates);

    if (isReceiptCompanyPropertyId(propertyId)) {
      const payload: PropertyAgreementLineRequest & { agreementLineId: string } = {
        agreementLineId,
        propertyId: RECEIPT_COMPANY_PROPERTY_ID,
        ...updates
      };
      this.propertyAgreementService.updateRentRollAgreementLine(payload).pipe(take(1)).subscribe({
        next: () => {
          this.toastr.success('Agreement line updated.', 'Success');
        },
        error: () => {
          this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
          this.toastr.error('Unable to update agreement line.', 'Error');
        }
      });
      return;
    }

    this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(take(1)).subscribe({
      next: agreement => {
        if (!agreement) {
          this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
          return;
        }
        const lines = [...(agreement.agreementLines || [])];
        const lineIndex = lines.findIndex(line => (line.agreementLineId || null) === agreementLineId);
        if (lineIndex < 0) {
          this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
          return;
        }
        lines[lineIndex] = {
          ...lines[lineIndex],
          ...updates
        };
        const payload: PropertyAgreementRequest = {
          ...agreement,
          agreementLines: lines
        };
        this.propertyAgreementService.updatePropertyAgreement(payload).pipe(take(1)).subscribe({
          next: () => {
            this.toastr.success('Agreement line updated.', 'Success');
          },
          error: () => {
            this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
            this.toastr.error('Unable to update agreement line.', 'Error');
          }
        });
      },
      error: () => {
        this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
        this.toastr.error('Unable to update agreement line.', 'Error');
      }
    });
  }

  deleteAgreementLine(row: RentRollRow): void {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = row.agreementLineId;
    if (!propertyId || !agreementLineId) {
      return;
    }

    if (isReceiptCompanyPropertyId(propertyId)) {
      this.propertyAgreementService.deleteRentRollAgreementLine(agreementLineId).pipe(take(1)).subscribe({
        next: () => {
          this.toastr.success('Agreement line deleted.', 'Success');
          this.loadRentRoll();
        },
        error: () => {
          this.toastr.error('Unable to delete agreement line.', 'Error');
        }
      });
      return;
    }

    this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(take(1)).subscribe({
      next: agreement => {
        if (!agreement) {
          return;
        }
        const lines = [...(agreement.agreementLines || [])]
          .filter(line => (line.agreementLineId || null) !== agreementLineId);
        const payload: PropertyAgreementRequest = {
          ...agreement,
          agreementLines: lines
        };
        this.propertyAgreementService.updatePropertyAgreement(payload).pipe(take(1)).subscribe({
          next: () => {
            this.toastr.success('Agreement line deleted.', 'Success');
            this.loadRentRoll();
          },
          error: () => {
            this.toastr.error('Unable to delete agreement line.', 'Error');
          }
        });
      }
    });
  }

  shouldIgnoreLoadResult(loadSequence: number): boolean {
    return this.loadSequence !== loadSequence;
  }

  clonePropertyAgreements(): RentRollPropertyAgreement[] {
    return (this.propertyAgreements || []).map(propertyAgreement => ({
      ...propertyAgreement,
      agreementLines: (propertyAgreement.agreementLines || []).map(line => ({ ...line }))
    }));
  }

  restorePropertyAgreementsFromSnapshot(snapshot: RentRollPropertyAgreement[]): void {
    this.propertyAgreements = snapshot;
    this.rebuildRentRollRowsFromCachedAgreements();
    this.markViewForCheck();
  }

  applyOptimisticAgreementLineUpdate(
    row: RentRollRow,
    updates: PropertyAgreementLineRequest,
    optimisticDisplayUpdates?: { vendorName?: string; terms?: string }
  ): void {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = row.agreementLineId;
    if (!propertyId || !agreementLineId) {
      return;
    }

    const propertyAgreement = (this.propertyAgreements || []).find(item =>
      (item.propertyId || '').trim() === propertyId
      || (isReceiptCompanyPropertyId(propertyId) && isReceiptCompanyPropertyId(item.propertyId)));
    const agreementLines = propertyAgreement?.agreementLines || [];
    const line = agreementLines.find(item => (item.agreementLineId || null) === agreementLineId) as PropertyAgreementLineResponse | undefined;
    if (!line) {
      return;
    }

    line.vendorId = updates.vendorId ?? null;
    line.chartOfAccountId = updates.chartOfAccountId ?? null;
    line.startDate = updates.startDate ?? null;
    line.endDate = updates.endDate ?? null;
    line.deposit = updates.deposit ?? 0;
    line.oneTime = updates.oneTime ?? 0;
    line.monthly = updates.monthly ?? 0;
    line.daily = updates.daily ?? 0;
    line.currencyId = updates.currencyId ?? line.currencyId ?? Currency.Usd;
    line.isRent = updates.isRent ?? false;
    line.receiptTypeId = updates.receiptTypeId ?? ReceiptType.Company;
    line.notes = updates.notes ?? null;
    line.title = updates.title ?? null;
    if (optimisticDisplayUpdates?.vendorName != null) {
      line.vendorName = optimisticDisplayUpdates.vendorName;
    }
    if (optimisticDisplayUpdates?.terms != null) {
      line.terms = optimisticDisplayUpdates.terms;
    }

    this.rebuildRentRollRowsFromCachedAgreements();
    this.markViewForCheck();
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
