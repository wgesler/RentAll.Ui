import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { SourceTypeLabels, getSourceTypeLabel } from '../../accounting/models/accounting-enum';
import { AccountingErrorLogResponse, NumberLogViewDialogData } from '../models/log.model';
import { NumberLogViewDialogComponent } from '../number-log-view-dialog/number-log-view-dialog.component';
import { LogService } from '../services/log.service';
import { UtilityService } from '../../../services/utility.service';

@Component({
  standalone: true,
  selector: 'app-accounting-error-log-list',
  templateUrl: './accounting-error-log-list.component.html',
  styleUrl: './accounting-error-log-list.component.scss',
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective]
})
export class AccountingErrorLogListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() reloadToken = 0;
  @Output() openAccountingErrorLog = new EventEmitter<AccountingErrorLogResponse>();
  @Output() listActionCompleted = new EventEmitter<void>();

  private logService = inject(LogService);
  private formatter = inject(FormatterService);
  private mappingService = inject(MappingService);
  private cdr = inject(ChangeDetectorRef);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private utilityService = inject(UtilityService);

  rows: Array<AccountingErrorLogResponse & { amountDisplay: string; accountingPeriodDisplay: string; createdOnDate: string; copyHidden: boolean; copyTooltip: string; viewHidden: boolean }> = [];
  isDeleting = false;
  errorMessage: string | null = null;
  columns: ColumnSet = {
    sourceType: { displayAs: 'Source', maxWidth: '16ch' },
    documentCode: { displayAs: 'Document', maxWidth: '16ch' },
    accountingPeriodDisplay: { displayAs: 'Period', maxWidth: '12ch' },
    amountDisplay: { displayAs: 'Amount', maxWidth: '12ch', alignment: 'left', headerAlignment: 'left' },
    message: { displayAs: 'Message', maxWidth: '100ch' },
    createdOnDate: { displayAs: 'Created On', maxWidth: '22ch', alignment: 'center', headerAlignment: 'center' }
  };
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['logs']));
  destroy$ = new Subject<void>();

  //#region Accounting-Error-Log-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadAccountingErrorLogs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['reloadToken'] || changes['reloadToken'].firstChange) {
      return;
    }

    this.loadAccountingErrorLogs();
  }

  refreshAccountingErrorLogs(): void {
    this.loadAccountingErrorLogs(true);
  }

  deleteAllAccountingErrorLogs(): void {
    this.isDeleting = true;
    this.errorMessage = null;
    this.logService.deleteAllAccountingError().pipe(take(1), finalize(() => this.isDeleting = false)).subscribe({
      next: () => {
        this.loadAccountingErrorLogs(true);
      },
      error: () => {
        this.errorMessage = CommonMessage.ServiceError;
      }
    });
  }

  openAccountingError(row: AccountingErrorLogResponse): void {
    if (!row?.accountingErrorId) {
      return;
    }
    this.openAccountingErrorLog.emit(row);
  }

  viewNumberError(row: AccountingErrorLogResponse): void {
    const data: NumberLogViewDialogData = { title: row.trigger, text: this.mappingService.mapAccountingErrorLogToNumberViewText(row) };
    this.dialog.open(NumberLogViewDialogComponent, { data, width: '60rem', maxWidth: '95vw' });
  }

  copyNumberError(row: AccountingErrorLogResponse): void {
    navigator.clipboard.writeText(this.mappingService.mapAccountingErrorLogToNumberViewText(row)).then(
      () => this.toastr.success('Number request / response copied.'),
      () => this.toastr.error('The text could not be copied. Please try again.', 'Error')
    );
  }
  //#endregion

  //#region Data Load Methods
  loadAccountingErrorLogs(emitCallback = false): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'logs');
    this.errorMessage = null;
    this.logService.getAllAccountingError().pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'logs');
      this.cdr.markForCheck();
    })).subscribe({
      next: (rows: AccountingErrorLogResponse[]) => {
        this.rows = (rows || []).map(row => ({
          ...row,
          sourceType: getSourceTypeLabel(row.sourceTypeId, SourceTypeLabels),
          amountDisplay: row.amount === null || row.amount === undefined ? '-' : this.formatter.currencyUsd(Number(row.amount)),
          accountingPeriodDisplay: this.formatPeriodAsMonthYear(row.accountingPeriod),
          createdOnDate: this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || '-',
          // View and Copy only on rows that carry a Number request or response.
          copyHidden: !row.request && !row.response,
          viewHidden: !row.request && !row.response,
          copyTooltip: 'Copy Number request / response'
        }));
        if (emitCallback) {
          this.listActionCompleted.emit();
        }
      },
      error: () => {
        this.rows = [];
        this.errorMessage = CommonMessage.ServiceError;
      }
    });
  }
  //#endregion

  //#region Form Response Methods
  formatPeriodAsMonthYear(period: string | null | undefined): string {
    if (!period) {
      return '-';
    }

    const trimmed = period.trim();
    if (!trimmed) {
      return '-';
    }

    const isoMatch = /^(\d{4})-(\d{1,2})/.exec(trimmed);
    if (isoMatch) {
      const yearShort = isoMatch[1].slice(-2);
      const month = isoMatch[2].padStart(2, '0');
      return `${month}.${yearShort}`;
    }

    const slashMatch = /^(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
    if (slashMatch) {
      const month = slashMatch[1].padStart(2, '0');
      const yearShort = slashMatch[2].slice(-2);
      return `${month}.${yearShort}`;
    }

    return trimmed;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
