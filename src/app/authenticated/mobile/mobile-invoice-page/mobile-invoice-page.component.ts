import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, catchError, finalize, firstValueFrom, map, of, switchMap, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { InvoiceChargeBadge, InvoiceResponse, LedgerLineResponse } from '../../accounting/models/invoice.model';
import { InvoiceChargeService } from '../../accounting/services/invoice-charge.service';
import { InvoiceDocumentService } from '../../accounting/services/invoice-document.service';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { ReservationService } from '../../reservations/services/reservation.service';
import { TenantIncidentalsService } from '../../reservations/services/tenant-incidentals.service';
import { withMobileEmailCreateRoute } from '../mobile-property-letter/mobile-property-letter-email';

@Component({
  standalone: true,
  selector: 'app-mobile-invoice-page',
  imports: [MaterialModule],
  templateUrl: './mobile-invoice-page.component.html',
  styleUrl: './mobile-invoice-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileInvoicePageComponent implements OnInit, OnChanges, OnDestroy {
  @Input() invoiceId = '';

  private invoiceService = inject(InvoiceService);
  private invoiceDocumentService = inject(InvoiceDocumentService);
  private invoiceChargeService = inject(InvoiceChargeService);
  private reservationService = inject(ReservationService);
  private tenantIncidentalsService = inject(TenantIncidentalsService);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private formatter = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  invoice: InvoiceResponse | null = null;
  lines: LedgerLineResponse[] = [];
  loadFailed = false;
  isPreparingEmail = false;
  chargeBadge: InvoiceChargeBadge = null;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['invoice', 'charge']));
  destroy$ = new Subject<void>();

  //#region Mobile-Invoice-Page
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadInvoice();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['invoiceId'] && !changes['invoiceId'].firstChange) {
      this.utilityService.addLoadItem(this.itemsToLoad$, 'invoice');
      this.utilityService.addLoadItem(this.itemsToLoad$, 'charge');
      this.loadInvoice();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  formatDate(value: string | null | undefined): string {
    const dateOnly = String(value || '').trim().slice(0, 10);
    const [year, month, day] = dateOnly.split('-');
    if (!year || !month || !day) {
      return dateOnly;
    }
    return `${month}/${day}/${year}`;
  }

  formatAmount(value: number | null | undefined): string {
    return this.formatter.currencyUsd(Number(value) || 0);
  }

  dueAmount(): number {
    const total = Number(this.invoice?.totalAmount) || 0;
    const paid = Number(this.invoice?.paidAmount) || 0;
    return Math.round((total - paid) * 100) / 100;
  }

  emailInvoice(): void {
    const invoice = this.invoice;
    if (!invoice || this.isPreparingEmail) {
      return;
    }
    this.isPreparingEmail = true;
    this.markViewForCheck();
    void withMobileEmailCreateRoute(this.router, async () => {
      try {
        await firstValueFrom(this.invoiceDocumentService.openInvoiceEmailDraft(invoice));
      } catch (err: unknown) {
        const message = this.invoiceDocumentService.getErrorMessage(err, 'The invoice email could not be created. Please try again later, or contact your administrator.');
        this.toastr.error(message, CommonMessage.Error);
      } finally {
        this.isPreparingEmail = false;
        this.markViewForCheck();
      }
    });
  }

  /** Charge Card: opens the mobile Charge Card page (the desktop charge dialog's fields). Greyed out unless the payer is billed by credit card. */
  chargeInvoice(): void {
    const reservationId = String(this.invoice?.reservationId || '').trim();
    if (!this.invoice || this.chargeBadge !== 'CC' || !reservationId) {
      return;
    }
    void this.router.navigate(['/mobile', 'reservations', 'invoices', reservationId, this.invoice.invoiceId, 'charge']);
  }
  //#endregion

  //#region Data Load Methods
  loadInvoice(): void {
    const invoiceId = this.invoiceId.trim();
    this.invoice = null;
    this.lines = [];
    this.loadFailed = false;
    if (!invoiceId) {
      this.loadFailed = true;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice');
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge');
      this.markViewForCheck();
      return;
    }

    this.invoiceService.getInvoiceByGuid(invoiceId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'invoice'))).subscribe({
      next: invoice => {
        this.invoice = invoice;
        this.lines = [...(invoice?.ledgerLines || [])].sort((left, right) => Number(left.lineNumber || 0) - Number(right.lineNumber || 0));
        this.loadChargeBadge();
        this.markViewForCheck();
      },
      error: () => {
        this.invoice = null;
        this.lines = [];
        this.loadFailed = true;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge');
        this.markViewForCheck();
      }
    });
  }

  /** Loads the invoice's reservation (and its Tenant Incidentals for a tenant invoice) to decide whether it can be charged by card. */
  loadChargeBadge(): void {
    const invoice = this.invoice;
    const reservationId = String(invoice?.reservationId || '').trim();
    this.chargeBadge = null;
    if (!invoice || !reservationId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge');
      return;
    }
    this.reservationService.getReservationByGuid(reservationId).pipe(take(1), switchMap(reservation => this.tenantIncidentalsService.getTenantIncidentals(reservationId).pipe(catchError(() => of(null)), map(tenantIncidentals => ({ reservation, tenantIncidentals })))), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'charge'))).subscribe({
      next: ({ reservation, tenantIncidentals }) => {
        this.chargeBadge = this.invoiceChargeService.getChargeBadge(invoice, reservation, tenantIncidentals);
        this.markViewForCheck();
      },
      error: () => {
        this.chargeBadge = null;
        this.markViewForCheck();
      }
    });
  }
  //#endregion
}
