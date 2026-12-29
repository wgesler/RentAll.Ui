import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, asyncScheduler, catchError, finalize, firstValueFrom, observeOn, of, shareReplay, switchMap, take, tap } from 'rxjs';
import { map } from 'rxjs/operators';
import { ConfigService } from '../../../services/config.service';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { MixedMappingService } from '../../../services/mixed-mapping.service';
import { CalendarUrlResponse } from '../models/property-calendar';
import { PropertySelectionRequest, PropertySelectionResponse } from '../models/property-selection.model';
import { PropertySortService } from './property-sort.service';
import { PropertyCodeResponse, PropertyListResponse, PropertyRequest, PropertyResponse, PropertyTrackerResponse, PropertyTrackerResponseOption, PropertyTrackerResponseOptionRequest, PropertyTrackerResponseRequest } from '../models/property.model';
import { FailedLoad } from '../../../shared/utils/startup-load.util';

@Injectable({
    providedIn: 'root'
})

export class PropertyService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private mixedMappingService = inject(MixedMappingService);
  private propertySortService = inject(PropertySortService);

  
  private readonly controller = this.configService.config().apiUrl + 'property/';
  private allPropertyCodes$ = new BehaviorSubject<PropertyCodeResponse[]>([]);
  private propertyCodesLoaded$ = new BehaviorSubject<boolean>(false);
  private loadedOrganizationId: string | null = null;
  private propertyCodesLoad$: Observable<PropertyCodeResponse[]> | null = null;
  private propertyCodesLoadOrganizationId: string | null = null;
  private failedLoad = new FailedLoad();
  private propertySelectionLoad$: Observable<PropertySelectionResponse> | null = null;
  private propertySelectionLoadUserId: string | null = null;
  private propertyLists = new Map<string, BehaviorSubject<PropertyListResponse[]>>();
  private propertyListLoads = new Map<string, Observable<PropertyListResponse[]>>();
  private propertyListOrganizationId: string | null = null;
  private propertyListSources = new Map<string, () => Observable<PropertyListResponse[]>>();

