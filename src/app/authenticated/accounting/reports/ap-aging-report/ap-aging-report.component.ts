import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, catchError, finalize, firstValueFrom, forkJoin, map, of, Subject, switchMap, take, takeUntil, tap } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { MaterialModule } from '../../../../material.module';
import { CommonService } from '../../../../services/common.service';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { DocumentType } from '../../../documents/models/document-enum';
import { GenerateDocumentFromHtmlDto } from '../../../documents/models/document.model';
import { DocumentReloadService } from '../../../documents/services/document-reload.service';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { BaseDocumentComponent } from '../../../shared/base-document.component';
import { DocumentConfig, DownloadConfig } from '../../../shared/models/base-document.model';
import { OfficeResponse } from '../../../organizations/models/office.model';
import { OfficeService } from '../../../organizations/services/office.service';
import { AccountingOfficeService } from '../../../organizations/services/accounting-office.service';
import { AccountingOfficeResponse } from '../../../organizations/models/accounting-office.model';
import { ContactService } from '../../../contacts/services/contact.service';
import { ContactResponse } from '../../../contacts/models/contact.model';
import { PropertyListResponse, PropertyResponse } from '../../../properties/models/property.model';
import { PropertyService } from '../../../properties/services/property.service';
import { ReceiptResponse } from '../../../maintenance/models/receipt.model';
import { ReceiptComponent } from '../../../maintenance/receipt/receipt.component';
import { ReceiptService } from '../../../maintenance/services/receipt.service';
import { ApAgingBillDetail, ApAgingBucketId, ApAgingDetailReportResult, ApAgingDetailRow, ApAgingDrillDownView, ApAgingReportFilters, ApAgingReportResult, ApAgingVisibleRow, isApAgingJournalEntryReferenceNo } from '../../models/ap-aging-report.model';
import { AccountType, PostingStatus, SourceType, isJournalEntrySourceNavigable } from '../../models/accounting-enum';
import { InvoiceComponent } from '../../invoices/invoice/invoice.component';
import { InvoiceResponse } from '../../models/invoice.model';
import { JournalEntryLineListDisplay, JournalEntryLineSearchResponse } from '../../models/journal-entry.model';
import { ChartOfAccountsService } from '../../services/chart-of-accounts.service';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { InvoiceService } from '../../services/invoice.service';
import { JournalEntrySourceService } from '../../services/journal-entry-source.service';
import { ReportHtmlBuilderService } from '../../services/report-html-builder.service';
import { WorkOrderComponent } from '../../../maintenance/work-order/work-order.component';
import { WorkOrderResponse } from '../../../maintenance/models/work-order.model';
import { WorkOrderService } from '../../../maintenance/services/work-order.service';
import { GeneralLedgerComponent } from '../../general-ledger/general-ledger/general-ledger.component';

