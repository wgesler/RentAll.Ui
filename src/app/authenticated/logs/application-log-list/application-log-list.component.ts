import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { ApplicationLogResponse, NumberLogViewDialogData } from '../models/log.model';
import { NumberLogViewDialogComponent } from '../number-log-view-dialog/number-log-view-dialog.component';
import { LogService } from '../services/log.service';
import { ToastrService } from 'ngx-toastr';
import { UtilityService } from '../../../services/utility.service';

@Component({
  standalone: true,
  selector: 'app-application-log-list',
  templateUrl: './application-log-list.component.html',
  styleUrl: './application-log-list.component.scss',
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective]
})
export class ApplicationLogListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() reloadToken = 0;
  @Output() openApplicationLog = new EventEmitter<ApplicationLogResponse>();
  @Output() listActionCompleted = new EventEmitter<void>();

  private logService = inject(LogService);
  private formatter = inject(FormatterService);
  private cdr = inject(ChangeDetectorRef);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private utilityService = inject(UtilityService);

  rows: Array<ApplicationLogResponse & { createdOnDate: string; copyHidden: boolean; copyTooltip: string; viewHidden: boolean }> = [];
  isDeleting = false;
  errorMessage: string | null = null;
  columns: ColumnSet = {
    level: { displayAs: 'Level', maxWidth: '10ch' },
    category: { displayAs: 'Category', maxWidth: '50ch' },
    message: { displayAs: 'Message', maxWidth: '75ch' },
    createdOnDate: { displayAs: 'Created On', maxWidth: '22ch' }
  };
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['logs']));
  destroy$ = new Subject<void>();

  //#region Application-Log-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadApplicationLogs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['reloadToken'] || changes['reloadToken'].firstChange) {
      return;
    }

    this.loadApplicationLogs();
  }

  refreshApplicationLogs(): void {
    this.loadApplicationLogs(true);
  }

  deleteAllApplicationLogs(): void {
    this.isDeleting = true;
    this.errorMessage = null;
    this.logService.deleteAllApplicationLog().pipe(take(1), finalize(() => this.isDeleting = false)).subscribe({
      next: () => {
        this.loadApplicationLogs(true);
      },
      error: () => {
        this.errorMessage = CommonMessage.ServiceError;
      }
    });
  }

  openApplication(row: ApplicationLogResponse): void {
    if (!row?.id) {
      return;
    }
    this.openApplicationLog.emit(row);
  }
  //#endregion

  //#region Data Load Methods
  loadApplicationLogs(emitCallback = false): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'logs');
    this.errorMessage = null;
    this.logService.getAllApplicationLog().pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'logs');
      this.cdr.markForCheck();
    })).subscribe({
      next: (rows: ApplicationLogResponse[]) => {
        this.rows = (rows || []).map(row => ({
          ...row,
          createdOnDate: this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || '-',
          // View and Copy only on Number rows that carry a request, response or notification body.
          copyHidden: !this.isNumberRow(row),
          viewHidden: !this.isNumberRow(row),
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
  /** Number rows with a body to copy: "[Number {Action}Request]", "[Number {Action}Response]" ("[EasyPay ..." on older rows) and notifications we receive. */
  isNumberRow(row: ApplicationLogResponse): boolean {
    const message = row?.message ?? '';
    return /^\[(?:EasyPay|Number) /.test(message) && /"(Request|Response|Body)"\s*:/.test(row?.properties ?? '');
  }

  /** Shows exactly what Copy puts on the clipboard. */
  viewNumberRow(row: ApplicationLogResponse): void {
    const data: NumberLogViewDialogData = { title: this.numberRowLabel(row), text: this.buildNumberRowText(row) };
    this.dialog.open(NumberLogViewDialogComponent, { data, width: '60rem', maxWidth: '95vw' });
  }

  /** Copies a Number row as email-ready text. */
  copyNumberRow(row: ApplicationLogResponse): void {
    navigator.clipboard.writeText(this.buildNumberRowText(row)).then(
      () => this.toastr.success('Number request / response copied.'),
      () => this.toastr.error('The text could not be copied. Please try again.', 'Error')
    );
  }

  /** The action and direction from "[Number {Action}{Direction}] ..." (or "[EasyPay ..." on older rows), e.g. CreateCardFormRequest. */
  numberRowLabel(row: ApplicationLogResponse): string {
    return (row.message ?? '').match(/^\[(?:EasyPay|Number) ([^\]]+)\]/)?.[1] ?? 'Number';
  }

  /** A Number row as email-ready text: the action and direction, the time, then the JSON body, formatted. */
  buildNumberRowText(row: ApplicationLogResponse): string {
    let properties: Record<string, unknown> = {};
    try {
      properties = JSON.parse(row.properties || '{}') as Record<string, unknown>;
    } catch {
      properties = {};
    }
    const pretty = (value: unknown): string => {
      const text = typeof value === 'string' ? value : '';
      if (!text) {
        return '(none)';
      }
      try {
        return JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        return text;
      }
    };

    const time = this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || row.createdOn;
    const lines: string[] = [this.numberRowLabel(row), `Time: ${time}`];
    if (properties['Request'] !== undefined) {
      lines.push(`${properties['Method'] ?? ''} ${properties['Url'] ?? ''}`.trim(), '', 'Request:', pretty(properties['Request']));
    }
    if (properties['Response'] !== undefined) {
      lines.push(`Status: ${properties['Status'] ?? ''}   ElapsedMs: ${properties['ElapsedMs'] ?? ''}`, '', 'Response:', pretty(properties['Response']));
    }
    if (properties['Body'] !== undefined) {
      lines.push('', 'Body:', pretty(properties['Body']));
    }
    return lines.join('\n');
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
