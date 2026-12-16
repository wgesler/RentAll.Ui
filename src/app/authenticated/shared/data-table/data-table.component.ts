import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, contentChild, ElementRef, EventEmitter, Input, NgZone, AfterViewInit, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, TemplateRef, ViewChild, inject } from '@angular/core';
import { MatDateFormats, provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { FormsModule } from '@angular/forms';
import { MatCheckboxChange } from '@angular/material/checkbox';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort, Sort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { Subject, take, takeUntil } from 'rxjs';
import { effectiveBedTypeIdForPropertySlot, getBedSizeType } from '../../properties/models/property-enums';
import { FormatterService } from '../../../../app/services/formatter-service';
import { AuthService } from '../../../services/auth.service';
import { getJournalEntryPostingStatusVisual, getPostingStatusLabel, JournalEntryPostingStatusVisual } from '../../accounting/models/accounting-enum';
import { MaterialModule } from '../../../material.module';
import { GenericModalComponent } from '../modals/generic/generic-modal.component';
import { GenericModalData } from '../modals/generic/models/generic-modal-data';
import { PurposefulAny } from '../../../shared/models/amorphous';
import { ButtonData } from './models/button-data';
import { ColumnData, ColumnSet, defaultColumnData } from './models/column-data';
import { DataTableStickySortDirection, DataTableStickyState } from './models/data-table-state';
import { TableItem } from './models/table-item';
import { DataTableFilterActionsDirective } from './data-table-filter-actions.directive';
import { DataTableFooterDirective } from './data-table-footer.directive';

/** Match list display dates (`MM/dd/yyyy`) used by FormatterService.formatDateString. */
const DATA_TABLE_DATE_FORMATS: MatDateFormats = {
  parse: {
    dateInput: 'MM/dd/yyyy'
  },
  display: {
    dateInput: { year: 'numeric', month: '2-digit', day: '2-digit' },
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' }
  }
};

@Component({
    standalone: true,
    selector: 'app-data-table',
    imports: [CommonModule, MaterialModule, FormsModule],
    templateUrl: './data-table.component.html',
    styleUrls: ['./data-table.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [provideNativeDateAdapter(DATA_TABLE_DATE_FORMATS)]
})

export class DataTableComponent implements OnChanges, OnInit, AfterViewInit, OnDestroy {
  @Input() data: PurposefulAny[];
  @Input() columns: ColumnSet;

  // NOTE: Update ngOnChanges references if you rename any of these.
  @Input() disableSort: boolean = false;
  @Input() hasButtonSelectAll: boolean = false;
  @Input() hasButtonTop: boolean = false;
  @Input() hasButtonTopSecondary: boolean = false;
  @Input() hasColumnDynamicAction: boolean = false;
  @Input() hasColumnIndex: boolean = false;
  @Input() hasFilter: boolean = false;
  @Input() hasSubDescription: boolean = false;
  @Input() hasToggleTop: boolean = false;

  @Input() hasActionsEnabled: boolean = true;
  @Input() hasActionsTopEnabled: boolean = true;

  @Input() hasActionsCancel: boolean = false;
  @Input() hasActionsCamera: boolean = false;
  @Input() hasActionsCalendar: boolean = false;
  @Input() hasActionsCopy: boolean = false;
  @Input() hasActionsLink: boolean = false;
  @Input() linkActionTooltip: string = 'Copy Owner Link';
  @Input() linkActionColor: string = 'var(--color-action-orange)';
  @Input() hasActionsUser: boolean = false;
  @Input() hasActionsRental: boolean = false;
  @Input() hasActionsOwner: boolean = false;
  @Input() hasActionsPartner: boolean = false;
  @Input() hasActionsDelete: boolean = false;
  @Input() confirmDeleteBeforeEmit: boolean = true;
  @Input() deleteConfirmTitle: string = 'Delete?';
  @Input() deleteConfirmMessage: string = 'Are you sure you want to delete this item?';
  @Input() hasActionsDownload: boolean = false;
  @Input() downloadActionTooltip: string = 'Download';
  @Input() downloadActionColor: string = 'var(--color-action-purple)';
  @Input() hasActionsEdit: boolean = false;
  @Input() hasActionsLock: boolean = false;
  @Input() hasActionsPayable: boolean = false;
  /** Number payment action: shown on rows with a chargeBadge (CC / ACH), and as a greyed-out CC on the others so the actions line up. */
  @Input() hasActionsCharge: boolean = false;
  /** Plain text cells and totals that start with a currency symbol ($, CA$, €, £, MX$, A$) draw the symbol darker than the amount. */
  @Input() emphasizeCurrencySymbol: boolean = false;
  @Input() hasActionsTransfer: boolean = false;
  @Input() hasActionsUndo: boolean = false;
  @Input() hasActionsInvoice: boolean = false;
  @Input() hasActionsSkip: boolean = false;
  @Input() skipActionTooltip: string = 'Skip';
  @Input() skipActionColor: string = 'var(--color-action-yellow)';
  @Input() hasActionsInfo: boolean = false;
  @Input() userActionTooltip: string = 'Create User';
  @Input() userActionColor: string = 'var(--color-action-violet)';
  @Input() invoiceActionTooltip: string = 'Invoices';
  @Input() invoiceActionColor: string = 'var(--color-action-green-dark)';
  @Input() payableActionColor: string = 'var(--color-action-green)';
  @Input() payableActionTooltip: string = 'Create Bill & Pay';
  @Input() transferActionTooltip: string = 'Transfer To Business Bank';
  @Input() infoActionColor: string = 'var(--color-action-blue-medium)';
  @Input() copyActionColor: string = 'var(--color-action-blue)';
  @Input() infoTooltipClass: string = 'invoice-reservation-info-tooltip';
  /** When true (default), info action uses the filled letter-i badge at list size. */
  @Input() infoIconLarge: boolean = true;
  @Input() hasActionsPrint: boolean = false;
  @Input() hasActionsQuote: boolean = false;
  @Input() hasActionsRestore: boolean = false;
  @Input() hasActionsClearTracking: boolean = false;
  @Input() hasActionsCheckAll: boolean = false;
  @Input() hasActionsRowClick: boolean = false;
  @Input() hasActionsSave: boolean = false;
  @Input() hasActionsFix: boolean = false;
  @Input() hasActionsSelect: boolean = false;
  @Input() hasActionsInspect: boolean = false;
  @Input() hasActionsView: boolean = false;
  @Input() hasActionsEmail: boolean = false;

  @Input() isColumnFirstActions: boolean = false;
  @Input() areColumnsUniform: boolean = false;

  @Input() actionTooltipSelect: string = '';

  @Input() buttonDisabledTop: boolean = false;
  @Input() buttonIconTop: string = 'add';
  @Input() buttonTextTop: string = 'Add';
  @Input() buttonColorTop: string = 'accent';
  @Input() buttonDisabledTopSecondary: boolean = false;
  @Input() buttonIconTopSecondary: string = 'add';
  @Input() buttonTextTopSecondary: string = 'Add';
  @Input() buttonColorTopSecondary: string = 'accent';
  @Input() buttonToggleTextTop: string = 'Advanced Mode';
  @Input() hasToggleTop2: boolean = false;
  @Input() buttonToggleTextTop2: string = '';
  @Input() isToggle2Checked: boolean = false;

  @Input() columnTextSelect: string = 'Select';
  @Input() columnTextObfuscate: string = 'Obfuscate Value';

  @Input() itemsPerPage: number = 10;
  @Input() pageSizeOptions: number[] = [10, 20, 50, 100];
  @Input() showCustomRowTooltip: boolean = false;
  @Input() templateTableId: number = 1;
  /** Unique table id for sticky filter/sort localStorage (required to show the pin). */
  @Input() tableName = '';
  @Input() hasDetailRow: boolean = false;
  @Input() detailRowTemplate: TemplateRef<any>;
  @Input() detailRowContext: any;
  @Input() includeDetailRowHeader: boolean = true;
  @Input() rowColorColumn?: string; // Name of hidden column that contains row color
  @Input() defaultRowColor: string = 'var(--color-surface-muted)'; // Default row color (light grey)
  @Input() expandAllCallback?: (expanded: boolean) => void; // Callback for expand/collapse all
  @Input() isAllExpanded?: boolean = false; // Track if all rows are expanded
  @Input() isManualApplyMode?: boolean = false; // For manual payment application mode
  @Input() paidAmountChangeCallback?: (item: PurposefulAny, newValue: string) => void; // Callback for paid amount changes
  @Input() paidAmountInputCallback?: (item: PurposefulAny, event: Event) => void; // Callback for paid amount input
  @Input() paidAmountBlurCallback?: (item: PurposefulAny, event: Event) => void; // Callback for paid amount blur
  @Input() paidAmountFocusCallback?: (item: PurposefulAny, event: Event) => void; // Callback for paid amount focus
  @Input() paidAmountEnterCallback?: (item: PurposefulAny, event: Event) => void; // Callback for paid amount enter key
  @Input() applyAmountChangeCallback?: (item: PurposefulAny, newValue: string) => void; // Callback for apply amount changes
  @Input() applyAmountInputCallback?: (item: PurposefulAny, event: Event) => void; // Callback for apply amount input
  @Input() applyAmountBlurCallback?: (item: PurposefulAny, event: Event) => void; // Callback for apply amount blur
  @Input() applyAmountFocusCallback?: (item: PurposefulAny, event: Event) => void; // Callback for apply amount focus
  @Input() applyAmountEnterCallback?: (item: PurposefulAny, event: Event) => void; // Callback for apply amount enter key
  @Input() selectionRowChangedCallback?: (item: PurposefulAny, checked: boolean) => void; // Checkbox toggle in manual apply mode
  @Input() totalsRow?: { [columnName: string]: string }; // Totals data for each column
  @Input() totalsRowAlerts?: Record<string, boolean>;
  @Input() totalsLabel?: string = 'Total'; // Label for the totals row
  @Input() noDataMessage: string = 'No data found...'; // Message when table has no rows
  @Input() initialFilterVal: string = '';
  @Input() initialSortColumn = '';
  @Input() initialSortDirection: 'asc' | 'desc' = 'asc';
  @Input() suppressRowClickOnDropdownCells: boolean = true;
  @Input() hasPropertyCodeLink: boolean = false;
  @Input() hasReservationCodeLink: boolean = false;
  @Input() hasJournalEntryCodeLink: boolean = false;
  @Input() hasInvoiceCodeLink: boolean = false;
  @Input() hasSourceLink: boolean = false;
  @Input() hasContactNameLink: boolean = true;
  @Input() hasWorkOrderCodeLink: boolean = false;
  @Input() subheaderLabel: string = '';
  /** When true, clicking the subheader label toggles visibility of the table body. */
  @Input() subheaderCollapsible = false;
  /** When true, layout-debug orange band wraps only the table/paginator block (below the purple filter row). */
  @Input() dbgBandMainBelowFilter = true;

  @Output() calendarEvent = new EventEmitter<PurposefulAny>();
  @Output() cancelEvent = new EventEmitter<PurposefulAny>();
  @Output() cameraEvent = new EventEmitter<PurposefulAny>();
  @Output() copyEvent = new EventEmitter<PurposefulAny>();
  @Output() linkEvent = new EventEmitter<PurposefulAny>();
  @Output() userEvent = new EventEmitter<PurposefulAny>();
  @Output() rentalEvent = new EventEmitter<PurposefulAny>();
  @Output() ownerEvent = new EventEmitter<PurposefulAny>();
  @Output() partnerEvent = new EventEmitter<PurposefulAny>();
  @Output() deleteEvent = new EventEmitter<PurposefulAny>();
  @Output() downloadEvent = new EventEmitter<PurposefulAny>();
  @Output() dropdownChangeEvent = new EventEmitter<PurposefulAny>();
  @Output() checkboxChangeEvent = new EventEmitter<PurposefulAny>();
  @Output() editEvent = new EventEmitter<PurposefulAny>();
  @Output() lockEvent = new EventEmitter<PurposefulAny>();
  @Output() payableEvent = new EventEmitter<PurposefulAny>();
  @Output() chargeEvent = new EventEmitter<PurposefulAny>();
  @Output() transferEvent = new EventEmitter<PurposefulAny>();
  @Output() undoEvent = new EventEmitter<PurposefulAny>();
  @Output() invoiceEvent = new EventEmitter<PurposefulAny>();
  @Output() skipEvent = new EventEmitter<PurposefulAny>();
  @Output() infoEvent = new EventEmitter<PurposefulAny>();
  @Output() printEvent = new EventEmitter<PurposefulAny>();
  @Output() quoteEvent = new EventEmitter<PurposefulAny>();
  @Output() restoreEvent = new EventEmitter<PurposefulAny>();
  @Output() clearTrackingEvent = new EventEmitter<PurposefulAny>();
  @Output() checkAllEvent = new EventEmitter<PurposefulAny>();
  @Output() rowClickEvent = new EventEmitter<PurposefulAny>();
  @Output() rowClickMouseEvent = new EventEmitter<PurposefulAny>();
  @Output() rowContextMenuEvent = new EventEmitter<PurposefulAny>();
  @Output() saveEvent = new EventEmitter<PurposefulAny>();
  @Output() fixEvent = new EventEmitter<PurposefulAny>();
  @Output() selectEvent = new EventEmitter<PurposefulAny>();
  @Output() inspectEvent = new EventEmitter<PurposefulAny>();
  @Output() viewEvent = new EventEmitter<PurposefulAny>();
  @Output() emailEvent = new EventEmitter<PurposefulAny>();
  @Output() attachmentClickEvent = new EventEmitter<PurposefulAny>();
  @Output() quotePathClickEvent = new EventEmitter<PurposefulAny>();
  @Output() contactClickEvent = new EventEmitter<PurposefulAny>();
  @Output() receiptClickEvent = new EventEmitter<PurposefulAny>();
  @Output() propertyCodeClickEvent = new EventEmitter<PurposefulAny>();
  @Output() reservationCodeClickEvent = new EventEmitter<PurposefulAny>();
  @Output() journalEntryCodeClickEvent = new EventEmitter<PurposefulAny>();
  @Output() invoiceCodeClickEvent = new EventEmitter<PurposefulAny>();
  @Output() sourceClickEvent = new EventEmitter<PurposefulAny>();
  @Output() workOrderCodeClickEvent = new EventEmitter<PurposefulAny>();
  @Output() inlineEditChangeEvent = new EventEmitter<PurposefulAny>();
  @Output() topButtonEvent = new EventEmitter<boolean>();
  @Output() topSecondaryButtonEvent = new EventEmitter<boolean>();
  @Output() topToggleButtonEvent = new EventEmitter<boolean>();
  @Output() topToggle2ButtonEvent = new EventEmitter<boolean>();
  @Output() filterValChangeEvent = new EventEmitter<string>();
  @Output() selectionSet = new EventEmitter<PurposefulAny>();
  @ViewChild(MatPaginator) paginator: MatPaginator;
  @ViewChild(MatSort) sort: MatSort;
  @ViewChild('tableHScroll') tableHScroll?: ElementRef<HTMLDivElement>;
  @ViewChild('viewportHScroll') viewportHScroll?: ElementRef<HTMLDivElement>;
  filterActionsSlot = contentChild(DataTableFilterActionsDirective);
  footerSlot = contentChild(DataTableFooterDirective);

  private zone = inject(NgZone);
  private formatter = inject(FormatterService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);
  private hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private authService = inject(AuthService);

  clearPinsEventName = 'rentall-clear-pins';
  // Expose Math for use in template
  Math = Math;

  subheaderSectionCollapsed = false;
  tableHScrollWidth = 0;
  showViewportHScroll = false;
  viewportHScrollStyle = { left: '0px', width: '0px' };

  buttons: ButtonData[] = [];
  dataSource = new MatTableDataSource<TableItem>();
  isDataLoaded: boolean = false;
  filterVal: string = null;
  filterSticky = false;
  droppingHiddenSelections = false;
  effectiveItemsPerPage: number = 10;
  effectivePageSizeOptions: number[] = [10, 20, 50, 100];

  tableColumns: ColumnData[] = [];
  stickyFilterStorageKeyPrefix = 'rentall-datatable-sticky';
  pendingStickySort: { sortColumn: string; sortDirection: DataTableStickySortDirection } | null = null;
  stickySortApplied = false;
  initialSortApplied = false;
  lastUserSort: { sortColumn: string; sortDirection: 'asc' | 'desc' } | null = null;
  tableHResizeObserver?: ResizeObserver;
  viewportHScrollParent: HTMLElement | Window | null = null;
  syncingTableHScroll = false;
  pendingTableHScrollFrame = 0;

  selection = new SelectionModel<string>(true, []);
  isAllSelected: boolean = false;
  isToggle: boolean = false;
  selectAllToolTip: string = 'Select all visible checks';
  pendingMultiSelectColumnsByRow = new WeakMap<PurposefulAny, Set<string>>();
  dateCellModelsByRow = new WeakMap<PurposefulAny, Map<string, Date | null>>();
  dropdownSearchTextByRow = new WeakMap<PurposefulAny, Map<string, string>>();

  /** Shown left of the row-number column when `hasColumnIndex` is true. */
  static leadingColumnsBeforeIndex = ['ticketAttentionDot', 'leadAttentionDot', 'securityDepositAttentionDot'];

  onClearPins = (): void => {
    if (!this.filterSticky) {
      return;
    }
    this.filterSticky = false;
    this.markViewForCheck();
  };

  /** MatTable multiTemplateDataRows passes (dataIndex, row); use row — index lookup breaks after sort. */
  isRowExpanded = (_index: number, row: PurposefulAny): boolean => {
    if (row != null && typeof row !== 'number') {
      return row['expanded'] === true;
    }

    if (!this.dataSource?.data?.length) {
      return false;
    }

    const dataArray = this.dataSource.filteredData?.length ? this.dataSource.filteredData : this.dataSource.data;
    const index = typeof _index === 'number' ? _index : -1;
    if (index < 0 || index >= dataArray.length) {
      return false;
    }

    return dataArray[index]?.['expanded'] === true;
  }

  onViewportHScrollParentScroll = (): void => {
    if (this.pendingTableHScrollFrame) {
      return;
    }
    this.pendingTableHScrollFrame = requestAnimationFrame(() => {
      this.pendingTableHScrollFrame = 0;
      this.refreshViewportHScroll();
    });
  };

  displayedColumns: string[] = [];

  destroy$ = new Subject<void>();

  //#region Sticky Filter And Sort
  onStickyFilterToggle(): void {
    if (!this.tableName?.trim()) {
      return;
    }

    this.filterSticky = !this.filterSticky;
    if (this.filterSticky) {
      this.persistStickyFilterAndSort();
    } else {
      this.clearStickyStorage();
    }
    this.markViewForCheck();
  }

  onMatSortChange(event: Sort): void {
    if (event.active && (event.direction === 'asc' || event.direction === 'desc')) {
      this.lastUserSort = { sortColumn: event.active, sortDirection: event.direction };
    } else {
      this.lastUserSort = null;
    }

    if (this.filterSticky) {
      this.persistStickyFilterAndSort();
    }

    if (this.hasDetailRow) {
      this.refreshDisplayedData();
    }
  }

  applyStickyFilterAndSortFromStorage(): boolean {
    const stored = this.readStickyFromStorage();
    if (!stored?.enabled) {
      this.filterSticky = false;
      return false;
    }

    this.filterSticky = true;
    this.filterVal = stored.filterText ?? '';
    this.applyFilter(false, false);
    if (stored.sortColumn && stored.sortDirection) {
      this.pendingStickySort = {
        sortColumn: stored.sortColumn,
        sortDirection: stored.sortDirection
      };
    }
    return true;
  }

  persistStickyFilterAndSort(): void {
    if (!this.filterSticky || !this.tableName?.trim()) {
      return;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return;
    }

    const sortState = this.getSortState();
    const payload: DataTableStickyState = {
      enabled: true,
      tableName: this.tableName.trim(),
      filterText: this.filterVal ?? '',
      sortColumn: sortState.sortColumn,
      sortDirection: sortState.sortDirection
    };

    localStorage.setItem(this.getStickyStorageKey(userId), JSON.stringify(payload));
  }

  readStickyFromStorage(): DataTableStickyState | null {
    if (typeof localStorage === 'undefined' || !this.tableName?.trim()) {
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
      const parsed = JSON.parse(rawValue) as Partial<DataTableStickyState>;
      if (parsed?.enabled !== true || parsed.tableName !== this.tableName.trim()) {
        return null;
      }
      const sortDirection = parsed.sortDirection;
      const normalizedDirection: DataTableStickySortDirection =
        sortDirection === 'asc' || sortDirection === 'desc' ? sortDirection : '';
      return {
        enabled: true,
        tableName: this.tableName.trim(),
        filterText: String(parsed.filterText ?? ''),
        sortColumn: String(parsed.sortColumn ?? ''),
        sortDirection: normalizedDirection
      };
    } catch {
      return null;
    }
  }

  clearStickyStorage(): void {
    if (typeof localStorage === 'undefined' || !this.tableName?.trim()) {
      return;
    }

    const userId = this.authService.getUser()?.userId?.trim();
    if (!userId) {
      return;
    }

    localStorage.removeItem(this.getStickyStorageKey(userId));
  }

  getStickyStorageKey(userId: string): string {
    return `${this.stickyFilterStorageKeyPrefix}-${userId}-${this.tableName.trim()}`;
  }

getSortState(): { sortColumn: string; sortDirection: DataTableStickySortDirection } {
    const sortColumn = this.sort?.active?.trim() ?? '';
    const sortDirection = this.sort?.direction;
    if (!sortColumn || (sortDirection !== 'asc' && sortDirection !== 'desc')) {
      return { sortColumn: '', sortDirection: '' };
    }
    return { sortColumn, sortDirection };
  }

attachTableSortAndPaginator(): void {
    if (this.paginator) {
      this.dataSource.paginator = this.paginator;
    }
    if (!this.sort) {
      return;
    }

    this.dataSource.sort = this.sort;
    this.applyStickySortIfNeeded();
    this.applyInitialSortIfNeeded();
    this.reapplyActiveSort();
  }

  applyInitialSortIfNeeded(): void {
    if (this.initialSortApplied || this.stickySortApplied || !this.initialSortColumn?.trim()) {
      return;
    }
    if (!this.sort || !this.displayedColumns.includes(this.initialSortColumn.trim())) {
      return;
    }

    this.initialSortApplied = true;
    const sortColumn = this.initialSortColumn.trim();
    this.sort.sort({
      id: sortColumn,
      start: this.initialSortDirection,
      disableClear: false
    });
    this.dataSource.sort = this.sort;
    this.lastUserSort = { sortColumn, sortDirection: this.initialSortDirection };
  }

applyStickySortIfNeeded(): void {
    if (this.stickySortApplied || !this.pendingStickySort?.sortColumn || !this.pendingStickySort.sortDirection) {
      return;
    }
    if (!this.sort || !this.displayedColumns.includes(this.pendingStickySort.sortColumn)) {
      return;
    }

    const { sortColumn, sortDirection } = this.pendingStickySort;
    this.stickySortApplied = true;
    this.pendingStickySort = null;
    this.sort.sort({
      id: sortColumn,
      start: sortDirection,
      disableClear: false
    });
    this.dataSource.sort = this.sort;
    this.lastUserSort = { sortColumn, sortDirection };
    if (this.filterSticky) {
      this.persistStickyFilterAndSort();
    }
  }

  reapplyActiveSort(): void {
    if (!this.sort || !this.dataSource) {
      return;
    }

    const active = this.lastUserSort?.sortColumn || this.sort.active?.trim() || '';
    const direction = this.lastUserSort?.sortDirection || this.sort.direction;
    if (!active || (direction !== 'asc' && direction !== 'desc')) {
      return;
    }
    if (!this.displayedColumns.includes(active)) {
      return;
    }

    this.dataSource.sort = this.sort;
    if (this.sort.active !== active || this.sort.direction !== direction) {
      this.sort.sort({
        id: active,
        start: direction,
        disableClear: false
      });
      return;
    }

    const currentData = this.dataSource.data;
    if (currentData?.length) {
      this.dataSource.data = [...currentData];
    }
  }

  toggleSubheaderSection(event?: Event): void {
    if (!this.subheaderCollapsible) {
      return;
    }
    event?.stopPropagation();
    event?.preventDefault();
    this.subheaderSectionCollapsed = !this.subheaderSectionCollapsed;
    this.markViewForCheck();
    this.zone.onStable.pipe(take(1), takeUntil(this.destroy$)).subscribe(() => {
      this.bindViewportHScroll();
    });
  }

  ngOnInit(): void {
    this.authService.jwtChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updatePageSizeState();
      this.markViewForCheck();
    });

    this.updatePageSizeState();
    window.addEventListener(this.clearPinsEventName, this.onClearPins);
    // Use a filterPredicate to make sure the table only filters on visible columns
    this.dataSource.filterPredicate = (item: TableItem, filter: string): boolean =>
      this.displayedColumns
        .filter(column => this.columns[column]?.includeInFilter !== false)
        .map(column => this.getFilterableColumnValue(item, column))
        .some(value => value.includes(filter));

    // Return sortable data from each column
    this.dataSource.sortingDataAccessor = (item: TableItem, column: string): string | number => {
      const columnData = this.columns[column];
      const value = item[column];
      
      if (column === 'debit' && item['debitValue'] !== undefined && item['debitValue'] !== null) {
        return Number(item['debitValue']) || 0;
      }
      if (column === 'credit' && item['creditValue'] !== undefined && item['creditValue'] !== null) {
        return Number(item['creditValue']) || 0;
      }
      if (column === 'transactionDate') {
        const sortKey = item['transactionDateSortKey'];
        if (typeof sortKey === 'string' && sortKey.trim()) {
          return sortKey.trim();
        }
      }
      if (column === 'dateDue') {
        const sortKey = item['dateDueSortKey'];
        if (typeof sortKey === 'string' && sortKey.trim()) {
          return sortKey.trim();
        }
      }

      if (column === 'workOrderDisplay') {
        return this.workOrderDisplaySortKey(value);
      }

      // Check if this column should use natural sorting (for codes with numbers)
      if (columnData?.sortType === 'natural' && typeof value === 'string') {
        return this.naturalSortKey(value);
      }
      if (columnData?.sortType === 'code' && typeof value === 'string') {
        return this.codeSortKey(value);
      }
      // Plain text: character by character, so "55BREM" sorts with the 5s (never read as a number or a date).
      if (columnData?.sortType === 'text' && typeof value === 'string') {
        return value.trim().toLocaleLowerCase();
      }
      
      // For status columns, use the numeric ID if available (e.g., reservationStatusId)
      // This ensures proper ordering by enum value rather than alphabetically
      if (column === 'reservationStatus' && item['reservationStatusId'] !== undefined) {
        return item['reservationStatusId'] ?? 999; // Use high number for undefined/null
      }
      
      const currencyCheck = isNaN(value) ? value?.toString().replace('$','').replace(',','') : value;
      const dateCheck = new Date(value).valueOf();
      if (!isNaN(currencyCheck)) return Number(currencyCheck);
      if (!isNaN(dateCheck)) return dateCheck;
      if (!isNaN(value)) return Number(value);
      switch (typeof value) {
        case 'string':
          return value.toLocaleLowerCase();
        case 'object':
          if (value && typeof value === 'object' && typeof value['value'] === 'string') {
            return value['value'].toLocaleLowerCase();
          }
          return value[0]?.toLocaleLowerCase() ?? '';
        default:
          return value;
      }
    };

    if (!this.applyStickyFilterAndSortFromStorage()) {
      const initialFilter = this.normalizeFilterValue(this.initialFilterVal);
      if (initialFilter) {
        this.filterVal = initialFilter;
        this.applyFilter(false);
      }
    }
  }

  ngAfterViewInit(): void {
    this.sort?.sortChange.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.dropSelectionsOutsideVisiblePage();
    });
    this.zone.onStable.pipe(take(1), takeUntil(this.destroy$)).subscribe(() => {
      this.attachTableSortAndPaginator();
      this.dropSelectionsOutsideVisiblePage();
      this.bindViewportHScroll();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['itemsPerPage'] || changes['pageSizeOptions']) {
      this.updatePageSizeState();
    }

    let updateActions, updateTools, updateColumns, updateData, updateFilter;
    for (const key in changes) {
      if (!updateColumns && (key === 'columns' || key.startsWith('hasColumn') || key === 'hasActionsSelect' || key === 'hasButtonSelectAll')) {
        updateColumns = true;
      } else if (!updateActions && ['hasActions'].some(prefix => key.startsWith(prefix))) {
        updateActions = true;
      } else if (!updateTools && ['hasButton', 'hasFilter', 'hasToggle'].some(prefix => key.startsWith(prefix))) {
        updateTools = true;
      } else if (key === 'data') {
        updateData = true;
      }
    }

    // only update what changed
    if (updateFilter && this.filterVal) this.applyFilter();
    if (updateActions) this.setActions();
    if (updateColumns) {
      this.setTableColumns();
      this.zone.onStable.pipe(take(1)).subscribe(() => {
        this.attachTableSortAndPaginator();
        this.markViewForCheck();
      });
    }
    if (updateTools) this.setTableTools();
    else if (updateData) this.setData();
  }

  clearDropdownSearchText(rowItem: PurposefulAny, columnName: string): void {
    const searchMap = this.dropdownSearchTextByRow.get(rowItem);
    if (!searchMap) {
      return;
    }
    searchMap.delete(columnName);
    if (searchMap.size === 0) {
      this.dropdownSearchTextByRow.delete(rowItem);
    }
  }

  clearPendingMultiSelectChange(rowItem: PurposefulAny, columnName: string): void {
    const pending = this.pendingMultiSelectColumnsByRow.get(rowItem);
    if (!pending) {
      return;
    }
    pending.delete(columnName);
    if (pending.size === 0) {
      this.pendingMultiSelectColumnsByRow.delete(rowItem);
    }
  }

  /** Re-render rows without clearing checkbox selection (e.g. after programmatic apply-amount updates). */
  refreshDisplayedData(): void {
    if (!this.data) {
      return;
    }
    this.dataSource.data = [...this.data];
    this.reapplyActiveSort();
    this.markViewForCheck();
  }

  toggleAllRows(event: MatCheckboxChange): void {
    const currentPageItems = this.getCurrentPageItems();
    if (this.isAllSelected) {
      this.selection.clear();
      this.selectAllToolTip = 'Select all visible checks';
      currentPageItems.forEach((i) => { this.emitSelectEvent({ ...event, checked: false }, i); });
      return;
    }

    this.dropSelectionsOutsideVisiblePage();
    const selectableItems = currentPageItems.filter(item => !item?.disabled && !item?.updating);
    this.selection.clear();
    this.selection.select(...selectableItems);
    this.selectAllToolTip = 'Unselect all visible checks';
    currentPageItems.forEach((i) => {
      const checked = !i?.disabled && !i?.updating;
      this.emitSelectEvent({ ...event, checked }, i);
    });
  }

  refreshViewportHScroll(): void {
    const tablePane = this.tableHScroll?.nativeElement;
    if (!tablePane) {
      this.showViewportHScroll = false;
      this.markViewForCheck();
      return;
    }

    const table = tablePane.querySelector('table') ?? tablePane;
    this.tableHScrollWidth = table.scrollWidth;
    const overflowing = this.tableHScrollWidth > tablePane.clientWidth + 1;
    const rect = tablePane.getBoundingClientRect();
    const viewportBottom = window.innerHeight;
    const tableVisible = rect.top < viewportBottom && rect.bottom > 0;
    const nativeBarBelowFold = rect.bottom > viewportBottom + 1;
    this.showViewportHScroll = overflowing && tableVisible && nativeBarBelowFold;
    this.viewportHScrollStyle = {
      left: `${Math.max(0, rect.left)}px`,
      width: `${tablePane.clientWidth}px`
    };
    this.markViewForCheck();
    queueMicrotask(() => this.syncViewportHScrollFromTable());
  }

  toggleExpandAll(): void {
    if (this.expandAllCallback) {
      const newState = !this.isAllExpanded;
      this.isAllExpanded = newState;
      this.expandAllCallback(newState);
    }
  }