@Component({
  selector: 'app-ap-aging-report',
  standalone: true,
  imports: [CommonModule, MaterialModule, ReceiptComponent, InvoiceComponent, WorkOrderComponent, GeneralLedgerComponent],
  templateUrl: './ap-aging-report.component.html',
  styleUrls: ['./ap-aging-report.component.scss', '../financial-report/financial-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApAgingReportComponent extends BaseDocumentComponent implements OnInit, OnDestroy, OnChanges {

  @Input() officeId: number | null = null;
  @Input() reportFilters: ApAgingReportFilters | null = null;
  @Input() refreshTrigger = 0;
  @Input() payableAccountMode: 'standard' | 'owner' = 'standard';
  @Output() drillDownActiveChange = new EventEmitter<boolean>();
  @Output() journalEntriesChanged = new EventEmitter<void>();
  @ViewChild('drillDownReceiptEditor') drillDownReceiptEditor?: ReceiptComponent;
  @ViewChild('drillDownInvoiceEditor') drillDownInvoiceEditor?: InvoiceComponent;

  private formatter = inject(FormatterService);
  private receiptService = inject(ReceiptService);
  private invoiceService = inject(InvoiceService);
  private workOrderService = inject(WorkOrderService);
  private journalEntrySourceService = inject(JournalEntrySourceService);
  private mappingService = inject(MappingService);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private generalLedgerService = inject(GeneralLedgerService);
  private contactService = inject(ContactService);
  private commonService = inject(CommonService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  private reportHtmlBuilder = inject(ReportHtmlBuilderService);
  private documentReloadService = inject(DocumentReloadService);
  private cdr = inject(ChangeDetectorRef);

  accountingOffices: AccountingOfficeResponse[] = [];
  contacts: ContactResponse[] = [];
  override toastr: ToastrService;
  noDataMessage = 'No open payables for the selected filters and as-of date.';
  reportDataLoadKey = 'reportData';

  reportResult: ApAgingReportResult | null = null;
  visibleRows: ApAgingVisibleRow[] = [];
  previewIframeHtml = '';
  previewIframeStyles = '';
  isDownloading = false;
  isSubmitting = false;
  expandedVendorKeys = new Set<string>();
  drillDownView: ApAgingDrillDownView | null = null;
  detailReport: ApAgingDetailReportResult | null = null;
  activeReceiptId: string | null = null;
  activeReceiptOfficeId: number | null = null;
  drillDownReceiptProperty: PropertyResponse | null = null;
  activeInvoiceId: string | null = null;
  activeInvoiceOfficeId: number | null = null;
  activeInvoiceReservationId: string | null = null;
  selectedInvoice: InvoiceResponse | null = null;
  activeWorkOrderId: string | null = null;
  selectedWorkOrder: WorkOrderResponse | null = null;
  drillDownWorkOrderProperty: PropertyResponse | null = null;
  activeJournalEntryId: string | null = null;
  selectedJournalEntryLineId: string | null = null;

  companyName = '';
  organizationId = '';
  offices: OfficeResponse[] = [];
  allStandardApLines: JournalEntryLineSearchResponse[] = [];
  allOwnerApLines: JournalEntryLineSearchResponse[] = [];
  paymentTermsByContactId = new Map<string, number | null>();
  contactNameByContactId = new Map<string, string>();
  propertyCodeByPropertyId = new Map<string, string>();
  ownerIdByPropertyId = new Map<string, string>();
  ownerApLinesLoaded = false;

  detailDisplayedColumns: ColumnSet = {
    name: { displayAs: 'Name', maxWidth: '24ch', sort: false },
    classLabel: { displayAs: 'Property', maxWidth: '12ch', sort: false },
    referenceNo: { displayAs: 'Ref No', maxWidth: '16ch', sort: false, sortType: 'natural' },
    transactionDate: { displayAs: 'Date', maxWidth: '15ch', alignment: 'center', headerAlignment: 'center', sort: false },
    terms: { displayAs: 'Terms', maxWidth: '12ch', sort: false },
    dueDate: { displayAs: 'Due Date', maxWidth: '12ch', alignment: 'center', headerAlignment: 'center', sort: false },
    aging: { displayAs: 'Aging', maxWidth: '10ch', alignment: 'center', headerAlignment: 'center', sort: false },
    openBalance: { displayAs: 'Balance Due', maxWidth: '16ch', alignment: 'right', headerAlignment: 'right', sort: false }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['reportData']));
  destroy$ = new Subject<void>();

  //#region AP-Aging-Report
  ngOnInit(): void {
    this.loadAccountingOffices();
    this.loadContacts();
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.loadOrganization();
    this.loadOffices();
    this.loadPropertyCodes();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const reportFiltersChanged = !!changes['reportFilters']
      && !changes['reportFilters'].firstChange
      && this.hasReportFiltersChanged(changes['reportFilters']);

    if (reportFiltersChanged && !this.isOwnerPayableMode) {
      this.applyReportDisplay();
      this.markViewForCheck();
    }

    const shouldReload =
      (changes['officeId'] && !changes['officeId'].firstChange)
      || reportFiltersChanged
      || (changes['refreshTrigger'] && !changes['refreshTrigger'].firstChange)
      || (changes['payableAccountMode'] && !changes['payableAccountMode'].firstChange);

    if (shouldReload) {
      if (changes['payableAccountMode'] && !changes['payableAccountMode'].firstChange) {
        this.ownerApLinesLoaded = false;
      }
      this.loadReportSourceData();
    }
  }

  ngOnDestroy(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, this.reportDataLoadKey);
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion

  //#region Data Load Methods
  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices || [];
        });
      }
    });
  }

  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
        });
      }
    });
  }

  loadOrganization(): void {
    const cachedOrganization = this.commonService.getOrganizationValue();
    if (cachedOrganization?.name) {
      this.companyName = cachedOrganization.name.trim();
    }

    this.commonService.getOrganization().pipe(takeUntil(this.destroy$)).subscribe(organization => {
      this.companyName = organization?.name?.trim() || '';
      if (!this.isOwnerPayableMode) {
        this.applyReportDisplay();
      }
      this.markViewForCheck();
    });
  }

  loadOffices(): void {
    if (!this.organizationId) {
      this.loadReportSourceData();
      return;
    }

    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe({
          next: offices => {
            this.offices = (offices || []).filter(office => office.organizationId === this.organizationId && office.isActive);
            this.loadReportSourceData();
            this.markViewForCheck();
          },
          error: () => {
            this.offices = [];
            this.loadReportSourceData();
            this.markViewForCheck();
          }
        });
      },
      error: () => {
        this.offices = [];
        this.loadReportSourceData();
        this.markViewForCheck();
      }
    });
  }

  loadPropertyCodes(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: properties => {
            this.propertyCodeByPropertyId = new Map(
              (properties || []).map(property => [property.propertyId, property.propertyCode])
            );
            if (!this.isOwnerPayableMode) {
              this.applyReportDisplay();
            }
            this.markViewForCheck();
          },
          error: () => {
            this.propertyCodeByPropertyId.clear();
            if (!this.isOwnerPayableMode) {
              this.applyReportDisplay();
            }
            this.markViewForCheck();
          }
        });
      },
      error: () => {
        this.propertyCodeByPropertyId.clear();
        if (!this.isOwnerPayableMode) {
          this.applyReportDisplay();
        }
        this.markViewForCheck();
      }
    });
  }

  loadReportSourceData(): void {
    if (this.isOwnerPayableMode) {
      this.loadOwnerApLines();
      return;
    }

    this.loadStandardApLines();
  }

  loadStandardApLines(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, this.reportDataLoadKey);

    const officeIds = this.resolveOfficeIds();
    const asOfDate = this.reportFilters?.asOfDate ?? this.utilityService.formatDateOnlyForApi(new Date());
    if (officeIds.length === 0) {
      this.allStandardApLines = [];
      this.isServiceError = false;
      this.applyReportDisplay();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, this.reportDataLoadKey);
      this.markViewForCheck();
      return;
    }

    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(
      take(1),
      switchMap(() => this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1))),
      switchMap(() => this.contactService.ensureContactsLoaded().pipe(take(1))),
      switchMap(() => {
        const contacts = this.contacts;
        this.contactNameByContactId = this.mappingService.buildContactDisplayNameById(contacts);
        this.paymentTermsByContactId = new Map<string, number | null>(
          contacts
            .map((contact): [string, number | null] => [String(contact.contactId || '').trim(), contact.paymentTermsId ?? null])
            .filter((entry): entry is [string, number | null] => !!entry[0])
        );

        const accountRequests: Array<{ officeId: number; chartOfAccountId: number }> = [];
        officeIds.forEach(officeId => {
          this.resolveStandardApAccountIds(officeId).forEach(chartOfAccountId => {
            accountRequests.push({ officeId, chartOfAccountId });
          });
        });

        if (accountRequests.length === 0) {
          return of([] as JournalEntryLineSearchResponse[]);
        }

        const requests = accountRequests.map(({ officeId, chartOfAccountId }) =>
          this.generalLedgerService.searchJournalEntryLines({
            officeIds: [officeId],
            chartOfAccountId,
            includeUnposted: true,
            includePreStartBills: true,
            startDate: null,
            endDate: asOfDate
          }).pipe(catchError(() => of([] as JournalEntryLineSearchResponse[])))
        );

        return forkJoin(requests).pipe(
          map(results => {
            const seen = new Set<string>();
            return results.flatMap(lines => lines || []).filter(line => {
              const lineId = String(line.journalEntryLineId || '').trim();
              if (!lineId || seen.has(lineId)) {
                return false;
              }
              seen.add(lineId);
              return true;
            });
          })
        );
      }),
      take(1),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, this.reportDataLoadKey))
    ).subscribe({
      next: lines => {
        this.allStandardApLines = lines || [];
        this.isServiceError = false;
        this.applyReportDisplay();
        this.markViewForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.allStandardApLines = [];
        this.paymentTermsByContactId = new Map();
        this.contactNameByContactId = new Map();
        this.isServiceError = true;
        this.reportResult = null;
        const message = typeof error?.error === 'string' ? error.error : 'The AP journal lines could not be loaded. Please try again later, or contact your administrator.';
        this.toastr.error(message, 'AP Aging');
        this.markViewForCheck();
      }
    });
  }

  /** Default A/P from accounting office (vendor payables — not Owner A/P). */
  resolveStandardApAccountIds(officeId: number): number[] {
    const accountIds = new Set<number>();
    const accountingOffice = this.accountingOffices
      .find(office => Number(office.officeId) === officeId);
    const configuredAccountId = Number(accountingOffice?.defaultActPayableAccountId ?? 0);
    if (configuredAccountId > 0) {
      accountIds.add(configuredAccountId);
    }

    if (accountIds.size === 0) {
      const officeAccounts = this.chartOfAccountsService.getChartOfAccountsForOffice(officeId);
      const apAccount = officeAccounts.find(account =>
        Number(account.accountTypeId) === AccountType.AccountsPayable
        && !/owner/i.test((account.name || account.accountNo || '').trim())
      );
      const fallbackAccountId = Number(apAccount?.accountId ?? 0);
      if (fallbackAccountId > 0) {
        accountIds.add(fallbackAccountId);
      }
    }

    return [...accountIds];
  }

  loadOwnerApLines(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, this.reportDataLoadKey);

    const officeIds = this.resolveOfficeIds();
    const asOfDate = this.reportFilters?.asOfDate ?? this.utilityService.formatDateOnlyForApi(new Date());
    if (officeIds.length === 0) {
      this.allOwnerApLines = [];
      this.ownerApLinesLoaded = false;
      this.isServiceError = false;
      this.applyReportDisplay();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, this.reportDataLoadKey);
      this.markViewForCheck();
      return;
    }

    this.ownerApLinesLoaded = false;
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(
      take(1),
      switchMap(() => this.chartOfAccountsService.ensureChartOfAccountsLoaded().pipe(take(1))),
      switchMap(() => this.contactService.ensureContactsLoaded().pipe(take(1))),
      switchMap(() => this.propertyService.ensurePropertyListLoaded().pipe(
        catchError(() => of([] as PropertyListResponse[])),
        tap(properties => {
          this.ownerIdByPropertyId = this.mappingService.buildPropertyPrimaryOwnerIdByPropertyId(properties || []);
        })
      )),
      switchMap(() => {
        const contacts = this.contacts;
        this.contactNameByContactId = this.mappingService.buildContactDisplayNameById(contacts);
        this.paymentTermsByContactId = new Map<string, number | null>(
          contacts
            .map((contact): [string, number | null] => [String(contact.contactId || '').trim(), contact.paymentTermsId ?? null])
            .filter((entry): entry is [string, number | null] => !!entry[0])
        );

        return this.generalLedgerService.searchOwnerApAgingJournalEntryLines({
          officeIds,
          includeUnposted: true,
          endDate: asOfDate
        }).pipe(catchError(() => of([] as JournalEntryLineSearchResponse[])));
      }),
      take(1),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, this.reportDataLoadKey))
    ).subscribe({
      next: lines => {
        this.allOwnerApLines = lines || [];
        this.ownerApLinesLoaded = true;
        this.isServiceError = false;
        this.applyReportDisplay();
        this.markViewForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.allOwnerApLines = [];
        this.ownerApLinesLoaded = false;
        this.ownerIdByPropertyId = new Map();
        this.paymentTermsByContactId = new Map();
        this.contactNameByContactId = new Map();
        this.isServiceError = true;
        this.reportResult = null;
        const message = typeof error?.error === 'string' ? error.error : 'The Owner AP journal lines could not be loaded. Please try again later, or contact your administrator.';
        this.toastr.error(message, 'Owner AP Aging');
        this.markViewForCheck();
      }
    });
  }

  /** Default Owner A/P (accounting office) plus chart account No 2001 when present. */
  resolveOwnerApAccountIds(officeId: number): number[] {
    const accountIds = new Set<number>();

    const accountingOffice = this.accountingOffices
      .find(office => Number(office.officeId) === officeId);
    const configuredAccountId = Number(accountingOffice?.defaultOwnActPayableAccountId ?? 0);
    if (configuredAccountId > 0) {
      accountIds.add(configuredAccountId);
    }

    const officeAccounts = this.chartOfAccountsService.getChartOfAccountsForOffice(officeId);
    officeAccounts.forEach(account => {
      const accountId = Number(account.accountId ?? 0);
      if (accountId <= 0) {
        return;
      }

      const accountNo = String(account.accountNo || '').trim().replace(/^0+/, '');
      if (accountNo === '2001') {
        accountIds.add(accountId);
      }
    });

    if (accountIds.size === 0) {
      const ownerApAccount = officeAccounts.find(account =>
        Number(account.accountTypeId) === AccountType.AccountsPayable
        && /owner/i.test((account.name || account.accountNo || '').trim())
      );
      const fallbackAccountId = Number(ownerApAccount?.accountId ?? 0);
      if (fallbackAccountId > 0) {
        accountIds.add(fallbackAccountId);
      }
    }

    return [...accountIds];
  }
  //#endregion

  //#region Report Display Methods
  applyReportDisplay(): void {
    if (this.isOwnerPayableMode && !this.ownerApLinesLoaded) {
      return;
    }

    try {
      const asOfDate = this.reportFilters?.asOfDate ?? this.utilityService.formatDateOnlyForApi(new Date());
      this.noDataMessage = this.emptyPayablesMessage;
      this.reportResult = this.isOwnerPayableMode
        ? this.mappingService.buildOwnerApAgingReport({
          lines: this.allOwnerApLines,
          propertyCodeByPropertyId: this.propertyCodeByPropertyId,
          ownerIdByPropertyId: this.ownerIdByPropertyId,
          officeNameByOfficeId: this.buildOfficeNameByOfficeId(),
          paymentTermsByContactId: this.paymentTermsByContactId,
          contactNameByContactId: this.contactNameByContactId,
          asOfDate,
          intervalDays: this.reportFilters?.intervalDays ?? 30,
          throughDays: this.reportFilters?.throughDays !== undefined ? this.reportFilters.throughDays : 90,
          sortBy: this.reportFilters?.sortBy ?? 'default',
          companyName: this.companyName,
          officeName: this.displayOfficeName,
          reportTitle: this.reportDisplayTitle
        })
        : this.mappingService.buildApAgingReport({
          lines: this.allStandardApLines,
          propertyCodeByPropertyId: this.propertyCodeByPropertyId,
          contactNameByContactId: this.contactNameByContactId,
          paymentTermsByContactId: this.paymentTermsByContactId,
          asOfDate,
          intervalDays: this.reportFilters?.intervalDays ?? 30,
          throughDays: this.reportFilters?.throughDays !== undefined ? this.reportFilters.throughDays : 90,
          sortBy: this.reportFilters?.sortBy ?? 'default',
          companyName: this.companyName,
          officeName: this.displayOfficeName,
          reportTitle: this.reportDisplayTitle
        });
      this.initializeExpandedVendors();
      this.rebuildVisibleRows();
      this.isServiceError = false;
      this.refreshPrintableHtml();
      this.refreshDrillDownViewFromReport();
    } catch (error) {
      console.error('AP Aging - error building report display:', error);
      this.isServiceError = true;
      this.reportResult = null;
      this.visibleRows = [];
      this.clearPrintableHtml();
    }
  }

  formatBucketAmount(amount: number | null | undefined): string {
    return this.formatter.currency(Number(amount || 0));
  }

  formatDetailAmount(amount: number | null | undefined): string {
    if (amount == null) {
      return '';
    }
    return this.formatter.currency(amount);
  }

  formatDetailDate(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    return this.formatter.formatDateTimeOffsetAsDateOnly(value) || '';
  }

  hasBucketAmount(source: Record<ApAgingBucketId, number>, bucketId: ApAgingBucketId): boolean {
    return Math.abs(Number(source[bucketId] || 0)) > 0.005;
  }

  hasPositiveAmount(amount: number | null | undefined): boolean {
    return Math.abs(Number(amount || 0)) > 0.005;
  }
  //#endregion

  //#region Expand All Methods
  initializeExpandedVendors(): void {
    if (this.isOwnerPayableMode) {
      this.expandedVendorKeys = new Set((this.reportResult?.officeRows || []).map(row => row.officeKey));
      return;
    }

    this.expandedVendorKeys = new Set((this.reportResult?.vendorRows || []).map(row => row.vendorKey));
  }

  rebuildVisibleRows(): void {
    if (this.isOwnerPayableMode) {
      this.rebuildOwnerApVisibleRows();
      return;
    }

    const rows: ApAgingVisibleRow[] = [];
    (this.reportResult?.vendorRows || []).forEach(vendorRow => {
      const propertyRows = vendorRow.propertyRows ?? [];
      const expandable = propertyRows.length > 0;
      const expanded = expandable && this.expandedVendorKeys.has(vendorRow.vendorKey);

      rows.push({
        rowId: `vendor:${vendorRow.vendorKey}`,
        label: vendorRow.vendorLabel,
        kind: 'vendor',
        vendorKey: vendorRow.vendorKey,
        propertyKey: null,
        bucketAmounts: vendorRow.bucketAmounts,
        total: vendorRow.total,
        depth: 0,
        expandable,
        expanded
      });

      if (!expanded) {
        return;
      }

      vendorRow.propertyRows?.forEach(propertyRow => {
        rows.push({
          rowId: `property:${vendorRow.vendorKey}:${propertyRow.propertyKey}`,
          label: propertyRow.propertyLabel,
          kind: 'property',
          vendorKey: vendorRow.vendorKey,
          propertyKey: propertyRow.propertyKey,
          bucketAmounts: propertyRow.bucketAmounts,
          total: propertyRow.total,
          depth: 1,
          expandable: false,
          expanded: false
        });
      });

    });

    this.visibleRows = rows;
  }

  rebuildOwnerApVisibleRows(): void {
    const rows: ApAgingVisibleRow[] = [];
    (this.reportResult?.officeRows || []).forEach(officeRow => {
      const propertyOwnerCount = (officeRow.vendorRows || []).reduce(
        (count, propertyRow) => count + (propertyRow.propertyRows?.length || 0),
        0
      );
      const expandable = propertyOwnerCount > 0;
      const expanded = expandable && this.expandedVendorKeys.has(officeRow.officeKey);

      rows.push({
        rowId: officeRow.officeKey,
        label: officeRow.officeName,
        secondaryLabel: null,
        kind: 'office',
        officeId: officeRow.officeId,
        officeKey: officeRow.officeKey,
        vendorKey: officeRow.officeKey,
        propertyKey: null,
        bucketAmounts: officeRow.bucketAmounts,
        total: officeRow.total,
        depth: 0,
        expandable,
        expanded
      });

      if (!expanded) {
        return;
      }

      officeRow.vendorRows.forEach(propertyRow => {
        (propertyRow.propertyRows ?? []).forEach(ownerRow => {
          rows.push({
            rowId: `owner-ap:${officeRow.officeId}:${propertyRow.vendorKey}:${ownerRow.propertyKey}`,
            label: propertyRow.vendorLabel,
            secondaryLabel: ownerRow.propertyLabel,
            kind: 'property',
            officeId: officeRow.officeId,
            officeKey: officeRow.officeKey,
            vendorKey: propertyRow.vendorKey,
            propertyKey: ownerRow.propertyKey,
            bucketAmounts: ownerRow.bucketAmounts,
            total: ownerRow.total,
            depth: 1,
            expandable: false,
            expanded: false
          });
        });
      });
    });

    this.visibleRows = rows;
  }

  toggleVendorExpansion(vendorKey: string): void {
    if (this.expandedVendorKeys.has(vendorKey)) {
      this.expandedVendorKeys.delete(vendorKey);
    } else {
      this.expandedVendorKeys.add(vendorKey);
    }
    this.rebuildVisibleRows();
    this.markViewForCheck();
  }

  toggleExpandAll(): void {
    if (this.isAllExpanded) {
      this.expandedVendorKeys.clear();
    } else {
      this.initializeExpandedVendors();
    }
    this.rebuildVisibleRows();
    this.markViewForCheck();
  }

  get isAllExpanded(): boolean {
    if (this.isOwnerPayableMode) {
      const officeKeys = (this.reportResult?.officeRows || []).map(row => row.officeKey);
      return officeKeys.length > 0 && officeKeys.every(officeKey => this.expandedVendorKeys.has(officeKey));
    }

    const vendorKeys = (this.reportResult?.vendorRows || []).map(row => row.vendorKey);
    return vendorKeys.length > 0 && vendorKeys.every(vendorKey => this.expandedVendorKeys.has(vendorKey));
  }

  getExpandAllIcon(): string {
    return this.isAllExpanded ? 'expand_less' : 'expand_more';
  }

  getRowExpandIcon(row: ApAgingVisibleRow): string {
    return row.expanded ? 'expand_less' : 'expand_more';
  }
  //#endregion

  //#region Drill-Down
  /** Only users with General Ledger access can change a journal entry opened from a report. */
  get canEditJournalEntries(): boolean {
    return this.authService.hasAccountingFullAccess();
  }

  openDrillDown(
    vendorKey: string | null,
    bucketId: ApAgingBucketId | null,
    propertyKey: string | null = null,
    officeId: number | null = null
  ): void {
    if (!this.reportResult) {
      return;
    }

    const bills = this.filterDrillDownBills(vendorKey, bucketId, propertyKey, officeId);
    if (bills.length === 0) {
      return;
    }

    const vendorRow = vendorKey
      ? this.reportResult.vendorRows.find(row => row.vendorKey === vendorKey)
      : null;
    const ownerLabel = propertyKey
      ? vendorRow?.propertyRows.find(row => row.propertyKey === propertyKey)?.propertyLabel
      : null;
    const propertyLabel = vendorRow?.vendorLabel || vendorKey || null;
    const officeLabel = officeId != null
      ? (this.reportResult.officeRows || []).find(row => row.officeId === officeId)?.officeName
        || this.offices.find(office => office.officeId === officeId)?.name
        || `Office ${officeId}`
      : null;
    const vendorLabel = vendorRow?.vendorLabel || vendorKey || (this.isOwnerPayableMode ? 'All Properties' : 'All Vendors');
    const title = this.isOwnerPayableMode
      ? (ownerLabel || propertyLabel || officeLabel || vendorLabel)
      : (ownerLabel || vendorLabel);
    const bucketLabel = bucketId
      ? this.reportResult.bucketColumns.find(column => column.id === bucketId)?.label || bucketId
      : 'All Buckets';

    this.drillDownView = {
      title,
      subtitle: `${bucketLabel} · ${this.reportResult.periodLabel}`,
      officeId,
      vendorKey,
      propertyKey,
      bucketId,
      bills
    };
    this.refreshDetailReport();
    this.drillDownActiveChange.emit(true);
    this.markViewForCheck();
  }

  openDrillDownFromRow(row: ApAgingVisibleRow, bucketId: ApAgingBucketId | null): void {
    if (bucketId != null) {
      if (!this.hasBucketAmount(row.bucketAmounts, bucketId)) {
        return;
      }
    } else if (!this.hasPositiveAmount(row.total)) {
      return;
    }

    this.openDrillDown(
      row.kind === 'office' ? null : row.vendorKey,
      bucketId,
      row.propertyKey,
      row.officeId ?? null
    );
  }

  closeDrillDown(): void {
    this.closeReceiptDetail();
    this.closeInvoiceDetail();
    this.closeWorkOrderDetail();
    this.closeJournalEntryDetail();
    this.drillDownView = null;
    this.detailReport = null;
    this.drillDownActiveChange.emit(false);
    this.markViewForCheck();
  }

  drillDownBack(): void {
    if (this.activeReceiptId) {
      this.closeReceiptDetail();
      this.loadReportSourceData();
      return;
    }

    if (this.activeInvoiceId) {
      this.closeInvoiceDetail();
      this.loadReportSourceData();
      return;
    }

    if (this.activeWorkOrderId) {
      this.closeWorkOrderDetail();
      this.loadReportSourceData();
      return;
    }

    if (this.activeJournalEntryId) {
      this.closeJournalEntryDetail();
      return;
    }

    this.closeDrillDown();
  }

  onDetailRowClick(row: ApAgingDetailRow): void {
    if (row.kind !== 'transaction') {
      return;
    }

    this.openOwnerSourceDocument(row);
  }

  filterDrillDownBills(
    vendorKey: string | null,
    bucketId: ApAgingBucketId | null,
    propertyKey: string | null = null,
    officeId: number | null = null
  ): ApAgingBillDetail[] {
    if (!this.reportResult) {
      return [];
    }

    return this.reportResult.billDetails.filter(bill => {
      if (this.isOwnerPayableMode) {
        if (officeId != null && Number(bill.officeId) !== officeId) {
          return false;
        }
        if (propertyKey) {
          if (vendorKey && bill.propertyKey !== vendorKey) {
            return false;
          }
          if (bill.vendorKey !== propertyKey) {
            return false;
          }
        } else if (vendorKey && bill.propertyKey !== vendorKey) {
          return false;
        }
      } else {
        if (vendorKey && bill.vendorKey !== vendorKey) {
          return false;
        }
        if (propertyKey && bill.propertyKey !== propertyKey) {
          return false;
        }
      }
      if (bucketId && bill.bucketId !== bucketId) {
        return false;
      }
      return true;
    });
  }

  refreshDrillDownViewFromReport(): void {
    if (!this.drillDownView || !this.reportResult) {
      return;
    }

    const bills = this.filterDrillDownBills(
      this.drillDownView.vendorKey,
      this.drillDownView.bucketId,
      this.drillDownView.propertyKey,
      this.drillDownView.officeId
    );

    if (bills.length === 0) {
      this.closeDrillDown();
      return;
    }

    this.drillDownView = {
      ...this.drillDownView,
      bills
    };
    this.refreshDetailReport();
  }

  refreshDetailReport(): void {
    if (!this.drillDownView || !this.reportResult) {
      this.detailReport = null;
      return;
    }

    const asOfDate = this.reportFilters?.asOfDate ?? this.utilityService.formatDateOnlyForApi(new Date());
    if (this.isOwnerPayableMode) {
      this.detailReport = this.mappingService.buildOwnerApAgingDetailReport({
        billDetails: this.drillDownView.bills,
        asOfDate,
        bucketColumns: this.reportResult.bucketColumns,
        bucketFilter: this.drillDownView.bucketId,
        scopeLabel: this.drillDownView.title,
        companyName: this.companyName,
        officeName: this.displayOfficeName
      });
      return;
    }

    this.detailReport = this.mappingService.buildStandardApAgingJeDetailReport({
      billDetails: this.drillDownView.bills,
      asOfDate,
      bucketColumns: this.reportResult.bucketColumns,
      bucketFilter: this.drillDownView.bucketId,
      scopeLabel: this.drillDownView.title,
      companyName: this.companyName,
      officeName: this.displayOfficeName
    });
  }

  openReceiptDetail(receipt: ReceiptResponse | null): void {
    if (!receipt) {
      return;
    }

    const propertyId = (receipt.propertyIds?.[0] || '').trim();
    if (propertyId) {
      this.propertyService.getPropertyByGuid(propertyId).pipe(take(1)).subscribe({
        next: property => this.setActiveReceipt(receipt, property),
        error: () => this.setActiveReceipt(receipt, this.buildReceiptPropertyStub(receipt))
      });
      return;
    }

    this.setActiveReceipt(receipt, this.buildReceiptPropertyStub(receipt));
  }

  closeReceiptDetail(): void {
    this.activeReceiptId = null;
    this.activeReceiptOfficeId = null;
    this.drillDownReceiptProperty = null;
    this.markViewForCheck();
  }

  closeInvoiceDetail(): void {
    this.activeInvoiceId = null;
    this.activeInvoiceOfficeId = null;
    this.activeInvoiceReservationId = null;
    this.selectedInvoice = null;
    this.markViewForCheck();
  }

  closeWorkOrderDetail(): void {
    this.activeWorkOrderId = null;
    this.selectedWorkOrder = null;
    this.drillDownWorkOrderProperty = null;
    this.markViewForCheck();
  }

  onReceiptSaved(): void {
    this.closeReceiptDetail();
    this.journalEntriesChanged.emit();
    this.loadReportSourceData();
  }

  onInvoiceSaved(): void {
    this.closeInvoiceDetail();
    this.journalEntriesChanged.emit();
    this.loadReportSourceData();
  }

  onWorkOrderSaved(): void {
    this.closeWorkOrderDetail();
    this.journalEntriesChanged.emit();
    this.loadReportSourceData();
  }

  isDetailRowClickable(row: ApAgingDetailRow): boolean {
    if (row.kind !== 'transaction' || !(row.referenceNo || '').trim()) {
      return false;
    }

    return isJournalEntrySourceNavigable(row.sourceTypeId)
      || row.sourceTypeId === SourceType.WorkOrder
      || isApAgingJournalEntryReferenceNo(row.referenceNo)
      || !!(row.journalEntryId || '').trim()
      || /^WO/i.test(row.referenceNo || '')
      || /^RC/i.test(row.referenceNo || '')
      || /^R-\d+/i.test(row.referenceNo || '');
  }

  isDetailRefNoLinkable(row: ApAgingDetailRow): boolean {
    return this.isDetailRowClickable(row);
  }

  onDetailRefNoClick(row: ApAgingDetailRow, event: Event): void {
    event.stopPropagation();
    this.onDetailRowClick(row);
  }

  openOwnerSourceDocument(row: ApAgingDetailRow): void {
    const referenceNo = (row.referenceNo || '').trim();
    if (!referenceNo) {
      return;
    }

    if (isApAgingJournalEntryReferenceNo(referenceNo) || (row.journalEntryId || '').trim()) {
      this.openJournalEntryDetail(row);
      return;
    }

    if (row.sourceTypeId === SourceType.WorkOrder && (row.sourceId || '').trim()) {
      this.openWorkOrderById(row.sourceId!.trim(), row);
      return;
    }

    if (isJournalEntrySourceNavigable(row.sourceTypeId) && (row.sourceId || '').trim()) {
      const sourceRow: JournalEntryLineListDisplay = {
        journalEntryLineId: '',
        journalEntryId: '',
        officeId: Number(row.officeId) || 0,
        transactionDate: row.transactionDate || '',
        journalEntryCode: '',
        source: '',
        sourceTypeId: row.sourceTypeId,
        sourceId: row.sourceId,
        sourceLinkable: true,
        propertyId: null,
        propertyCode: '',
        reservationId: row.reservationId ?? null,
        reservationCode: '',
        contactId: null,
        contactName: '',
        chartOfAccountId: 0,
        account: '',
        description: '',
        journalEntryMemo: '',
        isCleared: false,
        debit: '',
        credit: '',
        balance: '',
        debitValue: 0,
        creditValue: 0,
        balanceValue: 0,
        postingStatusId: PostingStatus.Posted,
        sortDateValue: 0
      };

      this.journalEntrySourceService.resolveSource(sourceRow).pipe(take(1)).subscribe({
        next: target => {
          if (target?.kind === 'invoice' && target.invoice?.invoiceId) {
            this.openInvoiceDetail(target.invoice);
            return;
          }

          if (target?.kind === 'receipt' && target.receipt?.receiptId) {
            this.openReceiptDetail(target.receipt);
            return;
          }

          this.resolveOwnerSourceByCode(row);
        },
        error: () => this.resolveOwnerSourceByCode(row)
      });
      return;
    }

    this.resolveOwnerSourceByCode(row);
  }

  resolveOwnerSourceByCode(row: ApAgingDetailRow): void {
    const referenceNo = (row.referenceNo || '').trim();
    const officeId = Number(row.officeId) || 0;
    const officeIds = officeId > 0 ? [officeId] : this.resolveOfficeIds();

    if (/^WO/i.test(referenceNo)) {
      if (officeIds.length === 0) {
        this.toastr.error('The work order could not be opened because it has no office.', 'Owner AP Aging');
        return;
      }

      this.workOrderService.searchWorkOrders({
        officeIds,
        isActive: null,
        startDate: null,
        endDate: null
      }).pipe(take(1)).subscribe({
        next: workOrders => {
          const matched = (workOrders || []).find(workOrder =>
            (workOrder.workOrderCode || '').trim().toLowerCase() === referenceNo.toLowerCase()
          );
          if (!matched?.workOrderId) {
            this.toastr.error('The work order could not be found.', 'Owner AP Aging');
            return;
          }
          this.openWorkOrderDetail(matched);
        },
        error: () => this.toastr.error('The work order could not be found.', 'Owner AP Aging')
      });
      return;
    }

    if (/^RC/i.test(referenceNo)) {
      this.receiptService.searchReceipts({
        officeIds,
        includeInactive: true,
        startDate: null,
        endDate: null,
        receiptKind: 1
      }).pipe(take(1)).subscribe({
        next: receipts => {
          const matched = (receipts || []).find(receipt =>
            (receipt.receiptCode || '').trim().toLowerCase() === referenceNo.toLowerCase()
            || (receipt.billNumber || '').trim().toLowerCase() === referenceNo.toLowerCase()
          );
          if (!matched?.receiptId) {
            this.toastr.error('The receipt could not be found.', 'Owner AP Aging');
            return;
          }
          this.openReceiptDetail(matched);
        },
        error: () => this.toastr.error('The receipt could not be found.', 'Owner AP Aging')
      });
      return;
    }

    if (/^R-\d+/i.test(referenceNo)) {
      if (officeIds.length === 0) {
        this.toastr.error('The invoice could not be opened because it has no office.', 'Owner AP Aging');
        return;
      }

      this.invoiceService.getInvoiceByCode(referenceNo, officeIds).pipe(take(1)).subscribe({
        next: invoice => {
          if (!invoice?.invoiceId) {
            this.toastr.error('The invoice could not be found.', 'Owner AP Aging');
            return;
          }
          this.openInvoiceDetail(invoice);
        },
        error: () => this.toastr.error('The invoice could not be found.', 'Owner AP Aging')
      });
      return;
    }

    if (isApAgingJournalEntryReferenceNo(referenceNo)) {
      this.openJournalEntryDetail(row);
      return;
    }

    this.toastr.error('The supporting document could not be opened.', this.detailReportToastTitle);
  }

  get detailReportToastTitle(): string {
    return this.isOwnerPayableMode ? 'Owner AP Aging' : 'AP Aging';
  }

  openJournalEntryDetail(row: ApAgingDetailRow): void {
    const journalEntryLineId = (row.journalEntryLineId || '').trim() || null;
    const journalEntryId = (row.journalEntryId || '').trim();
    const referenceNo = (row.referenceNo || '').trim();

    if (journalEntryId) {
      this.setActiveJournalEntry(journalEntryId, journalEntryLineId);
      return;
    }

    if (!isApAgingJournalEntryReferenceNo(referenceNo)) {
      return;
    }

    this.generalLedgerService.getJournalEntryByCode(referenceNo).pipe(take(1)).subscribe({
      next: journalEntry => {
        if (!journalEntry?.journalEntryId) {
          this.toastr.error('The journal entry could not be found.', this.detailReportToastTitle);
          return;
        }
        this.setActiveJournalEntry(journalEntry.journalEntryId, journalEntryLineId);
      },
      error: () => this.toastr.error('The journal entry could not be found.', this.detailReportToastTitle)
    });
  }

  setActiveJournalEntry(journalEntryId: string, journalEntryLineId: string | null): void {
    this.closeReceiptDetail();
    this.closeInvoiceDetail();
    this.closeWorkOrderDetail();
    this.activeJournalEntryId = journalEntryId;
    this.selectedJournalEntryLineId = journalEntryLineId;
    this.drillDownActiveChange.emit(true);
    this.markViewForCheck();
  }

  closeJournalEntryDetail(): void {
    if (!this.activeJournalEntryId) {
      return;
    }

    this.activeJournalEntryId = null;
    this.selectedJournalEntryLineId = null;
    this.markViewForCheck();
  }

  onJournalEntrySaved(): void {
    this.closeJournalEntryDetail();
    this.journalEntriesChanged.emit();
    this.loadReportSourceData();
  }

  openWorkOrderById(workOrderId: string, row: ApAgingDetailRow): void {
    this.workOrderService.getWorkOrderById(workOrderId).pipe(take(1)).subscribe({
      next: workOrder => {
        if (!workOrder?.workOrderId) {
          this.resolveOwnerSourceByCode(row);
          return;
        }
        this.openWorkOrderDetail(workOrder);
      },
      error: () => this.resolveOwnerSourceByCode(row)
    });
  }

  openWorkOrderDetail(workOrder: WorkOrderResponse): void {
    this.closeReceiptDetail();
    this.closeInvoiceDetail();
    this.closeJournalEntryDetail();
    this.selectedWorkOrder = workOrder;
    this.activeWorkOrderId = workOrder.workOrderId;
    const propertyId = (workOrder.propertyId || '').trim();
    this.drillDownWorkOrderProperty = propertyId
      ? this.buildWorkOrderPropertyStub(workOrder)
      : null;
    this.drillDownActiveChange.emit(true);
    this.markViewForCheck();
  }

  openInvoiceDetail(invoice: InvoiceResponse): void {
    this.closeReceiptDetail();
    this.closeWorkOrderDetail();
    this.closeJournalEntryDetail();
    this.selectedInvoice = invoice;
    this.activeInvoiceId = invoice.invoiceId;
    this.activeInvoiceOfficeId = invoice.officeId ?? null;
    this.activeInvoiceReservationId = invoice.reservationId ?? null;
    this.drillDownActiveChange.emit(true);
    this.markViewForCheck();
  }

