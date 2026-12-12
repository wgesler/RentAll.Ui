import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { take } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { ChargeCardInvoiceDue, ChargeCardOption } from '../../shared/models/payment-gateway.model';
import { PaymentGatewayService } from '../../shared/services/payment-gateway.service';

export interface ChargeCardDialogData {
  reservationId: string;
  reservationCode: string;
  suggestedAmount: number;
  invoiceId?: string | null;
  isAch?: boolean;
  /** Tenant Incidentals tenant paying their own invoices (their cards, their invoices' balance). */
  contactId?: string | null;
}

export interface ChargeCardDialogResult {
  amount: number;
  contactCardId?: number | null;
  /** The invoices picked to pay. */
  invoiceIds: string[];
}

@Component({
  standalone: true,
  selector: 'app-charge-card-dialog',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './charge-card-dialog.component.html',
  styleUrl: './charge-card-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChargeCardDialogComponent implements OnInit {
  protected data = inject<ChargeCardDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<ChargeCardDialogComponent, ChargeCardDialogResult | undefined>>(MatDialogRef);
  private fb = inject(FormBuilder);
  private paymentGatewayService = inject(PaymentGatewayService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);

  cards: ChargeCardOption[] = [];
  /** The payer's unpaid invoices; staff pick which ones this charge pays. */
  invoices: ChargeCardInvoiceDue[] = [];
  isLoadingCards = true;
  cardsError: string | null = null;

  form = this.fb.group({
    // Text, not a number input (no up/down arrows). Starts at the outstanding amount (before surcharge for cards).
    amount: [this.data.suggestedAmount > 0 ? this.data.suggestedAmount.toFixed(2) : '', [Validators.required, Validators.pattern(/^\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/)]],
    contactCardId: [null as number | null],
    invoiceIds: [[] as string[]]
  });

  ngOnInit(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
    // The amount follows the invoices picked (what they owe before surcharge).
    this.form.get('invoiceIds')?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.setAmountFromSelectedInvoices());

    // Cards and invoices both come from the options call; ACH uses only the invoices.
    this.paymentGatewayService.getChargeCardOnFileOptions(this.data.reservationId, this.data.contactId).pipe(take(1)).subscribe({
      next: options => {
        if (!this.data.isAch) {
          this.cards = options?.cards ?? [];
          // The default card comes first and starts selected; staff can pick another.
          this.form.get('contactCardId')?.setValue(this.cards[0]?.contactCardId ?? null);
          if (this.cards.length === 0) {
            this.cardsError = 'This tenant has no card on file from Number.';
          }
        }

        // Opened from one invoice: that invoice is picked. Otherwise every unpaid invoice is.
        this.invoices = options?.invoices ?? [];
        const startingInvoice = this.invoices.find(invoice => invoice.invoiceId === this.data.invoiceId);
        const startingIds = startingInvoice ? [startingInvoice.invoiceId] : this.invoices.map(invoice => invoice.invoiceId);
        this.form.get('invoiceIds')?.setValue(startingIds);
        this.isLoadingCards = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.cardsError = 'Could not load the cards on file.';
        this.isLoadingCards = false;
        this.cdr.markForCheck();
      }
    });
  }

  /** What the picked invoices owe before surcharge: the most this charge can be. */
  get selectedInvoicesTotal(): number {
    const ids = this.form.get('invoiceIds')?.value ?? [];
    return Math.round(this.invoices.filter(invoice => ids.includes(invoice.invoiceId)).reduce((sum, invoice) => sum + (Number(invoice.balanceDue) || 0), 0) * 100) / 100;
  }

  setAmountFromSelectedInvoices(): void {
    if (this.invoices.length === 0) {
      return;
    }
    const total = this.selectedInvoicesTotal;
    this.form.get('amount')?.setValue(total > 0 ? total.toFixed(2) : '');
  }

  get selectedCard(): ChargeCardOption | undefined {
    const id = this.form.get('contactCardId')?.value;
    return this.cards.find(card => card.contactCardId === id);
  }

  get enteredAmount(): number {
    const value = Number(String(this.form.get('amount')?.value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
  }

  get surchargeAmount(): number {
    return Math.round(this.enteredAmount * (this.selectedCard?.surchargePercent ?? 0)) / 100;
  }

  get totalAmount(): number {
    return Math.round((this.enteredAmount + this.surchargeAmount) * 100) / 100;
  }

  /** Shows the amount with two decimals (1250 -> 1250.00) when the field loses focus. */
  formatAmount(): void {
    const control = this.form.get('amount');
    const value = Number(String(control?.value ?? '').replace(/[$,\s]/g, ''));
    if (control && String(control.value ?? '').trim() !== '' && Number.isFinite(value)) {
      control.setValue(value.toFixed(2));
    }
  }

  onCancel(): void {
    this.dialogRef.close(undefined);
  }

  onConfirm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const amount = this.enteredAmount;
    if (!(amount > 0)) {
      this.form.get('amount')?.setErrors({ min: true });
      this.form.markAllAsTouched();
      return;
    }
    const invoiceIds = this.form.get('invoiceIds')?.value ?? [];
    if (this.invoices.length > 0 && (invoiceIds.length === 0 || amount > this.selectedInvoicesTotal)) {
      this.form.get('amount')?.setErrors({ max: true });
      this.form.markAllAsTouched();
      return;
    }
    if (this.isLoadingCards) {
      return;
    }
    if (this.data.isAch) {
      this.dialogRef.close({ amount, invoiceIds });
      return;
    }
    if (!this.selectedCard) {
      return;
    }
    this.dialogRef.close({ amount, contactCardId: this.selectedCard.contactCardId, invoiceIds });
  }
}
