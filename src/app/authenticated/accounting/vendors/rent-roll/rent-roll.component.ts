import { CommonModule } from '@angular/common';
import { SelectionModel } from '@angular/cdk/collections';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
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
import { RentRollService } from '../../services/rent-roll.service';
import { Currency } from '../../models/accounting-enum';
import { ChartOfAccountResponse } from '../../models/chart-of-accounts.model';
import { ReceiptService } from '../../../maintenance/services/receipt.service';
import { ReceiptResponse, ReceiptSelection, ReceiptRequest, isReceiptCompanyPropertyId } from '../../../maintenance/models/receipt.model';
import { MaintenanceListSearchRequest } from '../../../maintenance/models/maintenance-search.model';
import { DataTableFilterActionsDirective } from '../../../shared/data-table/data-table-filter-actions.directive';
import { ReceiptType, getReceiptType } from '../../../maintenance/models/maintenance-enums';
import { DataTableComponent } from '../../../shared/data-table/data-table.component';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { PropertyAgreementLineResponse } from '../../../properties/models/property-agreement.model';
import { PropertyAgreementLineRequest, PropertyAgreementRequest } from '../../../properties/models/property-agreement.model';
import { PropertyAgreementService } from '../../../properties/services/property-agreement.service';
import { RentRollBillMatches, RentRollCreateBillRequest, RentRollEditLineDialogResult, RentRollLinkBillDialogData, RentRollLinkBillDialogResult, RentRollPropertyAgreement, RentRollRow, RentRollRowDisplay } from '../../models/rent-roll.model';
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
  private rentRollService = inject(RentRollService);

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
      if (showInUsd) {
        this.rateToUsdByCurrencyId.clear();
      }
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
    // Fresh rates with each load (ShowUSD estimates).
    this.rateToUsdByCurrencyId.clear();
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
    // Company lines carry their own office like property lines, so they are filtered the same way.
    return this.rentRollService.filterPropertyAgreementsByOffice(propertyAgreements, this.officeId);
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
      this.toastr.error('The bill could not be created because the agreement line could not be found. Please refresh the page and try again.', 'Error');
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
    const request = this.buildCreateBillRequest(row, rowDisplay);
    if (!request) {
      return;
    }
    this.createBill.emit(request);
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
    this.createSelectedBills(selectedRows);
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
        `${skippedMissingAgreementLineCount} selected row${skippedMissingAgreementLineCount === 1 ? ' was skipped because it has' : 's were skipped because they have'} no agreement line.`,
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
      this.toastr.warning('This line could not be skipped because it has no agreement line or bill period.', 'Skip');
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
      data: this.rentRollService.buildEditLineDialogData(row)
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (!result) {
        return;
      }
      this.updateAgreementLine(row, this.rentRollService.buildAgreementLineUpdates(row, result), {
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
            this.toastr.error('The selected bill could not be loaded. Please try again later, or contact your administrator.', 'Error');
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
              this.toastr.error('The bill could not be linked. Please try again later, or contact your administrator.', 'Error');
            }
          });
        },
        error: () => {
          this.toastr.error('The selected bill could not be loaded. Please try again later, or contact your administrator.', 'Error');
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
      data: this.rentRollService.buildAddLineDialogData(row, this.officeId)
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (!result) {
        return;
      }
      this.createAgreementLine(result);
    });
  }

  createAgreementLine(result: RentRollEditLineDialogResult): void {
    this.rentRollService.addAgreementLine(result).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Agreement line added.', 'Success');
        this.loadRentRoll();
      },
      error: (error: Error) => {
        this.toastr.error(error?.message || 'The agreement line could not be added. Please try again later, or contact your administrator.', 'Error');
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
    return this.rentRollService.buildCreateBillRequest(row, this.searchDateRange, rowDisplay?.totalAmountValue);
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
    return this.rentRollService.buildBillSearchRequest(this.officeId, this.propertyAgreements, this.searchDateRange);
  }

  resolveOfficeIdsForBillSearch(): number[] {
    return this.rentRollService.resolveOfficeIdsForBillSearch(this.officeId, this.propertyAgreements);
  }

  buildExistingBillMatchKeys(receipts: ReceiptResponse[]): Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }> {
    return this.rentRollService.buildExistingBillMatchKeys(receipts);
  }

  hasExistingBillForRow(row: RentRollRow): boolean {
    return !!this.getExistingBillMatchForRow(row);
  }

  buildBillMatchKey(propertyId: string, vendorId: string, chartOfAccountId: number, amountCents: number, billPeriod: string): string {
    return this.rentRollService.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
  }

  getBillDateDisplayForRow(row: RentRollRow): string {
    const match = this.getExistingBillMatchForRow(row);
    const rawDate = this.rentRollService.getBillDateForRow(row, match, this.searchDateRange);
    return this.formatter.formatDateString(rawDate ?? undefined) || '—';
  }

  getDueDateDisplayForRow(row: RentRollRow): string {
    const match = this.getExistingBillMatchForRow(row);
    const rawDate = this.rentRollService.getDueDateForRow(row, match, this.searchDateRange);
    return this.formatter.formatDateString(rawDate ?? undefined) || '—';
  }

  getExistingBillMatchForRow(row: RentRollRow): { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null } | null {
    return this.rentRollService.getExistingBillMatchForRow(row, this.getBillMatches(), this.searchDateRange);
  }

  buildExistingBillByAgreementLinePeriodKeys(receipts: ReceiptResponse[]): Map<string, { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null }> {
    return this.rentRollService.buildExistingBillByAgreementLinePeriodKeys(receipts);
  }

  getExistingBillByAgreementLineMatchForRow(row: RentRollRow): { billDate: string | null; dueDate: string | null; receiptId: string | null; officeId: number | null; propertyId: string | null } | null {
    return this.rentRollService.getExistingBillByAgreementLineMatchForRow(row, this.getBillMatches(), this.searchDateRange);
  }

  getBillMatches(): RentRollBillMatches {
    return { byMatchKey: this.existingBillByMatchKey, byAgreementLinePeriodKey: this.existingBillByAgreementLinePeriodKey };
  }

  buildAgreementLinePeriodKey(propertyId: string, agreementLineId: number, billPeriod: string): string {
    return this.rentRollService.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
  }

  resolveDefaultBillDateForDisplay(): string | null {
    return this.rentRollService.resolveDefaultBillDate(this.searchDateRange);
  }

  resolveDueDateForRow(row: RentRollRow): string | null {
    return this.rentRollService.resolveDueDateForRow(row, this.searchDateRange);
  }

  resolveNetDaysFromTerms(terms: string | null | undefined): number {
    return this.rentRollService.resolveNetDaysFromTerms(terms);
  }

  normalizeDateOnlyString(value: string | null | undefined): string | null {
    return this.rentRollService.normalizeDateOnlyString(value);
  }

  toAgreementLineIdNumber(value: string | number | null | undefined): number | null {
    return this.rentRollService.toAgreementLineIdNumber(value);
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
    return this.rentRollService.resolveBillMatchPeriod(value);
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

    this.rentRollService.saveAgreementLine(row, updates).pipe(take(1)).subscribe({
      next: saved => {
        if (!saved) {
          this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
          return;
        }
        this.toastr.success('Agreement line updated.', 'Success');
      },
      error: () => {
        this.restorePropertyAgreementsFromSnapshot(propertyAgreementsSnapshot);
        this.toastr.error('The agreement line could not be updated. Please try again later, or contact your administrator.', 'Error');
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
          this.toastr.error('The agreement line could not be deleted. Please try again later, or contact your administrator.', 'Error');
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
            this.toastr.error('The agreement line could not be deleted. Please try again later, or contact your administrator.', 'Error');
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