setActiveReceipt(receipt: ReceiptResponse, property: PropertyResponse | null): void {
    this.closeInvoiceDetail();
    this.closeWorkOrderDetail();
    this.closeJournalEntryDetail();
    this.activeReceiptId = receipt.receiptId;
    this.activeReceiptOfficeId = receipt.officeId;
    this.drillDownReceiptProperty = property;
    this.drillDownActiveChange.emit(true);
    this.markViewForCheck();
  }

buildReceiptPropertyStub(receipt: ReceiptResponse): PropertyResponse {
    return {
      propertyId: receipt.propertyIds?.[0] || '',
      organizationId: this.organizationId,
      propertyCode: this.propertyCodeByPropertyId.get(receipt.propertyIds?.[0] || '') || '',
      officeId: receipt.officeId,
      officeName: receipt.officeName,
      isActive: true
    } as PropertyResponse;
  }

buildWorkOrderPropertyStub(workOrder: WorkOrderResponse): PropertyResponse {
    const propertyId = (workOrder.propertyId || '').trim();
    return {
      propertyId,
      organizationId: this.organizationId,
      propertyCode: this.propertyCodeByPropertyId.get(propertyId) || '',
      officeId: workOrder.officeId,
      isActive: true
    } as PropertyResponse;
  }
  //#endregion

  //#region Get Methods
  get displayOfficeName(): string {
    if (this.officeId == null) {
      return 'All Offices';
    }
    return this.offices.find(office => office.officeId === this.officeId)?.name || '';
  }

  get entityLineLabel(): string {
    return this.mappingService.buildReportEntityLine(this.companyName, this.displayOfficeName);
  }

  get shellReportTitle(): string {
    return this.reportResult?.reportTitle?.trim() || (this.isOwnerPayableMode ? 'Owner A/P Aging' : 'AP Aging');
  }

  get shellReportEntityLine(): string {
    return this.reportResult?.entityLineLabel?.trim() || this.entityLineLabel;
  }

  get shellReportPeriodLine(): string {
    return this.reportResult?.periodLabel?.trim() || '';
  }

  get canUseReportDocuments(): boolean {
    return true;
  }

  override onPrint(): void {
    super.onPrint('No AP aging report is available to print.');
  }

  override async onDownload(): Promise<void> {
    const downloadConfig: DownloadConfig = {
      fileName: this.buildReportFileName(),
      documentType: this.resolveReportDocumentType(),
      noPreviewMessage: 'No AP aging report is available to download.',
      noSelectionMessage: 'Please select an office and try again.'
    };
    await super.onDownload(downloadConfig);
  }

  exportReportToExcel(): void {
    if (!this.canUseReportDocuments || !this.reportResult) {
      this.toastr.warning('There is no AP aging report to export.', 'No Preview');
      return;
    }

    const printableDocument = this.mappingService.mapApAgingReportToPrintableDocument(this.reportResult);
    this.documentExportService.exportExcelTableDocument(printableDocument, this.buildReportFileName());
  }

  async saveReportDocument(): Promise<void> {
    if (!this.canUseReportDocuments) {
      this.toastr.warning('There is no AP aging report to save.', 'No Preview');
      return;
    }

    this.isSubmitting = true;
    this.markViewForCheck();
    try {
      const config = this.getDocumentConfig();
      if (!config.organizationId || !config.selectedOfficeId) {
        this.toastr.warning('Please select an office and try again.', 'Missing Data');
        return;
      }

      const htmlWithStyles = this.documentHtmlService.getPdfHtmlWithStyles(
        config.previewIframeHtml,
        config.previewIframeStyles
      );

      const generateDto: GenerateDocumentFromHtmlDto = {
        htmlContent: htmlWithStyles,
        organizationId: config.organizationId,
        officeId: config.selectedOfficeId,
        officeName: config.selectedOfficeName || '',
        propertyId: null,
        reservationId: null,
        documentTypeId: Number(this.resolveReportDocumentType()),
        fileName: this.buildReportFileName(),
        generatePdf: true
      };

      await firstValueFrom(this.documentService.generate(generateDto).pipe(take(1)));
      this.toastr.success('Document generated successfully', 'Success');
      this.documentReloadService.triggerReload();
    } catch (error) {
      const detail = this.utilityService.extractApiErrorMessage(error);
      this.toastr.error(
        detail ? `The document could not be created. ${detail}` : 'The document could not be created. Please try again later, or contact your administrator.',
        'Error'
      );
    } finally {
      this.isSubmitting = false;
      this.markViewForCheck();
    }
  }

  getDocumentConfig(): DocumentConfig {
    return {
      previewIframeHtml: this.previewIframeHtml,
      previewIframeStyles: this.previewIframeStyles,
      organizationId: this.organizationId || null,
      selectedOfficeId: this.resolveDocumentOfficeId(),
      selectedOfficeName: this.displayOfficeName,
      propertyId: null,
      selectedReservationId: null,
      isDownloading: this.isDownloading
    };
  }

  setDownloading(value: boolean): void {
    this.isDownloading = value;
    this.markViewForCheck();
  }