getOrganizationId(): string {
    return this.authService.getUser()?.organizationId?.trim() ?? '';
  }

  // GET: Get property list (summary view)
  getPropertyList(): Observable<PropertyListResponse[]> {
    return this.http.get<PropertyListResponse[]>(this.controller + 'list').pipe(map(list => this.mapPropertyListResponses(list)));
  }

  getActivePropertyList(): Observable<PropertyListResponse[]> {
    return this.http.get<PropertyListResponse[]>(this.controller + 'active-list').pipe(map(list => this.mapPropertyListResponses(list)));
  }

  getPropertyCodes(context?: HttpContext): Observable<PropertyCodeResponse[]> {
    return this.http.get<PropertyCodeResponse[]>(this.controller + 'codes', { context });
  }

  loadAllPropertyCodes(context?: HttpContext): Observable<PropertyCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearPropertyCodes();
      return of([]);
    }
    return this.getPropertyCodes(context).pipe(
      tap((codes) => {
        this.failedLoad.clear();
        this.propertySortService.registerPropertyOffices(codes);
        this.allPropertyCodes$.next(this.sortPropertyCodes(codes));
        this.propertyCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Property Service - Error loading property codes:', err);
        this.failedLoad.markFailed();
        this.allPropertyCodes$.next([]);
        this.propertyCodesLoaded$.next(true);
        this.loadedOrganizationId = id;
        return of([]);
      })
    );
  }

  ensurePropertyCodesLoaded(context?: HttpContext): Observable<PropertyCodeResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      this.clearPropertyCodes();
      return of([]);
    }
    if (this.propertyCodesLoaded$.value && this.loadedOrganizationId === id && !this.failedLoad.isTimeToTryAgain()) {
      return this.getAllPropertyCodes().pipe(take(1));
    }
    if (!this.propertyCodesLoad$ || this.propertyCodesLoadOrganizationId !== id) {
      this.propertyCodesLoadOrganizationId = id;
      this.propertyCodesLoad$ = this.loadAllPropertyCodes(context).pipe(
        take(1),
        switchMap(() => this.getAllPropertyCodes().pipe(take(1))),
        finalize(() => {
          this.propertyCodesLoad$ = null;
          this.propertyCodesLoadOrganizationId = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.propertyCodesLoad$;
  }

  refreshPropertyCodes(): Observable<PropertyCodeResponse[]> {
    this.propertyCodesLoaded$.next(false);
    this.loadedOrganizationId = null;
    return this.loadAllPropertyCodes().pipe(take(1), switchMap(() => this.getAllPropertyCodes().pipe(take(1))));
  }

  /** Reload the global property codes cache and push to all getAllPropertyCodes() subscribers. */
  notifyPropertyCodesChanged(): void {
    this.refreshCachedPropertyCodesAfterMutation();
  }

refreshCachedPropertyCodesAfterMutation(): void {
    const id = this.getOrganizationId() || this.loadedOrganizationId?.trim();
    if (!id) {
      return;
    }
    this.refreshPropertyCodes().pipe(take(1)).subscribe();
    this.refreshCachedPropertyListsAfterMutation();
  }

  clearPropertyCodes(): void {
    this.failedLoad.clear();
    this.clearPropertySelectionLoad();
    this.propertyCodesLoad$ = null;
    this.propertyCodesLoadOrganizationId = null;
    this.allPropertyCodes$.next([]);
    this.propertyCodesLoaded$.next(false);
    this.loadedOrganizationId = null;
    this.clearPropertyLists();
  }

  getAllPropertyCodes(): Observable<PropertyCodeResponse[]> {
    // Sorted on read so a change to an office's Sort Properties Numerically applies without reloading the codes.
    return this.allPropertyCodes$.asObservable().pipe(map(codes => this.sortPropertyCodes(codes)));
  }

  ensurePropertyListLoaded(): Observable<PropertyListResponse[]> {
    return this.ensureCachedPropertyList('all', () => this.getPropertyList());
  }

  getAllPropertyList(): Observable<PropertyListResponse[]> {
    return this.getCachedPropertyList('all');
  }

  ensureActivePropertyListLoaded(): Observable<PropertyListResponse[]> {
    return this.ensureCachedPropertyList('active', () => this.getActivePropertyList());
  }

  getAllActivePropertyList(): Observable<PropertyListResponse[]> {
    return this.getCachedPropertyList('active');
  }

  ensurePropertySelectionListLoaded(userId: string): Observable<PropertyListResponse[]> {
    return this.ensureCachedPropertyList('user:' + userId, () => this.getPropertiesBySelectionCriteria(userId));
  }

  getAllPropertySelectionList(userId: string): Observable<PropertyListResponse[]> {
    return this.getCachedPropertyList('user:' + userId);
  }

  ensureActivePropertySelectionListLoaded(userId: string): Observable<PropertyListResponse[]> {
    return this.ensureCachedPropertyList('user-active:' + userId, () => this.getActivePropertiesBySelectionCriteria(userId));
  }

  getAllActivePropertySelectionList(userId: string): Observable<PropertyListResponse[]> {
    return this.getCachedPropertyList('user-active:' + userId);
  }

  /** Reload every property list already in the cache and push to their subscribers. */
  refreshCachedPropertyListsAfterMutation(): void {
    this.propertyLists.forEach((_, key) => this.loadCachedPropertyList(key).subscribe({ error: () => {} }));
  }

  clearPropertyLists(): void {
    this.propertyLists.clear();
    this.propertyListLoads.clear();
    this.propertyListSources.clear();
    this.propertyListOrganizationId = null;
  }

  /** Loads a property list once per session; later calls return the cache and refresh it in the background. */
  ensureCachedPropertyList(key: string, source: () => Observable<PropertyListResponse[]>): Observable<PropertyListResponse[]> {
    const id = this.getOrganizationId();
    if (!id) {
      return of([]);
    }
    if (this.propertyListOrganizationId !== id) {
      this.clearPropertyLists();
      this.propertyListOrganizationId = id;
    }
    this.propertyListSources.set(key, source);
    const cached = this.propertyLists.get(key);
    if (cached) {
      this.loadCachedPropertyList(key).subscribe({ error: () => {} });
      return cached.pipe(take(1), observeOn(asyncScheduler));
    }
    return this.loadCachedPropertyList(key);
  }

  getCachedPropertyList(key: string): Observable<PropertyListResponse[]> {
    const cached = this.propertyLists.get(key);
    return cached ? cached.asObservable() : of([]);
  }

  loadCachedPropertyList(key: string): Observable<PropertyListResponse[]> {
    const inFlight = this.propertyListLoads.get(key);
    if (inFlight) {
      return inFlight;
    }
    const source = this.propertyListSources.get(key);
    if (!source) {
      return of([]);
    }
    const load$ = source().pipe(
      map(list => list || []),
      tap(list => {
        const cached = this.propertyLists.get(key);
        if (cached) {
          cached.next(list);
        } else {
          this.propertyLists.set(key, new BehaviorSubject<PropertyListResponse[]>(list));
        }
      }),
      finalize(() => this.propertyListLoads.delete(key)),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.propertyListLoads.set(key, load$);
    return load$;
  }

  // GET: Get property by ID
  getPropertyByGuid(propertyId: string): Observable<PropertyResponse> {
    return this.http.get<PropertyResponse>(this.controller + propertyId).pipe(
      map((dto) => this.mappingService.mapPropertyResponse(dto as unknown as Record<string, unknown>))
    );
  }

  // POST: Create a new property
  createProperty(property: PropertyRequest): Observable<PropertyResponse> {
    return this.http.post<PropertyResponse>(this.controller, property).pipe(
      map((dto) => this.mappingService.mapPropertyResponse(dto as unknown as Record<string, unknown>)),
      tap(() => this.refreshCachedPropertyCodesAfterMutation())
    );
  }

  // PUT: Update entire property
  updateProperty(property: PropertyRequest): Observable<PropertyResponse> {
    return this.http.put<PropertyResponse>(this.controller, property).pipe(
      map((dto) => this.mappingService.mapPropertyResponse(dto as unknown as Record<string, unknown>)),
      tap(() => this.refreshCachedPropertyCodesAfterMutation())
    );
  }

  mergePropertyUpdateRequest(property: PropertyResponse, overrides: Partial<PropertyRequest>): PropertyRequest {
    return this.mixedMappingService.mapPropertyResponseToRequest(property, overrides);
  }

  /**
   * Loads the property by id, maps response to a full update request, merges overrides, then PUTs.
   */
  async updateModifiedProperty(
    propertyId: string,
    overrides: Partial<PropertyRequest> | ((property: PropertyResponse) => Partial<PropertyRequest>)
  ): Promise<PropertyResponse> {
    const property = await firstValueFrom(this.getPropertyByGuid(propertyId));
    const patch = typeof overrides === 'function' ? overrides(property) : overrides;
    const request = this.mixedMappingService.mapPropertyResponseToRequest(property, patch);
    return firstValueFrom(this.updateProperty(request));
  }

  // DELETE: Delete property
  deleteProperty(propertyId: string): Observable<void> {
    return this.http.delete<void>(this.controller + propertyId).pipe(
      tap(() => this.refreshCachedPropertyCodesAfterMutation())
    );
  }

  // GET: Get property selection criteria for a user
  // At login the app and the start page both ask for this, so a request already on its way is shared.
  getPropertySelection(userId: string, context?: HttpContext): Observable<PropertySelectionResponse> {
    if (this.propertySelectionLoad$ && this.propertySelectionLoadUserId === userId) {
      return this.propertySelectionLoad$;
    }
    const load$ = this.http.get<PropertySelectionResponse>(this.controller + 'selection/' + userId, { context }).pipe(
      finalize(() => {
        if (this.propertySelectionLoad$ === load$) {
          this.clearPropertySelectionLoad();
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.propertySelectionLoad$ = load$;
    this.propertySelectionLoadUserId = userId;
    return load$;
  }

  clearPropertySelectionLoad(): void {
    this.propertySelectionLoad$ = null;
    this.propertySelectionLoadUserId = null;
  }

  // PUT: Save property selection criteria for a user
  putPropertySelection(selection: PropertySelectionRequest): Observable<PropertySelectionResponse> {
    this.clearPropertySelectionLoad();
    return this.http.put<PropertySelectionResponse>(this.controller + 'selection/', selection).pipe(tap(() => this.refreshCachedPropertyListsAfterMutation()));
  }

  resetPropertySelection(userId: string): Observable<PropertySelectionResponse> {
    return this.putPropertySelection(this.buildDefaultPropertySelectionRequest(userId));
  }

  // POST: Get properties by selection criteria
  getPropertiesBySelectionCriteria(userId: string): Observable<PropertyListResponse[]> {
    return this.http.get<PropertyListResponse[]>(this.controller + 'user/' + userId).pipe(map(list => this.mapPropertyListResponses(list)));
  }

  getActivePropertiesBySelectionCriteria(userId: string): Observable<PropertyListResponse[]> {
    return this.http.get<PropertyListResponse[]>(this.controller + 'user/' + userId + '/active').pipe(map(list => this.mapPropertyListResponses(list)));
  }

  getPropertiesByOwner(ownerId: string): Observable<PropertyListResponse[]> {
    return this.http.get<PropertyListResponse[]>(this.controller + 'owner/' + ownerId).pipe(map(list => this.mapPropertyListResponses(list)));
  }

  mapPropertyListResponses(list: PropertyListResponse[] | null | undefined): PropertyListResponse[] {
    const mapped = (list || []).map(item => this.mappingService.mapPropertyListResponse(item as unknown as Record<string, unknown>));
    this.propertySortService.registerPropertyOffices(mapped);
    return this.propertySortService.sortByCode(mapped, property => property.propertyCode, property => property.officeId);
  }

  sortPropertyCodes(codes: PropertyCodeResponse[] | null | undefined): PropertyCodeResponse[] {
    return this.propertySortService.sortByCode(codes, code => code.propertyCode, code => code.officeId);
  }

  // GET: Get calendar URL/tokenized calendar response for a property
  getPropertyCalendarUrl(propertyId: string): Observable<CalendarUrlResponse> {
    return this.http.get<CalendarUrlResponse>(this.controller + propertyId + '/calendar/subscription-url');
  }

  getPropertyTrackerResponsesByOffices(includeInactive: boolean = false): Observable<PropertyTrackerResponse[]> {
    return this.http.get<PropertyTrackerResponse[]>(this.controller + 'tracker-response/offices?includeInactive=' + includeInactive);
  }

  getPropertyTrackerResponseOptionsByOffices(includeInactive: boolean = false): Observable<PropertyTrackerResponseOption[]> {
    return this.http.get<PropertyTrackerResponseOption[]>(this.controller + 'tracker-response-option/offices?includeInactive=' + includeInactive);
  }

  createPropertyTrackerResponse(request: PropertyTrackerResponseRequest): Observable<PropertyTrackerResponse> {
    return this.http.post<PropertyTrackerResponse>(this.controller + 'tracker-response', request);
  }

  updatePropertyTrackerResponse(request: PropertyTrackerResponseRequest): Observable<PropertyTrackerResponse> {
    return this.http.put<PropertyTrackerResponse>(this.controller + 'tracker-response', request);
  }

  deletePropertyTrackerResponse(trackerResponseId: string): Observable<void> {
    return this.http.delete<void>(this.controller + 'tracker-response/' + trackerResponseId);
  }

  createPropertyTrackerResponseOption(request: PropertyTrackerResponseOptionRequest): Observable<PropertyTrackerResponseOption> {
    return this.http.post<PropertyTrackerResponseOption>(this.controller + 'tracker-response-option', request);
  }

  deletePropertyTrackerResponseOption(trackerResponseId: string, trackerDefinitionOptionId: string): Observable<void> {
    return this.http.delete<void>(this.controller + 'tracker-response-option/' + trackerResponseId + '/' + trackerDefinitionOptionId);
  }

  buildDefaultPropertySelectionRequest(userId: string): PropertySelectionRequest {
    return {
      userId,
      fromUnitLevel: 0,
      toUnitLevel: 0,
      fromBeds: 0,
      toBeds: 0,
      accommodates: 0,
      maxRent: 0,
      propertyCode: null,
      propertyLeaseTypeId: 0,
      propertyTypeId: 0,
      city: null,
      state: null,
      cable: false,
      streaming: false,
      pool: false,
      jacuzzi: false,
      security: false,
      parking: false,
      pets: false,
      dogsOkay: false,
      catsOkay: false,
      smoking: false,
      highSpeedInternet: false,
      propertyStatusId: 0,
      officeCode: null,
      buildingCodes: [],
      regionCodes: [],
      areaCodes: []
    };
  }
}





