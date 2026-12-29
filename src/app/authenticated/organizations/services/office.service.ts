import { HttpClient, HttpContext, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, finalize, of, shareReplay, switchMap, take, tap, throwError } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { OfficeRequest, OfficeResponse } from '../models/office.model';
import { GlobalSelectionService } from './global-selection.service';
import { FailedLoad } from '../../../shared/utils/startup-load.util';

@Injectable({
    providedIn: 'root'
})

export class OfficeService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private globalSelectionService = inject(GlobalSelectionService);

  
  private readonly controller = this.configService.config().apiUrl + 'organization/office/';
  private allOffices$ = new BehaviorSubject<OfficeResponse[]>([]);
  private officesLoaded$ = new BehaviorSubject<boolean>(false);
  private loadedOrganizationId: string | null = null;
  private officesLoad$: Observable<OfficeResponse[]> | null = null;
  private failedLoad = new FailedLoad();

   loadAllOffices(organizationId: string, context?: HttpContext): Observable<OfficeResponse[]> {
    const id = organizationId?.trim();
    if (!id) {
      this.allOffices$.next([]);
      this.officesLoaded$.next(true);
      this.loadedOrganizationId = null;
      return of([]);
    }
    return this.http.get<OfficeResponse[]>(this.controller + id, { context }).pipe(
      tap((offices) => {
        this.failedLoad.clear();
        this.allOffices$.next(this.globalSelectionService.filterOfficeListForUser(offices || []));
        this.officesLoaded$.next(true);
        this.loadedOrganizationId = id;
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Office Service - Error loading all offices:', err);
        this.failedLoad.markFailed();
        this.allOffices$.next([]);
        this.officesLoaded$.next(true); // Pages waiting for offices can go on. failedLoad makes the next page ask again.
        this.loadedOrganizationId = id;
        return of([]);
      })
    );
  }

  ensureOfficesLoaded(organizationId: string, context?: HttpContext): Observable<OfficeResponse[]> {
    const id = organizationId?.trim();
    if (!id) {
      this.clearOffices();
      return of([]);
    }
    if (this.officesLoaded$.value && this.loadedOrganizationId === id && !this.failedLoad.isTimeToTryAgain()) return this.getAllOffices().pipe(take(1));
    if (this.officesLoad$ && this.loadedOrganizationId === id) return this.officesLoad$;
    this.loadedOrganizationId = id;
    this.officesLoad$ = this.loadAllOffices(id, context).pipe(
      take(1),
      switchMap(() => this.getAllOffices().pipe(take(1))),
      finalize(() => this.officesLoad$ = null),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    return this.officesLoad$;
  }

  refreshOffices(organizationId: string): Observable<OfficeResponse[]> {
    this.officesLoaded$.next(false);
    this.loadedOrganizationId = null;
    this.officesLoad$ = null;
    return this.loadAllOffices(organizationId).pipe(take(1), switchMap(() => this.getAllOffices().pipe(take(1))));
  }

  /** Reload the global office cache and push to all getAllOffices() subscribers. */
  notifyOfficesChanged(organizationId: string): void {
    const id = organizationId?.trim();
    if (!id) {
      return;
    }
    this.refreshOffices(id).pipe(take(1)).subscribe();
  }

  /** True when the last load failed, so the office list is empty because of an error. */
  isOfficeLoadFailed(): boolean {
    return this.failedLoad.isFailed();
  }

  // Check if offices have been loaded
  areOfficesLoaded(): Observable<boolean> {
    return this.officesLoaded$.asObservable();
  }

  // Clear all offices (e.g., on logout)
  clearOffices(): void {
    this.failedLoad.clear();
    this.officesLoad$ = null;
    this.allOffices$.next([]);
    this.officesLoaded$.next(false);
    this.loadedOrganizationId = null;
  }

  // Get all offices as observable (returns BehaviorSubject - components should filter for non-empty)
  getAllOffices(): Observable<OfficeResponse[]> {
    return this.allOffices$.asObservable();
  }

  // Get all offices value synchronously (returns current value)
  getAllOfficesValue(): OfficeResponse[] {
    return this.allOffices$.value;
  }

  /** GET offices for an organization. organizationId is required; empty string will throw to avoid silent 400s. */
  getOffices(organizationId: string): Observable<OfficeResponse[]> {
    const id = organizationId?.trim();
    if (!id) {
      return throwError(() => new Error('organizationId is required to load offices'));
    }
    return this.http.get<OfficeResponse[]>(this.controller + id);
  }

  /** GET offices by organization (alias for getOffices for clarity at call sites). */
  getOfficesByOrganization(organizationId: string): Observable<OfficeResponse[]> {
    return this.getOffices(organizationId);
  }

  /** GET every office the default admin login can give itself, whatever role it has switched to. */
  getOfficesForOwnAccess(organizationId: string): Observable<OfficeResponse[]> {
    const params = new HttpParams().set('forOwnAccess', true);
    return this.http.get<OfficeResponse[]>(this.controller + organizationId, { params });
  }

  // GET: Get office by ID
  getOfficeById(officeId: number): Observable<OfficeResponse> {
    return this.http.get<OfficeResponse>(this.controller + officeId);
  }

  // POST: Create a new office
  createOffice(office: OfficeRequest): Observable<OfficeResponse> {
    return this.http.post<OfficeResponse>(this.controller, office);
  }

  // PUT: Update entire office
  updateOffice(office: OfficeRequest): Observable<OfficeResponse> {
    return this.http.put<OfficeResponse>(this.controller, office);
  }

  // DELETE: Delete office
  deleteOffice(officeId: number): Observable<void> {
    return this.http.delete<void>(this.controller + officeId);
  }
}


