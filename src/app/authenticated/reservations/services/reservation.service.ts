import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, Injector, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, finalize, firstValueFrom, forkJoin, map, of, shareReplay, switchMap, take, tap } from 'rxjs';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { ReservationEventsService } from './reservation-events.service';
import { AuthService } from '../../../services/auth.service';
import { ConfigService } from '../../../services/config.service';
import { MixedMappingService } from '../../../services/mixed-mapping.service';
import {
  ChargeCardOnFileOptions,
  ChargeCardOnFileRequest,
  ChargeCardOnFileResponse,
  ReservationPaymentLinkResponse,
  ReservationCodeResponse,
  ReservationListResponse,
  ReservationActiveStateResponse,
  ReservationRequest,
  ReservationResponse,
  ReservationTrackerResponse,
  ReservationTrackerResponseGetByIdsRequest,
  ReservationTrackerResponseGetByIdsResponse,
  ReservationTrackerResponseOption,
  ReservationTrackerResponseOptionRequest,
  ReservationTrackerResponseRequest
} from '../models/reservation-model';
import {
  ApplyReservationRentChangeRequest,
  ReservationPaymentRequest,
  ReservationPaymentResponse
} from '../models/reservation-payment.model';
import { BilledMatchupResponse } from '../models/billed-matchup.model';
import { SecurityDepositService } from '../../accounting/services/security-deposit.service';
import { UNPAID_INVOICES_INACTIVATION_MESSAGE, UNRETURNED_SECURITY_DEPOSIT_INACTIVATION_MESSAGE } from '../models/reservation-enum';

