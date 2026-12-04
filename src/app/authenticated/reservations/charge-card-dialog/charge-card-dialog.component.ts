import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { take } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { ChargeCardOption } from '../models/reservation-model';
import { ReservationService } from '../services/reservation.service';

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
  private reservationService = inject(ReservationService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);

  cards: ChargeCardOption[] = [];
  isLoadingCards = !this.data.isAch;
  cardsError: string | null = null;

  form = this.fb.group({
    // Text, not a number input (no up/down arrows). Starts at the outstanding amount (before surcharge for cards).
    amount: [this.data.suggestedAmount > 0 ? this.data.suggestedAmount.toFixed(2) : '', [Validators.required, Validators.pattern(/^\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/)]],
    contactCardId: [null as number | null]
  });

  ngOnInit(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
    if (this.data.isAch) {
      return;
    }

    this.reservationService.getChargeCardOnFileOptions(this.data.reservationId, this.data.contactId).pipe(take(1)).subscribe({
      next: options => {
        this.cards = options?.cards ?? [];
        // The default card comes first and starts selected; staff can pick another.
        this.form.get('contactCardId')?.setValue(this.cards[0]?.contactCardId ?? null);
        if (this.cards.length === 0) {
          this.cardsError = 'This tenant has no card on file from Number.';
        }

        // Invoice surcharges are replaced at charge time, so start from what's owed before surcharge.
        const due = this.data.invoiceId
          ? options?.invoices?.find(invoice => invoice.invoiceId === this.data.invoiceId)?.balanceDue
          : options?.balanceDue;
        if (due !== undefined && due !== null && due > 0) {
          this.form.get('amount')?.setValue((Math.round(due * 100) / 100).toFixed(2));
        }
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
    if (this.data.isAch) {
      this.dialogRef.close({ amount });
      return;
    }
    if (this.isLoadingCards || !this.selectedCard) {
      return;
    }
    this.dialogRef.close({ amount, contactCardId: this.selectedCard.contactCardId });
  }
}
