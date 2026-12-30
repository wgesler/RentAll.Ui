import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../material.module';
import { MaintenanceUtilityListComponent } from '../../../maintenance/maintenance-utility-list/maintenance-utility-list.component';
import { UtilityEditRow, UtilityRequest } from '../../../maintenance/models/utility.model';
import { mergeMobileLineRows, prepareMobileLineListSaveValidation, runMobileLineListSave, scrollToMobileLine, shouldShowMobileLineFieldError } from '../mobile-maintenance-line-list-validation';

@Component({
  standalone: true,
  selector: 'app-mobile-maintenance-utility-list',
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './mobile-maintenance-utility-list.component.html',
  styleUrl: './mobile-maintenance-utility-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileMaintenanceUtilityListComponent extends MaintenanceUtilityListComponent implements OnChanges {
  @Output() saveRequested = new EventEmitter<void>();

  private mobileCdr = inject(ChangeDetectorRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  saveValidationAttempted = false;
  sentRows = new WeakMap<UtilityRequest, { row: UtilityEditRow; sent: ReturnType<MaintenanceUtilityListComponent['normalizeComparable']> }>();

  //#region Mobile Maintenance Utility List
  override ngOnChanges(changes: SimpleChanges): void {
    super.ngOnChanges(changes);
    if (changes['utilities']) {
      this.saveValidationAttempted = false;
    }
  }

  override addRow(): void {
    super.addRow();
    scrollToMobileLine(this.host.nativeElement, this.rowCounter);
  }

  /** Removes only this one. Finished rows that are not saved yet are saved with it; unfinished ones stay on the page. */
  override removeRow(row: UtilityEditRow): void {
    const savedId = row.utilityId;
    if (savedId == null) {
      super.removeRow(row);
      return;
    }
    const upserts = this.buildSavePayload().upserts.filter(request => request.utilityId !== savedId);
    this.saveChanges.emit({ upserts, deleteIds: [savedId] });
  }

  /** Called as each row saves, so a row that saved is never sent again as a new one. */
  markRowSaved(request: UtilityRequest, savedId: number): void {
    const sentRow = this.sentRows.get(request);
    if (!sentRow) {
      return;
    }
    sentRow.row.utilityId = savedId;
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
    const unsavedRows = previousRows.filter(row => row.utilityId == null || this.isExistingRowChanged(row));
    let lastRowId = this.rowCounter;
    super.resetRowsFromInput();
    this.rows = mergeMobileLineRows(this.rows, previousRows, unsavedRows, row => row.utilityId, () => ++lastRowId);
    this.rowCounter = lastRowId;
  }

  override toRequest(row: UtilityEditRow): UtilityRequest | null {
    const request = super.toRequest(row);
    if (request) {
      this.sentRows.set(request, { row, sent: this.normalizeComparable(row) });
    }
    return request;
  }

  showFieldError(isMissing: boolean): boolean {
    return shouldShowMobileLineFieldError(this.saveValidationAttempted, isMissing);
  }

  isUtilityNameMissing(row: Parameters<MaintenanceUtilityListComponent['isRowInvalid']>[0]): boolean {
    const isNew = !row.utilityId;
    const isChanged = this.isExistingRowChanged(row);
    if (!isNew && !isChanged) {
      return false;
    }
    return this.normalizeText(row.utilityName) === '';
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
