import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, asyncScheduler, finalize, observeOn, of, shareReplay, take, tap } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { ConfigService } from '../../../services/config.service';
import { ColorRequest, ColorResponse } from '../models/color.model';

@Injectable({
    providedIn: 'root'
})

export class ColorService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private authService = inject(AuthService);

  
  private readonly controller = this.configService.config().apiUrl + 'organization/color/';
  private allColors$ = new BehaviorSubject<ColorResponse[]>([]);
  private colorsLoadedOrganizationId: string | null = null;
  private colorsLoad$: Observable<ColorResponse[]> | null = null;

  /** Loads colors once per organization; later calls return the cache. */
  ensureColorsLoaded(): Observable<ColorResponse[]> {
    const id = this.authService.getUser()?.organizationId?.trim() ?? '';
    if (!id) {
      return of([]);
    }
    if (this.colorsLoadedOrganizationId === id) {
      return this.allColors$.pipe(take(1), observeOn(asyncScheduler));
    }
    if (!this.colorsLoad$) {
      this.colorsLoad$ = this.getColors().pipe(
        tap(colors => {
          this.allColors$.next(colors || []);
          this.colorsLoadedOrganizationId = id;
        }),
        finalize(() => this.colorsLoad$ = null),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.colorsLoad$;
  }

  getAllColors(): Observable<ColorResponse[]> {
    return this.allColors$.asObservable();
  }

  /** Reload the colors cache after a change and push to all getAllColors() subscribers. */
  refreshCachedColorsAfterMutation(): void {
    if (!this.colorsLoadedOrganizationId) {
      return;
    }
    this.getColors().pipe(take(1)).subscribe({ next: colors => this.allColors$.next(colors || []), error: () => {} });
  }

  // GET: Get all colors
  getColors(): Observable<ColorResponse[]> {
    return this.http.get<ColorResponse[]>(this.controller);
  }

  // GET: Get color by ID
  getColorById(colorId: number): Observable<ColorResponse> {
    return this.http.get<ColorResponse>(this.controller + colorId);
  }

  // POST: Create a new color
  createColor(color: ColorRequest): Observable<ColorResponse> {
    return this.http.post<ColorResponse>(this.controller, color).pipe(tap(() => this.refreshCachedColorsAfterMutation()));
  }

  // PUT: Update entire color
  updateColor(color: ColorRequest): Observable<ColorResponse> {
    return this.http.put<ColorResponse>(this.controller, color).pipe(tap(() => this.refreshCachedColorsAfterMutation()));
  }

  updateStatusEnabled(reservationStatusId: number, statusEnabled: boolean): Observable<void> {
    return this.http.put<void>(this.controller + 'status-enabled', { reservationStatusId, statusEnabled }).pipe(tap(() => this.refreshCachedColorsAfterMutation()));
  }
}