buildReportFileName(): string {
    const officeSegment = this.utilityService.sanitizeFileNameSegment(this.displayOfficeName || 'Office');
    const dateStamp = this.utilityService.sanitizeFileNameSegment(
      this.reportFilters?.asOfDate || this.utilityService.todayAsCalendarDateString()
    );
    const reportSegment = this.isOwnerPayableMode ? 'OwnerApAging' : 'ApAging';
    return `${officeSegment}_${reportSegment}_${dateStamp}.pdf`;
  }

  resolveReportDocumentType(): DocumentType {
    return this.isOwnerPayableMode ? DocumentType.OwnerApAging : DocumentType.ApAging;
  }

resolveDocumentOfficeId(): number | null {
    if (this.officeId != null && this.officeId > 0) {
      return this.officeId;
    }
    if (this.offices.length === 1) {
      return this.offices[0].officeId;
    }
    return null;
  }

  refreshPrintableHtml(): void {
    const hasOwnerApRows = (this.reportResult?.officeRows?.length ?? 0) > 0;
    const hasStandardRows = (this.reportResult?.vendorRows.length ?? 0) > 0;
    if (!this.reportResult || (this.isOwnerPayableMode ? !hasOwnerApRows : !hasStandardRows)) {
      this.clearPrintableHtml();
      return;
    }

    const printableDocument = this.mappingService.mapApAgingReportToPrintableDocument(this.reportResult);
    const preview = this.reportHtmlBuilder.buildPreviewContent(printableDocument);
    this.previewIframeHtml = preview.previewIframeHtml;
    this.previewIframeStyles = preview.previewIframeStyles;
  }

