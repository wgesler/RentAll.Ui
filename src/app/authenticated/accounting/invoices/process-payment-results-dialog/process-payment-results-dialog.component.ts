import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MaterialModule } from '../../../../material.module';

export type ProcessPaymentStatus = 'approved' | 'partial' | 'declined' | 'error';

export interface ProcessPaymentResult {
  reservationCode: string;
  billingMethodLabel: string;
  requestedAmount: number;
  approvedAmount: number;
  status: ProcessPaymentStatus;
  message: string;
}

export interface ProcessPaymentResultsDialogData {
  results: ProcessPaymentResult[];
}

/** Process Payment on the Invoices list: one row per reservation charged, with what EasyPay answered. */
@Component({
  standalone: true,
  selector: 'app-process-payment-results-dialog',
  imports: [CommonModule, MaterialModule],
  templateUrl: './process-payment-results-dialog.component.html',
  styleUrl: './process-payment-results-dialog.component.scss'
})
export class ProcessPaymentResultsDialogComponent {
  protected data = inject<ProcessPaymentResultsDialogData>(MAT_DIALOG_DATA);

  readonly statusLabel: Record<ProcessPaymentStatus, string> = {
    approved: 'Paid',
    partial: 'Partially paid',
    declined: 'Declined',
    error: 'Not completed'
  };

  readonly paidCount = this.data.results.filter(result => result.status === 'approved').length;
  readonly failedCount = this.data.results.length - this.paidCount;
  readonly approvedTotal = this.data.results.reduce((sum, result) => sum + (result.approvedAmount || 0), 0);
}
