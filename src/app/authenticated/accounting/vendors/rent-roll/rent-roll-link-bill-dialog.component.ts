import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { take } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { FormatterService } from '../../../../services/formatter-service';
import { ReceiptService } from '../../../maintenance/services/receipt.service';
import { ReceiptResponse, isReceiptCompanyPropertyId } from '../../../maintenance/models/receipt.model';
import { MaintenanceListSearchRequest } from '../../../maintenance/models/maintenance-search.model';
import { RentRollLinkBillDialogData, RentRollLinkBillDialogResult, RentRollLinkBillOption } from '../../models/rent-roll.model';
import { Currency, getCurrencySymbol } from '../../models/accounting-enum';

@Component({
  standalone: true,
  selector: 'app-rent-roll-link-bill-dialog',
  imports: [CommonModule, MaterialModule],
  templateUrl: './rent-roll-link-bill-dialog.component.html',
  styleUrl: './rent-roll-link-bill-dialog.component.scss'
})
export class RentRollLinkBillDialogComponent {
  protected data = inject<RentRollLinkBillDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<RentRollLinkBillDialogComponent, RentRollLinkBillDialogResult | undefined>>(MatDialogRef);
  private receiptService = inject(ReceiptService);
  private formatter = inject(FormatterService);

  billOptions: RentRollLinkBillOption[] = [];
  selectedReceiptId: string | null = null;
  isLoading = true;
  loadError = false;

  displayedColumns = ['select', 'receiptCode', 'receiptDate', 'vendorName', 'description', 'amountDisplay', 'linkStatus'];

  constructor() {
    this.loadBillOptions();
  }

  //#region Rent Roll Link Bill Dialog
  selectBill(receiptId: string, selectable: boolean): void {
    if (!selectable) {
      return;
    }
    this.selectedReceiptId = receiptId;
  }
  //#endregion

  //#region Data Load Methods
  loadBillOptions(): void {
    const officeId = Number(this.data.officeId ?? 0);
    if (!Number.isFinite(officeId) || officeId <= 0) {
      this.isLoading = false;
      this.loadError = true;
      return;
    }

    const request: MaintenanceListSearchRequest = {
      officeIds: [officeId],
      propertyId: isReceiptCompanyPropertyId(this.data.propertyId) ? null : this.data.propertyId,
      startDate: this.data.searchDateRange.startDate ?? null,
      endDate: this.data.searchDateRange.endDate ?? null,
      // Bills and card charges can both be linked to a rent roll line (no receiptKind).
      includeInactive: false
    };

    this.receiptService.searchReceipts(request).pipe(take(1)).subscribe({
      next: receipts => {
        this.billOptions = this.buildBillOptions(receipts || []);
        this.selectedReceiptId = this.billOptions.find(option => option.selectable && option.linkStatus === 'Linked')?.receiptId
          ?? this.billOptions.find(option => option.selectable)?.receiptId
          ?? null;
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.loadError = true;
      }
    });
  }
  //#endregion

  //#region Form Response Methods
  onCancel(): void {
    this.dialogRef.close();
  }

  onLink(): void {
    const receiptId = (this.selectedReceiptId || '').trim();
    if (!receiptId) {
      return;
    }
    this.dialogRef.close({ receiptId });
  }
  //#endregion

  //#region Helper Methods
  buildBillOptions(receipts: ReceiptResponse[]): RentRollLinkBillOption[] {
    const propertyId = (this.data.propertyId || '').trim().toLowerCase();
    const agreementLineId = this.toAgreementLineIdNumber(this.data.agreementLineId);
    const billPeriod = this.resolveBillMatchPeriod(this.data.billDate);

    return receipts
      .map(receipt => this.mapBillOption(receipt, propertyId, agreementLineId, billPeriod))
      .filter((option): option is RentRollLinkBillOption => !!option)
      .sort((left, right) =>
        Number(right.selectable) - Number(left.selectable)
        || Number(right.vendorMatches) - Number(left.vendorMatches)
        || left.receiptDate.localeCompare(right.receiptDate, undefined, { sensitivity: 'base' })
        || left.receiptCode.localeCompare(right.receiptCode, undefined, { sensitivity: 'base', numeric: true })
      );
  }

  mapBillOption(
    receipt: ReceiptResponse,
    propertyId: string,
    agreementLineId: number | null,
    billPeriod: string | null
  ): RentRollLinkBillOption | null {
    const receiptPropertyIds = (receipt.propertyIds || [])
      .map(id => (id || '').trim().toLowerCase())
      .filter(id => !!id);
    const matchesProperty = !propertyId
      || receiptPropertyIds.length === 0
      || receiptPropertyIds.includes(propertyId);
    if (!matchesProperty) {
      return null;
    }

    const receiptBillPeriod = this.resolveBillMatchPeriod(receipt.receiptDate);
    if (billPeriod && receiptBillPeriod && receiptBillPeriod !== billPeriod) {
      return null;
    }

    // The bill's own agreement line plus each split's (Group Items bills link their rows through splits).
    const receiptAgreementLineIds = [receipt.agreementLineId, ...(receipt.splits || []).map(split => split.agreementLineId)]
      .map(id => this.toAgreementLineIdNumber(id))
      .filter((id): id is number => id != null);
    const vendorId = (this.data.vendorId || '').trim().toLowerCase();
    const receiptVendorId = (receipt.vendorId || '').trim().toLowerCase();
    const vendorMatches = !!vendorId && vendorId === receiptVendorId;
    let linkStatus = 'Available';
    let selectable = true;
    if (receiptAgreementLineIds.length > 0) {
      if (agreementLineId != null && receiptAgreementLineIds.includes(agreementLineId)) {
        linkStatus = 'Linked';
      } else {
        linkStatus = 'Linked to another line';
        selectable = false;
      }
    }

    return {
      receiptId: receipt.receiptId,
      receiptCode: receipt.receiptCode || receipt.receiptId,
      receiptDate: this.formatter.formatDateString(receipt.receiptDate) || '—',
      vendorName: (receipt.vendorName || '').trim() || '—',
      description: (receipt.description || '').trim() || '—',
      amountDisplay: this.formatBillAmount(receipt),
      linkStatus,
      selectable,
      vendorMatches
    };
  }

  resolveBillMatchPeriod(value: string | null | undefined): string | null {
    const normalizedDate = (value || '').trim();
    if (!normalizedDate) {
      return null;
    }
    const match = /^(\d{4})-(\d{2})-\d{2}/.exec(normalizedDate);
    if (!match) {
      return null;
    }
    return `${match[1]}-${match[2]}`;
  }

  toAgreementLineIdNumber(value: string | number | null | undefined): number | null {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return Math.trunc(parsed);
  }

  /** A converted bill shows in its own currency, like the agreement line it is linked to. */
  formatBillAmount(receipt: ReceiptResponse): string {
    const exchangeRate = Number(receipt.exchangeRate || 0);
    const currencyId = Number(receipt.currencyId ?? Currency.Usd);
    if (exchangeRate <= 0 || currencyId === Currency.Usd) {
      return this.formatter.currencyUsd(Number(receipt.amount || 0));
    }
    const amount = receipt.foreignAmount != null ? Number(receipt.foreignAmount) : Math.round((Number(receipt.amount || 0) / exchangeRate) * 100) / 100;
    return `${amount < 0 ? '-' : ''}${getCurrencySymbol(currencyId)}${this.formatter.currency(Math.abs(amount))}`;
  }
  //#endregion

}
