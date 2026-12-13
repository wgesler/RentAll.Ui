import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { DatabaseErrorLogResponse } from '../models/log.model';
import { LogService } from '../services/log.service';
import { UtilityService } from '../../../services/utility.service';

@Component({
  standalone: true,
  selector: 'app-database-error-log-list',
  templateUrl: './database-error-log-list.component.html',
  styleUrl: './database-error-log-list.component.scss',
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective]
})
export class DatabaseErrorLogListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() reloadToken = 0;
  @Output() openDatabaseErrorLog = new EventEmitter<DatabaseErrorLogResponse>();
  @Output() listActionCompleted = new EventEmitter<void>();

  private logService = inject(LogService);
  private formatter = inject(FormatterService);
  private cdr = inject(ChangeDetectorRef);
  private utilityService = inject(UtilityService);

  rows: Array<DatabaseErrorLogResponse & { createdOnDate: string }> = [];
  isDeleting = false;
  errorMessage: string | null = null;
  columns: ColumnSet = {
    tableName: { displayAs: 'Table Name', maxWidth: '20ch' },
    message: { displayAs: 'Message', maxWidth: '50ch' },
    createdOnDate: { displayAs: 'Created On', maxWidth: '22ch' }
  };
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['logs']));
  destroy$ = new Subject<void>();

  //#region Database-Error-Log-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadDatabaseErrorLogs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['reloadToken'] || changes['reloadToken'].firstChange) {
      return;
    }

    this.loadDatabaseErrorLogs();
  }

  refreshDatabaseErrorLogs(): void {
    this.loadDatabaseErrorLogs(true);
  }

  deleteAllDatabaseErrorLogs(): void {
    this.isDeleting = true;
    this.errorMessage = null;
    this.logService.deleteAllDatabaseError().pipe(take(1), finalize(() => this.isDeleting = false)).subscribe({
      next: () => {
        this.loadDatabaseErrorLogs(true);
      },
      error: () => {
        this.errorMessage = CommonMessage.ServiceError;
      }
    });
  }

  openDatabaseError(row: DatabaseErrorLogResponse): void {
    if (!row?.id) {
      return;
    }
    this.openDatabaseErrorLog.emit(row);
  }
  //#endregion

  //#region Data Load Methods
  loadDatabaseErrorLogs(emitCallback = false): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'logs');
    this.errorMessage = null;
    this.logService.getAllDatabaseError().pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'logs');
      this.cdr.markForCheck();
    })).subscribe({
      next: (rows: DatabaseErrorLogResponse[]) => {
        this.rows = (rows || []).map(row => ({
          ...row,
          createdOnDate: this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || '-'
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
