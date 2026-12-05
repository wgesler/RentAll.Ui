import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { MaterialModule } from '../../../material.module';
import type { ChargeCardResultDialogData } from '../charge-card-result-dialog/charge-card-result-dialog.component';

type ResultKind = 'approved' | 'partial' | 'declined' | 'error';

/**
 * The receipt of one Charge Card on File / ACH Debit: approved, partially approved, declined or failed, with Number's
 * code and message and what they mean. Shown by its own dialog, and compact (smaller font) once per invoice in Process Payment.
 */
@Component({
  standalone: true,
  selector: 'app-charge-receipt',
  imports: [CommonModule, MaterialModule],
  templateUrl: './charge-receipt.component.html',
  styleUrl: './charge-receipt.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChargeReceiptComponent {
  @Input({ required: true }) data!: ChargeCardResultDialogData;
  @Input() compact = false;

  get response() {
    return this.data.response ?? null;
  }

  get kind(): ResultKind {
    const response = this.response;
    return !response ? 'error'
      : response.status === 'Approved' ? 'approved'
      : response.status === 'PartiallyApproved' ? 'partial'
      : response.status === 'Declined' ? 'declined'
      : 'error';
  }

  get title(): string {
    return (this.data.isAch
      ? { approved: 'Debit accepted', partial: 'Partially accepted', declined: 'Debit declined', error: 'Debit not completed' }
      : { approved: 'Charge approved', partial: 'Partially approved', declined: 'Charge declined', error: 'Charge not completed' })[this.kind];
  }

  get icon(): string {
    return { approved: 'check_circle', partial: 'warning', declined: 'cancel', error: 'error' }[this.kind];
  }

  get remaining(): number {
    const response = this.response;
    return response ? Math.max(0, response.requestedAmount - response.approvedAmount) : 0;
  }
}
