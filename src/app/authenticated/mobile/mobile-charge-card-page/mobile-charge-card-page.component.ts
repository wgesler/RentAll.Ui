import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, Subject, catchError, finalize, map, of, switchMap, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { UtilityService } from '../../../services/utility.service';
import { InvoiceChargeBadge, InvoiceResponse } from '../../accounting/models/invoice.model';
import { InvoiceChargeService } from '../../accounting/services/invoice-charge.service';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { ReservationResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { TenantIncidentalsService } from '../../reservations/services/tenant-incidentals.service';
import { ChargeCardInvoiceDue, ChargeCardOption } from '../../shared/models/payment-gateway.model';
import { PaymentGatewayService } from '../../shared/services/payment-gateway.service';

/** Mobile Charge Card on File: the desktop charge dialog's fields (card, invoices, amount, surcharge) as a full page. */
@Component({
  standalone: true,
  selector: 'app-mobile-charge-card-page',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './mobile-charge-card-page.component.html',
  styleUrl: './mobile-charge-card-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileChargeCardPageComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private invoiceService = inject(InvoiceService);
  private invoiceChargeService = inject(InvoiceChargeService);
  private reservationService = inject(ReservationService);
  private tenantIncidentalsService = inject(TenantIncidentalsService);
  private paymentGatewayService = inject(PaymentGatewayService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  reservationId = '';
  invoiceId = '';
  invoice: InvoiceResponse | null = null;
  reservation: ReservationResponse | null = null;
  chargeBadge: InvoiceChargeBadge = null;
  contactId: string | null = null;
  cards: ChargeCardOption[] = [];
  invoices: ChargeCardInvoiceDue[] = [];
  loadError: string | null = null;
  cardsError: string | null = null;
  isCharging = false;

  form = this.fb.group({
    amount: ['', [Validators.required, Validators.pattern(/^\s*\$?\s*[0-9,]*\.?[0-9]{0,2}\s*$/)]],
    contactCardId: [null as number | null],
    invoiceIds: [[] as string[]]
  });

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['charge']));
  destroy$ = new Subject<void>();

  //#region Mobile-Charge-Card-Page
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.markViewForCheck());
    // The amount follows the invoices picked (what they owe before surcharge).
    this.form.get('invoiceIds')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.setAmountFromSelectedInvoices());
    this.reservationId = String(this.route.snapshot.paramMap.get('id') ?? '').trim();
    this.invoiceId = String(this.route.snapshot.paramMap.get('childId') ?? '').trim();
    this.loadCharge();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  back(): void {
    void this.router.navigate(['/mobile', 'reservations', 'invoices', this.reservationId, this.invoiceId]);
  }

  charge(): void {
    if (this.isCharging || !this.canCharge) {
      return;
    }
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
    const card = this.selectedCard;
    if (!card) {
      return;
    }
    this.isCharging = true;
    this.markViewForCheck();
    this.invoiceChargeService.chargeOnFile(this.reservationId, this.reservation?.reservationCode || '', false, amount, card.contactCardId, this.contactId, invoiceIds, { width: '95vw', maxWidth: '95vw' })
      .pipe(take(1), finalize(() => { this.isCharging = false; this.markViewForCheck(); })).subscribe(outcome => {
        // Approved: back to the invoice (it reloads with the new Paid / Due) once Number's answer is closed.
        if (outcome.approved) {
          outcome.resultDialog.afterClosed().pipe(take(1)).subscribe(() => this.back());
        }
      });
  }

  /** Shows the amount with two decimals (1250 -> 1250.00) when the field loses focus. */
  formatAmount(): void {
    const control = this.form.get('amount');
    const value = Number(String(control?.value ?? '').replace(/[$,\s]/g, ''));
    if (control && String(control.value ?? '').trim() !== '' && Number.isFinite(value)) {
      control.setValue(value.toFixed(2));
    }
  }
  //#endregion

  //#region Data Load Methods
  /** Invoice, then its reservation (and Tenant Incidentals) to know who is charged, then that payer's cards and unpaid invoices. */
  loadCharge(): void {
    if (!this.reservationId || !this.invoiceId) {
      this.loadError = 'This invoice could not be found. Please open it again from the invoice list.';
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge');
      return;
    }
    this.invoiceService.getInvoiceByGuid(this.invoiceId).pipe(
      take(1),
      switchMap(invoice => this.reservationService.getReservationByGuid(this.reservationId).pipe(map(reservation => ({ invoice, reservation })))),
      switchMap(({ invoice, reservation }) => this.tenantIncidentalsService.getTenantIncidentals(this.reservationId).pipe(catchError(() => of(null)), map(tenantIncidentals => ({ invoice, reservation, tenantIncidentals })))),
      switchMap(({ invoice, reservation, tenantIncidentals }) => {
        this.invoice = invoice;
        this.reservation = reservation;
        this.chargeBadge = this.invoiceChargeService.getChargeBadge(invoice, reservation, tenantIncidentals);
        this.contactId = this.invoiceChargeService.getChargeContactId(invoice, reservation);
        return this.chargeBadge === 'CC' ? this.paymentGatewayService.getChargeCardOnFileOptions(this.reservationId, this.contactId).pipe(catchError(() => {
          this.cardsError = 'The cards on file could not be loaded. Please try again later, or contact your administrator.';
          return of(null);
        })) : of(null);
      }),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge'))
    ).subscribe({
      next: options => {
        if (this.chargeBadge !== 'CC') {
          this.loadError = 'This reservation is not billed by credit card.';
          this.markViewForCheck();
          return;
        }
        // The default card comes first and starts selected; staff can pick another.
        this.cards = options?.cards ?? [];
        this.form.get('contactCardId')?.setValue(this.cards[0]?.contactCardId ?? null);
        if (options && this.cards.length === 0) {
          this.cardsError = 'This tenant does not have a card on file.';
        }
        // This invoice starts picked; otherwise every unpaid invoice is.
        this.invoices = options?.invoices ?? [];
        const startingInvoice = this.invoices.find(invoice => invoice.invoiceId === this.invoiceId);
        const startingIds = startingInvoice ? [startingInvoice.invoiceId] : this.invoices.map(invoice => invoice.invoiceId);
        this.form.get('invoiceIds')?.setValue(startingIds);
        if (this.invoices.length === 0) {
          const due = Math.round(((Number(this.invoice?.totalAmount) || 0) - (Number(this.invoice?.paidAmount) || 0)) * 100) / 100;
          this.form.get('amount')?.setValue(due > 0 ? due.toFixed(2) : '');
        }
        this.markViewForCheck();
      },
      error: () => {
        this.loadError = 'This invoice could not be loaded. Please try again later, or contact your administrator.';
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Get Methods
  get canCharge(): boolean {
    return !this.loadError && !this.cardsError && this.chargeBadge === 'CC' && !!this.selectedCard;
  }

  get selectedInvoicesTotal(): number {
    return this.invoiceChargeService.getSelectedInvoicesTotal(this.invoices, this.form.get('invoiceIds')?.value ?? []);
  }

  get selectedCard(): ChargeCardOption | undefined {
    const id = this.form.get('contactCardId')?.value;
    return this.cards.find(card => card.contactCardId === id);
  }

  get enteredAmount(): number {
    return this.invoiceChargeService.parseChargeAmount(this.form.get('amount')?.value);
  }

  get surchargeAmount(): number {
    return this.invoiceChargeService.getSurchargeAmount(this.enteredAmount, this.selectedCard?.surchargePercent);
  }

  get totalAmount(): number {
    return Math.round((this.enteredAmount + this.surchargeAmount) * 100) / 100;
  }
  //#endregion

  //#region Utility Methods
  setAmountFromSelectedInvoices(): void {
    if (this.invoices.length === 0) {
      return;
    }
    const total = this.selectedInvoicesTotal;
    this.form.get('amount')?.setValue(total > 0 ? total.toFixed(2) : '');
  }
  //#endregion
}
