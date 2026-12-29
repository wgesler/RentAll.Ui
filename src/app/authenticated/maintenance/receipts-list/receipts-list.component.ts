import { CommonModule } from '@angular/common';
import { SelectionModel } from '@angular/cdk/collections';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, TemplateRef, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY, Subject, finalize, forkJoin, switchMap, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { MappingService } from '../../../services/mapping.service';
import { PropertyResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { ChartOfAccountResponse } from '../../accounting/models/chart-of-accounts.model';
import { AccountType, PaymentType, PaymentTypeLabels } from '../../accounting/models/accounting-enum';
import { ChartOfAccountsService } from '../../accounting/services/chart-of-accounts.service';
import { JournalEntryService } from '../../accounting/services/journal-entry.service';
import { PaymentService } from '../../accounting/services/payment.service';
import { BankCardResponse } from '../../organizations/models/bank.model';
import { EntityType } from '../../contacts/models/contact-enum';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet, postingStatusColumn } from '../../shared/data-table/models/column-data';
import { ReceiptType } from '../models/maintenance-enums';
import { MaintenanceListSearchRequest } from '../models/maintenance-search.model';
import { DocumentType } from '../../documents/models/document-enum';
import { FileDetails } from '../../documents/models/document.model';
import { EmailType } from '../../email/models/email-enum';
import { EmailHtmlResponse } from '../../email/models/email-html.model';
import { EmailCreateDraftService } from '../../email/services/email-create-draft.service';
import { EmailHtmlService } from '../../email/services/email-html.service';
import { DocumentConfig, EmailConfig } from '../../shared/models/base-document.model';
import { UserResponse } from '../../users/models/user.model';
import { UserService } from '../../users/services/user.service';
import { ReceiptDisplayList, ReceiptResponse, ReceiptSelection, ReceiptSplitDetailLineDisplay, Split, buildBillSplitLineDescription, isReceiptCompanyPropertyId, resolveFirstRealReceiptPropertyId } from '../models/receipt.model';
import { ReceiptService } from '../services/receipt.service';
import { ReceiptDraftResponse } from '../models/receipt-draft.model';
import { ReceiptDraftService } from '../services/receipt-draft.service';
import { UserReceiptDraftNoticeService } from '../services/user-receipt-draft-notice.service';
import { buildCardNameLookup, isDraftAssignedToUser } from '../services/user-receipt-draft-match.util';
import { WorkOrderService } from '../services/work-order.service';
import { WorkOrderSelection } from '../models/work-order.model';
import { ThreeWayToggleComponent } from '../../shared/three-way-toggle/three-way-toggle.component';
import { CurrencyDisplayService } from '../../accounting/services/currency-display.service';
import { Currency, getCurrencySymbol } from '../../accounting/models/accounting-enum';
import { ThreeWayToggleValue } from '../../shared/models/three-way-toggle.model';

