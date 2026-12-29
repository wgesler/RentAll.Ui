import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { BehaviorSubject, Subject, Subscription, finalize, map, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { AccountingOfficeService } from '../../../organizations/services/accounting-office.service';
import { AccountingOfficeResponse } from '../../../organizations/models/accounting-office.model';
import { DataTableComponent } from '../../../shared/data-table/data-table.component';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { PaymentIntegrationType } from '../../models/accounting-enum';
import { NumberAchReturnStatusLegend, NumberSettlementStatusLegend, NumberTransactionStatusLegend, PaymentGatewayReportKind, PaymentGatewayReportMaxDays, PaymentGatewayReportRequest, PaymentGatewaySettlementReportDisplayRow, PaymentGatewayTransactionKindFilter, PaymentGatewayTransactionReportDisplayRow } from '../../models/payment-gateway-report.model';
import { PaymentGatewayService } from '../../../shared/services/payment-gateway.service';
import { UtilityService } from '../../../../services/utility.service';

/**
 * Accounting > Reports > Number: Transactions, ACH Returns and Settlements for one office, read live from Number.
 * The shell's title bar supplies the office, dates and (Transactions) status and card / ACH filters.
 */
@Component({
  selector: 'app-payment-gateway-report',
  standalone: true,
  imports: [CommonModule, MaterialModule, DataTableComponent],
  templateUrl: './payment-gateway-report.component.html',
  styleUrl: './payment-gateway-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentGatewayReportComponent implements OnChanges, OnDestroy, OnInit {
  @Input() reportKind: PaymentGatewayReportKind = 'paymentGatewayTransactions';
  @Input() officeId: number | null = null;
  @Input() startDate: string | null = null;
  @Input() endDate: string | null = null;
  @Input() status = -1;
  @Input() kindFilter: PaymentGatewayTransactionKindFilter = 'All';
  @Input() refreshTrigger = 0;
  /** Transactions / ACH Returns: how many rows have no RentAll payment (shown under the page title). */
  @Output() attentionCountChange = new EventEmitter<number>();

  private paymentGatewayService = inject(PaymentGatewayService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private mappingService = inject(MappingService);
  private formatter = inject(FormatterService);
  private cdr = inject(ChangeDetectorRef);
  private utilityService = inject(UtilityService);
  transactionRows: PaymentGatewayTransactionReportDisplayRow[] = [];
  settlementRows: PaymentGatewaySettlementReportDisplayRow[] = [];
  /** Why the report can't run, or Number's error. */
  message: string | null = null;
  loadSubscription: Subscription | null = null;
  accountingOffices: AccountingOfficeResponse[] = [];

  readonly transactionColumns: ColumnSet = {
    txId: { displayAs: 'Tx No', maxWidth: '13ch', sortType: 'natural', wrap: false },
    createdOn: { displayAs: 'Created', maxWidth: '26ch', wrap: false },
    kind: { displayAs: 'Type', maxWidth: '10ch', wrap: false },
    txStatus: { displayAs: 'Status', maxWidth: '13ch', wrap: false },
    accountHolder: { displayAs: 'Account Holder', maxWidth: '24ch', wrap: false },
    account: { displayAs: 'Account', maxWidth: '20ch', wrap: false },
    amount: { displayAs: 'Amount', maxWidth: '16ch', wrap: false, alignment: 'right', headerAlignment: 'right' },
    surcharge: { displayAs: 'Surcharge', maxWidth: '15ch', wrap: false, alignment: 'right', headerAlignment: 'right' },
    approvalCode: { displayAs: 'Approval', maxWidth: '14ch', wrap: false },
    batchNo: { displayAs: 'Batch', maxWidth: '10ch', sortType: 'natural', wrap: false },
    paymentCode: { displayAs: 'RentAll Payment', maxWidth: '22ch', wrap: false },
    // Last column takes the leftover width, so the other columns keep their ch widths.
    invoiceCodes: { displayAs: 'Invoices' }
  };

  readonly achReturnColumns: ColumnSet = {
    createdOn: { displayAs: 'Created', maxWidth: '26ch', wrap: false },
    returnStatus: { displayAs: 'Status', maxWidth: '13ch', wrap: false },
    resolvedOn: { displayAs: 'Resolved', maxWidth: '14ch', wrap: false },
    settledOn: { displayAs: 'Settled', wrap: false, maxWidth: '14ch' },
    txId: { displayAs: 'Number Tx', wrap: false, maxWidth: '13ch', sortType: 'natural' },
    accountHolder: { displayAs: 'Account Holder', maxWidth: '24ch', wrap: false },
    account: { displayAs: 'Account', maxWidth: '24ch', wrap: false },
    amount: { displayAs: 'Amount', wrap: false, maxWidth: '16ch', alignment: 'right', headerAlignment: 'right' },
    returnReason: { displayAs: 'Return Reason', maxWidth: '32ch' },
    paymentCode: { displayAs: 'RentAll Payment', maxWidth: '22ch', wrap: false },
    invoiceCodes: { displayAs: 'Invoices' }
  };

  readonly settlementColumns: ColumnSet = {
    createdOn: { displayAs: 'Created', maxWidth: '26ch', wrap: false },
    finishedOn: { displayAs: 'Finished', maxWidth: '26ch', wrap: false },
    batchNo: { displayAs: 'Batch', wrap: false, maxWidth: '12ch', sortType: 'natural' },
    records: { displayAs: 'Transactions', wrap: false, maxWidth: '15ch', alignment: 'right', headerAlignment: 'right' },
    amount: { displayAs: 'Amount', wrap: false, maxWidth: '16ch', alignment: 'right', headerAlignment: 'right' },
    batchStatus: { displayAs: 'Status', wrap: false, maxWidth: '13ch' },
    settleResponse: { displayAs: 'Number Response' }
  };

  constructor() {
    this.loadAccountingOffices();
  }
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set());
  destroy$ = new Subject<void>();

  //#region Payment Gateway Report
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reportKind'] || changes['officeId'] || changes['startDate'] || changes['endDate'] || changes['status'] || changes['kindFilter'] || changes['refreshTrigger']) {
      this.loadReport();
    }
  }
  //#endregion

  //#region Data Load Methods
  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices || [];
          this.cdr.markForCheck();
        });
      }
    });
  }

  loadReport(): void {
    this.loadSubscription?.unsubscribe();
    this.transactionRows = [];
    this.settlementRows = [];
    // After this change-detection pass: the page title above reads the count.
    queueMicrotask(() => this.attentionCountChange.emit(0));
    this.message = this.getBlockingMessage();
    if (this.message) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'report');
      this.cdr.markForCheck();
      return;
    }

    const request: PaymentGatewayReportRequest = { officeId: this.officeId!, startDate: this.startDate!, endDate: this.endDate!, status: this.status, kind: this.kindFilter };
    this.utilityService.addLoadItem(this.itemsToLoad$, 'report');
    this.cdr.markForCheck();
    const done = () => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'report');
      this.cdr.markForCheck();
    };
    const onError = (err: HttpErrorResponse) => {
      this.message = (typeof err?.error === 'string' ? err.error : err?.error?.message || err?.error?.Message) || 'Number could not be reached. Please try again.';
      this.cdr.markForCheck();
    };

    if (this.isSettlements) {
      this.loadSubscription = this.paymentGatewayService.getPaymentGatewaySettlements(request).pipe(take(1), map(rows => rows.map(row => this.mappingService.mapPaymentGatewaySettlementReportRow(row))), finalize(done)).subscribe({
        next: rows => this.settlementRows = rows,
        error: onError
      });
      return;
    }
    const rows$ = this.reportKind === 'paymentGatewayAchReturns' ? this.paymentGatewayService.getPaymentGatewayAchReturns(request) : this.paymentGatewayService.getPaymentGatewayTransactions(request);
    this.loadSubscription = rows$.pipe(take(1), map(rows => rows.map(row => this.mappingService.mapPaymentGatewayTransactionReportRow(row))), finalize(done)).subscribe({
      next: rows => {
        this.transactionRows = rows;
        this.attentionCountChange.emit(this.attentionCount);
      },
      error: onError
    });
  }
  //#endregion

  //#region Get Methods
  /** The color key for the report's status column (Transactions: Number status; ACH Returns: resolved or not; Settlements: approved or failed). */
  get statusLegend(): { statuses: string[]; label: string; color: string }[] {
    return this.reportKind === 'paymentGatewayAchReturns' ? NumberAchReturnStatusLegend : this.reportKind === 'paymentGatewaySettlements' ? NumberSettlementStatusLegend : NumberTransactionStatusLegend;
  }

  get isSettlements(): boolean {
    return this.reportKind === 'paymentGatewaySettlements';
  }

  get noDataMessage(): string {
    return this.reportKind === 'paymentGatewayAchReturns' ? 'No ACH returns for these dates.' : this.isSettlements ? 'No settlement batches for these dates.' : 'No Number transactions for these dates.';
  }

  /** Transactions / ACH Returns: rows with no RentAll payment (or a deleted one) that need a look. */
  get attentionCount(): number {
    return this.transactionRows.filter(row => row.needsAttention).length;
  }

  get totalsRow(): { [columnName: string]: string } {
    const rows: { amountValue: number }[] = this.isSettlements ? this.settlementRows : this.transactionRows;
    const total = rows.reduce((sum, row) => sum + row.amountValue, 0);
    const totals: { [columnName: string]: string } = { amount: '$' + this.formatter.currency(total) };
    if (this.reportKind === 'paymentGatewayTransactions') {
      totals['surcharge'] = '$' + this.formatter.currency(this.transactionRows.reduce((sum, row) => sum + row.surchargeValue, 0));
    }
    if (this.isSettlements) {
      totals['records'] = String(this.settlementRows.reduce((sum, row) => sum + (Number(row.records) || 0), 0));
    }
    return totals;
  }
  //#endregion

  //#region Helper Methods
  /** The report runs for one office that uses Number, over at most 31 days. */
  getBlockingMessage(): string | null {
    if (!this.officeId) {
      return 'Choose an office that uses Number.';
    }
    const accountingOffice = this.accountingOffices.find(office => office.officeId === this.officeId);
    if (accountingOffice && accountingOffice.paymentIntegrationTypeId !== PaymentIntegrationType.Number) {
      return 'This office does not use Number.';
    }
    if (!this.startDate || !this.endDate) {
      return 'Choose a start and end date.';
    }
    const days = Math.round((Date.parse(this.endDate) - Date.parse(this.startDate)) / 86400000) + 1;
    if (!(days > 0)) {
      return 'The end date must be on or after the start date.';
    }
    if (days > PaymentGatewayReportMaxDays) {
      return `Choose a date range of ${PaymentGatewayReportMaxDays} days or less (Number is read live).`;
    }
    return null;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.loadSubscription?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
