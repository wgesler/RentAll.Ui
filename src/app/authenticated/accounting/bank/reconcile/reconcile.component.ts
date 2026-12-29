import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, catchError, finalize, forkJoin, map, of, Subject, switchMap, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { CommonMessage } from '../../../../enums/common-message-enum';
import { AuthService } from '../../../../services/auth.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { DEFAULT_RECONCILE_VISIBLE_COLUMNS, RECONCILE_COLUMN_HEADERS, RECONCILE_CONFIGURABLE_COLUMN_ORDER, RECONCILE_FIXED_COLUMN_KEYS, RECONCILE_TABLE_COLUMN_ORDER, ReconcileColumnKey, ReconcileColumnPreferencesState, ReconcileColumnsDialogResult, ReconcileJournalEntryLineMark, ReconcileLineDisplay, ReconcileSide, BeginReconciliationDialogResult, ReconcileSortDirection, ReconcileSortState, ReconcileStickyFilterState } from '../../models/reconcile.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { ReconcileDraftService } from '../../services/reconcile-draft.service';
import { ReconcileColumnsDialogComponent } from './reconcile-columns-dialog.component';

@Component({
  selector: 'app-reconcile',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './reconcile.component.html',
  styleUrl: './reconcile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReconcileComponent implements OnInit, OnChanges, OnDestroy {

  @Input() officeId: number | null = null;
  @Input() organizationId = '';
  @Input() chartOfAccountId: number | null = null;
  @Input() searchDateRange: { startDate: string | null; endDate: string | null } | null = null;
  @Input() refreshTrigger = 0;
  @Input() setup: BeginReconciliationDialogResult | null = null;
  @Output() leaveEvent = new EventEmitter<void>();
  @Output() reconcileCompleteEvent = new EventEmitter<void>();
  @Output() modifyEvent = new EventEmitter<void>();

  private generalLedgerService = inject(GeneralLedgerService);
  private reconcileDraftService = inject(ReconcileDraftService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private dialog = inject(MatDialog);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  tableColumnOrder = RECONCILE_TABLE_COLUMN_ORDER;
  tableName = 'reconcile-list';
  placeholderMessage = 'Select an Account to Reconcile.';
  filterVal = '';
  filterSticky = false;
  paymentsLines: ReconcileLineDisplay[] = [];
  depositsLines: ReconcileLineDisplay[] = [];
  paymentsVisibleColumns: ReconcileColumnKey[] = [...DEFAULT_RECONCILE_VISIBLE_COLUMNS];
  depositsVisibleColumns: ReconcileColumnKey[] = [...DEFAULT_RECONCILE_VISIBLE_COLUMNS];
  paymentsSort: ReconcileSortState = { column: null, direction: 'asc' };
  depositsSort: ReconcileSortState = { column: null, direction: 'asc' };
  beginningBalance = 0;
  endingBalanceInput = '';
  serviceChargeInput = '';
  interestEarnedInput = '';
  isSavingReconcile = false;
  reconcileLoadCancel$ = new Subject<void>();
  stickyFilterStorageKeyPrefix = 'rentall-datatable-sticky';
  columnPreferencesStorageKeyPrefix = 'rentall-reconcile-columns';

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set());
  destroy$ = new Subject<void>();

  //#region Reconcile
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.resetViewState();
    this.applyStickyFilterFromStorage();
    this.applyColumnPreferencesFromStorage();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['officeId'] || changes['chartOfAccountId'] || changes['searchDateRange'] || changes['refreshTrigger'] || changes['setup']) {
      this.loadJournalEntries();
    }
  }

  get showReconcileToolbar(): boolean {
    return !this.isReconcileSelectPrompt;
  }

  get showReconcileFooter(): boolean {
    return this.showReconcileToolbar && !this.placeholderMessage;
  }

  get clearedDepositsCount(): number {
    return this.depositsLines.filter(line => line.isCleared).length;
  }

  get clearedDepositsTotal(): number {
    return this.sumClearedAmounts(this.depositsLines);
  }

  get clearedPaymentsCount(): number {
    return this.paymentsLines.filter(line => line.isCleared).length;
  }

  get clearedPaymentsTotal(): number {
    return this.sumClearedAmounts(this.paymentsLines);
  }

  get endingBalance(): number {
    return this.utilityService.roundCurrency(this.mappingService.parseCurrencyValue(this.endingBalanceInput));
  }

  get serviceCharge(): number {
    return this.utilityService.roundCurrency(this.mappingService.parseCurrencyValue(this.serviceChargeInput));
  }

  get interestEarned(): number {
    return this.utilityService.roundCurrency(this.mappingService.parseCurrencyValue(this.interestEarnedInput));
  }

  get clearedBalance(): number {
    return this.utilityService.roundCurrency(
      this.beginningBalance
      + this.clearedDepositsTotal
      - this.clearedPaymentsTotal
      - this.serviceCharge
      + this.interestEarned
    );
  }

  get difference(): number {
    return this.utilityService.roundCurrency(this.endingBalance - this.clearedBalance);
  }

  get isDifferenceZero(): boolean {
    return this.utilityService.areCurrencyAmountsEqual(this.endingBalance, this.clearedBalance);
  }

  get canReconcileNow(): boolean {
    return this.isDifferenceZero
      && !this.isSavingReconcile
      && this.officeId != null
      && this.officeId > 0
      && this.chartOfAccountId != null
      && this.chartOfAccountId > 0
      && !!this.resolveReconcileStatementDate();
  }

  get canSaveReconcileMarks(): boolean {
    return this.officeId != null
      && this.officeId > 0
      && this.chartOfAccountId != null
      && this.chartOfAccountId > 0
      && (this.paymentsLines.length > 0 || this.depositsLines.length > 0);
  }

  get isReconcileSelectPrompt(): boolean {
    return this.placeholderMessage === 'Select an Account to Reconcile.'
      || this.placeholderMessage === 'Select a Statement Date to Reconcile.';
  }

  get filteredPaymentsLines(): ReconcileLineDisplay[] {
    return this.sortLines(this.filterLines(this.paymentsLines), 'payments');
  }

  get filteredDepositsLines(): ReconcileLineDisplay[] {
    return this.sortLines(this.filterLines(this.depositsLines), 'deposits');
  }

  onSortColumn(side: ReconcileSide, columnKey: ReconcileColumnKey): void {
    const sortState = this.getSortState(side);
    if (sortState.column === columnKey) {
      sortState.direction = sortState.direction === 'asc' ? 'desc' : 'asc';
    } else {
      sortState.column = columnKey;
      sortState.direction = 'asc';
    }

    this.markViewForCheck();
  }

  getSortDirection(side: ReconcileSide, columnKey: ReconcileColumnKey): ReconcileSortDirection | null {
    const sortState = this.getSortState(side);
    return sortState.column === columnKey ? sortState.direction : null;
  }

  isSortActive(side: ReconcileSide, columnKey: ReconcileColumnKey): boolean {
    return this.getSortState(side).column === columnKey;
  }

  getColumnHeader(columnKey: ReconcileColumnKey): string {
    return RECONCILE_COLUMN_HEADERS[columnKey];
  }

  isColumnVisible(side: ReconcileSide, columnKey: ReconcileColumnKey): boolean {
    if (RECONCILE_FIXED_COLUMN_KEYS.includes(columnKey)) {
      return true;
    }

    const visibleColumns = side === 'payments' ? this.paymentsVisibleColumns : this.depositsVisibleColumns;
    return visibleColumns.includes(columnKey);
  }

  getVisibleColumnCount(side: ReconcileSide): number {
    const visibleColumns = side === 'payments' ? this.paymentsVisibleColumns : this.depositsVisibleColumns;
    return visibleColumns.length + RECONCILE_FIXED_COLUMN_KEYS.length + 1;
  }

  getLineCellValue(line: ReconcileLineDisplay, columnKey: ReconcileColumnKey): string {
    switch (columnKey) {
      case 'date':
        return line.transactionDate;
      case 'type':
        return line.type;
      case 'checkRef':
        return line.checkRef;
      case 'amount':
        return this.formatCurrency(line.amountValue);
      case 'payee':
        return line.payee;
      case 'memo':
        return line.memo;
      default:
        return '';
    }
  }

  onClearedChange(line: ReconcileLineDisplay, isCleared: boolean): void {
    line.isCleared = isCleared;
    this.markViewForCheck();
  }

  toggleCleared(line: ReconcileLineDisplay): void {
    this.onClearedChange(line, !line.isCleared);
  }

  markAll(): void {
    this.paymentsLines.forEach(line => { line.isCleared = true; });
    this.depositsLines.forEach(line => { line.isCleared = true; });
    this.markViewForCheck();
  }

  unmarkAll(): void {
    this.paymentsLines.forEach(line => { line.isCleared = false; });
    this.depositsLines.forEach(line => { line.isCleared = false; });
    this.markViewForCheck();
  }

  formatCurrency(value: number): string {
    return this.formatterService.currencyUsd(value);
  }

  onReconcileNow(): void {
    if (!this.canReconcileNow || this.isSavingReconcile) {
      return;
    }

    const request = this.buildCompleteReconcileRequest();
    if (!request) {
      this.toastr.error('The reconciliation could not be completed. Please close it and start again.', CommonMessage.Error);
      return;
    }

    this.isSavingReconcile = true;
    this.generalLedgerService.completeReconcile(request).pipe(
      finalize(() => {
        this.isSavingReconcile = false;
        this.markViewForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.toastr.success('Reconciliation completed.', 'Success');
        this.reconcileCompleteEvent.emit();
      },
      error: (error: HttpErrorResponse) => {
        const message = error.error?.message || error.message || 'The reconciliation could not be completed. Please try again later, or contact your administrator.';
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  onLeave(): void {
    if (this.isSavingReconcile) {
      return;
    }

    if (!this.canSaveReconcileDraft() && !this.canSaveReconcileMarks) {
      this.leaveEvent.emit();
      return;
    }

    this.isSavingReconcile = true;
    const persist$ = this.canSaveReconcileMarks
      ? this.saveReconcileMarks().pipe(switchMap(() => this.saveReconcileDraftOrSkip()))
      : this.saveReconcileDraftOrSkip();

    persist$.pipe(
      finalize(() => {
        this.isSavingReconcile = false;
        this.markViewForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.leaveEvent.emit();
      },
      error: (error: HttpErrorResponse) => {
        const message = error.error?.message || error.message || 'The reconciliation could not be saved. Please try again later, or contact your administrator.';
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  onModify(): void {
    if (this.isSavingReconcile) {
      return;
    }

    if (!this.canSaveReconcileMarks) {
      this.modifyEvent.emit();
      return;
    }

    this.isSavingReconcile = true;
    this.saveReconcileMarks().pipe(
      finalize(() => {
        this.isSavingReconcile = false;
        this.markViewForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.modifyEvent.emit();
      },
      error: (error: HttpErrorResponse) => {
        const message = error.error?.message || error.message || 'The reconciliation could not be saved. Please try again later, or contact your administrator.';
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }
  //#endregion

  //#region Reconcile Columns Dialog Methods
  openColumnsDialog(): void {
    this.dialog.open(ReconcileColumnsDialogComponent, {
      width: '95vw',
      maxWidth: '56rem',
      maxHeight: '95vh',
      panelClass: 'accounting-form-dialog-panel',
      data: {
        paymentsVisibleColumns: [...this.paymentsVisibleColumns],
        depositsVisibleColumns: [...this.depositsVisibleColumns]
      }
    }).afterClosed().subscribe((result: ReconcileColumnsDialogResult | undefined) => {
      if (!result) {
        return;
      }

      this.paymentsVisibleColumns = [...result.paymentsVisibleColumns];
      this.depositsVisibleColumns = [...result.depositsVisibleColumns];
      this.persistColumnPreferences();
      this.markViewForCheck();
    });
  }
  //#endregion

  //#region Data Load Methods
  loadJournalEntries(): void {
    if (this.officeId == null || this.officeId <= 0 || this.chartOfAccountId == null || this.chartOfAccountId <= 0) {
      this.resetViewState('Select an Account to Reconcile.');
      return;
    }

    if (!this.setup) {
      this.resetViewState('Set up reconciliation to continue.');
      return;
    }

    const statementDate = this.resolveReconcileStatementDate();
    if (!statementDate) {
      this.resetViewState('Select a Statement Date to Reconcile.');
      return;
    }

    if (this.setup.chartOfAccountId !== this.chartOfAccountId || this.setup.statementDate !== statementDate) {
      return;
    }

    this.reconcileLoadCancel$.next();
    this.utilityService.addLoadItem(this.itemsToLoad$, 'reconcileLines');
    this.placeholderMessage = '';
    this.beginningBalance = 0;
    this.paymentsLines = [];
    this.depositsLines = [];
    this.markViewForCheck();

    forkJoin({
      beginningBalance: this.generalLedgerService.getReconcileBeginningBalance(this.officeId, this.chartOfAccountId, statementDate).pipe(
        catchError(() => of(0))
      ),
      lines: this.generalLedgerService.searchReconcileJournalEntryLines(this.officeId, this.chartOfAccountId, statementDate)
    }).pipe(
      takeUntil(this.reconcileLoadCancel$),
      takeUntil(this.destroy$),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reconcileLines'))
    ).subscribe({
      next: ({ beginningBalance, lines }) => {
        this.placeholderMessage = '';
        if (!this.filterSticky) {
          this.filterVal = '';
        }
        this.beginningBalance = this.utilityService.roundCurrency(beginningBalance);
        this.paymentsLines = this.mappingService.mapReconcileLineDisplays(lines, 'credit');
        this.depositsLines = this.mappingService.mapReconcileLineDisplays(lines, 'debit');
        this.applySetupValues();
        this.markViewForCheck();
      },
      error: () => {
        this.placeholderMessage = 'The journal entry lines could not be loaded. Please try again later, or contact your administrator.';
        if (!this.filterSticky) {
          this.filterVal = '';
        }
        this.paymentsLines = [];
        this.depositsLines = [];
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Filter Methods
  onFilterInput(): void {
    if (this.filterSticky) {
      this.persistStickyFilter();
    }
    this.markViewForCheck();
  }

  onStickyFilterToggle(): void {
    this.filterSticky = !this.filterSticky;
    if (this.filterSticky) {
      this.persistStickyFilter();
    } else {
      this.clearStickyStorage();
    }
    this.markViewForCheck();
  }

  clearFilter(filterInput: HTMLInputElement): void {
    this.filterVal = '';
    filterInput.value = '';
    if (this.filterSticky) {
      this.persistStickyFilter();
    }
    this.markViewForCheck();
  }

filterLines(lines: ReconcileLineDisplay[]): ReconcileLineDisplay[] {
    const term = (this.filterVal || '').trim().toLowerCase();
    if (!term) {
      return lines;
    }

    return lines.filter(line => this.lineMatchesFilter(line, term));
  }

lineMatchesFilter(line: ReconcileLineDisplay, term: string): boolean {
    const haystack = [
      line.transactionDate,
      line.type,
      line.checkRef,
      this.formatCurrency(line.amountValue),
      line.payee,
      line.memo
    ].join(' ').toLowerCase();

    return haystack.includes(term);
  }

applyStickyFilterFromStorage(): boolean {
    const stored = this.readStickyFromStorage();
    if (!stored?.enabled) {
      this.filterSticky = false;
      return false;
    }

    this.filterSticky = true;
    this.filterVal = stored.filterText ?? '';
    return true;
  }

persistStickyFilter(): void {
    if (!this.filterSticky) {
      return;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return;
    }

    const payload: ReconcileStickyFilterState = {
      enabled: true,
      tableName: this.tableName,
      filterText: this.filterVal ?? ''
    };

    localStorage.setItem(this.getStickyStorageKey(userId), JSON.stringify(payload));
  }

readStickyFromStorage(): ReconcileStickyFilterState | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return null;
    }

    const rawValue = localStorage.getItem(this.getStickyStorageKey(userId));
    if (!rawValue) {
      return null;
    }

    try {
      const parsed = JSON.parse(rawValue) as Partial<ReconcileStickyFilterState>;
      if (parsed?.enabled !== true || parsed.tableName !== this.tableName) {
        return null;
      }

      return {
        enabled: true,
        tableName: this.tableName,
        filterText: String(parsed.filterText ?? '')
      };
    } catch {
      return null;
    }
  }

clearStickyStorage(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return;
    }

    localStorage.removeItem(this.getStickyStorageKey(userId));
  }

getStickyStorageKey(userId: string): string {
    return `${this.stickyFilterStorageKeyPrefix}-${userId}-${this.tableName}`;
  }

applyColumnPreferencesFromStorage(): void {
    const stored = this.readColumnPreferencesFromStorage();
    if (!stored) {
      return;
    }

    this.paymentsVisibleColumns = stored.paymentsVisibleColumns;
    this.depositsVisibleColumns = stored.depositsVisibleColumns;
  }

persistColumnPreferences(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return;
    }

    const payload: ReconcileColumnPreferencesState = {
      tableName: this.tableName,
      paymentsVisibleColumns: this.paymentsVisibleColumns,
      depositsVisibleColumns: this.depositsVisibleColumns
    };

    localStorage.setItem(this.getColumnPreferencesStorageKey(userId), JSON.stringify(payload));
  }

readColumnPreferencesFromStorage(): ReconcileColumnPreferencesState | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return null;
    }

    const rawValue = localStorage.getItem(this.getColumnPreferencesStorageKey(userId));
    if (!rawValue) {
      return null;
    }

    try {
      const parsed = JSON.parse(rawValue) as Partial<ReconcileColumnPreferencesState>;
      if (parsed?.tableName !== this.tableName) {
        return null;
      }

      return {
        tableName: this.tableName,
        paymentsVisibleColumns: this.normalizeVisibleColumns(parsed.paymentsVisibleColumns),
        depositsVisibleColumns: this.normalizeVisibleColumns(parsed.depositsVisibleColumns)
      };
    } catch {
      return null;
    }
  }

getColumnPreferencesStorageKey(userId: string): string {
    return `${this.columnPreferencesStorageKeyPrefix}-${userId}-${this.tableName}`;
  }

normalizeVisibleColumns(columns: unknown): ReconcileColumnKey[] {
    if (!Array.isArray(columns)) {
      return [...DEFAULT_RECONCILE_VISIBLE_COLUMNS];
    }

    const validColumns = RECONCILE_CONFIGURABLE_COLUMN_ORDER.filter(key => columns.includes(key));
    return validColumns.length > 0 ? validColumns : [...DEFAULT_RECONCILE_VISIBLE_COLUMNS];
  }
  //#endregion

  //#region Utility Methods
applySetupValues(): void {
    if (!this.setup) {
      return;
    }

    if (this.setup.chartOfAccountId !== this.chartOfAccountId) {
      return;
    }

    const statementDate = this.resolveReconcileStatementDate();
    if (this.setup.statementDate !== statementDate) {
      return;
    }

    this.endingBalanceInput = this.setup.endingBalance === 0 ? '' : this.formatCurrencyInput(String(this.setup.endingBalance));
    this.serviceChargeInput = Math.abs(this.setup.serviceCharge) < 0.005 ? '' : this.formatCurrencyInput(String(this.setup.serviceCharge));
    this.interestEarnedInput = Math.abs(this.setup.interestEarned) < 0.005 ? '' : this.formatCurrencyInput(String(this.setup.interestEarned));
  }

resetViewState(placeholderMessage = 'Select an Account to Reconcile.'): void {
    this.placeholderMessage = placeholderMessage;
    this.filterVal = '';
    this.paymentsSort = { column: null, direction: 'asc' };
    this.depositsSort = { column: null, direction: 'asc' };
    this.beginningBalance = 0;
    this.endingBalanceInput = '';
    this.serviceChargeInput = '';
    this.interestEarnedInput = '';
    this.paymentsLines = [];
    this.depositsLines = [];
    this.markViewForCheck();
  }

sumClearedAmounts(lines: ReconcileLineDisplay[]): number {
    return this.utilityService.sumCurrencyAmounts(
      lines.filter(line => line.isCleared).map(line => line.amountValue)
    );
  }

sortLines(lines: ReconcileLineDisplay[], side: ReconcileSide): ReconcileLineDisplay[] {
    const sortState = this.getSortState(side);
    if (!sortState.column) {
      return lines;
    }

    const directionMultiplier = sortState.direction === 'asc' ? 1 : -1;
    return [...lines].sort((left, right) => {
      const comparison = this.compareLinesByColumn(left, right, sortState.column!);
      if (comparison !== 0) {
        return comparison * directionMultiplier;
      }

      return left.journalEntryLineId.localeCompare(right.journalEntryLineId);
    });
  }

compareLinesByColumn(left: ReconcileLineDisplay, right: ReconcileLineDisplay, columnKey: ReconcileColumnKey): number {
    switch (columnKey) {
      case 'date':
        return (left.transactionDateSortValue || '').localeCompare(right.transactionDateSortValue || '');
      case 'amount':
        return left.amountValue - right.amountValue;
      case 'type':
        return (left.type || '').localeCompare(right.type || '', undefined, { sensitivity: 'base' });
      case 'checkRef':
        return (left.checkRef || '').localeCompare(right.checkRef || '', undefined, { sensitivity: 'base' });
      case 'payee':
        return (left.payee || '').localeCompare(right.payee || '', undefined, { sensitivity: 'base' });
      case 'memo':
        return (left.memo || '').localeCompare(right.memo || '', undefined, { sensitivity: 'base' });
      default:
        return 0;
    }
  }

getSortState(side: ReconcileSide): ReconcileSortState {
    return side === 'payments' ? this.paymentsSort : this.depositsSort;
  }

buildReconcileLineMarks(): ReconcileJournalEntryLineMark[] {
    return [...this.paymentsLines, ...this.depositsLines].map(line => ({
      journalEntryLineId: line.journalEntryLineId,
      isCleared: line.isCleared
    }));
  }

saveReconcileMarks() {
    const request = this.buildSaveReconcileMarksRequest();
    if (!request) {
      return of(void 0);
    }

    return this.generalLedgerService.saveReconcileMarks(request);
  }

canSaveReconcileDraft(): boolean {
    return this.setup != null && this.officeId != null && this.officeId > 0;
  }

saveReconcileDraftOrSkip() {
    if (!this.canSaveReconcileDraft() || !this.setup || this.officeId == null) {
      return of(void 0);
    }

    const request = this.reconcileDraftService.buildSaveReconcileDraftRequestFromSetup(this.officeId, this.setup);
    return this.reconcileDraftService.saveReconcileDraft(request).pipe(map(() => void 0));
  }

buildSaveReconcileMarksRequest() {
    if (!this.canSaveReconcileMarks || this.officeId == null || this.chartOfAccountId == null) {
      return null;
    }

    return {
      officeId: this.officeId,
      chartOfAccountId: this.chartOfAccountId,
      lines: this.buildReconcileLineMarks()
    };
  }

resolveReconcileStatementDate(): string | null {
    const setupStatementDate = (this.setup?.statementDate || '').trim();
    if (setupStatementDate) {
      return setupStatementDate;
    }

    const searchStatementDate = (this.searchDateRange?.endDate || '').trim();
    return searchStatementDate || null;
  }

buildCompleteReconcileRequest() {
    if (this.officeId == null || this.chartOfAccountId == null) {
      return null;
    }

    const statementDate = this.resolveReconcileStatementDate();
    if (!statementDate) {
      return null;
    }

    return {
      officeId: this.officeId,
      chartOfAccountId: this.chartOfAccountId,
      lines: this.buildReconcileLineMarks(),
      endingBalance: this.endingBalance,
      statementDate
    };
  }

formatCurrencyInput(value: string): string {
    const parsed = this.mappingService.parseCurrencyValue(value);
    return parsed === 0 && !value.trim() ? '' : this.formatterService.currencyUsd(parsed);
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.reconcileLoadCancel$.next();
    this.reconcileLoadCancel$.complete();
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
