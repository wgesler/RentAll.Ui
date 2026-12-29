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
import { NumberLogViewDialogData, NumberMessageLogResponse } from '../models/log.model';
import { NumberLogViewDialogComponent } from '../number-log-view-dialog/number-log-view-dialog.component';
import { LogService } from '../services/log.service';
import { UtilityService } from '../../../services/utility.service';

@Component({
  standalone: true,
  selector: 'app-number-message-log-list',
  templateUrl: './number-message-log-list.component.html',
  styleUrl: './number-message-log-list.component.scss',
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective]
})
export class NumberMessageLogListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() reloadToken = 0;
  @Output() openNumberMessageLog = new EventEmitter<NumberMessageLogResponse>();
  @Output() listActionCompleted = new EventEmitter<void>();

  private logService = inject(LogService);
  private formatter = inject(FormatterService);
  private mappingService = inject(MappingService);
  private cdr = inject(ChangeDetectorRef);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private utilityService = inject(UtilityService);

  rows: Array<NumberMessageLogResponse & { createdOnDate: string; copyTooltip: string }> = [];
  isDeleting = false;
  errorMessage: string | null = null;
  columns: ColumnSet = {
    action: { displayAs: 'Action', maxWidth: '22ch' },
    statusCode: { displayAs: 'Status', maxWidth: '8ch' },
    elapsedMs: { displayAs: 'Ms', maxWidth: '8ch' },
    url: { displayAs: 'Url', maxWidth: '75ch' },
    createdOnDate: { displayAs: 'Created On', maxWidth: '22ch' }
  };
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['logs']));
  destroy$ = new Subject<void>();

  //#region Number-Message-Log-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadNumberMessageLogs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['reloadToken'] || changes['reloadToken'].firstChange) {
      return;
    }

    this.loadNumberMessageLogs();
  }

  refreshNumberMessageLogs(): void {
    this.loadNumberMessageLogs(true);
  }

  deleteAllNumberMessageLogs(): void {
    this.isDeleting = true;
    this.errorMessage = null;
    this.logService.deleteAllNumberMessageLog().pipe(take(1), finalize(() => this.isDeleting = false)).subscribe({
      next: () => {
        this.loadNumberMessageLogs(true);
      },
      error: () => {
        this.errorMessage = CommonMessage.ServiceError;
      }
    });
  }

  openNumberMessage(row: NumberMessageLogResponse): void {
    if (!row?.id) {
      return;
    }
    this.openNumberMessageLog.emit(row);
  }

  viewNumberMessage(row: NumberMessageLogResponse): void {
    const data: NumberLogViewDialogData = { title: row.action, text: this.mappingService.mapNumberMessageLogToViewText(row) };
    this.dialog.open(NumberLogViewDialogComponent, { data, width: '60rem', maxWidth: '95vw' });
  }

  copyNumberMessage(row: NumberMessageLogResponse): void {
    navigator.clipboard.writeText(this.mappingService.mapNumberMessageLogToViewText(row)).then(
      () => this.toastr.success('Number request / response copied.'),
      () => this.toastr.error('The text could not be copied. Please try again.', 'Error')
    );
  }
  //#endregion

  //#region Data Load Methods
  loadNumberMessageLogs(emitCallback = false): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'logs');
    this.errorMessage = null;
    this.logService.getAllNumberMessageLog().pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'logs');
      this.cdr.markForCheck();
    })).subscribe({
      next: (rows: NumberMessageLogResponse[]) => {
        this.rows = (rows || []).map(row => ({
          ...row,
          createdOnDate: this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || '-',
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