updatePageSizeState(): void {
    const userDefaultRaw = Number(this.authService.getUser()?.defaultPageSize);
    const userDefaultPageSize = Number.isFinite(userDefaultRaw) && userDefaultRaw > 0
      ? Math.trunc(userDefaultRaw)
      : 10;

    this.effectiveItemsPerPage = userDefaultPageSize;

    const sanitizedOptions = (this.pageSizeOptions || [])
      .map(option => Number(option))
      .filter(option => Number.isFinite(option) && option > 0)
      .map(option => Math.trunc(option));

    const mergedOptions = [...sanitizedOptions, this.effectiveItemsPerPage];
    this.effectivePageSizeOptions = Array.from(new Set(mergedOptions)).sort((a, b) => a - b);

    if (this.paginator) {
      this.paginator.pageSize = this.effectiveItemsPerPage;
    }
  }
  //#endregion

  //#region Helper Methods
  isDateColumn(column: ColumnData): boolean {
    const target = `${column?.name ?? ''} ${column?.displayAs ?? ''}`.toLowerCase();
    // Common date/time naming patterns used across list views.
    return /(date|arrival|departure|check[\s-]?in|check[\s-]?out|start|end|from|until|due|created|updated|expires|expiration|dob|birth)/.test(target);
  }

  getColumnAlignment(column: ColumnData): string {
    if (column.alignment) {
      return column.alignment;
    }
    return this.isDateColumn(column) ? 'center' : 'left';
  }

  getHeaderAlignment(column: ColumnData): string {
    return column.headerAlignment || this.getColumnAlignment(column);
  }

  getColumnMobileLabel(column: ColumnData): string {
    const top = (column.displayAs || '').trim();
    const line2 = (column.headerLine2 || '').trim();
    const line3 = (column.headerLine3 || '').trim();
    if (!line2) {
      return top;
    }

    return `${top} ${line2}${line3 ? ` ${line3}` : ''}`.trim();
  }

  getFooterAlignment(column: ColumnData): string {
    if (column.alignment) {
      return column.alignment;
    }
    // Keep previous footer behavior (default right), except date columns should center.
    return this.isDateColumn(column) ? 'center' : 'right';
  }

  getTotalsCellColor(column: ColumnData): string | null {
    if (!this.totalsRow || !this.data?.length) {
      return null;
    }

    const columnName = column.name || '';
    if (this.totalsRowAlerts?.[columnName]) {
      return 'var(--color-danger)';
    }

    return 'var(--color-text)';
  }

  isApplyAmountOverDue(item: PurposefulAny): boolean {
    const dueRaw = Number(item?.originalDueAmountValue ?? 0);
    const applyRaw = Number(item?.applyAmountValue ?? 0);
    if (!Number.isFinite(dueRaw) || !Number.isFinite(applyRaw) || dueRaw <= 0) {
      return false;
    }

    const due = Math.round(dueRaw * 100) / 100;
    const appliedMagnitude = applyRaw < 0 ? -applyRaw : applyRaw;
    const applied = Math.round(appliedMagnitude * 100) / 100;
    return applied > (due + 0.005);
  }

  getColumnByName(colName: string): ColumnData | undefined {
    return this.tableColumns.find(col => col.name === colName);
  }

  
  isLastColumnBeforeActionsRightAligned(): boolean {
    const actionsIndex = this.displayedColumns.indexOf('actions');
    if (actionsIndex <= 0) return false;
    
    const lastColumnName = this.displayedColumns[actionsIndex - 1];
    const lastColumn = this.tableColumns.find(col => col.name === lastColumnName);
    if (!lastColumn) return false;
    
    const alignment = lastColumn.headerAlignment || this.getColumnAlignment(lastColumn);
    return alignment === 'right';
  }

  isLastColumnBeforeActionsDropdown(): boolean {
    const actionsIndex = this.displayedColumns.indexOf('actions');
    if (actionsIndex <= 0) return false;

    const lastColumnName = this.displayedColumns[actionsIndex - 1];
    const lastColumn = this.tableColumns.find(col => col.name === lastColumnName);
    if (!lastColumn) return false;

    return !!(lastColumn.isMultiSelect || (lastColumn.options?.length ?? 0) > 0);
  }

  getActionsColumnPaddingLeft(): string | null {
    if (this.isLastColumnBeforeActionsDropdown()) {
      return '50px';
    }
    if (this.isLastColumnBeforeActionsRightAligned()) {
      return '50px';
    }
    return null;
  }

  getActionsFooterPaddingLeft(): string {
    return this.getActionsColumnPaddingLeft() || '10px';
  }

  emitAddEvent(): void {
    this.topButtonEvent.emit(true);
  }

  emitSecondaryAddEvent(): void {
    this.topSecondaryButtonEvent.emit(true);
  }

  emitToggleEvent(): void {
    this.topToggleButtonEvent.emit(true);
  }

  emitToggle2Event(): void {
    this.topToggle2ButtonEvent.emit(!this.isToggle2Checked);
  }

  emitLockEvent(_event: Event, rowItem: PurposefulAny): void {
    this.lockEvent.emit(rowItem);
  }

  emitPayableEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.payableEvent.emit(rowItem);
  }

  emitChargeEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.chargeEvent.emit(rowItem);
  }

  emitTransferEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.transferEvent.emit(rowItem);
  }

  emitUndoEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.undoEvent.emit(rowItem);
  }

  emitInvoiceEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.invoiceEvent.emit(rowItem);
  }

  emitInfoEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.infoEvent.emit(rowItem);
  }

  emitSkipEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.skipEvent.emit(rowItem);
  }

  getButtonTooltip(buttonName: string, buttonTooltip: string, item: PurposefulAny): string {
    if (buttonName === 'copy' && item?.copyTooltip) {
      return String(item.copyTooltip);
    }
    if (buttonName === 'charge' && item?.chargeBadge === 'CC') {
      return 'Process Payment: charge card on file (Number)';
    }
    if (buttonName === 'charge' && !item?.chargeBadge) {
      return 'No card or ACH on file';
    }
    if (buttonName === 'charge' && item?.chargeBadge === 'ACH') {
      return 'Process Payment: ACH debit on file (Number)';
    }
    if (buttonName === 'view' && item?.canView === false) {
      return 'This document type cannot be previewed';
    }
    if (buttonName === 'camera' && !item?.documentPath) {
      return 'No document available';
    }
    if (buttonName === 'info') {
      const infoTooltip = String(item?.infoTooltip ?? '').trim();
      if (infoTooltip) {
        return infoTooltip;
      }

      const notes = String(item?.notes ?? item?.agreementLineNotes ?? '').trim();
      return notes || 'No notes';
    }
    return item?.customTooltip || buttonTooltip || buttonName;
  }

  emitPrintEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.printEvent.emit(rowItem);
  }

  emitQuoteEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.quoteEvent.emit(rowItem);
  }

  emitCopyEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.copyEvent.emit(rowItem);
  }

  emitLinkEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.linkEvent.emit(rowItem);
  }

  emitUserEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.userEvent.emit(rowItem);
  }

  emitRentalEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.rentalEvent.emit(rowItem);
  }

  emitOwnerEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.ownerEvent.emit(rowItem);
  }

  emitPartnerEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.partnerEvent.emit(rowItem);
  }

  emitCalendarEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.calendarEvent.emit(rowItem);
  }

  emitEditEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.editEvent.emit(rowItem);
  }

  emitRestoreEvent(_event: Event, rowItem: PurposefulAny): void {
    this.restoreEvent.emit(rowItem);
  }

  emitClearTrackingEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.clearTrackingEvent.emit(rowItem);
  }

  emitCheckAllEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.checkAllEvent.emit(rowItem);
  }

  emitSaveEvent(_event: Event, rowItem: PurposefulAny): void {
    this.saveEvent.emit(rowItem);
  }

  emitFixEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.fixEvent.emit(rowItem);
  }

  emitDownloadEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.downloadEvent.emit(rowItem);
  }

  emitDeleteEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    if (!this.confirmDeleteBeforeEmit) {
      this.deleteEvent.emit(rowItem);
      return;
    }

    const dialogData: GenericModalData = {
      title: this.deleteConfirmTitle,
      message: this.deleteConfirmMessage,
      icon: 'warning' as any,
      iconColor: 'warn',
      no: 'Cancel',
      yes: 'Delete',
      callback: (dialogRef, result) => {
        dialogRef.close(result);
        if (result) {
          this.deleteEvent.emit(rowItem);
        }
      },
      useHTML: false,
      hideClose: true
    };
    this.dialog.open(GenericModalComponent, { data: dialogData, width: '35rem' });
  }

  
  emitCancelEvent(_event: Event, rowItem: PurposefulAny): void {
    this.cancelEvent.emit(rowItem);
  }

  emitCameraEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.cameraEvent.emit(rowItem);
  }

  emitViewEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.viewEvent.emit(rowItem);
  }

  emitEmailEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.emailEvent.emit(rowItem);
  }

  emitInspectEvent(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.inspectEvent.emit(rowItem);
  }

  emitRowClickEvent(rowItem: PurposefulAny, event?: MouseEvent): void {
    // Only emit if row clicks are enabled
    if (!this.hasActionsRowClick) {
      return;
    }

    if (event && (this.isSelectColumnInteraction(event) || this.isRowClickSuppressedInteraction(event))) {
      return;
    }

    // Shift+click is reserved for multi-select flows; do not trigger standard row-click handlers.
    if (event?.shiftKey) {
      this.rowClickMouseEvent.emit({ rowItem, mouseEvent: event });
      return;
    }

    this.rowClickEvent.emit(rowItem);
    this.rowClickMouseEvent.emit({ rowItem, mouseEvent: event || null });
  }

  emitRowContextMenuEvent(event: MouseEvent, rowItem: PurposefulAny): void {
    if (!this.hasActionsRowClick) {
      return;
    }
    event.preventDefault();
    this.rowContextMenuEvent.emit({ rowItem, mouseEvent: event });
  }

  getDelimitedValues(value: unknown): string[] {
    return String(value ?? '')
      .split(',')
      .map(token => token.trim())
      .filter(token => token.length > 0);
  }

  formatDisplayCode(value: unknown): string {
    if (value == null) {
      return '';
    }
    return String(value);
  }

  splitCurrencySymbol(value: unknown): { sign: string; symbol: string; amount: string } | null {
    if (typeof value !== 'string') {
      return null;
    }
    const match = /^(-?)(CA\$|MX\$|A\$|\$|€|£)(.*)$/.exec(value);
    return match ? { sign: match[1], symbol: match[2], amount: match[3] } : null;
  }

  getScheduleDateCellText(cell: unknown): string {
    if (cell && typeof cell === 'object' && 'text' in cell) {
      return String((cell as { text: string }).text || '');
    }
    return typeof cell === 'string' ? cell : '';
  }

  getScheduleDateCellClass(cell: unknown): string {
    if (cell && typeof cell === 'object' && 'emphasis' in cell) {
      const emphasis = (cell as { emphasis: string }).emphasis;
      if (emphasis === 'primary') {
        return 'schedule-date-cell schedule-date-cell--primary';
      }
      if (emphasis === 'muted') {
        return 'schedule-date-cell schedule-date-cell--muted';
      }
    }
    return 'schedule-date-cell';
  }

  emitSelectEvent(event: MatCheckboxChange, rowItem: PurposefulAny): void {
    if (event.checked && (rowItem?.disabled || rowItem?.updating)) {
      rowItem.selected = false;
      if (this.hasButtonSelectAll) {
        this.selection.deselect(rowItem);
        this.isAllSelected = this.setIsAllSelected();
      }
      return;
    }

    rowItem.selected = event.checked;
    if (this.isManualApplyMode && this.selectionRowChangedCallback) {
      this.selectionRowChangedCallback(rowItem, event.checked);
    }
    if (this.hasButtonSelectAll) {
      event.checked ? this.selection.select(rowItem) : this.selection.deselect(rowItem);
      this.selectionSet.emit(this.selection);
      this.isAllSelected = this.setIsAllSelected();
    } else {
      this.selectEvent.emit(rowItem);
    }
  }

  emitDropdownChangeEvent(rowItem: PurposefulAny, columnName?: string): void {
    if (columnName && rowItem[columnName]?.dropdownReadOnly) {
      const id = this.getBedColumnSourceId(rowItem, columnName);
      if (id !== undefined) {
        rowItem[columnName].value = getBedSizeType(id);
      }
      return;
    }
    if (columnName) {
      rowItem.__changedDropdownColumn = columnName;
    }
    this.dropdownChangeEvent.emit(rowItem);
  }

  isMultiSelectColumnForItem(rowItem: PurposefulAny, columnName: string): boolean {
    return !!(rowItem?.[columnName]?.isMultiSelect || this.getColumnByName(columnName)?.isMultiSelect);
  }

  isDropdownSearchEnabled(rowItem: PurposefulAny, column: ColumnData): boolean {
    const columnName = column?.name || '';
    if (!columnName || this.isMultiSelectColumnForItem(rowItem, columnName)) {
      return false;
    }
    return rowItem?.[columnName]?.searchableDropdown === true || column.searchableDropdown === true;
  }

  getDropdownSearchText(rowItem: PurposefulAny, columnName: string): string {
    const searchMap = this.dropdownSearchTextByRow.get(rowItem);
    return searchMap?.get(columnName) || '';
  }

  setDropdownSearchText(rowItem: PurposefulAny, columnName: string, value: string): void {
    const searchMap = this.dropdownSearchTextByRow.get(rowItem) || new Map<string, string>();
    searchMap.set(columnName, (value || '').toString());
    this.dropdownSearchTextByRow.set(rowItem, searchMap);
  }

  dropdownOptionLabel(option: unknown): string {
    if (option && typeof option === 'object' && 'label' in option) {
      return String((option as { label?: unknown }).label ?? '');
    }
    return String(option ?? '');
  }

  dropdownOptionValue(option: unknown): string {
    if (option && typeof option === 'object' && 'value' in option) {
      return String((option as { value?: unknown }).value ?? '');
    }
    return String(option ?? '');
  }

  /** An option marked startsGroup gets a dark line above it. */
  dropdownOptionStartsGroup(option: unknown): boolean {
    return !!option && typeof option === 'object' && (option as { startsGroup?: unknown }).startsGroup === true;
  }

  getLockedDropdownLabel(rowItem: PurposefulAny, column: ColumnData): string {
    const columnName = column?.name || '';
    const value = String(rowItem?.[columnName]?.value ?? '');
    const options = rowItem?.[columnName]?.options ?? column.options ?? [];
    const selectedOption = Array.isArray(options) ? options.find(option => this.dropdownOptionValue(option) === value) : undefined;
    return selectedOption === undefined ? value : this.dropdownOptionLabel(selectedOption);
  }

  getFilteredDropdownOptions(rowItem: PurposefulAny, column: ColumnData): unknown[] {
    const columnName = column?.name || '';
    const options = rowItem?.[columnName]?.options ?? column.options ?? [];
    if (!Array.isArray(options)) {
      return [];
    }
    if (!this.isDropdownSearchEnabled(rowItem, column)) {
      return options;
    }
    const query = this.getDropdownSearchText(rowItem, columnName).trim().toLowerCase();
    if (!query) {
      return options;
    }
    return options.filter(option => this.dropdownOptionLabel(option).toLowerCase().includes(query));
  }

  markPendingMultiSelectChange(rowItem: PurposefulAny, columnName: string): void {
    const pending = this.pendingMultiSelectColumnsByRow.get(rowItem) || new Set<string>();
    pending.add(columnName);
    this.pendingMultiSelectColumnsByRow.set(rowItem, pending);
  }

  hasPendingMultiSelectChange(rowItem: PurposefulAny, columnName: string): boolean {
    const pending = this.pendingMultiSelectColumnsByRow.get(rowItem);
    return !!pending?.has(columnName);
  }

  getMultiSelectSelectedCount(rowItem: PurposefulAny, columnName: string): number {
    const optionsSelected = Number(rowItem?.[columnName]?.optionsSelected);
    if (Number.isFinite(optionsSelected)) {
      return Math.max(0, optionsSelected);
    }
    const value = rowItem?.[columnName]?.value;
    if (Array.isArray(value)) {
      return value.filter(option => option !== null && option !== undefined && `${option}`.trim() !== '').length;
    }
    if (value === null || value === undefined || `${value}`.trim() === '') {
      return 0;
    }
    return 1;
  }

  getMultiSelectOptionCount(rowItem: PurposefulAny, columnName: string, columnOptions: unknown): number {
    const options = rowItem?.[columnName]?.options ?? columnOptions;
    return Array.isArray(options) ? options.length : 0;
  }

  getMultiSelectVisualState(rowItem: PurposefulAny, columnName: string, columnOptions: unknown): 'none' | 'partial' | 'all' {
    const selectedCount = this.getMultiSelectSelectedCount(rowItem, columnName);
    if (selectedCount <= 0) {
      return 'none';
    }
    const optionCount = this.getMultiSelectOptionCount(rowItem, columnName, columnOptions);
    if (optionCount > 0 && selectedCount >= optionCount) {
      return 'all';
    }
    return 'partial';
  }

  emitCheckboxChangeEvent(event: MatCheckboxChange, rowItem: PurposefulAny, columnName: string): void {
    const column = this.getColumnByName(columnName);
    if (!column?.checkboxEditable || column.isCheckmark || (column.checkboxDisabledField && rowItem?.[column.checkboxDisabledField] === true)) {
      return;
    }
    const previousValue = !!rowItem[columnName];
    rowItem[columnName] = event.checked;
    rowItem.__changedCheckboxColumn = columnName;
    rowItem.__previousCheckboxValue = previousValue;
    rowItem.__checkboxValue = event.checked;
    this.checkboxChangeEvent.emit(rowItem);
  }

  emitInlineEditChangeEvent(rowItem: PurposefulAny, columnName: string, value: string): void {
    rowItem[columnName] = value;
    rowItem.__changedInlineColumn = columnName;
    rowItem.__inlineValue = value;
    this.inlineEditChangeEvent.emit(rowItem);
  }

  shouldSuppressRowClickForCell(item: PurposefulAny, column: ColumnData): boolean {
    const columnName = column?.name || '';
    if (!columnName) {
      return false;
    }
    if (columnName === 'select') {
      return true;
    }
    if (column.suppressRowClick === true || column.isCheckmark === true || column.isPostingStatus === true) {
      return true;
    }
    return !!(this.suppressRowClickOnDropdownCells && (item[columnName]?.options?.length || column.options?.length));
  }

  isSelectColumnInteraction(event: MouseEvent): boolean {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return false;
    }
    return !!target.closest('.mat-column-select, mat-checkbox, .mdc-checkbox, .mdc-form-field, .datatable-checkmark-cell, .datatable-posting-status-cell');
  }

  getPostingStatusVisual(item: PurposefulAny, columnName: string): JournalEntryPostingStatusVisual {
    const postingStatusId = Number(item?.[columnName] ?? item?.postingStatusId ?? 0);
    return getJournalEntryPostingStatusVisual(postingStatusId);
  }

  getPostingStatusAriaLabel(item: PurposefulAny, columnName: string): string {
    const postingStatusId = Number(item?.[columnName] ?? item?.postingStatusId ?? 0);
    return getPostingStatusLabel(postingStatusId) || 'Open';
  }

  isRowClickSuppressedInteraction(event: MouseEvent): boolean {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return false;
    }

    if (target.closest('input.editable-apply-amount, textarea.editable-apply-amount, .datatable-inline-edit-trigger, .datatable-editable-date-field, .datatable-editable-date-input, .datatable-work-order-link, .work-order-missing-link')) {
      return true;
    }

    const cell = target.closest('td.mat-mdc-cell, td.mat-cell');
    if (!cell) {
      return false;
    }

    for (const column of this.tableColumns) {
      const columnName = column.name || '';
      if (!columnName || column.suppressRowClick !== true) {
        continue;
      }

      if (cell.classList.contains(`mat-column-${columnName}`) || cell.classList.contains(`cdk-column-${columnName}`)) {
        return true;
      }
    }

    return false;
  }

  getDateInputValue(value: unknown): string {
    const parsed = this.parseDateValue(value);
    if (!parsed) {
      return '';
    }
    const year = parsed.getFullYear();
    const month = `${parsed.getMonth() + 1}`.padStart(2, '0');
    const day = `${parsed.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  getDateCellModel(rowItem: PurposefulAny, columnName: string): Date | null {
    const rowMap = this.dateCellModelsByRow.get(rowItem) || new Map<string, Date | null>();
    if (!this.dateCellModelsByRow.has(rowItem)) {
      this.dateCellModelsByRow.set(rowItem, rowMap);
    }
    if (rowMap.has(columnName)) {
      return rowMap.get(columnName) ?? null;
    }
    const parsed = this.parseDateValue(rowItem?.[columnName]);
    rowMap.set(columnName, parsed);
    return parsed;
  }

  commitInlineDateModelChange(rowItem: PurposefulAny, columnName: string, value: unknown): void {
    const parsedDate = this.parseDateValue(value);
    const nextDate = parsedDate ? this.getDateInputValue(parsedDate) : '';
    const currentDate = this.getDateInputValue(rowItem?.[columnName]);
    if (nextDate === currentDate) {
      return;
    }
    this.emitInlineEditChangeEvent(rowItem, columnName, nextDate);
  }

parseDateValue(value: unknown): Date | null {
    if (!value) {
      return null;
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    const raw = String(value).trim();
    if (!raw) {
      return null;
    }
    const datePart = raw.split('T')[0]?.split(' ')[0] ?? '';
    const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(datePart);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]);
      const day = Number(isoMatch[3]);
      if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
      }
      return new Date(year, month - 1, day);
    }

    const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(datePart);
    if (usMatch) {
      const month = Number(usMatch[1]);
      const day = Number(usMatch[2]);
      const yearToken = usMatch[3];
      const year = yearToken.length === 2 ? 2000 + Number(yearToken) : Number(yearToken);
      if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
      }
      return new Date(year, month - 1, day);
    }

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  getBedColumnSourceId(row: PurposefulAny, column: string): number | undefined {
    const n = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
    const bedrooms = n(row.bedrooms);
    switch (column) {
      case 'bed1Text':
        return effectiveBedTypeIdForPropertySlot(1, bedrooms, n(row.bedroomId1));
      case 'bed2Text':
        return effectiveBedTypeIdForPropertySlot(2, bedrooms, n(row.bedroomId2));
      case 'bed3Text':
        return effectiveBedTypeIdForPropertySlot(3, bedrooms, n(row.bedroomId3));
      case 'bed4Text':
        return effectiveBedTypeIdForPropertySlot(4, bedrooms, n(row.bedroomId4));
      case 'sofabedText':
        return n(row.sofabed);
      default:
        return undefined;
    }
  }

  setColumnNameCasing(columnName: string | undefined | null): string {
    if (!columnName) {
      return '';
    }
    const newColumnName = columnName[0].toUpperCase() + columnName.substring(1);
    return newColumnName.replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  obfuscateValue(value: string): string {
    return this.formatter.obfuscator(value);
  }

  /**
   * Converts a string with numbers into a natural sort key.
   * This ensures proper sorting of codes like "CODE1", "CODE2", "CODE10"
   * by padding numeric parts with zeros.
   * Example: "CODE1" -> "CODE0000000001", "CODE10" -> "CODE0000000010"
   */
  codeSortKey(value: string): string {
    const text = value.trim();
    if (/^\d/.test(text)) {
      return this.naturalSortKey(text);
    }
    return text.toLocaleLowerCase();
  }

  naturalSortKey(value: string): string {
    if (!value) return '';
    
    // Split the string into text and number parts
    // This regex matches: text parts and number parts
    const parts = value.match(/(\d+|\D+)/g) || [];
    
    return parts.map(part => {
      // If it's a number, pad it with zeros to ensure proper sorting
      if (/^\d+$/.test(part)) {
        return part.padStart(10, '0'); // Pad to 10 digits
      }
      // If it's text, convert to lowercase for case-insensitive sorting
      return part.toLowerCase();
    }).join('');
  }

  /** Empty → Missing → WO codes (natural), so Work Order column sorts predictably. */
  workOrderDisplaySortKey(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return '0';
    }

    const tokens = raw.split(',').map(token => token.trim()).filter(token => token.length > 0);
    if (!tokens.length) {
      return '0';
    }

    const normalizedTokens = tokens.map(token => token.toLowerCase());
    const hasMissing = normalizedTokens.some(token => token === 'missing');
    const workOrderTokens = tokens.filter((_, index) => normalizedTokens[index] !== 'missing');
    const workOrderKey = workOrderTokens.length
      ? this.naturalSortKey(workOrderTokens.join(', '))
      : '';

    if (hasMissing && !workOrderKey) {
      return `1|${this.naturalSortKey(tokens.join(', '))}`;
    }
    if (hasMissing) {
      return `1|${workOrderKey}|${this.naturalSortKey(tokens.join(', '))}`;
    }

    return `2|${workOrderKey || this.naturalSortKey(raw)}`;
  }

getFilterableColumnValue(item: TableItem, column: string): string {
    const raw = this.normalizeFilterValue(this.flattenFilterSourceValue(item?.[column]));
    const display = this.normalizeFilterValue(this.formatDisplayCode(item?.[column]));
    if (display && display !== raw) {
      return `${raw} ${display}`;
    }
    return raw;
  }

flattenFilterSourceValue(value: unknown): string {
    if (value == null) {
      return '';
    }

    if (Array.isArray(value)) {
      return value.map(v => this.flattenFilterSourceValue(v)).join(' ');
    }

    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (typeof record['value'] === 'string' || typeof record['value'] === 'number') {
        return String(record['value']);
      }

      return Object.values(record)
        .map(v => this.flattenFilterSourceValue(v))
        .join(' ');
    }

    return String(value);
  }

normalizeFilterValue(value: unknown): string {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase();
  }

  setTableColumns(): void {
    let columns = {} as ColumnSet;
    // order here is important
    if (this.hasActionsSelect)
      columns['select'] = { displayAs: this.columnTextSelect ?? 'Select', sort: false, wrap: false, maxWidth: '5ch', alignment: 'center', headerAlignment: 'center' };

    const leading: ColumnSet = {};
    const rest: ColumnSet = {};
    for (const name in this.columns) {
      if (DataTableComponent.leadingColumnsBeforeIndex.includes(name))
        leading[name] = this.columns[name];
      else
        rest[name] = this.columns[name];
    }
    columns = { ...columns, ...leading };
    const userNoColumn = rest['no'];
    if (userNoColumn) {
      delete rest['no'];
    }
    if (this.hasColumnIndex) {
      columns['no'] = {
        displayAs: 'No',
        wrap: false,
        sort: false,
        maxWidth: '7ch',
        ...userNoColumn
      };
    }
    columns = { ...columns, ...rest };
    
    if (this.hasActionsEdit || this.hasActionsDelete || this.hasActionsSave || this.hasActionsFix || this.hasActionsRestore || this.hasActionsDownload || this.hasActionsView || this.hasActionsEmail || this.hasActionsInspect || this.hasActionsCamera || this.hasActionsPayable || this.hasActionsCharge || this.hasActionsTransfer || this.hasActionsUndo || this.hasActionsInvoice || this.hasActionsSkip || this.hasActionsInfo || this.hasActionsCopy || this.hasActionsLink || this.hasActionsUser || this.hasActionsRental || this.hasActionsOwner || this.hasActionsPartner || this.hasActionsCalendar || this.hasActionsQuote || this.hasActionsClearTracking || this.hasActionsCheckAll || this.hasActionsPrint || this.hasActionsCancel || this.hasActionsLock || this.hasColumnDynamicAction)
      columns['actions'] = { displayAs: 'Actions', sort: false, wrap: false };
    
    this.tableColumns = [];
    this.displayedColumns = [];

    // string object keys insertion order is preserved
    for (const name in columns) {
      const column = columns[name];
      // Skip the row color column from being displayed (it's hidden but still in data)
      if (this.rowColorColumn && name === this.rowColorColumn) {
        continue;
      }
      this.tableColumns.push({
        // Handle default data overrides. Lookup 'JS spread syntax' if this still doesn't make sense.
        ...defaultColumnData,
        ...column,
        // override any user-input values
        name: name,
        displayAs: column?.isAttentionDot ? '' : (column?.displayAs || this.setColumnNameCasing(name) || ''),
      });
      this.displayedColumns.push(name);
    }

    this.setActions();
  }

  setActions(): void {
    this.buttons = [];
    const placeInfoBeforeDelete = this.tableName === 'receipts-list';
    const viewButton: ButtonData = {name: 'view', callback: (event, rowItem) => this.emitViewEvent(event, rowItem), color: 'var(--color-action-orange)', tooltip: 'View', tooltipPosition: 'before', icon: 'visibility', suspendOnUpdate: false};
    if (this.hasActionsView && this.tableName === 'security-deposits-list') this.buttons.push(viewButton);
    if (this.hasActionsLock)     this.buttons.push({name: 'lock', callback: (event, rowItem) => this.emitLockEvent(event, rowItem), color: 'accent', tooltip: 'Locked', tooltipPosition: 'before', icon: 'lock', suspendOnUpdate: true});
    if (this.hasActionsCamera)   this.buttons.push({name: 'camera', callback: (event, rowItem) => this.emitCameraEvent(event, rowItem), color: 'var(--color-action-blue)', tooltip: 'Open Document', tooltipPosition: 'before', icon: 'photo_camera', suspendOnUpdate: false});
    if (this.hasActionsEdit)     this.buttons.push({name: 'edit', callback: (event, rowItem) => this.emitEditEvent(event, rowItem), color: 'var(--color-action-purple)', tooltip: 'Edit', tooltipPosition: 'before', icon: 'edit', suspendOnUpdate: false});
    if (this.hasActionsInspect)  this.buttons.push({name: 'inspect', callback: (event, rowItem) => this.emitInspectEvent(event, rowItem), color: 'var(--color-action-green)', tooltip: 'Open Inspection', tooltipPosition: 'before', icon: 'search', suspendOnUpdate: false});
    if (this.hasActionsCalendar) this.buttons.push({name: 'calendar', callback: (event, rowItem) => this.emitCalendarEvent(event, rowItem), color: 'var(--color-action-teal)', tooltip: 'Calendar', tooltipPosition: 'before', icon: 'calendar_month', suspendOnUpdate: false});
    if (this.hasActionsQuote)    this.buttons.push({name: 'quote', callback: (event, rowItem) => this.emitQuoteEvent(event, rowItem), color: 'var(--color-action-green-dark)', tooltip: 'Generate Quote', tooltipPosition: 'before', icon: 'request_quote', suspendOnUpdate: false});
    if (this.hasActionsCopy)     this.buttons.push({name: 'copy', callback: (event, rowItem) => this.emitCopyEvent(event, rowItem), color: this.copyActionColor, tooltip: 'Copy', tooltipPosition: 'before', icon: 'file_copy', suspendOnUpdate: false});
    if (this.hasActionsLink)     this.buttons.push({name: 'link', callback: (event, rowItem) => this.emitLinkEvent(event, rowItem), color: this.linkActionColor, tooltip: this.linkActionTooltip, tooltipPosition: 'before', icon: 'link', suspendOnUpdate: false});
    if (this.hasActionsUser)     this.buttons.push({name: 'user', callback: (event, rowItem) => this.emitUserEvent(event, rowItem), color: this.userActionColor, tooltip: this.userActionTooltip, tooltipPosition: 'before', icon: 'person_add', suspendOnUpdate: false});
    if (this.hasActionsRental)   this.buttons.push({name: 'rental', callback: (event, rowItem) => this.emitRentalEvent(event, rowItem), color: 'var(--color-action-blue-dark)', tooltip: 'Convert to Rental Lead', tooltipPosition: 'before', icon: 'home_work', suspendOnUpdate: false});
    if (this.hasActionsOwner)    this.buttons.push({name: 'owner', callback: (event, rowItem) => this.emitOwnerEvent(event, rowItem), color: 'var(--color-action-violet)', tooltip: 'Convert Lead to Owner', tooltipPosition: 'before', icon: 'person', suspendOnUpdate: false});
    if (this.hasActionsPartner)  this.buttons.push({name: 'partner', callback: (event, rowItem) => this.emitPartnerEvent(event, rowItem), color: 'var(--color-action-teal)', tooltip: 'Convert Lead to Partner', tooltipPosition: 'before', icon: 'handshake', suspendOnUpdate: false});
    if (this.hasActionsPayable)  this.buttons.push({name: 'payable', callback: (event, rowItem) => this.emitPayableEvent(event, rowItem), color: this.payableActionColor, tooltip: this.payableActionTooltip, tooltipPosition: 'before', icon: 'attach_money', suspendOnUpdate: false});
    if (this.hasActionsCharge)   this.buttons.push({name: 'charge', callback: (event, rowItem) => this.emitChargeEvent(event, rowItem), color: 'var(--color-action-teal-dark)', tooltip: 'Process Payment', tooltipPosition: 'before', icon: 'credit_card', suspendOnUpdate: false});
    if (this.hasActionsTransfer) this.buttons.push({name: 'transfer', callback: (event, rowItem) => this.emitTransferEvent(event, rowItem), color: 'var(--color-action-navy)', tooltip: this.transferActionTooltip, tooltipPosition: 'before', icon: 'sync_alt', suspendOnUpdate: false});
    if (this.hasActionsUndo)    this.buttons.push({name: 'undo', callback: (event, rowItem) => this.emitUndoEvent(event, rowItem), color: 'var(--color-action-orange-dark)', tooltip: 'Undo', tooltipPosition: 'before', icon: 'replay_circle_filled', suspendOnUpdate: false});
    if (this.hasActionsInvoice)  this.buttons.push({name: 'invoice', callback: (event, rowItem) => this.emitInvoiceEvent(event, rowItem), color: this.invoiceActionColor, tooltip: this.invoiceActionTooltip, tooltipPosition: 'before', icon: 'receipt_long', suspendOnUpdate: false});
    if (this.hasActionsInfo && !placeInfoBeforeDelete) this.buttons.push({name: 'info', callback: (event, rowItem) => this.emitInfoEvent(event, rowItem), color: this.infoActionColor, tooltip: 'Info', tooltipPosition: 'before', icon: 'info', suspendOnUpdate: false});
    if (this.hasActionsView && this.tableName !== 'security-deposits-list') this.buttons.push(viewButton);
    if (this.hasActionsEmail)    this.buttons.push({name: 'email', callback: (event, rowItem) => this.emitEmailEvent(event, rowItem), color: 'var(--color-action-green)', tooltip: 'Email', tooltipPosition: 'before', icon: 'mail', suspendOnUpdate: false});
    if (this.hasActionsPrint)    this.buttons.push({name: 'print', callback: (event, rowItem) => this.emitPrintEvent(event, rowItem), color: 'var(--color-action-blue)', tooltip: 'Print', tooltipPosition: 'before', icon: 'print', suspendOnUpdate: false});
    if (this.hasActionsRestore)  this.buttons.push({name: 'restore', callback: (event, rowItem) => this.emitRestoreEvent(event, rowItem), color: 'var(--color-action-mauve)', tooltip: 'Restore', tooltipPosition: 'before', icon: 'restore', suspendOnUpdate: false});
    if (this.hasActionsCheckAll) this.buttons.push({name: 'checkAll', callback: (event, rowItem) => this.emitCheckAllEvent(event, rowItem), color: 'var(--color-action-green-dark)', tooltip: 'Check All', tooltipPosition: 'before', icon: 'done', suspendOnUpdate: false});
    if (this.hasActionsClearTracking) this.buttons.push({name: 'clearTracking', callback: (event, rowItem) => this.emitClearTrackingEvent(event, rowItem), color: 'var(--color-action-blue-medium)', tooltip: 'Clear Tracking', tooltipPosition: 'before', icon: 'restart_alt', suspendOnUpdate: false});
    if (this.hasActionsSave)     this.buttons.push({name: 'save', callback: (event, rowItem) => this.emitSaveEvent(event, rowItem), color: 'var(--color-action-green-light)', tooltip: 'Save', tooltipPosition: 'after', icon: 'save', suspendOnUpdate: false});
    if (this.hasActionsFix)      this.buttons.push({name: 'fix', callback: (event, rowItem) => this.emitFixEvent(event, rowItem), color: 'primary', tooltip: 'Fix', tooltipPosition: 'before', icon: 'build', suspendOnUpdate: true});
    if (this.hasActionsDownload) this.buttons.push({name: 'download', callback: (event, rowItem) => this.emitDownloadEvent(event, rowItem), color: this.downloadActionColor, tooltip: this.downloadActionTooltip, tooltipPosition: 'after', icon: 'download', suspendOnUpdate: false});
    if (this.hasActionsInfo && placeInfoBeforeDelete) this.buttons.push({name: 'info', callback: (event, rowItem) => this.emitInfoEvent(event, rowItem), color: this.infoActionColor, tooltip: 'Info', tooltipPosition: 'before', icon: 'info', suspendOnUpdate: false});
    if (this.hasActionsSkip) this.buttons.push({name: 'skip', callback: (event, rowItem) => this.emitSkipEvent(event, rowItem), color: this.skipActionColor, tooltip: this.skipActionTooltip, tooltipPosition: 'before', icon: 'event_busy', suspendOnUpdate: false});
    if (this.hasActionsDelete)   this.buttons.push({name: 'delete', callback: (event, rowItem) => this.emitDeleteEvent(event, rowItem), color: 'var(--color-action-red)', tooltip: 'Delete', tooltipPosition: 'after', icon: 'delete', suspendOnUpdate: false});
    if (this.hasActionsCancel)   this.buttons.push({name: 'cancel', callback: (event, rowItem) => this.emitCancelEvent(event, rowItem), color: 'var(--color-action-indigo)', tooltip: 'Cancel', tooltipPosition: 'after', icon: 'cancel', suspendOnUpdate: false});
  }

  setTableTools(): void {
    this.isDataLoaded = false;
    this.zone.onStable.pipe(take(1)).subscribe(() => {
      this.setData();
      this.attachTableSortAndPaginator();
      this.isDataLoaded = true;
      this.markViewForCheck();
    });
  }

  setData(): void {
    this.dataSource.data = this.data;
    this.attachTableSortAndPaginator();
    this.dropSelectionsOutsideVisiblePage();
    this.selection.clear();
    const selectedItems = this.getCurrentPageItems().filter(item => !!item?.selected);
    if (selectedItems.length > 0) {
      this.selection.select(...selectedItems);
    }
    this.isAllSelected = this.setIsAllSelected();
    this.selectionSet.emit(this.selection);
    this.zone.onStable.pipe(take(1), takeUntil(this.destroy$)).subscribe(() => {
      this.refreshViewportHScroll();
    });
  }

  setIsAllSelected(): boolean {
    const selectableItems = this.getCurrentPageItems().filter(item => !item?.disabled && !item?.updating);
    if (selectableItems.length === 0) {
      return false;
    }
    return selectableItems.every(item => !!item?.selected);
  }

  getCurrentPageItems(): PurposefulAny[] {
    const rows = this.getRowsMatchingSortAndFilter();
    if (!this.paginator) {
      return rows;
    }
    const start = this.paginator.pageSize * this.paginator.pageIndex;
    const end = start + this.paginator.pageSize;
    return rows.slice(start, end);
  }

  dropSelectionsOutsideVisiblePage(): void {
    if (!this.hasButtonSelectAll || !this.paginator || this.droppingHiddenSelections) {
      return;
    }
    const visible = new Set(this.getCurrentPageItems());
    const hiddenSelected = (this.dataSource?.data ?? []).filter(row => !!row?.['selected'] && !visible.has(row));
    if (hiddenSelected.length === 0) {
      return;
    }
    this.droppingHiddenSelections = true;
    try {
      for (const row of hiddenSelected) {
        this.emitSelectEvent({ checked: false } as MatCheckboxChange, row);
      }
    } finally {
      this.droppingHiddenSelections = false;
    }
  }

  bindViewportHScroll(): void {
    this.unbindViewportHScroll();
    const tablePane = this.tableHScroll?.nativeElement;
    if (!tablePane) {
      this.showViewportHScroll = false;
      this.markViewForCheck();
      return;
    }

    this.tableHResizeObserver = new ResizeObserver(() => this.refreshViewportHScroll());
    this.tableHResizeObserver.observe(tablePane);
    const table = tablePane.querySelector('table');
    if (table) {
      this.tableHResizeObserver.observe(table);
    }

    this.viewportHScrollParent = (tablePane.closest('mat-sidenav-content') as HTMLElement | null) ?? window;
    this.viewportHScrollParent.addEventListener('scroll', this.onViewportHScrollParentScroll, { passive: true });
    window.addEventListener('resize', this.onViewportHScrollParentScroll);
    this.refreshViewportHScroll();
  }

  unbindViewportHScroll(): void {
    this.tableHResizeObserver?.disconnect();
    this.tableHResizeObserver = undefined;
    if (this.pendingTableHScrollFrame) {
      cancelAnimationFrame(this.pendingTableHScrollFrame);
      this.pendingTableHScrollFrame = 0;
    }
    this.viewportHScrollParent?.removeEventListener('scroll', this.onViewportHScrollParentScroll);
    window.removeEventListener('resize', this.onViewportHScrollParentScroll);
    this.viewportHScrollParent = null;
  }

  syncViewportHScrollFromTable(): void {
    const tablePane = this.tableHScroll?.nativeElement;
    const bar = this.viewportHScroll?.nativeElement;
    if (!tablePane || !bar || this.syncingTableHScroll) {
      return;
    }
    this.syncingTableHScroll = true;
    bar.scrollLeft = tablePane.scrollLeft;
    this.syncingTableHScroll = false;
  }

  getDetailRowContext(row: PurposefulAny): any {
    const baseContext = this.detailRowContext || {};
    return {
      $implicit: row,
      ...baseContext,
      includeDetailRowHeader: this.includeDetailRowHeader
    };
  }

  getRowColor(row: PurposefulAny): string {
    if (!this.rowColorColumn || !row) {
      return this.defaultRowColor;
    }
    const color = row[this.rowColorColumn];
    return color && typeof color === 'string' ? color : this.defaultRowColor;
  }
  //#endregion

  //#region Form Response Methods
  onSubheaderSectionKeydown(event: KeyboardEvent): void {
    if (!this.subheaderCollapsible) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggleSubheaderSection(event);
    }
  }

  onFilterModelChange(value: string): void {
    this.filterVal = value ?? '';
    this.filterValChangeEvent.emit(this.normalizeFilterValue(this.filterVal));
  }

  onEmailClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    if (this.hasActionsRowClick) {
      this.emitRowClickEvent(rowItem);
    } else if (this.hasActionsEdit) {
      this.emitEditEvent(event, rowItem);
    }
  }

  onContactClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    // Check for contactId (for companies) or owner1Id (for properties)
    if (rowItem.contactId || rowItem.owner1Id) {
      this.contactClickEvent.emit(rowItem);
    }
  }

  onAttachmentClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.attachmentClickEvent.emit(rowItem);
  }

  onQuotePathClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.quotePathClickEvent.emit(rowItem);
  }

  onReceiptClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.receiptClickEvent.emit(rowItem);
  }

  onPropertyCodeClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.propertyCodeClickEvent.emit(rowItem);
  }

  onReservationCodeClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.reservationCodeClickEvent.emit(rowItem);
  }

  onJournalEntryCodeClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.journalEntryCodeClickEvent.emit(rowItem);
  }

  onInvoiceCodeClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.invoiceCodeClickEvent.emit(rowItem);
  }

  onSourceClick(event: Event, rowItem: PurposefulAny): void {
    event.stopPropagation();
    this.sourceClickEvent.emit(rowItem);
  }

  onWorkOrderCodeClick(event: Event, rowItem: PurposefulAny, workOrderCode: string): void {
    event.stopPropagation();
    event.preventDefault();
    this.workOrderCodeClickEvent.emit({ rowItem, workOrderCode });
  }

  onDatatableSelectModelChange(rowItem: PurposefulAny, columnName: string | undefined, value: unknown): void {
    if (!columnName) {
      return;
    }
    if (this.isMultiSelectColumnForItem(rowItem, columnName)) {
      const selectedCount = Array.isArray(value)
        ? value.filter(option => option !== null && option !== undefined && `${option}`.trim() !== '').length
        : (value === null || value === undefined || `${value}`.trim() === '' ? 0 : 1);
      if (rowItem?.[columnName] && typeof rowItem[columnName] === 'object') {
        rowItem[columnName].optionsSelected = selectedCount;
      }
      this.markPendingMultiSelectChange(rowItem, columnName);
      return;
    }
    this.emitDropdownChangeEvent(rowItem, columnName);
  }

  onDatatableSelectOpenedChange(isOpen: boolean, rowItem: PurposefulAny, columnName: string | undefined): void {
    if (!columnName) {
      return;
    }
    if (isOpen) {
      this.clearDropdownSearchText(rowItem, columnName);
    }
    if (!this.isMultiSelectColumnForItem(rowItem, columnName)) {
      return;
    }
    if (isOpen) {
      this.clearPendingMultiSelectChange(rowItem, columnName);
      return;
    }
    if (this.hasPendingMultiSelectChange(rowItem, columnName)) {
      this.clearPendingMultiSelectChange(rowItem, columnName);
      this.emitDropdownChangeEvent(rowItem, columnName);
    }
  }

  onDatatableSelectKeydown(
    event: KeyboardEvent,
    rowItem: PurposefulAny,
    column: ColumnData,
    dropdown: { panelOpen?: boolean } | undefined
  ): void {
    if (!this.isDropdownSearchEnabled(rowItem, column) || !dropdown?.panelOpen) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const columnName = column?.name || '';
    if (!columnName) {
      return;
    }
    if (event.key === 'Backspace') {
      const current = this.getDropdownSearchText(rowItem, columnName);
      this.setDropdownSearchText(rowItem, columnName, current.slice(0, -1));
      event.preventDefault();
      return;
    }
    if (event.key.length === 1) {
      const current = this.getDropdownSearchText(rowItem, columnName);
      this.setDropdownSearchText(rowItem, columnName, `${current}${event.key}`);
      event.preventDefault();
    }
  }

  onTableCellClick(event: MouseEvent, item: PurposefulAny, column: ColumnData): void {
    if (!this.shouldSuppressRowClickForCell(item, column)) {
      return;
    }
    event.stopPropagation();
    const currentTarget = event.currentTarget as HTMLElement | null;
    if (column.editableType === 'text' && item[(column.name ?? '') + 'ReadOnly'] !== true) {
      const textInput = currentTarget?.querySelector('input.editable-apply-amount') as HTMLInputElement | null;
      if (textInput) {
        textInput.focus();
        textInput.select();
      }
      return;
    }
    if (column.editableType !== 'date' || item[(column.name ?? '') + 'ReadOnly'] === true) {
      return;
    }
    const dateInput = currentTarget?.querySelector('input.datatable-editable-date-input') as HTMLInputElement | null;
    if (!dateInput) {
      return;
    }
    dateInput.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }

  onTableCellMouseDown(event: MouseEvent, item: PurposefulAny, column: ColumnData): void {
    if (!this.shouldSuppressRowClickForCell(item, column)) {
      return;
    }
    event.stopPropagation();
  }

  onInlineDateModelChange(rowItem: PurposefulAny, columnName: string, value: unknown): void {
    const rowMap = this.dateCellModelsByRow.get(rowItem) || new Map<string, Date | null>();
    this.dateCellModelsByRow.set(rowItem, rowMap);
    const parsedDate = this.parseDateValue(value);
    rowMap.set(columnName, parsedDate);
  }

  onDatatableDropdownTriggerClick(
    event: Event,
    dropdown: { open: () => void } | undefined,
    item: PurposefulAny,
    columnName: string | undefined
  ): void {
    event.stopPropagation();
    if (!columnName || item[columnName]?.dropdownReadOnly) {
      return;
    }
    dropdown?.open();
  }

  /** Changing the page size keeps the page where it was (the closing page-size list would otherwise scroll down to the paginator). */
  onPaginatorPage(event: { pageSize: number; previousPageSize?: number }): void {
    if (this.hasButtonSelectAll) {
      this.onPageChange();
    }
    if (event.previousPageSize === undefined || event.pageSize === event.previousPageSize) {
      return;
    }
    const scrollParent = this.getScrollParent();
    const scrollTop = scrollParent.scrollTop;
    const restore = () => { scrollParent.scrollTop = scrollTop; };
    setTimeout(restore, 0);
    setTimeout(restore, 250);
  }

  getScrollParent(): HTMLElement {
    let element = this.hostElement.nativeElement.parentElement;
    while (element) {
      const overflowY = getComputedStyle(element).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight) {
        return element;
      }
      element = element.parentElement;
    }
    return (document.scrollingElement as HTMLElement) || document.documentElement;
  }

  onPageChange(): void {
    this.dropSelectionsOutsideVisiblePage();
    const currentPageItems = this.getCurrentPageItems();
    this.selection.clear();
    const selectedItems = currentPageItems.filter(item => !!item?.selected);
    if (selectedItems.length > 0) {
      this.selection.select(...selectedItems);
    }
    this.isAllSelected = this.setIsAllSelected();
    this.selectAllToolTip = this.isAllSelected ? 'Unselect all visible checks' : 'Select all visible checks';
  }

  onTablePaneHScroll(): void {
    if (this.syncingTableHScroll) {
      return;
    }
    this.syncingTableHScroll = true;
    const bar = this.viewportHScroll?.nativeElement;
    if (bar) {
      bar.scrollLeft = this.tableHScroll?.nativeElement.scrollLeft ?? 0;
    }
    this.syncingTableHScroll = false;
  }

  onViewportHScroll(): void {
    if (this.syncingTableHScroll) {
      return;
    }
    this.syncingTableHScroll = true;
    const tablePane = this.tableHScroll?.nativeElement;
    const bar = this.viewportHScroll?.nativeElement;
    if (tablePane && bar) {
      tablePane.scrollLeft = bar.scrollLeft;
    }
    this.syncingTableHScroll = false;
  }
  //#endregion

  //#region Filter Methods
  applyFilter(resetPage: boolean = true, persistSticky: boolean = true): void {
    this.filterVal = this.normalizeFilterValue(this.filterVal);
    this.dataSource.filter = this.filterVal;
    this.filterValChangeEvent.emit(this.filterVal);
    if (resetPage) this.dataSource?.paginator.firstPage();
    this.dropSelectionsOutsideVisiblePage();
    if (this.filterSticky && persistSticky) {
      this.persistStickyFilterAndSort();
    }
  }

  clearFilter(input: HTMLInputElement): void {
    input.value = '';
    this.dataSource.filter = '';
    this.filterVal = '';
    this.filterValChangeEvent.emit('');

    this.dataSource?.paginator.firstPage();
    this.dropSelectionsOutsideVisiblePage();
    if (this.filterSticky) {
      this.persistStickyFilterAndSort();
    }
  }

  getRowsMatchingSortAndFilter(): PurposefulAny[] {
    const filter = (this.dataSource?.filter || '').trim();
    const filtered = this.dataSource?.filteredData ?? [];
    const rows = !filter && filtered.length === 0 && (this.dataSource?.data?.length ?? 0) > 0
      ? this.dataSource.data
      : filtered;
    if (!this.sort?.active || (this.sort.direction !== 'asc' && this.sort.direction !== 'desc')) {
      return rows;
    }
    return this.dataSource.sortData(rows.slice(), this.sort);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    window.removeEventListener(this.clearPinsEventName, this.onClearPins);
    this.unbindViewportHScroll();
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}