clearPrintableHtml(): void {
    this.previewIframeHtml = '';
    this.previewIframeStyles = '';
  }

  get hasMultipleAmountColumns(): boolean {
    return ((this.reportResult?.bucketColumns.length ?? 0) + 1) > 1;
  }

  /** Multi-column panels size to content and cap at the viewport. */
  get panelMaxWidthCss(): string {
    return this.hasMultipleAmountColumns ? '100%' : '48rem';
  }

  get detailPanelMaxWidthCss(): string {
    return 'min(100%, 96rem)';
  }

  get detailColumnNames(): string[] {
    return Object.keys(this.detailDisplayedColumns);
  }

  getDetailColumnStyle(columnKey: string): { width?: string; minWidth?: string; maxWidth?: string } | null {
    const maxWidth = this.detailDisplayedColumns[columnKey]?.maxWidth;
    if (!maxWidth || maxWidth === 'auto') {
      return null;
    }

    // Floor only so headers/values can grow without clipping titles.
    return { minWidth: maxWidth };
  }

  isDetailAmountColumn(columnKey: string): boolean {
    const column = this.detailDisplayedColumns[columnKey];
    return column?.alignment === 'right' || column?.headerAlignment === 'right';
  }

  getDetailHeaderAlign(columnKey: string): string | null {
    const column = this.detailDisplayedColumns[columnKey];
    return column?.headerAlignment || column?.alignment || null;
  }

  getDetailCellAlign(columnKey: string): string | null {
    return this.detailDisplayedColumns[columnKey]?.alignment || null;
  }

  getDetailCellDisplay(row: ApAgingDetailRow, columnKey: string): string {
    switch (columnKey) {
      case 'transactionType':
        return row.transactionType || '';
      case 'transactionDate':
        return this.formatDetailDate(row.transactionDate);
      case 'num':
        return row.num || '';
      case 'referenceNo':
        return row.referenceNo || '-';
      case 'name':
        return row.name || '';
      case 'terms':
        return row.terms || '-';
      case 'dueDate':
        return this.formatDetailDate(row.dueDate);
      case 'classLabel':
        return row.classLabel || '-';
      case 'aging':
        return row.aging == null ? '' : String(row.aging);
      case 'openBalance':
        return this.formatDetailAmount(row.openBalance);
      default:
        return '';
    }
  }

  get isOwnerPayableMode(): boolean {
    return this.payableAccountMode === 'owner';
  }

  get reportDisplayTitle(): string {
    return this.isOwnerPayableMode ? 'Owner AP Aging Summary' : 'A/P Aging Summary';
  }

  get emptyPayablesMessage(): string {
    return this.isOwnerPayableMode
      ? 'No open owner AP balances for the selected filters and as-of date.'
      : 'No open payables for the selected filters and as-of date.';
  }
  //#endregion

  //#region Utility Methods
  resolveOfficeIds(): number[] {
    if (this.officeId != null && this.officeId > 0) {
      return [this.officeId];
    }
    return (this.offices || []).map(office => office.officeId).filter(id => id > 0);
  }

  buildOfficeNameByOfficeId(): Map<number, string> {
    const namesByOfficeId = new Map<number, string>();
    (this.offices || []).forEach(office => {
      if (office.officeId > 0) {
        namesByOfficeId.set(office.officeId, (office.name || '').trim());
      }
    });
    return namesByOfficeId;
  }

  hasReportFiltersChanged(change: { previousValue: unknown; currentValue: unknown }): boolean {
    const previous = change.previousValue as ApAgingReportFilters | null;
    const current = change.currentValue as ApAgingReportFilters | null;
    return previous?.asOfDate !== current?.asOfDate
      || previous?.datePreset !== current?.datePreset
      || previous?.intervalDays !== current?.intervalDays
      || previous?.throughDays !== current?.throughDays
      || previous?.sortBy !== current?.sortBy;
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  //#endregion
}
