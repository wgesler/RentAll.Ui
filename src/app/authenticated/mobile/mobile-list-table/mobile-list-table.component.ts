import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterialModule } from '../../../material.module';
import { ColumnData, ColumnSet } from '../../shared/data-table/models/column-data';
import { MobileListRow } from './mobile-list.model';

@Component({
  standalone: true,
  selector: 'app-mobile-list-table',
  imports: [MaterialModule, FormsModule],
  templateUrl: './mobile-list-table.component.html',
  styleUrl: './mobile-list-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileListTableComponent implements OnChanges {
  @Input() rows: MobileListRow[] = [];
  @Input() columns: ColumnSet = {};
  @Input() isPageReady = false;
  @Input() showFilter = false;
  @Input() rowsClickable = false;
  @Input() rowNumberLabel = '#';
  @Input() showAttentionColumn = false;
  @Output() rowClick = new EventEmitter<MobileListRow>();

  private cdr = inject(ChangeDetectorRef);

  filterText = '';

  //#region Mobile List Table
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['rows'] || changes['columns'] || changes['isPageReady']) {
      this.cdr.markForCheck();
    }
  }
  //#endregion

  //#region Form Response Methods
  onFilterChange(): void {
    this.cdr.markForCheck();
  }

  onRowClick(row: MobileListRow): void {
    if (!this.rowsClickable) {
      return;
    }
    this.rowClick.emit(row);
  }
  //#endregion

  //#region Filter Methods
  clearFilter(): void {
    this.filterText = '';
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Get Methods
  get filteredRows(): MobileListRow[] {
    const query = this.filterText.trim().toLowerCase();
    if (!query) {
      return this.rows;
    }
    const columnNames = Object.keys(this.columns);
    return this.rows.filter(row => columnNames.some(name => String(row[name] ?? '').toLowerCase().includes(query)));
  }
  //#endregion

  //#region Helper Methods
  getColumnEntries(): { name: string; column: ColumnData }[] {
    return Object.entries(this.columns).map(([name, column]) => ({ name, column }));
  }

  getCellValue(row: MobileListRow, name: string): string {
    return String(row[name] ?? '');
  }

  hasAttentionDot(row: MobileListRow): boolean {
    return !!row['attentionDot'];
  }
  //#endregion
}