@Injectable({
  providedIn: 'root'
})
export class ReservationService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private authService = inject(AuthService);
  private mixedMappingService = inject(MixedMappingService);
  private securityDepositService = inject(SecurityDepositService);
  private reservationEvents = inject(ReservationEventsService);
  private injector = inject(Injector);

  private readonly controller = this.configService.config().apiUrl + 'reservation/';
  reservationSaved$ = this.reservationEvents.reservationSaved$;
  private allReservationCodes$ = new BehaviorSubject<ReservationCodeResponse[]>([]);
  private reservationCodesLoaded$ = new BehaviorSubject<boolean>(false);
  private loadedOrganizationId: string | null = null;
  private reservationCodesLoad$: Observable<ReservationCodeResponse[]> | null = null;
  private reservationCodesLoadOrganizationId: string | null = null;

  getOrganizationId(): string {
    return this.authService.getUser()?.organizationId?.trim() ?? '';
  }

  // GET: Get reservation list (summary view)
  getReservationList(): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'list');
  }

  getReservationsByOwner(ownerId: string): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'owner/' + ownerId);
  }

  getReservationCodes(): Observable<ReservationCodeResponse[]> {
    return this.http.get<ReservationCodeResponse[]>(this.controller + 'codes');
  }

  loadAllReservationCodes(): Observable<ReservationCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearReservationCodes();
      return of([]);
    }
    return this.getReservationCodes().pipe(
      tap((codes) => {
        this.allReservationCodes$.next(codes || []);
        this.reservationCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Reservation Service - Error loading reservation codes:', err);
        this.allReservationCodes$.next([]);
        this.reservationCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
        return of([]);
      })
    );
  }

  ensureReservationCodesLoaded(): Observable<ReservationCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearReservationCodes();
      return of([]);
    }
    if (this.reservationCodesLoaded$.value && this.loadedOrganizationId === id) {
      return this.getAllReservationCodes().pipe(take(1));
    }
    if (!this.reservationCodesLoad$ || this.reservationCodesLoadOrganizationId !== id) {
      this.reservationCodesLoadOrganizationId = id;
      this.reservationCodesLoad$ = this.loadAllReservationCodes().pipe(
        take(1),
        switchMap(() => this.getAllReservationCodes().pipe(take(1))),
        finalize(() => {
          this.reservationCodesLoad$ = null;
          this.reservationCodesLoadOrganizationId = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.reservationCodesLoad$;
  }

  refreshReservationCodes(): Observable<ReservationCodeResponse[]> {
    this.reservationCodesLoaded$.next(false);
    this.loadedOrganizationId = null;
    return this.loadAllReservationCodes().pipe(take(1), switchMap(() => this.getAllReservationCodes().pipe(take(1))));
  }

  /** Reload the global reservation codes cache and push to all getAllReservationCodes() subscribers. */
  notifyReservationCodesChanged(): void {
    this.refreshCachedReservationCodesAfterMutation();
  }

  refreshCachedReservationCodesAfterMutation(): void {
    const id = this.getOrganizationId() || this.loadedOrganizationId?.trim();
    if (!id) {
      return;
    }
    this.refreshReservationCodes().pipe(take(1)).subscribe();
  }

  clearReservationCodes(): void {
    this.reservationCodesLoad$ = null;
    this.reservationCodesLoadOrganizationId = null;
    this.allReservationCodes$.next([]);
    this.reservationCodesLoaded$.next(false);
    this.loadedOrganizationId = null;
  }

  getAllReservationCodes(): Observable<ReservationCodeResponse[]> {
    return this.allReservationCodes$.asObservable();
  }

  getAllReservationCodesValue(): ReservationCodeResponse[] {
    return this.allReservationCodes$.value;
  }

  // GET: ReservationList summary rows for a property (dropdowns, overlap checks, board context)
  getReservationsByPropertyId(propertyId: string): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'property/' + propertyId);
  }

  getActiveReservationsByPropertyId(propertyId: string): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'property/' + propertyId + '/active');
  }

  // GET: Get reservation by ID
  getReservationByGuid(reservationId: string): Observable<ReservationResponse> {
    return this.http.get<ReservationResponse>(this.controller + reservationId);
  }

  // POST: Create a new reservation
  createReservation(reservation: ReservationRequest): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(this.controller, reservation);
  }

  // PUT: Update entire reservation
  updateReservation(reservation: ReservationRequest): Observable<ReservationResponse> {
    return this.http.put<ReservationResponse>(this.controller, reservation);
  }

  validateReservationDeactivationAllowed(
    reservationId: string,
    officeIds: number[],
    reservationTypeId?: number | null
  ): Observable<{ allowed: boolean; message?: string }> {
    const normalizedOfficeIds = (officeIds ?? []).filter(id => id > 0);
    if (normalizedOfficeIds.length === 0) {
      return of({ allowed: false, message: 'Unable to verify invoices for this reservation.' });
    }

    return forkJoin({
      securityDepositBlocked: this.securityDepositService.shouldBlockReservationInactivation(
        reservationId,
        reservationTypeId
      ),
      hasUnpaidInvoices: this.injector.get(InvoiceService).hasUnpaidInvoicesForReservation(reservationId, normalizedOfficeIds)
    }).pipe(
      map(({ securityDepositBlocked, hasUnpaidInvoices }) => {
        if (securityDepositBlocked) {
          return { allowed: false, message: UNRETURNED_SECURITY_DEPOSIT_INACTIVATION_MESSAGE };
        }
        if (hasUnpaidInvoices) {
          return { allowed: false, message: UNPAID_INVOICES_INACTIVATION_MESSAGE };
        }
        return { allowed: true };
      })
    );
  }

  deactivateReservation(reservationId: string): Observable<ReservationActiveStateResponse> {
    return this.http.put<ReservationActiveStateResponse>(`${this.controller}${reservationId}/deactivate`, {});
  }

  activateReservation(reservationId: string): Observable<ReservationActiveStateResponse> {
    return this.http.put<ReservationActiveStateResponse>(`${this.controller}${reservationId}/activate`, {});
  }

  // Loads the reservation by id, maps every field to ReservationRequest, merges overrides, then PUTs.
  // Use this for inline/partial updates (list toggles, maintenance provider fields, etc.) so nothing is lost.
  async updateModifiedReservation(
    reservationId: string,
    overrides: Partial<ReservationRequest> | ((reservation: ReservationResponse) => Partial<ReservationRequest>)
  ): Promise<ReservationResponse> {
    const reservation = await firstValueFrom(this.getReservationByGuid(reservationId));
    const patch = typeof overrides === 'function' ? overrides(reservation) : overrides;
    const request = this.mixedMappingService.mapReservationResponseToRequest(reservation, patch);
    return firstValueFrom(this.updateReservation(request));
  }

  // DELETE: Delete reservation
  deleteReservation(reservationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + reservationId);
  }

  notifyReservationSaved(reservationId: string): void {
    this.reservationEvents.notifyReservationSaved(reservationId);
    this.securityDepositService.refreshSecurityDepositsOutstanding();
    this.notifyReservationCodesChanged();
  }

  getReservationTrackerResponsesByIds(reservationIds: string[]): Observable<ReservationTrackerResponseGetByIdsResponse> {
    const request: ReservationTrackerResponseGetByIdsRequest = { reservationIds };
    return this.http.post<ReservationTrackerResponseGetByIdsResponse>(this.controller + 'tracker-response/reservations', request);
  }

  createReservationTrackerResponse(request: ReservationTrackerResponseRequest): Observable<ReservationTrackerResponse> {
    return this.http.post<ReservationTrackerResponse>(this.controller + 'tracker-response', request);
  }

  updateReservationTrackerResponse(request: ReservationTrackerResponseRequest): Observable<ReservationTrackerResponse> {
    return this.http.put<ReservationTrackerResponse>(this.controller + 'tracker-response', request);
  }

  deleteReservationTrackerResponse(trackerResponseId: string): Observable<void> {
    return this.http.delete<void>(this.controller + 'tracker-response/' + trackerResponseId);
  }

  createReservationTrackerResponseOption(request: ReservationTrackerResponseOptionRequest): Observable<ReservationTrackerResponseOption> {
    return this.http.post<ReservationTrackerResponseOption>(this.controller + 'tracker-response-option', request);
  }

  deleteReservationTrackerResponseOption(trackerResponseId: string, trackerDefinitionOptionId: string): Observable<void> {
    return this.http.delete<void>(this.controller + 'tracker-response-option/' + trackerResponseId + '/' + trackerDefinitionOptionId);
  }

  getReservationPayments(reservationId: string): Observable<ReservationPaymentResponse[]> {
    return this.http.get<ReservationPaymentResponse[]>(this.controller + 'payment/reservation/' + reservationId);
  }

  createReservationPayment(request: ReservationPaymentRequest): Observable<ReservationPaymentResponse> {
    return this.http.post<ReservationPaymentResponse>(this.controller + 'payment', request);
  }

  updateReservationPayment(request: ReservationPaymentRequest & { reservationPaymentId: number }): Observable<ReservationPaymentResponse> {
    return this.http.put<ReservationPaymentResponse>(this.controller + 'payment', request);
  }

  deleteReservationPayment(reservationPaymentId: number): Observable<void> {
    return this.http.delete<void>(this.controller + 'payment/' + reservationPaymentId);
  }

  applyReservationRentChange(request: ApplyReservationRentChangeRequest): Observable<ReservationPaymentResponse[]> {
    return this.http.post<ReservationPaymentResponse[]>(this.controller + 'payment/apply-rent-change', request);
  }

  createPaymentLink(reservationId: string): Observable<ReservationPaymentLinkResponse> {
    return this.http.post<ReservationPaymentLinkResponse>(this.controller + reservationId + '/payment-link', {});
  }

  /**
   * Emails a payment request to any contact. The link is the contact's; their current (or next) reservation is included
   * when they have one, as a reservation contact or its Tenant Incidentals tenant; otherwise it is card on file only.
   */
  sendContactPaymentRequestEmail(contactId: string): Observable<ReservationPaymentLinkResponse> {
    return this.http.post<ReservationPaymentLinkResponse>(this.controller + 'contact/' + contactId + '/payment-request-email', {});
  }

  /** contactId: the reservation's Tenant Incidentals tenant (the email and saved card are theirs); omit for the reservation's contact. */
  sendPaymentRequestEmail(reservationId: string, contactId?: string | null): Observable<ReservationPaymentLinkResponse> {
    const query = contactId ? `?contactId=${encodeURIComponent(contactId)}` : '';
    return this.http.post<ReservationPaymentLinkResponse>(this.controller + reservationId + '/payment-request-email' + query, {});
  }

  /** The tenant's chargeable cards (default first, each with its surcharge %) and the balance due before surcharge. */
  /** contactId (optional): the reservation's Tenant Incidentals tenant: their cards, and only their invoices. */
  getChargeCardOnFileOptions(reservationId: string, contactId?: string | null): Observable<ChargeCardOnFileOptions> {
    return this.http.get<ChargeCardOnFileOptions>(this.controller + reservationId + '/charge-card-on-file/options' + this.payerQuery(contactId));
  }

  chargeCardOnFile(reservationId: string, amount: number, contactCardId?: number | null, contactId?: string | null, invoiceIds?: string[] | null): Observable<ChargeCardOnFileResponse> {
    const request: ChargeCardOnFileRequest = { amount, contactCardId: contactCardId ?? null, invoiceIds: invoiceIds ?? null };
    return this.http.post<ChargeCardOnFileResponse>(this.controller + reservationId + '/charge-card-on-file' + this.payerQuery(contactId), request);
  }

  /** ACH Debit: debits the tenant's bank account saved with Number. Same request and response as the card charge. */
  chargeBankOnFile(reservationId: string, amount: number, contactId?: string | null, invoiceIds?: string[] | null): Observable<ChargeCardOnFileResponse> {
    const request: ChargeCardOnFileRequest = { amount, invoiceIds: invoiceIds ?? null };
    return this.http.post<ChargeCardOnFileResponse>(this.controller + reservationId + '/charge-bank-on-file' + this.payerQuery(contactId), request);
  }

  /** ?contactId=… for a Tenant Incidentals tenant paying their own invoices; empty for the reservation's contact. */
  private payerQuery(contactId?: string | null): string {
    return contactId ? `?contactId=${encodeURIComponent(contactId)}` : '';
  }

  /** Rebuilds Accounting.Billed for active reservations in the selected offices (Missing Invoice report). */
  setBilledIgnore(billedId: number, ignore: boolean): Observable<BilledMatchupResponse> {
    if (billedId <= 0) {
      throw new Error('BilledId is required to update ignore.');
    }

    return this.http.put<BilledMatchupResponse>(`${this.controller}billed/${billedId}/ignore`, { ignore });
  }
}

