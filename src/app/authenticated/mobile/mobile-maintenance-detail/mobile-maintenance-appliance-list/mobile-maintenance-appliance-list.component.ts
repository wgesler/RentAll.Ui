import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../material.module';
import { MaintenanceApplianceListComponent } from '../../../maintenance/maintenance-appliance-list/maintenance-appliance-list.component';
import { ApplianceEditRow, ApplianceRequest } from '../../../maintenance/models/appliance.model';
import { mergeMobileLineRows, prepareMobileLineListSaveValidation, runMobileLineListSave, scrollToMobileLine, shouldShowMobileLineFieldError } from '../mobile-maintenance-line-list-validation';

@Component({
  standalone: true,
  selector: 'app-mobile-maintenance-appliance-list',
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './mobile-maintenance-appliance-list.component.html',
  styleUrl: './mobile-maintenance-appliance-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileMaintenanceApplianceListComponent extends MaintenanceApplianceListComponent implements OnChanges {
  @Output() saveRequested = new EventEmitter<void>();

  private mobileCdr = inject(ChangeDetectorRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  saveValidationAttempted = false;
  sentRows = new WeakMap<ApplianceRequest, { row: ApplianceEditRow; sent: ReturnType<MaintenanceApplianceListComponent['normalizeComparable']> }>();
  openRowIds = new Set<number>();

  //#region Mobile Maintenance Appliance List
  override ngOnChanges(changes: SimpleChanges): void {
    super.ngOnChanges(changes);
    if (changes['appliances']) {
      this.saveValidationAttempted = false;
    }
  }

  override addRow(): void {
    super.addRow();
    scrollToMobileLine(this.host.nativeElement, this.rowCounter);
  }

  /** Removes only this one. Finished rows that are not saved yet are saved with it; unfinished ones stay on the page. */
  override removeRow(row: ApplianceEditRow): void {
    const savedId = row.applianceId;
    if (savedId == null) {
      super.removeRow(row);
      return;
    }
    const upserts = this.buildSavePayload().upserts.filter(request => request.applianceId !== savedId);
    this.saveChanges.emit({ upserts, deleteIds: [savedId] });
  }

  /** Called as each row saves, so a row that saved is never sent again as a new one. */
  markRowSaved(request: ApplianceRequest, savedId: number): void {
    const sentRow = this.sentRows.get(request);
    if (!sentRow) {
      return;
    }
    sentRow.row.applianceId = savedId;
    this.originalRowsById.set(savedId, sentRow.sent);
    if (sentRow.row.fileDetails === request.decalFileDetails) {
      sentRow.row.hasNewFileUpload = false;
    }
    this.openRowIds.delete(sentRow.row.rowId);
  }

  /** A saved appliance shows as one line until it is opened; one with unsaved changes stays open. */
  isSummaryRow(row: ApplianceEditRow): boolean {
    return row.applianceId != null && !this.openRowIds.has(row.rowId) && !this.isExistingRowChanged(row);
  }

  canCloseRow(row: ApplianceEditRow): boolean {
    return row.applianceId != null && !this.isExistingRowChanged(row);
  }

  openRow(row: ApplianceEditRow): void {
    this.openRowIds.add(row.rowId);
    scrollToMobileLine(this.host.nativeElement, row.rowId);
  }

  closeRow(row: ApplianceEditRow): void {
    this.openRowIds.delete(row.rowId);
  }

  getSummaryText(row: ApplianceEditRow): string {
    return [row.applianceName, row.manufacturer, row.modelNo].map(value => this.normalizeText(value)).filter(value => !!value).join(' - ');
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
    const unsavedRows = previousRows.filter(row => row.applianceId == null || this.isExistingRowChanged(row));
    let lastRowId = this.rowCounter;
    super.resetRowsFromInput();
    this.rows = mergeMobileLineRows(this.rows, previousRows, unsavedRows, row => row.applianceId, () => ++lastRowId);
    this.rowCounter = lastRowId;
  }

  override toRequest(row: ApplianceEditRow): ApplianceRequest | null {
    const request = super.toRequest(row);
    if (request) {
      this.sentRows.set(request, { row, sent: this.normalizeComparable(row) });
    }
    return request;
  }

  showFieldError(isMissing: boolean): boolean {
    return shouldShowMobileLineFieldError(this.saveValidationAttempted, isMissing);
  }

  isApplianceNameMissing(row: Parameters<MaintenanceApplianceListComponent['isRowInvalid']>[0]): boolean {
    const isNew = !row.applianceId;
    const isChanged = this.isExistingRowChanged(row);
    if (!isNew && !isChanged) {
      return false;
    }
    return this.normalizeText(row.applianceName) === '';
  }

  isManufacturerMissing(row: Parameters<MaintenanceApplianceListComponent['isRowInvalid']>[0]): boolean {
    const isNew = !row.applianceId;
    const isChanged = this.isExistingRowChanged(row);
    if (!isNew && !isChanged) {
      return false;
    }
    return this.normalizeText(row.manufacturer) === '';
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