@Component({
  standalone: true,
  selector: 'app-receipts-list',
  imports: [CommonModule, FormsModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective, ThreeWayToggleComponent],
  templateUrl: './receipts-list.component.html',
  styleUrl: './receipts-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReceiptsListComponent implements OnInit, OnChanges, OnDestroy {
  @Input() property: PropertyResponse | null = null;
  @Input() officeId: number | null = null;
  @Input() searchRequest?: MaintenanceListSearchRequest | null;
  @Input() embeddedInMaintenance = false;
  @Input() shellContext: 'maintenance' | 'accounting' | null = null;
  @Input() embeddedInAccounting = false;
  @Input() accountingListMode: 'all' | 'bills' | 'receipts' | 'utilities' = 'all';
  @Input() refreshTrigger: number = 0;
  @Input() initialShowDrafts = false;
  @Output() receiptSelect = new EventEmitter<ReceiptSelection>();
  @Output() draftSelect = new EventEmitter<string | null>();
  @Output() payableEvent = new EventEmitter<ReceiptDisplayList>();
  @Output() workOrderSelect = new EventEmitter<WorkOrderSelection>();
  @Output() journalEntriesChanged = new EventEmitter<void>();
  @Output() creditReportClick = new EventEmitter<FileDetails>();
  @Output() createReport = new EventEmitter<string[]>();
  @ViewChild(DataTableComponent) billsDataTable?: DataTableComponent;
  @ViewChild('receiptSplitsTemplate') receiptSplitsTemplate?: TemplateRef<unknown>;
  @ViewChild('creditReportFileInput') creditReportFileInput?: ElementRef<HTMLInputElement>;

  private receiptService = inject(ReceiptService);
  private receiptDraftService = inject(ReceiptDraftService);
  private userReceiptDraftNoticeService = inject(UserReceiptDraftNoticeService);
  private mappingService = inject(MappingService);
  private propertyService = inject(PropertyService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private contactService = inject(ContactService);
  private newContactDialogService = inject(NewContactDialogService);
  private workOrderService = inject(WorkOrderService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private authService = inject(AuthService);
  private formatter = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private journalEntryService = inject(JournalEntryService);
  private paymentService = inject(PaymentService);
  private userService = inject(UserService);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private emailHtmlService = inject(EmailHtmlService);
  private cdr = inject(ChangeDetectorRef);
  private currencyDisplayService = inject(CurrencyDisplayService);
  showInUsd = false;
  foreignBillRateByCurrencyId = new Map<number, number>();

  accountingOffices: AccountingOfficeResponse[] = [];
  activeFilterLabels = ['Active', 'Inactive', 'Both'] as const;
  activeFilterIndex: ThreeWayToggleValue = 0;
  showDrafts = false;
  selectedCardOwner = '';
  cardOwnerOptions: string[] = [];
  organizationUsers: UserResponse[] = [];
  emailHtml: EmailHtmlResponse | null = null;
  activeListCache: ReceiptResponse[] | null = null;
  inactiveListCache: ReceiptResponse[] | null = null;
  listCacheBaseKey: string | null = null;
  draftListCache: ReceiptDraftResponse[] | null = null;
  lastDraftSearchKey: string | null = null;
  draftSearchInFlightKey: string | null = null;
  drafts: ReceiptDraftResponse[] = [];
  allDraftDisplays: ReceiptDisplayList[] = [];
  draftsDisplay: ReceiptDisplayList[] = [];
  receipts: ReceiptResponse[] = [];
  receiptsDisplay: ReceiptDisplayList[] = [];
  allReceipts: ReceiptDisplayList[] = [];
  expandedReceipts: Set<string> = new Set();
  isAllExpanded = false;
  propertyCodeLookup = new Map<string, string>();
  bankCardOptionsByOfficeId = new Map<number, Array<{ bankCardId: number; label: string; cardName: string }>>();
  vendorOptionsByOfficeId = new Map<number, Array<{ contactId: string; label: string }>>();
  chartOfAccountsByOfficeId = new Map<number, Map<number, ChartOfAccountResponse>>();
  allChartOfAccounts: ChartOfAccountResponse[] = [];
  paymentChartOfAccounts: { value: number; label: string }[] = [];
  paymentCreditCardOptions: { value: number; label: string; chartOfAccountId: number }[] = [];
  paymentTypeOptions = PaymentTypeLabels.filter(type => type.value !== PaymentType.SecurityDeposit);

  showPaymentForm: boolean = false;
  showPaid = true;
  selectedBillReceiptIds = new Set<string>();
  isManualApplyMode: boolean = false;
  selectedPaymentChartOfAccountId: number | null = null;
  selectedPaymentCreditCardId: number | null = null;
  selectedPaymentTypeId: number = PaymentType.Check;
  paymentDescription: string = '';
  paymentDate: Date | null = new Date();
  paymentAmount: number = 0;
  paymentAmountDisplay: string = '$0.00';
  remainingAmount: number = 0;
  remainingAmountDisplay: string = '$0.00';
  paymentOfficeId: number | null = null;
  isSubmittingPayment: boolean = false;
  paymentTargetInvoiceId: string | null = null;
  manualApplyEditableReceiptId: string | null = null;
  pendingApplyAmountFocusReceiptId: string | null = null;

  isAdmin = false;
  canEditIsActiveCheckbox = false;

  selectedPropertyId: string | null = null;
  receiptsLoadId = 0;
  lastReceiptSearchKey: string | null = null;
  receiptSearchInFlightKey: string | null = null;
  cachedReceiptDisplayedColumns: ColumnSet | null = null;
  cachedReceiptDisplayedColumnsKey = '';

  maintenanceReceiptDisplayedColumns: ColumnSet = {
    receiptCode: { displayAs: 'Code', maxWidth: '15ch', sortType: 'natural', wrap: false },
    receipt: { displayAs: 'Receipt', wrap: false, sort: false, maxWidth: '12ch', alignment: 'center' },
    receiptDate: { displayAs: 'Receipt Date', wrap: false, maxWidth: '20ch', fixedWidth: true, alignment: 'center', headerAlignment: 'center', editableType: 'date', suppressRowClick: true },
    amountDisplay: { displayAs: 'Amount', wrap: false, maxWidth: '12ch', alignment: 'center'  },
    vendorDisplay: { displayAs: 'Vendor', wrap: false, maxWidth: '25ch', editableType: 'text', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter vendors...' },
    bankCardDropdown: { displayAs: 'Bank Card', wrap: true, maxWidth: '25ch', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter bank cards...' },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch' },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '10ch' },
    workOrderDisplay: { displayAs: 'Work Order', wrap: true, maxWidth: '20ch' },
    descriptionDisplay: { displayAs: 'Description', wrap: true, maxWidth: '25ch' },
    receiptTypeDisplay: { displayAs: 'Type', wrap: true, maxWidth: '12ch', alignment: 'center', headerAlignment: 'center' },
    createdBy: { displayAs: 'Created By', wrap: false, maxWidth: '20ch' },
    postingStatusId: postingStatusColumn,
    isUtility: { displayAs: 'IsUtility', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '12ch' }
  };

  draftReceiptDisplayedColumns: ColumnSet = {
    receiptCode: { displayAs: 'Draft', maxWidth: '15ch', sortType: 'natural', wrap: false },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch' },
    workOrderDisplay: { displayAs: 'Work Order', wrap: true, maxWidth: '20ch' },
    receipt: { displayAs: 'Receipt', wrap: false, sort: false, maxWidth: '12ch', alignment: 'center' },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '10ch' },
    receiptDate: { displayAs: 'Date', wrap: false, maxWidth: '16ch', alignment: 'center', headerAlignment: 'center' },
    amountDisplay: { displayAs: 'Amount', wrap: false, maxWidth: '12ch', alignment: 'center' },
    vendorDisplay: { displayAs: 'Vendor', wrap: false, maxWidth: '35ch', editableType: 'text', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter vendors...' },
    bankCardDropdown: { displayAs: 'Card', wrap: true, maxWidth: '30ch', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter bank cards...' },
    cardOwner: { displayAs: 'Card Owner', wrap: true, maxWidth: '30ch' }
  };

  accountingReceiptDisplayedColumns: ColumnSet = {
    receiptCode: { displayAs: 'Code', maxWidth: '15ch', sortType: 'natural', wrap: false },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch' },
    workOrderDisplay: { displayAs: 'Work Order', wrap: true, maxWidth: '20ch' },
    receiptTypeDisplay: { displayAs: 'Type', wrap: true, maxWidth: '12ch', alignment: 'center', headerAlignment: 'center' },
    receipt: { displayAs: 'Receipt', wrap: false, maxWidth: '12ch', alignment: 'center' },
    vendorDisplay: { displayAs: 'Vendor', wrap: false, maxWidth: '25ch', editableType: 'text', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter vendors...' },
    period: { displayAs: 'Period', maxWidth: '12ch', alignment: 'center' },
    receiptDate: { displayAs: 'Bill Date', wrap: false, maxWidth: '15ch', alignment: 'center', headerAlignment: 'center' },
    dueDate: { displayAs: 'Due Date', maxWidth: '15ch', alignment: 'center' },
    amountDisplay: { displayAs: 'Amount', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    paidAmount: { displayAs: 'Paid', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    dueAmount: { displayAs: 'Due', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    applyAmount: { displayAs: 'Apply', maxWidth: '20ch', alignment: 'right', headerAlignment: 'right' },
    postingStatusId: postingStatusColumn,
    isUtility: { displayAs: 'IsUtility', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '12ch' },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '10ch' }
  };

  receiptSplitDetailDisplayedColumns: ColumnSet = {
    lineNo: { displayAs: 'No', maxWidth: '5ch', wrap: false, alignment: 'left' },
    lineDate: { displayAs: 'Date', maxWidth: '15ch', wrap: false, alignment: 'center' },
    receiptType: { displayAs: 'Type', maxWidth: '12ch', wrap: false },
    account: { displayAs: 'Account', maxWidth: '25ch', wrap: false },
    workOrder: { displayAs: 'Work Order', maxWidth: '20ch', wrap: false },
    description: { displayAs: 'Description', maxWidth: '20ch', wrap: true },
    amount: { displayAs: 'Amount', maxWidth: '12ch', wrap: false, alignment: 'right' }
  };

  accountingNonBillReceiptDisplayedColumns: ColumnSet = {
    receiptCode: { displayAs: 'Code', maxWidth: '15ch', sortType: 'natural', wrap: false },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch' },
    workOrderDisplay: { displayAs: 'Work Order', wrap: true, maxWidth: '20ch' },
    receiptTypeDisplay: { displayAs: 'Type', wrap: true, maxWidth: '12ch', alignment: 'center', headerAlignment: 'center' },
    receipt: { displayAs: 'Receipt', wrap: false, maxWidth: '12ch', alignment: 'center' },
    vendorDisplay: { displayAs: 'Vendor', wrap: false, maxWidth: '25ch', editableType: 'text', suppressRowClick: true, searchableDropdown: true, dropdownSearchPlaceholder: 'Type to filter vendors...' },
    period: { displayAs: 'Period', maxWidth: '12ch', alignment: 'center' },
    receiptDate: { displayAs: 'Receipt Date', wrap: false, maxWidth: '15ch', alignment: 'center', headerAlignment: 'center' },
    dueDate: { displayAs: 'Due Date', maxWidth: '15ch', alignment: 'center' },
    amountDisplay: { displayAs: 'Amount', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    paidAmount: { displayAs: 'Paid', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    dueAmount: { displayAs: 'Due', maxWidth: '12ch', alignment: 'right', headerAlignment: 'right' },
    applyAmount: { displayAs: 'Apply', maxWidth: '20ch', alignment: 'right', headerAlignment: 'right' },
    postingStatusId: postingStatusColumn,
    isUtility: { displayAs: 'IsUtility', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '12ch' },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '10ch' }
  };

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['receipts']));
  destroy$ = new Subject<void>();

  //#region Receipts List
  ngOnInit(): void {
    this.currencyDisplayService.getShowInUsd$().pipe(takeUntil(this.destroy$)).subscribe(showInUsd => {
      const changed = this.showInUsd !== showInUsd;
      this.showInUsd = showInUsd;
      if (changed) {
        this.applyFilters();
      }
    });
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.isAdmin = this.authService.isAdmin();
    this.setIsActiveCheckboxEditability();
    this.loadAccountingOffices();
    this.loadOrganizationUsers();
    this.loadEmailHtml();
    this.loadVendors();
    this.loadPropertyCodes();
    this.loadChartOfAccountsForAccounting();
    if (!this.embeddedInMaintenance) {
      this.loadReceiptsForCurrentSearchCriteria();
    }
    this.applyInitialShowDrafts();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['searchRequest'] && this.embeddedInMaintenance) {
      const previousPropertyId = changes['searchRequest'].firstChange
        ? undefined
        : this.normalizeSearchPropertyId(changes['searchRequest'].previousValue?.propertyId);
      const currentPropertyId = this.getSearchPropertyId();
      const propertyScopeChanged = previousPropertyId !== currentPropertyId;
      const previousKey = changes['searchRequest'].firstChange
        ? null
        : this.buildReceiptSearchKeyFromRequest(changes['searchRequest'].previousValue);
      const currentKey = this.buildReceiptSearchKey();
      const searchCriteriaChanged = previousKey !== currentKey;

      if (propertyScopeChanged) {
        this.invalidateActiveFilterCaches();
      }

      this.applyFilters();
      if (changes['searchRequest'].firstChange || propertyScopeChanged || searchCriteriaChanged) {
        if (this.isShowingDrafts) {
          this.loadReceiptDrafts(propertyScopeChanged || searchCriteriaChanged);
        } else {
          this.loadReceiptsForCurrentSearchCriteria(propertyScopeChanged);
        }
      }
    }

    if (changes['property']) {
      const propertyId = this.property?.propertyId || null;
      if (propertyId !== this.selectedPropertyId) {
        this.selectedPropertyId = propertyId;
        if (!this.embeddedInMaintenance && !changes['property'].firstChange) {
          this.loadReceiptsForCurrentSearchCriteria(true);
        }
      }
    }

    if (changes['officeId'] && !changes['officeId'].firstChange) {
      if (!this.property?.propertyId) {
        this.loadReceiptsForCurrentSearchCriteria();
      }
      this.applyReceiptDisplayMappings();
      this.applyFilters();
    }

    if (changes['embeddedInAccounting']) {
      this.loadChartOfAccountsForAccounting();
      this.applyReceiptDisplayMappings();
      this.applyFilters();
    }
    if (changes['accountingListMode'] && !changes['accountingListMode'].firstChange) {
      this.applyFilters();
      if (this.embeddedInAccounting && this.usesMaintenanceSearch()) {
        this.loadReceiptsForCurrentSearchCriteria(true);
      }
    }
    if (changes['initialShowDrafts']) {
      this.applyInitialShowDrafts();
    }

    if (changes['refreshTrigger']) {
      const previousTrigger = Number(changes['refreshTrigger'].previousValue ?? -1);
      const currentTrigger = Number(changes['refreshTrigger'].currentValue ?? 0);
      const triggerChanged = currentTrigger !== previousTrigger;
      const skipInitialDuplicate = changes['refreshTrigger'].firstChange && !!changes['searchRequest']?.firstChange;
      if (triggerChanged && !skipInitialDuplicate) {
        if (this.isShowingDrafts) {
          this.loadReceiptDrafts(true);
        } else {
          this.invalidateActiveFilterCaches();
          this.loadReceiptsForCurrentSearchCriteria(true);
        }
      }
    }
  }

  normalizeSearchPropertyId(propertyId: string | null | undefined): string | null {
    const normalized = (propertyId || '').trim();
    if (!normalized || isReceiptCompanyPropertyId(normalized)) {
      return null;
    }
    return normalized;
  }

  getSearchPropertyId(): string | null {
    return this.normalizeSearchPropertyId(this.searchRequest?.propertyId);
  }

  buildReceiptSearchKeyFromRequest(request?: MaintenanceListSearchRequest | null): string {
    return this.buildListCacheBaseKeyFromRequest(request);
  }

  buildListCacheBaseKeyFromRequest(request?: MaintenanceListSearchRequest | null): string {
    const resolvedRequest = request ?? { officeIds: [] };
    return JSON.stringify({
      officeIds: [...this.resolveMaintenanceSearchOfficeIds(resolvedRequest)].sort((a, b) => a - b),
      propertyId: this.normalizeSearchPropertyId(resolvedRequest.propertyId),
      startDate: resolvedRequest.startDate ?? null,
      endDate: resolvedRequest.endDate ?? null,
      receiptKind: this.resolveReceiptKindForSearch(),
      vendorId: resolvedRequest.vendorId ?? null
    });
  }

  buildListCacheBaseKey(): string {
    return this.buildListCacheBaseKeyFromRequest(this.searchRequest);
  }

  invalidateActiveFilterCaches(): void {
    this.activeListCache = null;
    this.inactiveListCache = null;
    this.listCacheBaseKey = null;
    this.lastReceiptSearchKey = null;
    this.receiptSearchInFlightKey = null;
  }

  invalidateDraftListCache(): void {
    this.draftListCache = null;
    this.lastDraftSearchKey = null;
    this.draftSearchInFlightKey = null;
  }

  buildDraftSearchKey(): string {
    return JSON.stringify({
      officeIds: [...this.resolveMaintenanceSearchOfficeIds(this.searchRequest)].sort((a, b) => a - b),
      propertyId: this.getSearchPropertyId()
    });
  }

  loadReceiptDrafts(force = false): void {
    if (!this.embeddedInMaintenance || !this.showDrafts) {
      return;
    }

    const officeIds = this.resolveMaintenanceSearchOfficeIds(this.searchRequest);
    if (officeIds.length === 0) {
      this.invalidateDraftListCache();
      this.drafts = [];
      this.allDraftDisplays = [];
      this.draftsDisplay = [];
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'drafts');
      this.markViewForCheck();
      return;
    }

    const searchKey = this.buildDraftSearchKey();
    if (force) {
      this.invalidateDraftListCache();
    } else if (searchKey === this.lastDraftSearchKey && this.draftListCache !== null) {
      this.applyDraftListFromCache();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'drafts');
      this.markViewForCheck();
      return;
    }

    if (!force && searchKey === this.draftSearchInFlightKey) {
      return;
    }

    this.draftSearchInFlightKey = searchKey;
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'drafts');
    this.receiptDraftService.searchReceiptDrafts({
      officeIds,
      propertyId: this.getSearchPropertyId(),
      includePromoted: false
    }).pipe(
      take(1),
      takeUntil(this.destroy$),
      finalize(() => {
        this.draftSearchInFlightKey = null;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'drafts');
        this.markViewForCheck();
      })
    ).subscribe({
      next: drafts => {
        this.draftListCache = drafts ?? [];
        this.lastDraftSearchKey = searchKey;
        this.applyDraftListFromCache();
      },
      error: () => {
        this.isServiceError = true;
        this.drafts = [];
        this.allDraftDisplays = [];
        this.draftsDisplay = [];
        this.toastr.error('The receipt drafts could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  applyDraftListFromCache(): void {
    this.drafts = this.draftListCache ?? [];
    this.allDraftDisplays = this.mappingService.mapReceiptDraftDisplays(this.drafts);
    this.applyDraftAttentionDots();
    this.applyReceiptDisplayMappings();
    this.applyFilters();
  }

  applyDraftAttentionDots(): void {
    if (!this.embeddedInMaintenance || !this.isShowingDrafts || this.allDraftDisplays.length === 0) {
      return;
    }

    const user = this.authService.getUser();
    if (!user) {
      return;
    }

    const cardNameByBankCardId = buildCardNameLookup(this.accountingOffices);
    const draftById = new Map(this.drafts.map(draft => [draft.receiptDraftId, draft]));
    this.allDraftDisplays.forEach(row => {
      const draft = draftById.get(row.receiptId);
      row.attentionDot = !!(draft && isDraftAssignedToUser(draft, user, cardNameByBankCardId));
    });
  }

  removeReceiptFromListCaches(receiptId: string): void {
    const normalizedReceiptId = (receiptId || '').trim();
    if (!normalizedReceiptId) {
      return;
    }

    if (this.activeListCache) {
      this.activeListCache = this.activeListCache.filter(item => item.receiptId !== normalizedReceiptId);
    }
    if (this.inactiveListCache) {
      this.inactiveListCache = this.inactiveListCache.filter(item => item.receiptId !== normalizedReceiptId);
    }
  }

  hasRequiredActiveFilterCache(): boolean {
    if (this.activeFilterIndex === 0) {
      return this.activeListCache !== null;
    }
    if (this.activeFilterIndex === 1) {
      return this.inactiveListCache !== null;
    }
    return this.activeListCache !== null && this.inactiveListCache !== null;
  }

  getReceipts(force = false): void {
    if (this.isShowingDrafts) {
      return;
    }

    if (this.embeddedInMaintenance && !this.canRunMaintenanceSearch(this.searchRequest)) {
      this.invalidateActiveFilterCaches();
      this.receipts = [];
      this.allReceipts = [];
      this.receiptsDisplay = [];
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
      this.markViewForCheck();
      return;
    }

    if (this.embeddedInMaintenance) {
      const baseKey = this.buildListCacheBaseKey();
      if (force) {
        this.invalidateActiveFilterCaches();
      } else if (baseKey === this.lastReceiptSearchKey && this.hasRequiredActiveFilterCache()) {
        this.applyActiveFilterFromCache();
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
        this.markViewForCheck();
        return;
      }
      if (!force && baseKey === this.receiptSearchInFlightKey) {
        return;
      }
      this.ensureActiveFilterCachesThen(() => {
        this.lastReceiptSearchKey = baseKey;
        this.applyActiveFilterFromCache();
      }, force);
      return;
    }

    const loadId = ++this.receiptsLoadId;
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'receipts');
    this.receiptService.getReceipts(this.property?.propertyId ?? null, this.officeId ?? null).pipe(take(1), takeUntil(this.destroy$), finalize(() => {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
        this.markViewForCheck();
      })
    ).subscribe({
      next: (receipts: ReceiptResponse[]) => {
        if (this.receiptsLoadId !== loadId) {
          return;
        }
        this.receipts = this.excludeBusinessPrivateWhenMaintenanceShell(receipts || []);
        this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
        this.applyReceiptDisplayMappings();
        this.applyFilters();
        this.markViewForCheck();
      },
      error: () => {
        if (this.receiptsLoadId !== loadId) {
          return;
        }
        this.isServiceError = true;
        this.receipts = [];
        this.allReceipts = [];
        this.receiptsDisplay = [];
        this.markViewForCheck();
      }
    });
  }

  ensureActiveFilterCachesThen(onReady: () => void, force = false): void {
    const baseKey = this.buildListCacheBaseKey();
    if (this.listCacheBaseKey !== baseKey || force) {
      this.activeListCache = null;
      this.inactiveListCache = null;
      this.listCacheBaseKey = baseKey;
    }

    const needActive = this.activeFilterIndex === 0 || this.activeFilterIndex === 2;
    const needInactive = this.activeFilterIndex === 1 || this.activeFilterIndex === 2;
    const hasActive = this.activeListCache !== null;
    const hasInactive = this.inactiveListCache !== null;

    if ((!needActive || hasActive) && (!needInactive || hasInactive)) {
      onReady();
      return;
    }

    const loadId = ++this.receiptsLoadId;
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'receipts');
    this.receiptSearchInFlightKey = baseKey;

    const fetchActive = needActive && !hasActive;
    const fetchInactive = needInactive && !hasInactive;
    const completeLoad = () => {
      if (this.receiptsLoadId !== loadId) {
        return;
      }
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
      if (this.receiptSearchInFlightKey === baseKey) {
        this.receiptSearchInFlightKey = null;
      }
      onReady();
      this.markViewForCheck();
    };

    if (fetchActive && fetchInactive) {
      forkJoin({
        active: this.receiptService.searchReceipts(this.buildMaintenanceSearchRequestForSide(true)),
        inactive: this.receiptService.searchReceipts(this.buildMaintenanceSearchRequestForSide(false))
      }).pipe(take(1), takeUntil(this.destroy$)).subscribe({
        next: ({ active, inactive }) => {
          if (this.receiptsLoadId !== loadId) {
            return;
          }
          this.activeListCache = active ?? [];
          this.inactiveListCache = inactive ?? [];
          completeLoad();
        },
        error: () => {
          if (this.receiptsLoadId !== loadId) {
            return;
          }
          this.isServiceError = true;
          this.receipts = [];
          this.allReceipts = [];
          this.receiptsDisplay = [];
          completeLoad();
        }
      });
      return;
    }

    const side = fetchActive;
    this.receiptService.searchReceipts(this.buildMaintenanceSearchRequestForSide(side)).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: (receipts: ReceiptResponse[]) => {
        if (this.receiptsLoadId !== loadId) {
          return;
        }
        if (side) {
          this.activeListCache = receipts ?? [];
        } else {
          this.inactiveListCache = receipts ?? [];
        }
        completeLoad();
      },
      error: () => {
        if (this.receiptsLoadId !== loadId) {
          return;
        }
        this.isServiceError = true;
        this.receipts = [];
        this.allReceipts = [];
        this.receiptsDisplay = [];
        completeLoad();
      }
    });
  }

  applyActiveFilterFromCache(): void {
    let rows: ReceiptResponse[];
    switch (this.activeFilterIndex) {
      case 1:
        rows = this.inactiveListCache ?? [];
        break;
      case 2:
        rows = this.mergeReceiptListsById(this.activeListCache ?? [], this.inactiveListCache ?? []);
        break;
      default:
        rows = this.activeListCache ?? [];
    }
    this.receipts = this.excludeBusinessPrivateWhenMaintenanceShell(rows);
    this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
    this.applyReceiptDisplayMappings();
    this.applyFilters();
  }

  mergeReceiptListsById(active: ReceiptResponse[], inactive: ReceiptResponse[]): ReceiptResponse[] {
    const merged = new Map<string, ReceiptResponse>();
    for (const row of [...active, ...inactive]) {
      const id = String(row.receiptId || '').trim();
      if (id) {
        merged.set(id, row);
      }
    }
    return Array.from(merged.values());
  }

  buildMaintenanceSearchRequestForSide(isActive: boolean): MaintenanceListSearchRequest {
    const request = this.searchRequest ?? { officeIds: [] };
    return {
      ...request,
      officeIds: this.resolveMaintenanceSearchOfficeIds(request),
      isActive,
      includeInactive: !isActive,
      propertyId: this.embeddedInMaintenance
        ? (request.propertyId ?? null)
        : (request.propertyId ?? this.property?.propertyId ?? null),
      receiptKind: this.resolveReceiptKindForSearch()
    };
  }

  filterRowsByActiveFilter<T extends { isActive?: boolean }>(rows: T[]): T[] {
    switch (this.activeFilterIndex) {
      case 1:
        return rows.filter(row => row.isActive === false);
      case 2:
        return rows;
      default:
        return rows.filter(row => row.isActive !== false);
    }
  }

  openCreditReport(): void {
    this.creditReportFileInput?.nativeElement.click();
  }

  async onCreditReportFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;
    if (input) {
      input.value = '';
    }
    if (!file) {
      return;
    }

    try {
      const payload = await this.utilityService.buildUploadPayloadFromFile(file, file.type || 'application/octet-stream');
      this.creditReportClick.emit(payload.fileDetails);
    } catch {
      this.toastr.error(`${file.name} could not be uploaded. Please try again, or choose a different file.`, CommonMessage.Error);
    }
  }

  addReceipt(): void {
    if (this.isShowingDrafts) {
      this.draftSelect.emit(null);
      return;
    }

    if (this.embeddedInMaintenance) {
      this.receiptSelect.emit({
        receiptId: 'new',
        officeId: this.property?.officeId ?? this.officeId ?? null,
        propertyId: (this.property?.propertyId || '').trim() || null
      });
      return;
    }
    const url = '/' + RouterUrl.replaceTokens(RouterUrl.MaintenanceReceipt, ['new']);
    const propertyId = (this.property?.propertyId || '').trim();
    this.router.navigate([url], {
      queryParams: propertyId ? { propertyId } : {},
      state: this.property ? { property: this.property } : undefined
    });
  }

  deleteReceipt(event: ReceiptDisplayList): void {
    if (this.isShowingDrafts) {
      this.deleteReceiptDraft(event);
      return;
    }

    const receipt = this.receipts.find(item => item.receiptId === event.receiptId);
    this.journalEntryService.confirmDeleteIfAllowed(receipt?.postingStatusId).pipe(
      take(1),
      switchMap(canProceed => {
        if (!canProceed) {
          return EMPTY;
        }

        return this.receiptService.deleteReceipt(event.receiptId).pipe(take(1));
      })
    ).subscribe({
      next: () => {
        this.toastr.success('Receipt deleted successfully', CommonMessage.Success);
        this.removeReceiptFromListCaches(event.receiptId);
        if (this.usesMaintenanceSearch()) {
          this.applyActiveFilterFromCache();
        } else {
          this.receipts = this.receipts.filter(item => item.receiptId !== event.receiptId);
          this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
          this.applyReceiptDisplayMappings();
          this.applyFilters();
        }
        this.markViewForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }

  deleteReceiptDraft(event: ReceiptDisplayList): void {
    const receiptDraftId = (event.receiptId || '').trim();
    if (!receiptDraftId) {
      return;
    }

    this.receiptDraftService.deleteReceiptDraft(receiptDraftId).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Receipt draft deleted successfully', CommonMessage.Success);
        this.draftListCache = (this.draftListCache ?? []).filter(item => item.receiptDraftId !== receiptDraftId);
        this.applyDraftListFromCache();
        this.userReceiptDraftNoticeService.notifyDraftsChanged();
        this.markViewForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.toastr.error('The draft could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onPayable(event: ReceiptDisplayList): void {
    if (this.isShowingDrafts || !this.embeddedInAccounting || event?.payableDisabled) {
      return;
    }
    if (this.isBillMissingReceiptAttachment(event)) {
      const selectedPropertyId = resolveFirstRealReceiptPropertyId(event.propertyIds);
      const receipt = this.receipts.find(item => item.receiptId === event.receiptId) ?? null;
      this.receiptSelect.emit({
        receiptId: event.receiptId,
        officeId: Number.isFinite(Number(event.officeId)) ? Number(event.officeId) : null,
        propertyId: selectedPropertyId,
        autoSaveValidationAttempt: true,
        receipt
      });
      return;
    }
    const receiptOfficeId = Number(event?.officeId ?? 0);
    this.paymentOfficeId = Number.isFinite(receiptOfficeId) && receiptOfficeId > 0 ? receiptOfficeId : null;
    this.pendingApplyAmountFocusReceiptId = String(event?.receiptId ?? '').trim() || null;
    this.openApplyPaymentDialog(event?.receiptId ?? null);
    this.payableEvent.emit(event);
  }

  goToReceipt(event: ReceiptDisplayList): void {
    if (this.embeddedInMaintenance || this.embeddedInAccounting) {
      const selectedPropertyId = resolveFirstRealReceiptPropertyId(event.propertyIds);
      const receipt = this.receipts.find(item => item.receiptId === event.receiptId) ?? null;
      this.receiptSelect.emit({
        receiptId: event.receiptId,
        officeId: Number.isFinite(Number(event.officeId)) ? Number(event.officeId) : null,
        propertyId: selectedPropertyId,
        receipt
      });
      return;
    }
    if (!this.property) return;
    const receipt = this.receipts.find(item => item.receiptId === event.receiptId) ?? null;
    const url = '/' + RouterUrl.replaceTokens(RouterUrl.MaintenanceReceipt, [String(event.receiptId)]);
    this.router.navigate([url], {
      queryParams: { propertyId: this.property.propertyId },
      state: { property: this.property, prefetchedReceipt: receipt }
    });
  }

  goToWorkOrderFromCode(event: { rowItem?: ReceiptDisplayList; workOrderCode?: string }): void {
    const rowItem = event?.rowItem;
    const targetWorkOrderCode = (event?.workOrderCode || '').trim();
    if (!rowItem || !targetWorkOrderCode) {
      return;
    }

    const officeId = Number(rowItem.officeId || this.officeId || 0) || null;
    const receiptListReturnSelection = this.buildReceiptListWorkOrderReturnSelection();
    const targetWorkOrderId = this.resolveWorkOrderIdFromReceiptRow(rowItem, targetWorkOrderCode);

    if (this.mappingService.isReceiptWorkOrderMissingDisplay(targetWorkOrderCode)) {
      const missingSplit = this.mappingService.resolveFirstMissingWorkOrderSplit(rowItem);
      if (!missingSplit) {
        this.toastr.warning('There is no split without a work order.', 'Work Order');
        this.markViewForCheck();
        return;
      }

      if (this.embeddedInMaintenance) {
        const propertyId =
          resolveFirstRealReceiptPropertyId(rowItem.propertyIds)
          || resolveFirstRealReceiptPropertyId(this.property?.propertyId ? [this.property.propertyId] : null)
          || resolveFirstRealReceiptPropertyId(this.selectedPropertyId ? [this.selectedPropertyId] : null)
          || null;
        this.workOrderSelect.emit({
          workOrderId: 'new',
          propertyId,
          officeId,
          prefilledReceiptId: missingSplit.receiptId,
          prefilledReceiptSplitKey: missingSplit.splitKey,
          ...receiptListReturnSelection
        });
        return;
      }

      const propertyId =
        resolveFirstRealReceiptPropertyId(rowItem.propertyIds)
        || resolveFirstRealReceiptPropertyId(this.property?.propertyId ? [this.property.propertyId] : null)
        || resolveFirstRealReceiptPropertyId(this.selectedPropertyId ? [this.selectedPropertyId] : null)
        || null;
      if (!propertyId) {
        this.toastr.error('The work order could not be opened. Please refresh the page and try again.', 'Work Order');
        return;
      }

      const maintenanceUrl = '/' + RouterUrl.replaceTokens(RouterUrl.Maintenance, [propertyId]);
      this.router.navigate([maintenanceUrl], {
        queryParams: {
          tab: 3,
          workOrderId: 'new',
          receiptId: missingSplit.receiptId,
          receiptSplitKey: missingSplit.splitKey
        }
      });
      this.markViewForCheck();
      return;
    }

    this.workOrderService.resolveWorkOrderForLink({
      workOrderId: targetWorkOrderId,
      workOrderCode: targetWorkOrderCode,
      officeId
    }).pipe(take(1)).subscribe({
      next: matchingWorkOrder => {
        if (!matchingWorkOrder) {
          this.toastr.warning(`${targetWorkOrderCode} could not be found.`, 'Work Order');
          this.markViewForCheck();
          return;
        }

        const workOrderId = String(matchingWorkOrder.workOrderId || '').trim();
        const resolvedPropertyId = (matchingWorkOrder.propertyId || '').trim();
        if (!workOrderId || !resolvedPropertyId) {
          this.toastr.error('The work order could not be opened. Please refresh the page and try again.', 'Work Order');
          return;
        }

        if (this.embeddedInMaintenance) {
          this.workOrderSelect.emit({
            workOrderId,
            propertyId: resolvedPropertyId,
            officeId,
            workOrder: matchingWorkOrder,
            ...receiptListReturnSelection
          });
          return;
        }

        const maintenanceUrl = '/' + RouterUrl.replaceTokens(RouterUrl.Maintenance, [resolvedPropertyId]);
        this.router.navigate([maintenanceUrl], {
          queryParams: {
            tab: 3,
            workOrderId
          }
        });
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The work order could not be loaded. Please try again later, or contact your administrator.', 'Work Order');
        this.markViewForCheck();
      }
    });
  }

  resolveWorkOrderIdFromReceiptRow(rowItem: ReceiptDisplayList, workOrderCode: string): string | null {
    const normalizedCode = (workOrderCode || '').trim().toLowerCase();
    if (!normalizedCode || this.mappingService.isReceiptWorkOrderMissingDisplay(workOrderCode)) {
      return null;
    }

    for (const split of rowItem.splits || []) {
      const splitCode = (split.workOrderCode || '').trim().toLowerCase();
      if (splitCode !== normalizedCode) {
        continue;
      }
      const workOrderId = (split.workOrderId || '').toString().trim();
      if (workOrderId) {
        return workOrderId;
      }
    }

    return null;
  }

  buildReceiptListWorkOrderReturnSelection(): Pick<WorkOrderSelection, 'returnToReceiptList' | 'returnReceiptListKind'> {
    if (this.embeddedInAccounting) {
      return {
        returnToReceiptList: true,
        returnReceiptListKind: this.accountingListMode === 'receipts' ? 'receipts' : 'bills'
      };
    }
    if (this.embeddedInMaintenance) {
      return { returnToReceiptList: true };
    }
    return {};
  }
  //#endregion

  //#region Data Load Methods
  loadPropertyCodes(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: properties => {
            this.propertyCodeLookup = new Map(
              (properties || []).map(property => [
                this.utilityService.normalizeId(property.propertyId),
                (property.propertyCode || '').trim()
              ])
            );
            this.applyPropertyCodesToDisplays();
            this.applyFilters();
            this.markViewForCheck();
          },
          error: () => {
            this.markViewForCheck();
          }
        });
      }
    });
  }

  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices || [];
          this.applyBankCardOptionsFromAccountingOffices();
          this.applyDraftAttentionDots();
          this.applyFilters();
        });
      },
      error: () => {
        this.accountingOffices = [];
        this.bankCardOptionsByOfficeId = new Map();
        this.markViewForCheck();
      }
    });
  }

  loadEmailHtml(): void {
    this.emailHtmlService.getEmailHtml(this.officeId).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: response => {
        this.emailHtml = this.mappingService.mapEmailHtml(response);
        this.markViewForCheck();
      },
      error: () => {
        this.emailHtml = null;
        this.markViewForCheck();
      }
    });
  }

  loadOrganizationUsers(): void {
    this.userService.getUsers().pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: users => {
        this.organizationUsers = users || [];
        this.markViewForCheck();
      },
      error: () => {
        this.organizationUsers = [];
        this.markViewForCheck();
      }
    });
  }

  loadVendors(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.applyVendorOptionsFromContacts(contacts || []);
        });
      },
      error: () => {
        this.vendorOptionsByOfficeId = new Map();
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Inline Receipt Edits
  onReceiptCheckboxChange(event: ReceiptDisplayList): void {
    if (this.isShowingDrafts || !this.canEditIsActiveCheckbox) {
      return;
    }
    const changedCheckboxColumn = (event as { __changedCheckboxColumn?: string }).__changedCheckboxColumn;
    if (changedCheckboxColumn !== 'isActive' && changedCheckboxColumn !== 'isUtility') {
      return;
    }
    const previousValue = (event as { __previousCheckboxValue?: boolean }).__previousCheckboxValue === true;
    const nextValue = (event as { __checkboxValue?: boolean }).__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }

    this.applyReceiptCheckboxValue(event.receiptId, changedCheckboxColumn, nextValue);

    this.receiptService
      .getReceiptById(event.receiptId)
      .pipe(
        take(1),
        switchMap(receipt => {
          const currentValue = changedCheckboxColumn === 'isUtility'
            ? receipt.isUtility === true
            : receipt.isActive === true;
          if (currentValue === nextValue) {
            this.syncReceiptRowFromServer(receipt);
            return EMPTY;
          }
          return this.receiptService.updateReceipt(
            this.mappingService.mapReceiptUpdateRequest(
              receipt,
              changedCheckboxColumn === 'isUtility'
                ? { isUtility: nextValue }
                : { isActive: nextValue }
            )
          );
        }),
        finalize(() => {
          this.applyFilters();
          this.markViewForCheck();
        })
      )
      .subscribe({
        next: saved => {
          if (this.usesMaintenanceSearch()) {
            this.loadReceiptsForCurrentSearchCriteria(true);
          } else {
            this.syncReceiptRowFromServer(saved);
          }
          this.toastr.success('Receipt updated.', CommonMessage.Success);
        },
        error: () => {
          this.applyReceiptCheckboxValue(event.receiptId, changedCheckboxColumn, previousValue);
          this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        }
      });
  }

  onReceiptDropdownChange(event: ReceiptDisplayList & { __changedDropdownColumn?: string }): void {
    if (this.isShowingDrafts || !this.isAdmin) {
      return;
    }
    const changedColumn = event.__changedDropdownColumn || '';
    if (changedColumn !== 'bankCardDropdown' && changedColumn !== 'vendorDisplay') {
      return;
    }
    if (changedColumn === 'bankCardDropdown') {
      const selectedLabel = String(event.bankCardDropdown?.value || '').trim();
      if (!selectedLabel) {
        return;
      }
      const selectedBankCardId = this.resolveBankCardIdFromLabel(event.officeId, selectedLabel);
      if (selectedBankCardId === null) {
        return;
      }

      this.receiptService
        .getReceiptById(event.receiptId)
        .pipe(
          take(1),
          switchMap(receipt => {
          const currentBankCardId = Number(receipt.bankCardId ?? 0);
            if (currentBankCardId === selectedBankCardId) {
              this.syncReceiptRowFromServer(receipt);
              return EMPTY;
            }
            const payload = Number(selectedBankCardId) === 0
              ? this.mappingService.mapReceiptUpdateRequest(receipt, { bankCardId: selectedBankCardId, vendorName: null })
              : this.mappingService.mapReceiptUpdateRequest(receipt, { bankCardId: selectedBankCardId, vendorId: null });
            return this.receiptService.updateReceipt(payload);
          })
        )
        .subscribe({
          next: saved => {
            this.receipts = this.receipts.map(r => (r.receiptId === saved.receiptId ? saved : r));
            this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
            this.applyReceiptDisplayMappings();
            this.applyFilters();
            this.toastr.success('Receipt updated.', CommonMessage.Success);
            this.markViewForCheck();
          },
          error: () => {
            this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
            this.applyReceiptDisplayMappings();
            this.applyFilters();
            this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
            this.markViewForCheck();
          }
        });
      return;
    }

    const selectedVendorValue = this.normalizeVendorDisplayText((event.vendorDisplay as { value?: string } | undefined)?.value || '');
    if (!selectedVendorValue) {
      return;
    }
    if (this.newContactDialogService.isNewContactOptionValue(selectedVendorValue, EntityType.Vendor)
      || this.newContactDialogService.isNewContactLabel(selectedVendorValue, EntityType.Vendor)) {
      this.applyVendorCellsToDisplays();
      this.markViewForCheck();
      this.openNewVendorForReceiptRow(event);
      return;
    }
    const selectedVendorId = this.resolveVendorIdFromLabel(event.officeId, selectedVendorValue);
    if (this.newContactDialogService.isNewContactOptionValue(selectedVendorId, EntityType.Vendor)) {
      return;
    }
    if (!selectedVendorId) {
      return;
    }

    this.receiptService
      .getReceiptById(event.receiptId)
      .pipe(
        take(1),
        switchMap(receipt => {
          const isBill = Number(receipt.bankCardId ?? 0) === 0;
          if (!isBill) {
            this.syncReceiptRowFromServer(receipt);
            return EMPTY;
          }
          const currentVendorId = String(receipt.vendorId || '').trim();
          if (currentVendorId === selectedVendorId) {
            this.syncReceiptRowFromServer(receipt);
            return EMPTY;
          }
          const payload = this.mappingService.mapReceiptUpdateRequest(receipt, {
            vendorId: selectedVendorId,
            vendorName: null
          });
          return this.receiptService.updateReceipt(payload);
        })
      )
      .subscribe({
        next: saved => {
          this.receipts = this.receipts.map(r => (r.receiptId === saved.receiptId ? saved : r));
          this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
          this.applyReceiptDisplayMappings();
          this.applyFilters();
          this.toastr.success('Receipt updated.', CommonMessage.Success);
          this.markViewForCheck();
        },
        error: () => {
          this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
          this.applyReceiptDisplayMappings();
          this.applyFilters();
          this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
          this.markViewForCheck();
        }
      });
  }

  onReceiptInlineEditChange(event: ReceiptDisplayList & { __changedInlineColumn?: string; __inlineValue?: string }): void {
    if (!this.isAdmin) {
      return;
    }
    if (this.isShowingDrafts) {
      if (event.__changedInlineColumn !== 'vendorDisplay') {
        return;
      }
      this.saveDraftVendorName(event);
      return;
    }
    const changedInlineColumn = event.__changedInlineColumn || '';
    if (changedInlineColumn !== 'vendorDisplay' && changedInlineColumn !== 'receiptDate') {
      return;
    }
    if (changedInlineColumn === 'receiptDate') {
      const nextReceiptDate = this.normalizeDateInputValue(event.__inlineValue);

      this.receiptService
        .getReceiptById(event.receiptId)
        .pipe(
          take(1),
          switchMap(receipt => {
            const currentReceiptDate = this.normalizeDateInputValue(receipt.receiptDate);
            if (!nextReceiptDate || nextReceiptDate === currentReceiptDate) {
              this.syncReceiptRowFromServer(receipt);
              return EMPTY;
            }
            const payload = this.mappingService.mapReceiptUpdateRequest(receipt, { receiptDate: nextReceiptDate });
            return this.receiptService.updateReceipt(payload);
          })
        )
        .subscribe({
          next: saved => {
            this.receipts = this.receipts.map(r => (r.receiptId === saved.receiptId ? saved : r));
            this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
            this.applyReceiptDisplayMappings();
            this.applyFilters();
            this.toastr.success('Receipt updated.', CommonMessage.Success);
            this.markViewForCheck();
          },
          error: () => {
            this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
            this.applyReceiptDisplayMappings();
            this.applyFilters();
            this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
            this.markViewForCheck();
          }
        });
      return;
    }

    if (event.vendorDisplayReadOnly) {
      return;
    }
    const nextVendorName = this.normalizeVendorDisplayText(event.__inlineValue);
    let previousVendorName = '';

    this.receiptService
      .getReceiptById(event.receiptId)
      .pipe(
        take(1),
        switchMap(receipt => {
          const isBill = Number(receipt.bankCardId ?? 0) === 0;
          if (isBill) {
            this.syncReceiptRowFromServer(receipt);
            return EMPTY;
          }
          previousVendorName = String(receipt.vendorName ?? '').trim();
          if (nextVendorName === previousVendorName) {
            return EMPTY;
          }
          const payload = this.mappingService.mapReceiptUpdateRequest(receipt, {
            vendorName: nextVendorName || null,
            vendorId: null
          });
          return this.receiptService.updateReceipt(payload);
        })
      )
      .subscribe({
        next: saved => {
          this.receipts = this.receipts.map(r => (r.receiptId === saved.receiptId ? saved : r));
          this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
          this.applyReceiptDisplayMappings();
          this.applyFilters();
          this.toastr.success('Receipt updated.', CommonMessage.Success);
          this.markViewForCheck();
        },
        error: () => {
          this.applyReceiptVendorDisplayValue(event.receiptId, previousVendorName);
          this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
          this.markViewForCheck();
        }
      });
  }

  saveDraftVendorName(event: ReceiptDisplayList & { __inlineValue?: string }): void {
    const receiptDraftId = String(event.receiptId || '').trim();
    if (!receiptDraftId) {
      return;
    }
    const nextVendorName = this.normalizeVendorDisplayText(event.__inlineValue);
    let previousVendorName = this.normalizeVendorDisplayText(event.vendorName);

    this.receiptDraftService.getReceiptDraftById(receiptDraftId).pipe(take(1), switchMap(draft => {
      previousVendorName = this.normalizeVendorDisplayText(draft.vendorName);
      if (nextVendorName === previousVendorName) {
        return EMPTY;
      }
      return this.receiptDraftService.updateReceiptDraft(this.mappingService.mapReceiptDraftUpdateRequest(draft, {
        vendorName: nextVendorName || null,
        vendorId: null
      }));
    })).subscribe({
      next: saved => {
        this.drafts = this.drafts.map(draft => draft.receiptDraftId === saved.receiptDraftId ? saved : draft);
        this.draftListCache = (this.draftListCache ?? []).map(draft => draft.receiptDraftId === saved.receiptDraftId ? saved : draft);
        this.allDraftDisplays = this.mappingService.mapReceiptDraftDisplays(this.drafts);
        this.applyDraftAttentionDots();
        this.applyReceiptDisplayMappings();
        this.applyFilters();
        this.toastr.success('Draft updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        this.applyReceiptVendorDisplayValue(receiptDraftId, previousVendorName);
        this.toastr.error('The draft could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onReceiptInfo(event: ReceiptDisplayList): void {
    const notes = String(event?.notes ?? (event as ReceiptDisplayList & { agreementLineNotes?: string | null })?.agreementLineNotes ?? '').trim();
    this.toastr.info(notes || 'No notes', 'Agreement Line Notes');
  }

  openReceiptDialog(item: ReceiptDisplayList): void {
    const receiptWindow = window.open('', '_blank');
    if (!receiptWindow) {
      this.toastr.warning('Please allow pop-ups to open receipts in a new tab.', 'Receipt');
      return;
    }

    receiptWindow.document.title = 'Receipt';
    receiptWindow.document.body.innerHTML = '<p style="font-family: Arial, sans-serif; padding: 12px;">Loading receipt...</p>';

    const openLoadedRecord = (record: { fileDetails?: { dataUrl?: string; file?: string; contentType?: string } | null } | null) => {
      const fd = record?.fileDetails;
      const imageSrc =
        fd?.dataUrl ||
        (fd?.file && fd?.contentType ? `data:${fd.contentType};base64,${fd.file}` : null);
      if (!imageSrc) {
        receiptWindow.close();
        this.toastr.warning('This receipt does not have a file.', 'Receipt');
        this.markViewForCheck();
        return;
      }
      this.renderReceiptInWindow(receiptWindow, imageSrc);
      this.markViewForCheck();
    };

    const onLoadError = () => {
      receiptWindow.close();
      this.toastr.error('The receipt could not be loaded. Please try again later, or contact your administrator.', 'Receipt');
      this.markViewForCheck();
    };

    if (this.isShowingDrafts) {
      this.receiptDraftService.getReceiptDraftById(item.receiptId).pipe(take(1)).subscribe({
        next: openLoadedRecord,
        error: onLoadError
      });
      return;
    }

    this.receiptService.getReceiptById(item.receiptId).pipe(take(1)).subscribe({
      next: openLoadedRecord,
      error: onLoadError
    });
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

  //#region Filter Methods
  onActiveFilterChange(index: ThreeWayToggleValue): void {
    if (index === this.activeFilterIndex) {
      return;
    }
    this.activeFilterIndex = index;
    if (this.isShowingDrafts) {
      this.applyFilters();
      return;
    }
    if (this.usesMaintenanceSearch()) {
      this.ensureActiveFilterCachesThen(() => this.applyActiveFilterFromCache());
      return;
    }
    this.applyFilters();
  }

  applyInitialShowDrafts(): void {
    if (!this.embeddedInMaintenance || !this.initialShowDrafts) {
      return;
    }

    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
    if (!this.showDrafts) {
      this.onShowDraftsToggleChange(true);
      return;
    }

    this.loadReceiptDrafts(false);
  }

  onShowDraftsToggleChange(checked: boolean): void {
    if (checked === this.showDrafts) {
      return;
    }

    this.showDrafts = checked;
    this.setIsActiveCheckboxEditability();
    if (checked) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
      this.loadReceiptDrafts(false);
    } else {
      this.loadReceiptsForCurrentSearchCriteria(false);
    }
    this.markViewForCheck();
  }

  goToReceiptDraft(event: ReceiptDisplayList): void {
    const receiptDraftId = (event?.receiptId || '').trim();
    if (!receiptDraftId) {
      return;
    }
    this.draftSelect.emit(receiptDraftId);
  }

  onTableRowClick(event: ReceiptDisplayList): void {
    if (this.isShowingDrafts) {
      this.goToReceiptDraft(event);
      return;
    }
    this.goToReceipt(event);
  }

  onShowInUsdToggleChange(checked: boolean): void {
    this.currencyDisplayService.setShowInUsd(checked);
  }

  /** Converted bills show their own currency unless ShowUSD is on (amounts are stored in USD at the bill's rate). */
  isNativeCurrencyReceipt(receipt: ReceiptDisplayList): boolean {
    // Payments are in USD, so the list shows USD while a payment is being entered.
    return !this.showInUsd && !this.showPaymentForm && Number(receipt.exchangeRate || 0) > 0 && Number(receipt.currencyId ?? Currency.Usd) !== Currency.Usd;
  }

  toReceiptNativeAmount(receipt: ReceiptDisplayList, usdAmount: number): number {
    return Math.round((Number(usdAmount || 0) / Number(receipt.exchangeRate || 1)) * 100) / 100;
  }

  formatReceiptAmount(amount: number, symbol: string): string {
    return (amount < 0 ? '-' : '') + symbol + this.formatter.currency(Math.abs(amount));
  }

  applyReceiptCurrencyDisplay(receipt: ReceiptDisplayList): ReceiptDisplayList {
    if (this.showPaymentForm && this.isForeignBill(receipt)) {
      const rate = this.getPaymentRateForBill(receipt);
      const due = this.getReceiptDueAmountValue(receipt.receiptId);
      const foreignDue = this.getForeignDueAmount(receipt);
      const rateText = rate >= 1 ? rate.toFixed(4) : String(Number(rate.toPrecision(4)));
      return {
        ...receipt,
        dueAmount: `${this.formatReceiptAmount(due, '$')} (${this.formatReceiptAmount(foreignDue, getCurrencySymbol(receipt.currencyId ?? Currency.Usd))} @ ${rateText})`
      } as ReceiptDisplayList;
    }
    if (!this.isNativeCurrencyReceipt(receipt)) {
      return receipt;
    }
    const symbol = getCurrencySymbol(receipt.currencyId ?? Currency.Usd);
    const amount = receipt.foreignAmount != null ? Number(receipt.foreignAmount) : this.toReceiptNativeAmount(receipt, receipt.amount);
    const paid = this.toReceiptNativeAmount(receipt, Number(receipt.paidAmountValue ?? 0));
    const due = this.toReceiptNativeAmount(receipt, Number(receipt.dueAmountValue ?? 0));
    return {
      ...receipt,
      amountDisplay: this.formatReceiptAmount(amount, symbol),
      paidAmount: this.formatReceiptAmount(paid, symbol),
      dueAmount: this.formatReceiptAmount(due, symbol)
    } as ReceiptDisplayList;
  }

  onShowPaidToggleChange(checked: boolean): void {
    this.showPaid = checked;
    this.applyFilters();
  }

  onCardOwnerFilterChange(owner: string): void {
    this.selectedCardOwner = owner || '';
    this.applyFilters();
  }

  emailCardOwnerDrafts(): void {
    const cardOwner = (this.selectedCardOwner || '').trim();
    if (!cardOwner) {
      return;
    }

    const rows = this.draftsDisplay || [];
    if (rows.length === 0) {
      this.toastr.warning('There are no drafts to email for this card owner.', CommonMessage.Error);
      return;
    }

    const matches = this.findUsersMatchingCardOwner(cardOwner);
    if (matches.length === 0) {
      this.toastr.warning(`No employee matches card owner ${cardOwner}.`, CommonMessage.Error);
      return;
    }
    if (matches.length > 1) {
      this.toastr.warning(`Multiple employees match card owner ${cardOwner}.`, CommonMessage.Error);
      return;
    }

    const recipient = matches[0];
    const toEmail = (recipient.email || '').trim();
    const toName = `${recipient.firstName || ''} ${recipient.lastName || ''}`.trim() || cardOwner;
    if (!toEmail) {
      this.toastr.warning(`${toName} does not have an email address.`, CommonMessage.Error);
      return;
    }

    const currentUser = this.authService.getUser();
    const fromEmail = (currentUser?.email || '').trim();
    const fromName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    const organizationId = (currentUser?.organizationId || '').trim();
    const selectedOfficeId = this.resolveEmailOfficeId();
    if (!fromEmail || !fromName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', CommonMessage.Error);
      return;
    }
    if (!organizationId || selectedOfficeId == null) {
      this.toastr.warning('Please select an office and try again.', CommonMessage.Error);
      return;
    }

    const listHtml = this.buildCardOwnerDraftsHtml(cardOwner, rows);
    const fromPhone = this.formatter.phoneNumber(currentUser?.phone || '') || '';
    const salutationName = toName.trim().split(/\s+/)[0] || toName;
    const subject = (this.emailHtml?.missingReceiptsSubject || 'Missing Receipts: {{cardOwner}}')
      .replace(/\{\{cardOwner\}\}/g, cardOwner);
    const body = (this.emailHtml?.missingReceipts || '<p>Hi {{salutationName}},</p><p>Attached, please find the list of charges associated with your credit card that still in the draft state. Please take a look and complete them as soon as possible.</p><p>Thank you,</p><p>{{fromName}}<br>{{fromPhone}}</p>')
      .replace(/\{\{salutationName\}\}/g, salutationName)
      .replace(/\{\{toName\}\}/g, toName)
      .replace(/\{\{cardOwner\}\}/g, cardOwner)
      .replace(/\{\{fromName\}\}/g, fromName)
      .replace(/\{\{fromEmail\}\}/g, fromEmail)
      .replace(/\{\{fromPhone\}\}/g, fromPhone);
    const emailConfig: EmailConfig = {
      subject,
      toEmail,
      toName,
      fromEmail,
      fromName,
      documentType: DocumentType.Attachment,
      emailType: EmailType.MissingReceipts,
      plainTextContent: '',
      htmlContent: body,
      fileDetails: {
        fileName: `Card-Charges-${cardOwner.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`,
        contentType: 'application/pdf',
        file: ''
      },
      errorMessage: 'The email could not be sent. Please try again later, or contact your administrator.'
    };
    const documentConfig: DocumentConfig = {
      previewIframeHtml: listHtml,
      previewIframeStyles: this.buildCardOwnerDraftsStyles(),
      printStyleOptions: { landscape: true },
      organizationId,
      selectedOfficeId,
      selectedOfficeName: this.accountingOffices.find(office => Number(office.officeId) === selectedOfficeId)?.name || '',
      isDownloading: false
    };

    this.emailCreateDraftService.setDraft({
      emailConfig,
      documentConfig,
      returnUrl: this.router.url
    });
    void this.router.navigateByUrl(RouterUrl.EmailCreate);
  }

  applyFilters(): void {
    if (this.isShowingDrafts) {
      this.draftsDisplay = this.filterRowsByCardOwner(this.filterRowsByActiveFilter(this.allDraftDisplays));
      this.markViewForCheck();
      return;
    }

    let filtered = this.filterAccountingReceiptsByMode(this.excludeBusinessPrivateWhenMaintenanceShell(this.allReceipts));
    if (!this.authService.hasAccountingNavAccess()) {
      filtered = filtered.filter(receipt => receipt.isUtility !== true);
    }

    const vendorId = String(this.searchRequest?.vendorId || '').trim().toLowerCase();
    if (vendorId) {
      filtered = filtered.filter(receipt => String(receipt.vendorId || '').trim().toLowerCase() === vendorId);
    }

    if (this.showBillsTableSelections && !this.showPaid) {
      filtered = filtered.filter(receipt => Math.abs(Number(receipt.dueAmountValue ?? 0)) > 0.005);
    }

    if (this.embeddedInAccounting) {
      filtered = filtered.map(receipt => {
        const receiptAny = receipt as ReceiptDisplayList & Record<string, unknown>;
        const applyAmountValue = this.isManualApplyMode ? Number(receiptAny['applyAmountValue'] ?? 0) : 0;
        const applyAmountEditable =
          this.manualApplyEditableReceiptId == null || this.manualApplyEditableReceiptId === receipt.receiptId;
        const mapped: ReceiptDisplayList = {
          ...receipt,
          selected: this.showBillsTableSelections && this.selectedBillReceiptIds.has(receipt.receiptId),
          applyAmountValue,
          applyAmountDisplay: this.isManualApplyMode
            ? (applyAmountValue < 0
              ? '-$' + this.formatter.currency(-applyAmountValue)
              : '$' + this.formatter.currency(applyAmountValue))
            : '',
          applyAmount: this.isManualApplyMode
            ? (applyAmountValue < 0
              ? '-$' + this.formatter.currency(-applyAmountValue)
              : '$' + this.formatter.currency(applyAmountValue))
            : '',
          applyAmountEditable
        };
        const displayed = this.applyReceiptCurrencyDisplay(mapped);
        if (!this.showBillsDetailRows) {
          return displayed;
        }
        return {
          ...displayed,
          expand: receipt.receiptId,
          expanded: this.expandedReceipts.has(receipt.receiptId),
          detailLines: this.getReceiptDetailLinesForDisplay(receipt),
          expandClick: (event: Event, item: ReceiptDisplayList) => {
            event.stopPropagation();
            if (this.expandedReceipts.has(item.receiptId)) {
              this.expandedReceipts.delete(item.receiptId);
            } else {
              this.expandedReceipts.add(item.receiptId);
            }
            this.applyFilters();
          }
        };
      });
    }

    if (!this.usesMaintenanceSearch()) {
      filtered = this.filterRowsByActiveFilter(filtered);
    }

    filtered = this.filterRowsByCardOwner(filtered);
    if (this.accountingListMode === 'bills') {
      filtered = this.sortBillsByCode(filtered);
    }
    if (!this.embeddedInAccounting) {
      filtered = filtered.map(receipt => this.applyReceiptCurrencyDisplay(receipt));
    }
    this.receiptsDisplay = filtered;
    if (this.showBillsDetailRows) {
      this.updateIsAllExpanded();
    }
    this.focusPendingApplyAmountInput();
    this.markViewForCheck();
  }

  sortBillsByCode(receipts: ReceiptDisplayList[]): ReceiptDisplayList[] {
    return receipts.slice().sort((left, right) => {
      const byCode = String(left.receiptCode ?? '').localeCompare(String(right.receiptCode ?? ''), undefined, { numeric: true, sensitivity: 'base' });
      if (byCode !== 0) {
        return byCode;
      }
      return String(left.receiptId ?? '').localeCompare(String(right.receiptId ?? ''));
    });
  }

  toggleExpandAll(expanded: boolean): void {
    this.isAllExpanded = expanded;
    if (expanded) {
      this.receiptsDisplay.forEach(receipt => {
        if (receipt.receiptId) {
          this.expandedReceipts.add(receipt.receiptId);
        }
      });
    } else {
      this.expandedReceipts.clear();
    }
    this.applyFilters();
  }

  updateIsAllExpanded(): void {
    if (this.receiptsDisplay.length === 0) {
      this.isAllExpanded = false;
      return;
    }
    this.isAllExpanded = this.receiptsDisplay.every(
      receipt => !!receipt.receiptId && this.expandedReceipts.has(receipt.receiptId)
    );
  }

  getReceiptSplitDetailColumnNames(): string[] {
    return Object.keys(this.receiptSplitDetailDisplayedColumns);
  }

  getReceiptSplitDetailColumnValue(
    line: ReceiptSplitDetailLineDisplay,
    columnName: string,
    lineIndex?: number
  ): string | number {
    switch (columnName) {
      case 'lineNo':
        return lineIndex !== undefined ? lineIndex + 1 : '—';
      case 'lineDate':
        return line.lineDate || '—';
      case 'receiptType':
        return line.receiptType || '—';
      case 'account':
        return line.account || '—';
      case 'workOrder':
        return line.workOrder || '—';
      case 'description':
        return line.description || '—';
      case 'amount': {
        const amountValue = Number(line.amount) || 0;
        const formattedAmount = this.formatter.currency(amountValue < 0 ? -amountValue : amountValue);
        const symbol = line.currencySymbol || '$';
        return amountValue < 0 ? '-' + symbol + formattedAmount : symbol + formattedAmount;
      }
      default:
        return '—';
    }
  }

  /** Split lines in the bill's own currency when it shows natively; the payment line too (payments are USD at the bill's rate). */
  getReceiptDetailLinesForDisplay(receipt: ReceiptDisplayList): ReceiptSplitDetailLineDisplay[] {
    const lines = this.mappingService.mapReceiptSplitDetailLines(receipt);
    if (!this.isNativeCurrencyReceipt(receipt)) {
      return lines;
    }
    const symbol = getCurrencySymbol(receipt.currencyId ?? Currency.Usd);
    return lines.map((line, index) => {
      const split = (receipt.splits || [])[index];
      const isSplitLine = !!split && line.lineId.includes('-split-');
      const amount = isSplitLine && split.foreignAmount != null ? Number(split.foreignAmount) : this.toReceiptNativeAmount(receipt, line.amount);
      return { ...line, amount, currencySymbol: symbol };
    });
  }

  filterAccountingReceiptsByMode(receipts: ReceiptDisplayList[]): ReceiptDisplayList[] {
    if (!this.embeddedInAccounting) {
      return receipts;
    }
    if (this.accountingListMode === 'bills') {
      return receipts.filter(receipt => this.isBillReceipt(receipt));
    }
    if (this.accountingListMode === 'utilities') {
      return receipts.filter(receipt => this.isBillReceipt(receipt) && (receipt.isUtility === true || this.hasOwnerSplit(receipt)));
    }
    if (this.accountingListMode === 'receipts') {
      return receipts.filter(receipt => !this.isBillReceipt(receipt));
    }
    return receipts;
  }

  isBillReceipt(receipt: Pick<ReceiptDisplayList, 'bankCardId'>): boolean {
    return Number(receipt.bankCardId ?? 0) === 0;
  }

  excludeBusinessPrivateWhenMaintenanceShell<T extends { businessPrivate?: boolean }>(items: T[]): T[] {
    if (this.shellContext !== 'maintenance') {
      return items;
    }
    return (items || []).filter(item => item.businessPrivate !== true);
  }

  hasOwnerSplit(receipt: Pick<ReceiptDisplayList, 'splits'>): boolean {
    return (receipt.splits || []).some(split => Number(split.receiptTypeId) === ReceiptType.Owner);
  }

  isBillMissingReceiptAttachment(event: ReceiptDisplayList): boolean {
    const receiptId = String(event?.receiptId || '').trim();
    if (!receiptId) {
      return false;
    }
    const receipt = this.receipts.find(item => item.receiptId === receiptId);
    if (!receipt) {
      return false;
    }
    const hasUploadedFile = !!receipt.fileDetails?.file;
    const hasReceiptPath = String(receipt.receiptPath || '').trim().length > 0;
    return !hasUploadedFile && !hasReceiptPath;
  }
  //#endregion

  //#region Search Criteria Methods
  loadReceiptsForCurrentSearchCriteria(force = false): void {
    if (this.isShowingDrafts) {
      this.loadReceiptDrafts(force);
      return;
    }

    if (!this.embeddedInMaintenance) {
      this.getReceipts(force);
      return;
    }

    queueMicrotask(() => {
      if (!this.canRunMaintenanceSearch(this.searchRequest)) {
        this.lastReceiptSearchKey = null;
        this.receiptSearchInFlightKey = null;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
        this.markViewForCheck();
        return;
      }
      this.getReceipts(force);
    });
  }

  usesMaintenanceSearch(): boolean {
    return this.embeddedInMaintenance && this.canRunMaintenanceSearch(this.searchRequest);
  }

  canRunMaintenanceSearch(request?: MaintenanceListSearchRequest | null): boolean {
    if (!this.embeddedInMaintenance || request == null) {
      return false;
    }

    return !!(request.startDate && request.endDate && this.resolveMaintenanceSearchOfficeIds(request).length > 0);
  }

  resolveMaintenanceSearchOfficeIds(request?: MaintenanceListSearchRequest | null): number[] {
    const fromShell = (request?.officeIds ?? this.searchRequest?.officeIds ?? []).filter(id => id > 0);
    if (fromShell.length > 0) {
      return fromShell;
    }

    const scopedOfficeId = this.officeId;
    if (scopedOfficeId != null && Number.isFinite(Number(scopedOfficeId)) && Number(scopedOfficeId) > 0) {
      return [Number(scopedOfficeId)];
    }

    return [];
  }

  buildMaintenanceSearchRequest(): MaintenanceListSearchRequest {
    return this.buildMaintenanceSearchRequestForSide(this.activeFilterIndex !== 1);
  }

  resolveReceiptKindForSearch(): 1 | 2 | null {
    if (!this.embeddedInAccounting) {
      return null;
    }
    if (this.accountingListMode === 'bills') {
      return 1;
    }
    if (this.accountingListMode === 'utilities') {
      return 1;
    }
    if (this.accountingListMode === 'receipts') {
      return 2;
    }
    return null;
  }

  buildReceiptSearchKey(): string {
    return this.buildListCacheBaseKey();
  }
  //#endregion

  //#region Dropdown Options Methods
  rebuildCardOwnerOptions(): void {
    const names = new Set<string>();
    this.bankCardOptionsByOfficeId.forEach(options => {
      options.forEach(option => {
        const name = (option.cardName || '').trim();
        if (name) {
          names.add(name);
        }
      });
    });
    this.cardOwnerOptions = Array.from(names).sort((a, b) => a.localeCompare(b));
  }

  isAllOfficesScope(): boolean {
    const scopedOfficeId = Number(this.officeId ?? 0);
    return !Number.isFinite(scopedOfficeId) || scopedOfficeId <= 0;
  }

  getAllOfficesBankCardOptions(): Array<{ bankCardId: number; label: string; cardName: string }> {
    const merged = new Map<number, { bankCardId: number; label: string; cardName: string }>();
    merged.set(0, { bankCardId: 0, label: 'Bill', cardName: '' });
    this.bankCardOptionsByOfficeId.forEach(options => {
      options.forEach(option => {
        if (!merged.has(option.bankCardId)) {
          merged.set(option.bankCardId, option);
        }
      });
    });
    return Array.from(merged.values()).sort((a, b) => {
      if (a.bankCardId === 0) {
        return -1;
      }
      if (b.bankCardId === 0) {
        return 1;
      }
      return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
    });
  }

  getAllOfficesVendorOptions(): Array<{ contactId: string; label: string }> {
    const merged = new Map<string, { contactId: string; label: string }>();
    this.vendorOptionsByOfficeId.forEach(options => {
      options.forEach(option => {
        const contactId = String(option.contactId || '').trim();
        if (!contactId || merged.has(contactId)) {
          return;
        }
        merged.set(contactId, option);
      });
    });
    return Array.from(merged.values()).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })
    );
  }

  getBankCardOptionsForReceiptScope(receiptOfficeId: number): Array<{ bankCardId: number; label: string; cardName: string }> {
    if (this.isAllOfficesScope()) {
      return this.getAllOfficesBankCardOptions();
    }
    const officeId = Number(receiptOfficeId ?? 0);
    return this.bankCardOptionsByOfficeId.get(officeId) || [{ bankCardId: 0, label: 'Bill', cardName: '' }];
  }

  getVendorOptionsForReceiptScope(receiptOfficeId: number): Array<{ contactId: string; label: string }> {
    const baseOptions = this.isAllOfficesScope()
      ? this.getAllOfficesVendorOptions()
      : (this.vendorOptionsByOfficeId.get(Number(receiptOfficeId ?? 0)) || []);
    return this.newContactDialogService.prependNewContactListOption(EntityType.Vendor, baseOptions);
  }

  openNewVendorForReceiptRow(event: ReceiptDisplayList): void {
    const receiptOfficeId = Number(event.officeId ?? 0);
    this.newContactDialogService
      .openNewContactDialog({
        entityTypeId: EntityType.Vendor,
        preselectPropertyOfficeId: Number.isFinite(receiptOfficeId) && receiptOfficeId > 0 ? receiptOfficeId : null
      })
      .pipe(take(1))
      .subscribe(result => {
        if (!result?.saved || !result.contactId) {
          return;
        }
        this.receiptService
          .getReceiptById(event.receiptId)
          .pipe(
            take(1),
            switchMap(receipt => {
              const isBill = Number(receipt.bankCardId ?? 0) === 0;
              if (!isBill) {
                this.syncReceiptRowFromServer(receipt);
                return EMPTY;
              }
              return this.receiptService.updateReceipt(
                this.mappingService.mapReceiptUpdateRequest(receipt, {
                  vendorId: result.contactId!,
                  vendorName: null
                })
              );
            })
          )
          .subscribe({
            next: saved => {
              this.receipts = this.receipts.map(r => (r.receiptId === saved.receiptId ? saved : r));
              this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
              this.applyReceiptDisplayMappings();
              this.applyFilters();
              this.toastr.success('Receipt updated.', CommonMessage.Success);
              this.markViewForCheck();
            },
            error: () => {
              this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
              this.applyReceiptDisplayMappings();
              this.applyFilters();
              this.toastr.error('The receipt could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
              this.markViewForCheck();
            }
          });
      });
  }
  //#endregion

  //#region Display Mapping Methods
   applyBankCardOptionsFromAccountingOffices(): void {
    const officeMap = new Map<number, Array<{ bankCardId: number; label: string; cardName: string }>>();
    (this.accountingOffices || []).forEach(office => {
      const officeId = Number(office.officeId);
      if (!Number.isFinite(officeId) || officeId <= 0) {
        return;
      }
      const mappedCards = this.mappingService.mapBankCardsFromResponse(office.bankCards as BankCardResponse[]);
      const cardOptions = [
        { bankCardId: 0, label: 'Bill', cardName: '' },
        ...mappedCards
          .filter(card => Number(card.bankCardId) > 0)
          .map(card => ({
            bankCardId: Number(card.bankCardId),
            label: this.toBankCardOptionLabel(card),
            cardName: (card.cardName || '').trim()
          }))
      ];
      officeMap.set(officeId, cardOptions);
    });
    this.bankCardOptionsByOfficeId = officeMap;
    this.rebuildCardOwnerOptions();
    this.applyReceiptDisplayMappings();
    this.applyFilters();
    this.markViewForCheck();
  }

  applyVendorOptionsFromContacts(contacts: ContactResponse[]): void {
    const officeMap = new Map<number, Array<{ contactId: string; label: string }>>();
    contacts
      .filter(contact => contact.entityTypeId === EntityType.Vendor)
      .forEach(contact => {
        const contactId = String(contact.contactId || '').trim();
        if (contactId.length === 0) {
          return;
        }

        const label = this.normalizeVendorDisplayText(this.utilityService.getVendorDropdownLabel(contact));
        const officeIds = new Set<number>();
        const primaryOfficeId = Number(contact.officeId);
        if (Number.isFinite(primaryOfficeId) && primaryOfficeId > 0) {
          officeIds.add(primaryOfficeId);
        }
        (contact.officeAccess || []).forEach(id => {
          const parsedOfficeId = Number(id);
          if (Number.isFinite(parsedOfficeId) && parsedOfficeId > 0) {
            officeIds.add(parsedOfficeId);
          }
        });

        officeIds.forEach(officeId => {
          const rows = officeMap.get(officeId) || [];
          if (!rows.some(row => row.contactId === contactId)) {
            rows.push({ contactId, label });
          }
          officeMap.set(officeId, rows);
        });
      });
    this.vendorOptionsByOfficeId = officeMap;
    this.applyVendorCellsToDisplays();
    this.applyFilters();
    this.markViewForCheck();
  }
  
  applyReceiptDisplayMappings(): void {
    this.applyBankCardDropdownsToDisplays();
    this.applyVendorCellsToDisplays();
    this.applyPropertyCodesToDisplays();
    if (this.embeddedInAccounting) {
      this.refreshChartOfAccountsLookups();
      this.applyAccountDisplayToDisplays();
      this.applyPayableActionFlagsToDisplays();
    }
  }

  applyPropertyCodesToDisplays(): void {
    this.displayRows = (this.displayRows || []).map(receipt => ({
      ...receipt,
      propertyCode: this.buildPropertyCodesDisplay(receipt.propertyIds)
    }));
  }

  buildPropertyCodesDisplay(propertyIds: string[] | null | undefined): string {
    return (propertyIds || [])
      .map(propertyId => this.resolvePropertyCode(propertyId))
      .filter(code => code.length > 0)
      .join(', ');
  }

  resolvePropertyCode(propertyId: string | null | undefined): string {
    if (isReceiptCompanyPropertyId(propertyId)) {
      return 'Company';
    }
    const normalizedPropertyId = this.utilityService.normalizeId(propertyId);
    if (!normalizedPropertyId) {
      return '';
    }
    return (this.propertyCodeLookup.get(normalizedPropertyId) || '').trim();
  }

  applyBankCardDropdownsToDisplays(): void {
    this.displayRows = (this.displayRows || []).map(receipt => {
      const officeId = Number(receipt.officeId ?? 0);
      const bankCardId = Number(receipt.bankCardId ?? 0);
      const optionsForOffice = this.getBankCardOptionsForReceiptScope(officeId);
      const optionLabels = optionsForOffice.map(option => option.label);
      const preferredLabel =
        optionsForOffice.find(option => option.bankCardId === bankCardId)?.label
        || (receipt.bankCardDisplayName || '').trim()
        || 'Bill';
      const selectedLabel = this.resolveDropdownLabelFromOptions(optionLabels, preferredLabel);
      const displayOptions = this.ensureDropdownOptionLabels(optionLabels, selectedLabel);
      const matchedCard = optionsForOffice.find(option => option.bankCardId === bankCardId);
      return {
        ...receipt,
        receiptDateReadOnly: !this.isAdmin,
        cardOwner: this.mappingService.mapCreditReportCardOwner(matchedCard?.cardName),
        bankCardDropdown: {
          value: selectedLabel,
          isOverridable: this.isAdmin,
          options: displayOptions,
          toString: () => selectedLabel
        }
      };
    });
  }

  applyVendorCellsToDisplays(): void {
    this.displayRows = (this.displayRows || []).map(receipt => {
      const officeId = Number(receipt.officeId ?? 0);
      const isBill = Number(receipt.bankCardId ?? 0) === 0;
      const vendorOptionsForOffice = this.getVendorOptionsForReceiptScope(officeId);
      const matchedVendorOption = this.findVendorOptionForReceipt(vendorOptionsForOffice, receipt);

      if (this.isShowingDrafts) {
        const draftVendorName = this.normalizeVendorDisplayText(receipt.vendorName)
          || this.normalizeVendorDisplayText(matchedVendorOption?.label);
        return {
          ...receipt,
          vendorDisplay: draftVendorName,
          vendorDisplayReadOnly: !this.isAdmin,
          vendorDisplayClickToEdit: this.isAdmin,
          vendorDisplayEditing: false
        };
      }

      if (isBill) {
        const selectedContactId = String(matchedVendorOption?.contactId || receipt.vendorId || '').trim();
        const selectedLabel = this.normalizeVendorDisplayText(matchedVendorOption?.label || receipt.vendorName);
        const displayOptions = vendorOptionsForOffice.map(option => ({
          label: option.label,
          value: option.contactId
        }));
        const selectedValue = selectedContactId || selectedLabel;
        if (selectedValue && !displayOptions.some(option => option.value === selectedValue)) {
          displayOptions.push({ label: selectedLabel || selectedValue, value: selectedValue });
        }
        return {
          ...receipt,
          vendorDisplay: {
            value: selectedValue,
            isOverridable: this.isAdmin,
            options: displayOptions,
            toString: () => selectedLabel
          },
          vendorDisplayReadOnly: true
        };
      }

      const cardVendorName = this.normalizeVendorDisplayText(receipt.vendorName);
      return {
        ...receipt,
        vendorDisplay: cardVendorName,
        vendorDisplayReadOnly: !this.isAdmin,
        vendorDisplayClickToEdit: this.isAdmin,
        vendorDisplayEditing: false
      };
    });
  }
  //#endregion

  //#region Accounting Display Methods
  loadChartOfAccountsForAccounting(): void {
    if (!this.embeddedInAccounting) {
      this.chartOfAccountsByOfficeId.clear();
      return;
    }

    this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1)).subscribe(() => {
      this.chartOfAccountsService.getAllChartOfAccounts().pipe(takeUntil(this.destroy$)).subscribe(accounts => {
        this.allChartOfAccounts = accounts || [];
        this.refreshChartOfAccountsLookups();
        this.refreshPaymentChartOfAccountsForResolvedOffice();
        this.applyAccountDisplayToDisplays();
        this.applyFilters();
        this.markViewForCheck();
      });
    });
  }

  refreshChartOfAccountsLookups(): void {
    if (!this.embeddedInAccounting) {
      this.chartOfAccountsByOfficeId.clear();
      return;
    }

    const officeIds = new Set<number>();
    (this.displayRows || []).forEach(receipt => {
      const officeId = Number(receipt.officeId ?? 0);
      if (Number.isFinite(officeId) && officeId > 0) {
        officeIds.add(officeId);
      }
    });

    this.chartOfAccountsByOfficeId.clear();
    officeIds.forEach(officeId => {
      const accounts = this.allChartOfAccounts.filter(account => account.officeId === officeId);
      this.chartOfAccountsByOfficeId.set(
        officeId,
        new Map(accounts.map(account => [Number(account.accountId), account]))
      );
    });
  }

  applyAccountDisplayToDisplays(): void {
    if (!this.embeddedInAccounting) {
      return;
    }

    this.displayRows = (this.displayRows || []).map(receipt => ({
      ...receipt,
      accountDisplay: this.buildAccountDisplayFromSplits(receipt)
    }));
  }

  buildAccountDisplayFromSplits(receipt: ReceiptDisplayList): string {
    const officeId = Number(receipt.officeId ?? 0);
    const accountLabels = Array.from(new Set(
      (receipt.splits || [])
        .map(split => this.resolveSplitAccountLabel(split, officeId))
        .filter(label => label.length > 0)
    ));
    return accountLabels.join(', ');
  }

  resolveSplitAccountLabel(split: Split, officeId: number): string {
    const rawSplit = split as Split & Record<string, unknown>;
    const displayName = String(
      rawSplit.chartOfAccountDisplayName ?? rawSplit['ChartOfAccountDisplayName'] ?? ''
    ).trim();
    if (displayName) {
      return displayName;
    }

    const accountId = this.mappingService.readSplitChartOfAccountId(split);
    if (!accountId) {
      return '';
    }

    const account = this.chartOfAccountsByOfficeId.get(officeId)?.get(accountId);
    return this.utilityService.getChartOfAccountDropdownLabel(account, accountId);
  }

  applyPayableActionFlagsToDisplays(): void {
    this.displayRows = (this.displayRows || []).map(receipt => ({
      ...receipt,
      payableDisabled: Number(receipt.bankCardId ?? 0) !== 0
    }));
  }
  //#endregion

  //#region Inline Update Request Methods
  setIsActiveCheckboxEditability(): void {
    this.canEditIsActiveCheckbox = this.isAdmin && !this.isShowingDrafts;
    [
      this.maintenanceReceiptDisplayedColumns,
      this.accountingReceiptDisplayedColumns,
      this.accountingNonBillReceiptDisplayedColumns
    ].forEach(columns => {
      const isActiveColumn = columns['isActive'];
      if (isActiveColumn) {
        isActiveColumn.checkboxEditable = this.canEditIsActiveCheckbox;
      }
      const isUtilityColumn = columns['isUtility'];
      if (isUtilityColumn) {
        isUtilityColumn.checkboxEditable = this.canEditIsActiveCheckbox;
      }
    });
  }

  syncReceiptRowFromServer(receipt: ReceiptResponse): void {
    this.receipts = this.receipts.map(r => (r.receiptId === receipt.receiptId ? receipt : r));
    this.allReceipts = this.mappingService.mapReceiptDisplays(this.receipts);
    this.applyReceiptDisplayMappings();
    this.applyFilters();
  }

  applyReceiptCheckboxValue(receiptId: string, columnName: 'isActive' | 'isUtility', checked: boolean): void {
    this.allReceipts = (this.allReceipts || []).map(r => (r.receiptId === receiptId ? { ...r, [columnName]: checked } : r));
    this.receipts = (this.receipts || []).map(r => (r.receiptId === receiptId ? { ...r, [columnName]: checked } : r));
    this.applyFilters();
  }

  applyReceiptVendorDisplayValue(receiptId: string, vendorDisplay: string): void {
    this.allReceipts = (this.allReceipts || []).map(r => (
      r.receiptId === receiptId ? { ...r, vendorDisplay: this.normalizeVendorDisplayText(vendorDisplay) } : r
    ));
    this.applyFilters();
  }

  resolveBankCardIdFromLabel(officeId: number | null | undefined, label: string): number | null {
    const normalizedLabel = String(label || '').trim().toLowerCase();
    const options = this.getBankCardOptionsForReceiptScope(Number(officeId ?? 0));
    const matchingOption = options.find(option => option.label.trim().toLowerCase() === normalizedLabel);
    return matchingOption ? matchingOption.bankCardId : null;
  }

  resolveVendorIdFromLabel(officeId: number | null | undefined, label: string): string | null {
    const normalizedLabel = this.normalizeVendorDisplayText(label).toLowerCase();
    const options = this.getVendorOptionsForReceiptScope(Number(officeId ?? 0));
    const matchingById = options.find(option => option.contactId.trim().toLowerCase() === normalizedLabel);
    if (matchingById) {
      return matchingById.contactId;
    }
    const matchingOption = options.find(option => this.normalizeVendorDisplayText(option.label).toLowerCase() === normalizedLabel);
    return matchingOption ? matchingOption.contactId : null;
  }

  toBankCardOptionLabel(card: BankCardResponse): string {
    return (card?.displayName || '').trim() || this.mappingService.mapBankCardDisplay(card);
  }

  findVendorOptionForReceipt(
    vendorOptionsForOffice: Array<{ contactId: string; label: string }>,
    receipt: Pick<ReceiptDisplayList, 'vendorId' | 'vendorName'>
  ): { contactId: string; label: string } | undefined {
    const vendorId = String(receipt.vendorId || '').trim().toLowerCase();
    if (vendorId) {
      const byId = vendorOptionsForOffice.find(
        option => option.contactId.trim().toLowerCase() === vendorId
      );
      if (byId) {
        return byId;
      }
    }

    const normalizedName = this.normalizeVendorDisplayText(receipt.vendorName).toLowerCase();
    if (!normalizedName) {
      return undefined;
    }

    return vendorOptionsForOffice.find(
      option => this.normalizeVendorDisplayText(option.label).toLowerCase() === normalizedName
    );
  }

  resolveDropdownLabelFromOptions(optionLabels: string[], preferredLabel: string): string {
    const normalizedPreferred = this.normalizeVendorDisplayText(preferredLabel).toLowerCase();
    if (!normalizedPreferred) {
      return '';
    }

    const exactMatch = optionLabels.find(
      label => this.normalizeVendorDisplayText(label).toLowerCase() === normalizedPreferred
    );
    return exactMatch || this.normalizeVendorDisplayText(preferredLabel);
  }

  ensureDropdownOptionLabels(optionLabels: string[], selectedLabel: string): string[] {
    const normalizedSelected = this.normalizeVendorDisplayText(selectedLabel).toLowerCase();
    if (!normalizedSelected) {
      return optionLabels;
    }

    const alreadyPresent = optionLabels.some(
      label => this.normalizeVendorDisplayText(label).toLowerCase() === normalizedSelected
    );
    if (alreadyPresent) {
      return optionLabels;
    }

    return [...optionLabels, this.normalizeVendorDisplayText(selectedLabel)];
  }

  normalizeVendorDisplayText(value: unknown): string {
    const raw = String(value || '').trim();
    if (!raw) {
      return '';
    }
    const withoutQuotes = raw.replace(/['"]/g, '').replace(/\s{2,}/g, ' ').trim();
    return withoutQuotes || '';
  }

  normalizeDateInputValue(value: unknown): string {
    return this.utilityService.toDateOnlyJsonString(value) || '';
  }
  //#endregion

  //#region Payment Methods
  get resolvedPaymentOfficeId(): number | null {
    return this.paymentOfficeId ?? this.officeId ?? null;
  }

  get isRowScopedPaymentMode(): boolean {
    return this.manualApplyEditableReceiptId != null;
  }

  getReceiptDueAmountValue(receiptId: string): number {
    const receipt =
      this.allReceipts.find(row => row.receiptId === receiptId) ??
      this.receiptsDisplay.find(row => row.receiptId === receiptId);
    // An unpaid foreign bill is paid at today's rate (the API re-rates the bill to what is paid).
    if (receipt && this.isForeignBill(receipt) && Math.abs(Number(receipt.paidAmountValue ?? 0)) < 0.005) {
      const todayRate = this.foreignBillRateByCurrencyId.get(Number(receipt.currencyId));
      if (todayRate) {
        return this.roundCurrencyValue(this.getForeignDueAmount(receipt) * todayRate);
      }
    }
    return this.roundCurrencyValue(Number(receipt?.dueAmountValue ?? 0));
  }

  isForeignBill(receipt: ReceiptDisplayList): boolean {
    return Number(receipt.exchangeRate || 0) > 0 && Number(receipt.currencyId ?? Currency.Usd) !== Currency.Usd;
  }

  /** The bill's own-currency amount still due. */
  getForeignDueAmount(receipt: ReceiptDisplayList): number {
    const foreignAmount = receipt.foreignAmount != null ? Number(receipt.foreignAmount) : this.toReceiptNativeAmount(receipt, receipt.amount);
    return this.roundCurrencyValue(foreignAmount - this.toReceiptNativeAmount(receipt, Number(receipt.paidAmountValue ?? 0)));
  }

  /** Today's rate for an unpaid foreign bill; a bill already part paid keeps its saved rate. */
  getPaymentRateForBill(receipt: ReceiptDisplayList): number {
    const isUnpaid = Math.abs(Number(receipt.paidAmountValue ?? 0)) < 0.005;
    const todayRate = this.foreignBillRateByCurrencyId.get(Number(receipt.currencyId));
    return isUnpaid && todayRate ? todayRate : Number(receipt.exchangeRate || 1);
  }

  /** Today's rate for each foreign currency among the bills, fetched fresh each time a payment is started. */
  loadForeignBillRatesForPayment(): void {
    this.foreignBillRateByCurrencyId.clear();
    const currencyIds = [...new Set(this.allReceipts.filter(receipt => this.isForeignBill(receipt)).map(receipt => Number(receipt.currencyId)))];
    currencyIds.forEach(currencyId => {
      this.currencyDisplayService.getRateToUsd(currencyId).pipe(take(1), takeUntil(this.destroy$)).subscribe(rate => {
        if (rate == null || !this.showPaymentForm) {
          return;
        }
        this.foreignBillRateByCurrencyId.set(currencyId, rate);
        this.applyForeignBillRatesToPayment();
      });
    });
  }

  /** Re-fills the Apply amounts once today's rates arrive. */
  applyForeignBillRatesToPayment(): void {
    if (this.manualApplyEditableReceiptId != null) {
      const dueAmount = this.getReceiptDueAmountValue(this.manualApplyEditableReceiptId);
      this.paymentAmount = dueAmount;
      this.paymentAmountDisplay = this.formatPaymentAmountDisplay(dueAmount);
      this.syncRowApplyAmountFromDialog();
      this.updateRemainingAmount();
    } else if (this.selectedBillReceiptIds.size > 0) {
      this.syncPaymentAmountFromBillSelection();
    }
    this.applyFilters();
  }

  formatPaymentAmountDisplay(amount: number): string {
    return amount < 0
      ? '-$' + this.formatter.currency(-amount)
      : '$' + this.formatter.currency(amount);
  }

  formatApplyAmountDisplay(amount: number): string {
    return amount < 0
      ? '-$' + this.formatter.currency(-amount)
      : '$' + this.formatter.currency(amount);
  }

  setReceiptApplyAmount(receipt: ReceiptDisplayList, amount: number): void {
    const value = this.roundCurrencyValue(amount);
    (receipt as ReceiptDisplayList & { applyAmountValue?: number }).applyAmountValue = value;
    const display = this.formatApplyAmountDisplay(value);
    (receipt as ReceiptDisplayList & { applyAmountDisplay?: string; applyAmount?: string }).applyAmountDisplay = display;
    (receipt as ReceiptDisplayList & { applyAmount?: string }).applyAmount = display;
  }

  syncPaymentAmountFromBillSelection(): void {
    this.receiptsDisplay.forEach(row => {
      const isSelected = this.selectedBillReceiptIds.has(row.receiptId);
      row.selected = isSelected;
      const dueAmount = isSelected ? this.getReceiptDueAmountValue(row.receiptId) : 0;
      this.setReceiptApplyAmount(row, dueAmount);
      const sourceReceipt = this.allReceipts.find(receipt => receipt.receiptId === row.receiptId);
      if (sourceReceipt) {
        this.setReceiptApplyAmount(sourceReceipt, dueAmount);
      }
    });

    this.syncPaymentHeaderFromAppliedBillAmounts();
    this.refreshBillsTableDisplay();
    this.markViewForCheck();
  }

  syncPaymentHeaderFromAppliedBillAmounts(): void {
    if (!this.isManualApplyMode || !this.showPaymentForm) {
      return;
    }

    if (this.isRowScopedPaymentMode && this.manualApplyEditableReceiptId != null) {
      const row = this.receiptsDisplay.find(
        receipt => receipt.receiptId === this.manualApplyEditableReceiptId
      );
      const amount = this.roundCurrencyValue(Number((row as any)?.applyAmountValue || 0));
      this.paymentAmount = amount;
      this.paymentAmountDisplay = this.formatPaymentAmountDisplay(amount);
    } else {
      const total = this.receiptsDisplay.reduce(
        (sum, row) => this.roundCurrencyValue(sum + Number((row as any).applyAmountValue || 0)),
        0
      );
      this.paymentAmount = total;
      this.paymentAmountDisplay = this.formatPaymentAmountDisplay(total);
    }

    this.updateRemainingAmount();
  }

  refreshBillsTableDisplay(): void {
    this.billsDataTable?.refreshDisplayedData();
  }

  ensureBillApplyLineSelected(receipt: ReceiptDisplayList, applyAmount: number): void {
    if (!this.isManualApplyMode || !this.showPaymentForm || this.isRowScopedPaymentMode) {
      return;
    }

    const receiptId = String(receipt?.receiptId ?? '').trim();
    if (!receiptId) {
      return;
    }

    const value = this.roundCurrencyValue(applyAmount);

    if (Math.abs(value) <= 0.005) {
      this.selectedBillReceiptIds.delete(receiptId);
      receipt.selected = false;
      this.refreshBillsTableDisplay();
      return;
    }

    if (!this.selectedBillReceiptIds.has(receiptId)) {
      this.selectedBillReceiptIds.add(receiptId);
      receipt.selected = true;
      this.refreshBillsTableDisplay();
    }
  }

  get isPaymentFormValid(): boolean {
    const hasPaymentDate = this.utilityService.toDateOnlyJsonString(this.paymentDate) !== null;
    const hasPaymentAccount = this.resolveSelectedPaymentChartOfAccountId() != null;
    const baseValid = hasPaymentDate && hasPaymentAccount && this.paymentAmount !== 0;

    if (this.isRowScopedPaymentMode) {
      return baseValid;
    }

    if (this.isManualApplyMode && this.accountingListMode !== 'bills') {
      return baseValid && this.isRemainingAmountZero();
    }

    return baseValid;
  }

  roundCurrencyValue(amount: number): number {
    if (!isFinite(amount)) {
      return 0;
    }
    return Math.round(amount * 100) / 100;
  }

  isRemainingAmountZero(): boolean {
    return this.remainingAmount > -0.005 && this.remainingAmount < 0.005;
  }

  hasNegativeRemainingAmount(): boolean {
    return this.remainingAmount < -0.005;
  }

  updateRemainingAmount(): void {
    if (!this.isManualApplyMode) {
      this.remainingAmount = 0;
      this.remainingAmountDisplay = '$' + this.formatter.currency(0);
      return;
    }

    const totalApplied = this.roundCurrencyValue(
      this.receiptsDisplay.reduce((sum, receipt) => sum + Number((receipt as any).applyAmountValue || 0), 0)
    );

    const remaining = this.roundCurrencyValue(this.roundCurrencyValue(this.paymentAmount) - totalApplied);
    this.remainingAmount = remaining > -0.005 && remaining < 0.005 ? 0 : remaining;
    this.remainingAmountDisplay = '$' + this.formatter.currency(this.remainingAmount);
  }

  get isCreditCardPaymentTypeSelected(): boolean {
    return Number(this.selectedPaymentTypeId) === PaymentType.CreditCard;
  }

  refreshPaymentChartOfAccountsForResolvedOffice(): void {
    const officeId = this.resolvedPaymentOfficeId;
    if (!officeId) {
      this.paymentChartOfAccounts = [];
      if (this.selectedPaymentChartOfAccountId != null) {
        this.selectedPaymentChartOfAccountId = null;
      }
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

    if (this.paymentChartOfAccounts.length > 0) {
      const hasValidSelection =
        this.selectedPaymentChartOfAccountId != null &&
        this.paymentChartOfAccounts.some(account => account.value === this.selectedPaymentChartOfAccountId);

      if (!hasValidSelection) {
        this.selectedPaymentChartOfAccountId = this.paymentChartOfAccounts[0].value;
      }
    } else {
      this.selectedPaymentChartOfAccountId = null;
    }
  }

  refreshPaymentCreditCardOptionsForResolvedOffice(): void {
    const officeId = this.resolvedPaymentOfficeId;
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
            label: this.toBankCardOptionLabel(card),
            chartOfAccountId
          });
        }
      });
    };

    if (officeId && Number.isFinite(Number(officeId)) && Number(officeId) > 0) {
      addOfficeCards(Number(officeId));
    } else {
      (this.accountingOffices || []).forEach(office => addOfficeCards(Number(office.officeId)));
    }

    this.paymentCreditCardOptions = Array.from(options.values())
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }));

    const hasValidSelection =
      this.selectedPaymentCreditCardId != null
      && this.paymentCreditCardOptions.some(option => option.value === this.selectedPaymentCreditCardId);

    if (!hasValidSelection) {
      this.selectedPaymentCreditCardId = this.paymentCreditCardOptions[0]?.value ?? null;
    }
  }

  onPaymentTypeChange(paymentTypeId: number): void {
    this.selectedPaymentTypeId = Number(paymentTypeId);
    if (this.isCreditCardPaymentTypeSelected) {
      this.refreshPaymentCreditCardOptionsForResolvedOffice();
    }
  }

  resolveSelectedPaymentChartOfAccountId(): number | null {
    if (this.isCreditCardPaymentTypeSelected) {
      const selectedCard = this.paymentCreditCardOptions.find(option => option.value === this.selectedPaymentCreditCardId) || null;
      return selectedCard?.chartOfAccountId ?? null;
    }
    return this.selectedPaymentChartOfAccountId ?? null;
  }

  onPaymentChartOfAccountChange(accountId: number | null): void {
    this.selectedPaymentChartOfAccountId = accountId;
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

    if (this.isRowScopedPaymentMode) {
      const parsed = parseFloat(input.value.replace(/[^0-9.-]/g, '').trim());
      this.paymentAmount = isNaN(parsed) ? 0 : parsed;
      this.syncRowApplyAmountFromDialog();
    }
  }

  onPaymentAmountBlur(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.replace(/[^0-9.-]/g, '').trim();
    const parsed = rawValue ? parseFloat(rawValue) : NaN;
    this.paymentAmount = isNaN(parsed) ? 0 : parsed;
    this.paymentAmountDisplay =
      this.paymentAmount < 0
        ? '-$' + this.formatter.currency(-this.paymentAmount)
        : '$' + this.formatter.currency(this.paymentAmount);
    input.value = this.paymentAmountDisplay;
    this.syncRowApplyAmountFromDialog();
    this.updateRemainingAmount();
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

  openApplyPaymentDialog(targetReceiptId: string | null = null): void {
    const isRowScopedApply = targetReceiptId != null;

    if (!isRowScopedApply) {
      this.paymentOfficeId = null;
      if (!this.officeId) {
        this.toastr.warning('Please select an office first.', 'Payment');
        return;
      }
      this.paymentOfficeId = this.officeId;
    } else if (!this.paymentOfficeId) {
      this.toastr.warning('The payment could not be created. Please refresh the page and try again.', 'Payment');
      return;
    }

    this.paymentTargetInvoiceId = null;
    this.manualApplyEditableReceiptId = targetReceiptId;
    this.isManualApplyMode = true;
    this.paymentDate = this.paymentDate ?? new Date();
    this.loadForeignBillRatesForPayment();
    this.refreshPaymentChartOfAccountsForResolvedOffice();
    this.refreshPaymentCreditCardOptionsForResolvedOffice();
    this.updateRemainingAmount();
    this.showPaymentForm = true;
    this.applyFilters();
    if (!isRowScopedApply && this.selectedBillReceiptIds.size > 0) {
      this.syncPaymentAmountFromBillSelection();
    } else if (isRowScopedApply && targetReceiptId != null) {
      const dueAmount = this.getReceiptDueAmountValue(targetReceiptId);
      this.paymentAmount = dueAmount;
      this.paymentAmountDisplay = this.formatPaymentAmountDisplay(dueAmount);
      this.syncRowApplyAmountFromDialog();
      this.refreshBillsTableDisplay();
      this.updateRemainingAmount();
    } else {
      this.syncRowApplyAmountFromDialog();
    }
    this.focusPendingApplyAmountInput();
    this.markViewForCheck();
  }

  cancelPaymentForm(): void {
    this.showPaymentForm = false;
    this.isManualApplyMode = false;
    this.clearPaymentForm();
    this.applyFilters();
    this.markViewForCheck();
  }

  submitPayment(): void {
    if (this.isSubmittingPayment) {
      return;
    }
    if (!this.resolveSelectedPaymentChartOfAccountId()) {
      this.toastr.warning(this.isCreditCardPaymentTypeSelected ? 'Please select a credit card.' : 'Please select a bank account.', 'Payment');
      return;
    }
    if (!this.utilityService.toDateOnlyJsonString(this.paymentDate)) {
      this.toastr.warning('Please select a payment date.', 'Payment');
      return;
    }
    if (this.paymentAmount === 0) {
      this.toastr.warning('Please enter an amount.', 'Payment');
      return;
    }
    if (!this.resolveSelectedPaymentChartOfAccountId()) {
      this.toastr.warning(this.isCreditCardPaymentTypeSelected
        ? 'This credit card is not linked to an account. Please contact your administrator.'
        : 'Please select a bank account.', 'Payment');
      return;
    }
    this.submitManualPayments();
  }

  submitManualPayments(): void {
    if (this.isSubmittingPayment) {
      return;
    }

    const receiptsWithPayments = this.receiptsDisplay.filter(receipt => {
      const applyAmountValue = Number((receipt as any).applyAmountValue || 0);
      return applyAmountValue !== 0;
    });

    if (receiptsWithPayments.length === 0) {
      this.toastr.warning('Please apply the payment to at least one bill.', 'Payment');
      return;
    }

    if (
      this.accountingListMode !== 'bills' &&
      !this.isRowScopedPaymentMode &&
      !this.isRemainingAmountZero()
    ) {
      this.toastr.warning(
        `The remaining amount must be $0.00 before submitting. It is currently ${this.remainingAmountDisplay}.`,
        'Payment'
      );
      return;
    }

    const paymentDescription = (this.paymentDescription || '').trim() || `Payment ${new Date().toISOString()}`;
    const paymentData = receiptsWithPayments
      .map(receipt => {
        return {
          receipt,
          billId: String(receipt.receiptId || '').trim(),
          paidAmount: Number((receipt as any).applyAmountValue || 0)
        };
      })
      .filter(item => item.billId.length > 0);

    if (paymentData.length === 0) {
      this.toastr.warning('The payment could not be created. Please refresh the page and try again.', 'Payment');
      return;
    }

    const selectedChartOfAccountId = this.resolveSelectedPaymentChartOfAccountId();
    if (!selectedChartOfAccountId) {
      this.toastr.warning('Please select a payment account.', 'Payment');
      return;
    }

    const officeId = this.resolvedPaymentOfficeId;
    if (officeId == null || officeId <= 0) {
      this.toastr.warning('Please select an office first.', 'Payment');
      return;
    }

    const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    if (!organizationId) {
      this.toastr.warning('The payment could not be created. Please log in again.', 'Payment');
      return;
    }

    const paymentDateValue =
      this.utilityService.toDateOnlyJsonString(this.paymentDate) ?? this.utilityService.todayAsCalendarDateString();
    const totalApplied = this.utilityService.sumCurrencyAmounts(paymentData.map(item => item.paidAmount));
    if (!this.utilityService.areCurrencyAmountsEqual(totalApplied, this.paymentAmount)) {
      this.toastr.warning('The bill amounts must equal the payment amount.', 'Payment');
      return;
    }

    const postingStatusIds = paymentData.map(({ receipt }) =>
      this.receipts.find(item => item.receiptId === receipt.receiptId)?.postingStatusId
    );

    this.journalEntryService.confirmPaymentIfAllowed(postingStatusIds).pipe(
      take(1),
      switchMap(canProceed => {
        if (!canProceed) {
          return EMPTY;
        }

        this.isSubmittingPayment = true;
        return this.paymentService.createPaymentWithBillAllocations({
          organizationId,
          officeId,
          paymentDate: paymentDateValue,
          amount: totalApplied,
          description: paymentDescription,
          paymentTypeId: this.selectedPaymentTypeId,
          chartOfAccountId: selectedChartOfAccountId,
          isActive: true,
          allocations: paymentData.map(({ billId, paidAmount, receipt }) => {
            const bill = this.receipts.find(item => item.receiptId === receipt.receiptId) ?? receipt;
            return {
              receiptId: billId,
              amount: paidAmount,
              description: buildBillSplitLineDescription(bill) || paymentDescription
            };
          })
        }).pipe(
          take(1),
          finalize(() => {
            this.isSubmittingPayment = false;
            this.clearPaymentForm();
            this.markViewForCheck();
          })
        );
      })
    ).subscribe({
      next: () => {
        this.toastr.success(`Payment of $${this.formatter.currency(totalApplied)} saved`, CommonMessage.Success);
        this.journalEntriesChanged.emit();
        this.loadReceiptsForCurrentSearchCriteria(true);
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The payment could not be applied. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  clearPaymentForm(): void {
    this.showPaymentForm = false;
    this.isManualApplyMode = false;
    this.selectedPaymentChartOfAccountId = null;
    this.selectedPaymentCreditCardId = null;
    this.paymentCreditCardOptions = [];
    this.selectedPaymentTypeId = PaymentType.Check;
    this.paymentDescription = '';
    this.paymentDate = new Date();
    this.paymentAmount = 0;
    this.paymentAmountDisplay = '$' + this.formatter.currency(0);
    this.updateRemainingAmount();
    this.paymentOfficeId = null;
    this.paymentTargetInvoiceId = null;
    this.manualApplyEditableReceiptId = null;
    this.pendingApplyAmountFocusReceiptId = null;
    this.selectedBillReceiptIds.clear();
    this.receiptsDisplay.forEach(receipt => {
      (receipt as any).applyAmountValue = 0;
      (receipt as any).applyAmount = '';
      (receipt as any).applyAmountDisplay = '';
    });
    // Back to the saved ShowUSD view.
    this.applyFilters();
  }

  onApplyAmountInput(receipt: ReceiptDisplayList, event: Event): void {
    const input = event.target as HTMLInputElement;
    let value = input.value.replace(/[^0-9.\-]/g, '');
    value = value.replace(/(?!^)-/g, '');
    const parts = value.split('.');
    input.value = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : value;
    (receipt as any).applyAmountDisplay = input.value;
  }

  onApplyAmountChange(receipt: ReceiptDisplayList, newValue: string): void {
    (receipt as any).applyAmountDisplay = newValue;
  }

  onApplyAmountBlur(receipt: ReceiptDisplayList, event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitizedValue = input.value.replace(/[^0-9.-]/g, '').trim();
    const parsed = sanitizedValue === '' || sanitizedValue === '-' ? NaN : parseFloat(sanitizedValue);
    const finalValue = isNaN(parsed) ? 0 : parsed;
    (receipt as any).applyAmountValue = finalValue;
    (receipt as any).applyAmountDisplay =
      finalValue < 0 ? '-$' + this.formatter.currency(-finalValue) : '$' + this.formatter.currency(finalValue);
    (receipt as any).applyAmount = (receipt as any).applyAmountDisplay;
    input.value = (receipt as any).applyAmountDisplay;
    this.ensureBillApplyLineSelected(receipt, finalValue);
    this.syncPaymentHeaderFromAppliedBillAmounts();
    this.markViewForCheck();
  }

  onApplyAmountFocus(receipt: ReceiptDisplayList, event: Event): void {
    const input = event.target as HTMLInputElement;
    input.value = String(Number((receipt as any).applyAmountValue || 0));
    input.select();
  }

  onApplyAmountEnter(_receipt: ReceiptDisplayList, event: Event): void {
    const input = event.target as HTMLInputElement;
    input.blur();
  }

  createBillReport(): void {
    const selectedIds = Array.from(this.selectedBillReceiptIds);
    const receiptIds = selectedIds.length > 0
      ? selectedIds
      : this.receiptsDisplay
        .map(row => String(row.receiptId || '').trim())
        .filter(receiptId => receiptId.length > 0);
    if (receiptIds.length === 0) {
      this.toastr.warning('There are no bills to include.', CommonMessage.Error);
      return;
    }
    this.createReport.emit(receiptIds);
  }

  onBillSelectionSet(selection: SelectionModel<unknown>): void {
    if (!this.showBillsTableSelections) {
      return;
    }

    const selectedRows = (selection?.selected ?? []) as ReceiptDisplayList[];
    let nextSelectedIds: Set<string>;

    if (selectedRows.length > 0) {
      nextSelectedIds = new Set(
        selectedRows
          .map(row => String(row.receiptId ?? '').trim())
          .filter(receiptId => receiptId.length > 0)
      );
    } else {
      const idsFromDisplay = this.receiptsDisplay
        .filter(row => row.selected && row.receiptId)
        .map(row => String(row.receiptId).trim());
      nextSelectedIds = idsFromDisplay.length > 0 ? new Set(idsFromDisplay) : new Set<string>();
    }

    this.selectedBillReceiptIds = nextSelectedIds;

    if (this.isManualApplyMode && this.showPaymentForm && !this.isRowScopedPaymentMode) {
      this.syncPaymentAmountFromBillSelection();
    } else {
      this.receiptsDisplay.forEach(row => {
        row.selected = this.selectedBillReceiptIds.has(row.receiptId);
      });
    }

    this.markViewForCheck();
  }

  syncRowApplyAmountFromDialog(): void {
    if (this.manualApplyEditableReceiptId == null) {
      return;
    }

    const amountValue = Number(this.paymentAmount || 0);
    const amountDisplay =
      amountValue < 0 ? '-$' + this.formatter.currency(-amountValue) : '$' + this.formatter.currency(amountValue);

    const row = this.receiptsDisplay.find(receipt => receipt.receiptId === this.manualApplyEditableReceiptId);
    if (!row) {
      return;
    }
    (row as any).applyAmountValue = amountValue;
    (row as any).applyAmountDisplay = amountDisplay;
    (row as any).applyAmount = amountDisplay;
    this.refreshBillsTableDisplay();
  }

  getApplyAmountInputId(receiptId: string): string {
    return `apply-amount-1-${receiptId}`;
  }

  focusPendingApplyAmountInput(): void {
    const receiptId = this.pendingApplyAmountFocusReceiptId;
    if (!receiptId || !this.isManualApplyMode || !this.showPaymentForm) {
      return;
    }

    const inputId = this.getApplyAmountInputId(receiptId);
    queueMicrotask(() => {
      setTimeout(() => {
        const input = document.getElementById(inputId) as HTMLInputElement | null;
        if (!input) {
          return;
        }
        input.focus();
        input.select();
        this.pendingApplyAmountFocusReceiptId = null;
      }, 0);
    });
  }
  //#endregion

  //#region Get Methods
  get receiptDisplayedColumns(): ColumnSet {
    const cacheKey = [
      this.embeddedInAccounting ? '1' : '0',
      this.embeddedInMaintenance ? '1' : '0',
      this.accountingListMode ?? '',
      this.isManualApplyMode ? '1' : '0',
      this.authService.hasAccountingNavAccess() ? '1' : '0',
      this.isShowingDrafts ? '1' : '0'
    ].join('|');

    if (this.cachedReceiptDisplayedColumns && this.cachedReceiptDisplayedColumnsKey === cacheKey) {
      return this.cachedReceiptDisplayedColumns;
    }

    const accountingNavAccess = this.authService.hasAccountingNavAccess();
    const hideIsUtilityColumn = !accountingNavAccess;

    const stripIsUtilityColumn = (columns: ColumnSet): ColumnSet => {
      if (!hideIsUtilityColumn) {
        return columns;
      }
      const { isUtility, ...columnsWithoutIsUtility } = columns;
      return columnsWithoutIsUtility;
    };

    if (this.isShowingDrafts) {
      const draftColumns = stripIsUtilityColumn(this.draftReceiptDisplayedColumns);
      this.cachedReceiptDisplayedColumns = this.embeddedInMaintenance
        ? {
          attentionDot: { displayAs: '', isAttentionDot: true, sort: false, maxWidth: '2ch', alignment: 'center', wrap: false },
          ...draftColumns
        }
        : draftColumns;
      this.cachedReceiptDisplayedColumnsKey = cacheKey;
      return this.cachedReceiptDisplayedColumns;
    }

    if (!this.embeddedInAccounting) {
      this.cachedReceiptDisplayedColumns = stripIsUtilityColumn(this.maintenanceReceiptDisplayedColumns);
      this.cachedReceiptDisplayedColumnsKey = cacheKey;
      return this.cachedReceiptDisplayedColumns;
    }
    const accountingColumns = this.accountingListMode === 'receipts'
      ? this.accountingNonBillReceiptDisplayedColumns
      : this.accountingReceiptDisplayedColumns;
    let columns = accountingColumns;
    if (!this.isManualApplyMode) {
      const { applyAmount, ...columnsWithoutApply } = accountingColumns;
      columns = columnsWithoutApply;
    }
    columns = stripIsUtilityColumn(columns);
    if (this.accountingListMode === 'bills') {
      columns = {
        expand: { displayAs: ' ', maxWidth: '5ch', sort: false },
        ...columns
      };
    }
    this.cachedReceiptDisplayedColumns = columns;
    this.cachedReceiptDisplayedColumnsKey = cacheKey;
    return this.cachedReceiptDisplayedColumns;
  }

  get showBillsTableSelections(): boolean {
    return this.embeddedInAccounting && this.accountingListMode === 'bills';
  }

  get showBillsDetailRows(): boolean {
    return this.embeddedInAccounting && this.accountingListMode === 'bills';
  }

  get isShowingDrafts(): boolean {
    return this.embeddedInMaintenance && this.showDrafts;
  }

  get showCreditReportButton(): boolean {
    return this.embeddedInAccounting && this.accountingListMode === 'receipts';
  }

  get showCardOwnerFilter(): boolean {
    if (this.shellContext === 'maintenance') {
      return true;
    }
    return this.embeddedInAccounting && this.accountingListMode === 'receipts';
  }

  get tableData(): ReceiptDisplayList[] {
    return this.isShowingDrafts ? this.draftsDisplay : this.receiptsDisplay;
  }

  get tableColumns(): ColumnSet {
    return this.receiptDisplayedColumns;
  }

  get deleteConfirmTitle(): string {
    return this.isShowingDrafts ? 'Delete Receipt Draft' : 'Delete Receipt';
  }

  get deleteConfirmMessage(): string {
    return this.isShowingDrafts
      ? 'Are you sure you want to delete this receipt draft?'
      : 'Are you sure you want to delete this receipt?';
  }

  get displayRows(): ReceiptDisplayList[] {
    return this.isShowingDrafts ? this.allDraftDisplays : this.allReceipts;
  }

  set displayRows(rows: ReceiptDisplayList[]) {
    if (this.isShowingDrafts) {
      this.allDraftDisplays = rows;
    } else {
      this.allReceipts = rows;
    }
  }

  get tableNoDataMessage(): string {
    return this.isShowingDrafts
      ? 'No receipt drafts'
      : (this.embeddedInAccounting ? 'No bills' : 'No unaccounted receipts');
  }

  get loadingMessage(): string {
    return this.isShowingDrafts ? 'Loading receipt drafts...' : 'Loading receipts...';
  }
  //#endregion

  //#region Utility Methods
  filterRowsByCardOwner(rows: ReceiptDisplayList[]): ReceiptDisplayList[] {
    const selected = this.normalizePersonName(this.selectedCardOwner);
    if (!selected) {
      return rows;
    }
    return rows.filter(row => this.normalizePersonName(row.cardOwner) === selected);
  }

  findUsersMatchingCardOwner(cardOwner: string): UserResponse[] {
    const ownerTokens = this.normalizePersonName(cardOwner).split(' ').filter(token => token.length > 0);
    if (ownerTokens.length === 0) {
      return [];
    }
    return (this.organizationUsers || []).filter(user => {
      if (user.isActive === false) {
        return false;
      }
      const first = this.normalizePersonName(user.firstName);
      const last = this.normalizePersonName(user.lastName);
      if (!first || !last) {
        return false;
      }
      const full = `${first} ${last}`;
      const reverse = `${last} ${first}`;
      const ownerName = ownerTokens.join(' ');
      if (full === ownerName || reverse === ownerName) {
        return true;
      }
      return ownerTokens.includes(first) && ownerTokens.includes(last);
    });
  }

  normalizePersonName(value: string | null | undefined): string {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }

  resolveEmailOfficeId(): number | null {
    const scopedOfficeId = Number(this.officeId ?? 0);
    if (Number.isFinite(scopedOfficeId) && scopedOfficeId > 0) {
      return scopedOfficeId;
    }
    const fromRow = (this.draftsDisplay || []).find(row => Number(row.officeId) > 0);
    if (fromRow) {
      return Number(fromRow.officeId);
    }
    const fromOffice = (this.accountingOffices || []).find(office => Number(office.officeId) > 0);
    return fromOffice ? Number(fromOffice.officeId) : null;
  }

  buildCardOwnerDraftsHtml(cardOwner: string, rows: ReceiptDisplayList[]): string {
    const header = ['Draft', 'Property', 'Work Order', 'Date', 'Amount', 'Vendor', 'Card', 'Card Owner']
      .map(label => `<th>${this.escapeHtml(label)}</th>`)
      .join('');
    const body = rows.map(row => {
      const vendor = typeof row.vendorDisplay === 'string'
        ? row.vendorDisplay
        : (row.vendorDisplay && typeof row.vendorDisplay === 'object' ? row.vendorDisplay.toString() : '') || row.vendorName || '';
      const card = row.bankCardDropdown?.value || row.bankCardDisplayName || '';
      const cells = [
        row.receiptCode,
        row.propertyCode,
        row.workOrderDisplay,
        row.receiptDate,
        row.amountDisplay,
        vendor,
        card,
        row.cardOwner
      ].map(value => `<td>${this.escapeHtml(String(value || ''))}</td>`).join('');
      return `<tr>${cells}</tr>`;
    }).join('');
    return `<div class="card-owner-drafts"><h2>Card charges - ${this.escapeHtml(cardOwner)}</h2><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  buildCardOwnerDraftsStyles(): string {
    return `.card-owner-drafts{font-family:Arial,sans-serif;font-size:11px;color:#111} .card-owner-drafts h2{font-size:16px;margin:0 0 12px} .card-owner-drafts table{width:100%;border-collapse:collapse} .card-owner-drafts th,.card-owner-drafts td{border:1px solid #ccc;padding:6px 8px;text-align:left} .card-owner-drafts th{background:#f3f3f3}`;
  }

  escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'receipts');
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
