import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, Injector, inject } from '@angular/core';
import { BehaviorSubject, Observable, asyncScheduler, catchError, finalize, firstValueFrom, forkJoin, map, observeOn, of, shareReplay, switchMap, take, tap } from 'rxjs';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { ReservationEventsService } from './reservation-events.service';
import { AuthService } from '../../../services/auth.service';
import { ConfigService } from '../../../services/config.service';
import { MixedMappingService } from '../../../services/mixed-mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { ReservationCodeResponse, ReservationListResponse, ReservationActiveStateResponse, ReservationRequest, ReservationResponse, ReservationTrackerResponse, ReservationTrackerResponseGetByIdsRequest, ReservationTrackerResponseGetByIdsResponse, ReservationTrackerResponseOption, ReservationTrackerResponseOptionRequest, ReservationTrackerResponseRequest } from '../models/reservation-model';
import { ApplyReservationRentChangeRequest, RentHistoryRequest, RentHistoryResponse } from '../models/rent-history.model';
import { BilledMatchupResponse } from '../models/billed-matchup.model';
import { SecurityDepositService } from '../../accounting/services/security-deposit.service';
import { UNPAID_INVOICES_INACTIVATION_MESSAGE, UNRETURNED_SECURITY_DEPOSIT_INACTIVATION_MESSAGE } from '../models/reservation-enum';
import { FailedLoad } from '../../../shared/utils/startup-load.util';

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
  private utilityService = inject(UtilityService);

  private readonly controller = this.configService.config().apiUrl + 'reservation/';
  reservationSaved$ = this.reservationEvents.reservationSaved$;
  private allReservationCodes$ = new BehaviorSubject<ReservationCodeResponse[]>([]);
  private reservationCodesLoaded$ = new BehaviorSubject<boolean>(false);
  private loadedOrganizationId: string | null = null;
  private reservationCodesLoad$: Observable<ReservationCodeResponse[]> | null = null;
  private reservationCodesLoadOrganizationId: string | null = null;
  private failedLoad = new FailedLoad();
  private reservationLists = new Map<string, BehaviorSubject<ReservationListResponse[]>>();
  private reservationListLoads = new Map<string, Observable<ReservationListResponse[]>>();
  private reservationListOrganizationId: string | null = null;

  getOrganizationId(): string {
    return this.authService.getUser()?.organizationId?.trim() ?? '';
  }

  // GET: Get reservation list (summary view)
  getReservationList(): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'list');
  }

  // GET: Reservation list rows that overlap the date range (arrival <= endDate and departure >= startDate)
  getReservationListByDateRange(startDate: string, endDate: string): Observable<ReservationListResponse[]> {
    return this.http.post<ReservationListResponse[]>(this.controller + 'search', { startDate, endDate });
  }

  getReservationsByOwner(ownerId: string): Observable<ReservationListResponse[]> {
    return this.http.get<ReservationListResponse[]>(this.controller + 'owner/' + ownerId);
  }

  getReservationCodes(context?: HttpContext): Observable<ReservationCodeResponse[]> {
    return this.http.get<ReservationCodeResponse[]>(this.controller + 'codes', { context });
  }

  loadAllReservationCodes(context?: HttpContext): Observable<ReservationCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearReservationCodes();
      return of([]);
    }
    return this.getReservationCodes(context).pipe(
      tap((codes) => {
        this.failedLoad.clear();
        this.allReservationCodes$.next(codes || []);
        this.reservationCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Reservation Service - Error loading reservation codes:', err);
        this.failedLoad.markFailed();
        this.allReservationCodes$.next([]);
        this.reservationCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
        return of([]);
      })
    );
  }

  ensureReservationCodesLoaded(context?: HttpContext): Observable<ReservationCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearReservationCodes();
      return of([]);
    }
    if (this.reservationCodesLoaded$.value && this.loadedOrganizationId === id && !this.failedLoad.isTimeToTryAgain()) {
      return this.getAllReservationCodes().pipe(take(1));
    }
    if (!this.reservationCodesLoad$ || this.reservationCodesLoadOrganizationId !== id) {
      this.reservationCodesLoadOrganizationId = id;
      this.reservationCodesLoad$ = this.loadAllReservationCodes(context).pipe(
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
    this.refreshCachedReservationListsAfterMutation();
  }

  clearReservationCodes(): void {
    this.failedLoad.clear();
    this.reservationCodesLoad$ = null;
    this.reservationCodesLoadOrganizationId = null;
    this.allReservationCodes$.next([]);
    this.reservationCodesLoaded$.next(false);
    this.loadedOrganizationId = null;
    this.clearReservationLists();
  }

  /** Default reservation list window: 6 months back through 12 months ahead. */
  getDefaultReservationListDateRange(): { startDate: Date; endDate: Date } {
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setMonth(startDate.getMonth() - 6);
    const endDate = new Date();
    endDate.setHours(0, 0, 0, 0);
    endDate.setMonth(endDate.getMonth() + 12);
    return { startDate, endDate };
  }

  /** Board load window: 6 months before the board start through 12 months after, stretched to cover the board end and today. */
  getBoardReservationWindow(displayStartDate: Date | null, displayEndDate: Date | null): { startDate: Date; endDate: Date } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const anchor = displayStartDate ? new Date(displayStartDate) : new Date(today);
    anchor.setHours(0, 0, 0, 0);
    const startDate = new Date(anchor);
    startDate.setMonth(startDate.getMonth() - 6);
    const endDate = new Date(anchor);
    endDate.setMonth(endDate.getMonth() + 12);
    if (displayEndDate && displayEndDate.getTime() > endDate.getTime()) {
      endDate.setTime(displayEndDate.getTime());
    }
    if (today.getTime() < startDate.getTime()) {
      startDate.setTime(today.getTime());
    }
    if (today.getTime() > endDate.getTime()) {
      endDate.setTime(today.getTime());
    }
    return { startDate, endDate };
  }

  /** Loads the reservation list (a date range, or all when no dates) once per session; later calls return the cache and refresh it in the background. */
  ensureReservationListLoaded(startDate: Date | null = null, endDate: Date | null = null): Observable<ReservationListResponse[]> {
    const key = this.getReservationListKey(startDate, endDate);
    const id = this.getOrganizationId();
    if (!key || !id) {
      return of([]);
    }
    if (this.reservationListOrganizationId !== id) {
      this.clearReservationLists();
      this.reservationListOrganizationId = id;
    }
    const cached = this.reservationLists.get(key);
    if (cached) {
      this.loadReservationList(key).subscribe({ error: () => {} });
      return cached.pipe(take(1), observeOn(asyncScheduler));
    }
    return this.loadReservationList(key);
  }

  getAllReservationList(startDate: Date | null = null, endDate: Date | null = null): Observable<ReservationListResponse[]> {
    const key = this.getReservationListKey(startDate, endDate);
    const cached = key ? this.reservationLists.get(key) : undefined;
    return cached ? cached.asObservable() : of([]);
  }

  refreshCachedReservationListsAfterMutation(): void {
    this.reservationLists.forEach((_, key) => this.loadReservationList(key).subscribe({ error: () => {} }));
  }

  clearReservationLists(): void {
    this.reservationLists.clear();
    this.reservationListLoads.clear();
    this.reservationListOrganizationId = null;
  }

  loadReservationList(key: string): Observable<ReservationListResponse[]> {
    const inFlight = this.reservationListLoads.get(key);
    if (inFlight) {
      return inFlight;
    }
    const [startDate, endDate] = key.split('|');
    const source$ = key === 'all' ? this.getReservationList() : this.getReservationListByDateRange(startDate, endDate);
    const load$ = source$.pipe(
      map(list => list || []),
      tap(list => {
        const cached = this.reservationLists.get(key);
        if (cached) {
          cached.next(list);
        } else {
          this.reservationLists.set(key, new BehaviorSubject<ReservationListResponse[]>(list));
        }
      }),
      finalize(() => this.reservationListLoads.delete(key)),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.reservationListLoads.set(key, load$);
    return load$;
  }

  /** Cache key for a date range; no dates means the full list ('all'). */
  getReservationListKey(startDate: Date | null, endDate: Date | null): string {
    if (!startDate && !endDate) {
      return 'all';
    }
    const start = this.utilityService.formatDateOnlyForApi(startDate);
    const end = this.utilityService.formatDateOnlyForApi(endDate);
    return start && end ? start + '|' + end : '';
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
      return of({ allowed: false, message: 'The invoices for this reservation could not be verified. Please try again later, or contact your administrator.' });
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
    // The sidebar refreshes its badges from this event, including security deposits.
    this.reservationEvents.notifyReservationSaved(reservationId);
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

  getRentHistories(reservationId: string): Observable<RentHistoryResponse[]> {
    return this.http.get<RentHistoryResponse[]>(this.controller + 'rent-history/reservation/' + reservationId);
  }

  createRentHistory(request: RentHistoryRequest): Observable<RentHistoryResponse> {
    return this.http.post<RentHistoryResponse>(this.controller + 'rent-history', request);
  }

  updateRentHistory(request: RentHistoryRequest & { rentHistoryId: number }): Observable<RentHistoryResponse> {
    return this.http.put<RentHistoryResponse>(this.controller + 'rent-history', request);
  }

  deleteRentHistory(rentHistoryId: number): Observable<void> {
    return this.http.delete<void>(this.controller + 'rent-history/' + rentHistoryId);
  }

  applyReservationRentChange(request: ApplyReservationRentChangeRequest): Observable<RentHistoryResponse[]> {
    return this.http.post<RentHistoryResponse[]>(this.controller + 'rent-history/apply-rent-change', request);
  }

  /** Rebuilds Accounting.Billed for active reservations in the selected offices (Missing Invoice report). */
  setBilledIgnore(billedId: number, ignore: boolean): Observable<BilledMatchupResponse> {
    if (billedId <= 0) {
      throw new Error('BilledId is required to update ignore.');
    }

    return this.http.put<BilledMatchupResponse>(`${this.controller}billed/${billedId}/ignore`, { ignore });
  }
}

