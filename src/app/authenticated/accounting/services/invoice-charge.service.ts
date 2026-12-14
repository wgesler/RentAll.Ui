import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { Observable, catchError, map, of, switchMap, take } from 'rxjs';
import { getTenantInvoiceContactId } from '../../email/utils/tenant-invoice-recipient';
import { ChargeCardDialogComponent } from '../../reservations/charge-card-dialog/charge-card-dialog.component';
import { ChargeCardResultDialogComponent } from '../../reservations/charge-card-result-dialog/charge-card-result-dialog.component';
import { BillingMethod, isCreditCardBillingMethod } from '../../reservations/models/reservation-enum';
import { ReservationResponse } from '../../reservations/models/reservation-model';
import { TenantIncidentalsResponse } from '../../reservations/models/tenant-incidentals.model';
import { ChargeCardDialogData, ChargeCardDialogResult, ChargeCardInvoiceDue, ChargeCardOnFileResponse, ChargeCardResultDialogData } from '../../shared/models/payment-gateway.model';
import { PaymentGatewayService } from '../../shared/services/payment-gateway.service';
import { InvoiceChargeBadge, InvoiceChargeOutcome, InvoiceChargeRequest } from '../models/invoice.model';

/** Shared CC / ACH charge rules for invoices (desktop invoice list and mobile invoice page). */
@Injectable({ providedIn: 'root' })
export class InvoiceChargeService {
  private dialog = inject(MatDialog);
  private paymentGatewayService = inject(PaymentGatewayService);

  //#region Charge Rules
  /** Number payment badge: CC (card on file) or ACH (bank on file). A tenant invoice uses the Tenant Billing Method, otherwise the reservation's. */
  getChargeBadge(invoice: { contactId?: string | null; reservationId?: string | null } | null | undefined, reservation: Pick<ReservationResponse, 'companyId' | 'reservationTypeId' | 'billingMethodId'> | null | undefined, tenantIncidentals: TenantIncidentalsResponse | null | undefined): InvoiceChargeBadge {
    if (!invoice?.reservationId || !reservation) {
      return null;
    }
    const tenantContactId = getTenantInvoiceContactId({ contactId: invoice.contactId ?? '' }, reservation);
    if (!tenantContactId) {
      return isCreditCardBillingMethod(Number(reservation.billingMethodId)) ? 'CC' : null;
    }
    // Only the reservation's current Tenant Incidentals tenant can be charged for a tenant invoice.
    if (!tenantIncidentals || tenantIncidentals.tenantContactId !== tenantContactId) {
      return null;
    }
    const billingMethodId = Number(tenantIncidentals.billingMethodId);
    return isCreditCardBillingMethod(billingMethodId) ? 'CC' : billingMethodId === BillingMethod.AchDebit ? 'ACH' : null;
  }

  /** Who is charged: the Tenant Incidentals tenant for a tenant invoice, otherwise null (the reservation's payer). */
  getChargeContactId(invoice: { contactId?: string | null } | null | undefined, reservation: Pick<ReservationResponse, 'companyId' | 'reservationTypeId'> | null | undefined): string | null {
    return getTenantInvoiceContactId({ contactId: invoice?.contactId ?? '' }, reservation);
  }

  /** A typed amount (1,250.00 or $1250) as a 2-decimal number; 0 when it isn't a positive amount. */
  parseChargeAmount(value: unknown): number {
    const amount = Number(String(value ?? '').replace(/[$,\s]/g, ''));
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  }

  /** What the picked invoices owe before surcharge: the most a charge can be. */
  getSelectedInvoicesTotal(invoices: ChargeCardInvoiceDue[], invoiceIds: string[]): number {
    return Math.round(invoices.filter(invoice => invoiceIds.includes(invoice.invoiceId)).reduce((sum, invoice) => sum + (Number(invoice.balanceDue) || 0), 0) * 100) / 100;
  }

  /** The card surcharge on an amount (percent of the amount, 2 decimals). */
  getSurchargeAmount(amount: number, surchargePercent: number | null | undefined): number {
    return Math.round(amount * (surchargePercent ?? 0)) / 100;
  }
  //#endregion

  //#region Charge Actions
  /** CC / ACH action: opens the charge dialog, charges the payer on file and shows Number's answer. Emits true when the charge was approved. */
  chargeInvoiceOnFile(request: InvoiceChargeRequest, dialogConfig: MatDialogConfig = {}): Observable<boolean> {
    const reservationId = String(request.reservationId || '').trim();
    if (!reservationId) {
      return of(false);
    }
    const isAch = request.chargeBadge === 'ACH';
    const reservationCode = request.reservation?.reservationCode || '';
    // Tenant Incidentals: a tenant invoice is charged to the tenant (their card, their invoices), not the company.
    const contactId = this.getChargeContactId(request, request.reservation);
    const dialogRef = this.dialog.open<ChargeCardDialogComponent, ChargeCardDialogData, ChargeCardDialogResult | undefined>(ChargeCardDialogComponent, {
      ...dialogConfig,
      data: { reservationId, reservationCode, suggestedAmount: Math.max(0, Number(request.dueAmount) || 0), invoiceId: request.invoiceId, isAch, contactId },
      autoFocus: 'first-tabbable'
    });

    return dialogRef.afterClosed().pipe(take(1), switchMap(result => !result || !(result.amount > 0)
      ? of(false)
      : this.chargeOnFile(reservationId, reservationCode, isAch, result.amount, result.contactCardId ?? null, contactId, result.invoiceIds, dialogConfig).pipe(map(outcome => outcome.approved))));
  }

  /** Charges the payer's card (or debits their bank) on file and shows Number's answer. Emits whether it was approved and the open result dialog. */
  chargeOnFile(reservationId: string, reservationCode: string, isAch: boolean, amount: number, contactCardId: number | null, contactId: string | null, invoiceIds: string[], dialogConfig: MatDialogConfig = {}): Observable<InvoiceChargeOutcome> {
    const charge$: Observable<ChargeCardOnFileResponse> = isAch
      ? this.paymentGatewayService.chargeBankOnFile(reservationId, amount, contactId, invoiceIds)
      : this.paymentGatewayService.chargeCardOnFile(reservationId, amount, contactCardId, contactId, invoiceIds);
    return charge$.pipe(map(response => ({ approved: !!response?.approved, resultDialog: this.openChargeCardResultDialog({ reservationCode, response, isAch }, dialogConfig) })), catchError((err: HttpErrorResponse) => of({ approved: false, resultDialog: this.openChargeCardResultDialog(ChargeCardResultDialogComponent.fromHttpError(reservationCode, err, isAch), dialogConfig) })));
  }

  /** Shows Number's answer (approved, partial, declined or error) in a dialog staff can read, instead of a toast. */
  openChargeCardResultDialog(data: ChargeCardResultDialogData, dialogConfig: MatDialogConfig = {}): MatDialogRef<ChargeCardResultDialogComponent> {
    return this.dialog.open<ChargeCardResultDialogComponent, ChargeCardResultDialogData>(ChargeCardResultDialogComponent, {
      ...dialogConfig,
      data,
      autoFocus: 'first-tabbable'
    });
  }
  //#endregion
}
