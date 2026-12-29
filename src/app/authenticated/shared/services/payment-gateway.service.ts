import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SUPPRESS_GLOBAL_ERROR_TOAST } from '../../../interceptor/http-context';
import { ConfigService } from '../../../services/config.service';
import { PaymentGatewayReportRequest, PaymentGatewaySettlementReportRowResponse, PaymentGatewayTransactionReportRowResponse } from '../../accounting/models/payment-gateway-report.model';
import { ChargeCardOnFileOptions, ChargeCardOnFileRequest, ChargeCardOnFileResponse, PaymentLinkResponse, PaymentMethodsOnFileResponse } from '../models/payment-gateway.model';

/** Card and ACH payments through the office's payment gateway (api/payment-gateway): payment emails, charges on file and the gateway reports. */
@Injectable({ providedIn: 'root' })
export class PaymentGatewayService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'payment-gateway/';

  //#region Payment Emails
  /**
   * Emails a payment request to any contact. The link is the contact's; their current (or next) reservation is included
   * when they have one, as a reservation contact or its Tenant Incidentals tenant; otherwise it is card on file only.
   */
  sendContactPaymentRequestEmail(contactId: string): Observable<PaymentLinkResponse> {
    return this.http.post<PaymentLinkResponse>(this.controller + 'contact/' + contactId + '/payment-request-email', {});
  }

  /** contactId: the reservation's Tenant Incidentals tenant (the email and saved card are theirs); omit for the reservation's contact. */
  sendPaymentRequestEmail(reservationId: string, contactId?: string | null): Observable<PaymentLinkResponse> {
    return this.http.post<PaymentLinkResponse>(this.controller + 'reservation/' + reservationId + '/payment-request-email' + this.payerQuery(contactId), {});
  }
  //#endregion

  //#region Charge On File
  /** Whether the payer has a card and a bank account saved with the gateway; contactId: the reservation's Tenant Incidentals tenant. */
  getPaymentMethodsOnFile(reservationId: string, contactId?: string | null): Observable<PaymentMethodsOnFileResponse> {
    return this.http.get<PaymentMethodsOnFileResponse>(this.controller + 'reservation/' + reservationId + '/on-file' + this.payerQuery(contactId));
  }

  /** The payer's chargeable cards (default first, each with its surcharge %) and the balance due before surcharge. */
  /** contactId (optional): the reservation's Tenant Incidentals tenant: their cards, and only their invoices. */
  getChargeCardOnFileOptions(reservationId: string, contactId?: string | null): Observable<ChargeCardOnFileOptions> {
    return this.http.get<ChargeCardOnFileOptions>(this.controller + 'reservation/' + reservationId + '/charge-card-on-file/options' + this.payerQuery(contactId));
  }

  chargeCardOnFile(reservationId: string, amount: number, contactCardId?: number | null, contactId?: string | null, invoiceIds?: string[] | null): Observable<ChargeCardOnFileResponse> {
    const request: ChargeCardOnFileRequest = { amount, contactCardId: contactCardId ?? null, invoiceIds: invoiceIds ?? null };
    return this.http.post<ChargeCardOnFileResponse>(this.controller + 'reservation/' + reservationId + '/charge-card-on-file' + this.payerQuery(contactId), request, { context: this.resultDialogContext() });
  }

  /** ACH Debit: debits the payer's saved bank account. Same request and response as the card charge. */
  chargeBankOnFile(reservationId: string, amount: number, contactId?: string | null, invoiceIds?: string[] | null): Observable<ChargeCardOnFileResponse> {
    const request: ChargeCardOnFileRequest = { amount, invoiceIds: invoiceIds ?? null };
    return this.http.post<ChargeCardOnFileResponse>(this.controller + 'reservation/' + reservationId + '/charge-bank-on-file' + this.payerQuery(contactId), request, { context: this.resultDialogContext() });
  }
  //#endregion

  //#region Reports
  // Read live from the office's payment gateway (Accounting > Reports > Payment Gateway).
  getPaymentGatewayTransactions(request: PaymentGatewayReportRequest): Observable<PaymentGatewayTransactionReportRowResponse[]> {
    return this.http.post<PaymentGatewayTransactionReportRowResponse[]>(this.controller + 'report/transactions', request);
  }

  getPaymentGatewayAchReturns(request: PaymentGatewayReportRequest): Observable<PaymentGatewayTransactionReportRowResponse[]> {
    return this.http.post<PaymentGatewayTransactionReportRowResponse[]>(this.controller + 'report/ach-returns', request);
  }

  getPaymentGatewaySettlements(request: PaymentGatewayReportRequest): Observable<PaymentGatewaySettlementReportRowResponse[]> {
    return this.http.post<PaymentGatewaySettlementReportRowResponse[]>(this.controller + 'report/settlements', request);
  }
  //#endregion

  //#region Utility Methods
  /** Every charge opens its own result dialog, so the shared error pop-up is turned off. */
  private resultDialogContext(): HttpContext {
    return new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true);
  }

  /** ?contactId=… for a Tenant Incidentals tenant paying their own invoices; empty for the reservation's contact. */
  private payerQuery(contactId?: string | null): string {
    return contactId ? `?contactId=${encodeURIComponent(contactId)}` : '';
  }
  //#endregion
}
