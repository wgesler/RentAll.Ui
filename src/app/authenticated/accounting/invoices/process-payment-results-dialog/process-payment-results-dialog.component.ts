import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MaterialModule } from '../../../../material.module';
import { ChargeCardResultDialogData } from '../../../reservations/charge-card-result-dialog/charge-card-result-dialog.component';
import { ChargeReceiptComponent } from '../../../reservations/charge-receipt/charge-receipt.component';

export type ProcessPaymentStatus = 'approved' | 'partial' | 'declined' | 'error';

export interface ProcessPaymentResult {
  /** The same receipt the row's CC / ACH action shows, for this invoice. */
  receipt: ChargeCardResultDialogData;
  status: ProcessPaymentStatus;
  requestedAmount: number;
  approvedAmount: number;
}

export interface ProcessPaymentResultsDialogData {
  results: ProcessPaymentResult[];
}

/** Process Payment on the Invoices list: a summary, then one compact receipt per invoice charged. */
@Component({
  standalone: true,
  selector: 'app-process-payment-results-dialog',
  imports: [CommonModule, MaterialModule, ChargeReceiptComponent],
  templateUrl: './process-payment-results-dialog.component.html',
  styleUrl: './process-payment-results-dialog.component.scss'
})
export class ProcessPaymentResultsDialogComponent {
  protected data = inject<ProcessPaymentResultsDialogData>(MAT_DIALOG_DATA);

  readonly paidCount = this.data.results.filter(result => result.status === 'approved').length;
  readonly failedCount = this.data.results.length - this.paidCount;
  readonly approvedTotal = this.data.results.reduce((sum, result) => sum + (result.approvedAmount || 0), 0);
}
