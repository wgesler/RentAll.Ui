import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../material.module';
import { MaintenanceItemListComponent } from '../../../maintenance/maintenance-item-list/maintenance-item-list.component';
import { MaintenanceItemEditRow, MaintenanceItemRequest } from '../../../maintenance/models/maintenance-item.model';
import { mergeMobileLineRows, prepareMobileLineListSaveValidation, runMobileLineListSave, scrollToMobileLine, shouldShowMobileLineFieldError } from '../mobile-maintenance-line-list-validation';

@Component({
  standalone: true,
  selector: 'app-mobile-maintenance-item-list',
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './mobile-maintenance-item-list.component.html',
  styleUrl: './mobile-maintenance-item-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileMaintenanceItemListComponent extends MaintenanceItemListComponent implements OnChanges {
  @Output() saveRequested = new EventEmitter<void>();

  private mobileCdr = inject(ChangeDetectorRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  saveValidationAttempted = false;
  sentRows = new WeakMap<MaintenanceItemRequest, { row: MaintenanceItemEditRow; sent: ReturnType<MaintenanceItemListComponent['normalizeComparable']> }>();

  //#region Mobile Maintenance Item List
  override ngOnChanges(changes: SimpleChanges): void {
    super.ngOnChanges(changes);
    if (changes['maintenanceItems']) {
      this.saveValidationAttempted = false;
    }
  }

  override addRow(): void {
    super.addRow();
    scrollToMobileLine(this.host.nativeElement, this.rowCounter);
  }

  /** Removes only this one. Finished rows that are not saved yet are saved with it; unfinished ones stay on the page. */
  override removeRow(row: MaintenanceItemEditRow): void {
    const savedId = row.maintenanceItemId;
    if (savedId == null) {
      super.removeRow(row);
      return;
    }
    const upserts = this.buildSavePayload().upserts.filter(request => request.maintenanceItemId !== savedId);
    this.saveChanges.emit({ upserts, deleteIds: [savedId] });
  }

  /** Called as each row saves, so a row that saved is never sent again as a new one. */
  markRowSaved(request: MaintenanceItemRequest, savedId: number): void {
    const sentRow = this.sentRows.get(request);
    if (!sentRow) {
      return;
    }
    sentRow.row.maintenanceItemId = savedId;
    this.originalRowsById.set(savedId, sentRow.sent);
  }
  //#endregion

  //#region Form Response Methods
  override onSaveChanges(): void {
    const payload = this.buildSavePayload();
    runMobileLineListSave(
      payload,
      () => this.saveChanges.emit({ upserts: payload.upserts, deleteIds: payload.deleteIds }),
      attempted => {
        this.saveValidationAttempted = attempted;
      },
      () => this.mobileCdr.markForCheck()
    );
  }
  //#endregion

  //#region Helper Methods
  /** Shows the saved rows without losing what is not saved yet. */
  override resetRowsFromInput(): void {
    const previousRows = this.rows;
    const unsavedRows = previousRows.filter(row => row.maintenanceItemId == null || this.isExistingRowChanged(row));
    let lastRowId = this.rowCounter;
    super.resetRowsFromInput();
    this.rows = mergeMobileLineRows(this.rows, previousRows, unsavedRows, row => row.maintenanceItemId, () => ++lastRowId);
    this.rowCounter = lastRowId;
  }

  override toRequest(row: MaintenanceItemEditRow): MaintenanceItemRequest | null {
    const request = super.toRequest(row);
    if (request) {
      this.sentRows.set(request, { row, sent: this.normalizeComparable(row) });
    }
    return request;
  }

  showFieldError(isMissing: boolean): boolean {
    return shouldShowMobileLineFieldError(this.saveValidationAttempted, isMissing);
  }

  prepareSaveValidation(): boolean {
    return prepareMobileLineListSaveValidation(
      this.buildSavePayload(),
      attempted => {
        this.saveValidationAttempted = attempted;
      },
      () => this.mobileCdr.markForCheck()
    );
  }
  //#endregion

}
