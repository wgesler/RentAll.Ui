import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, map, of, shareReplay } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { Currency, getCurrency } from '../models/accounting-enum';
import { ExchangeRateResponse } from '../models/invoice.model';

/** The "ShowUSD" toggle shared by the invoice list and rent roll (remembered in this browser), and today's rates to USD. */
@Injectable({
  providedIn: 'root'
})
export class CurrencyDisplayService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'accounting/';
  private readonly storageKey = 'rentall-show-amounts-in-usd';
  private showInUsd$ = new BehaviorSubject<boolean>(this.readStoredShowInUsd());
  private rateToUsdByCurrencyId = new Map<number, Observable<number | null>>();

  getShowInUsd$(): Observable<boolean> {
    return this.showInUsd$.asObservable();
  }

  setShowInUsd(showInUsd: boolean): void {
    try {
      localStorage.setItem(this.storageKey, showInUsd ? '1' : '0');
    } catch {
      // Storage unavailable: the choice lasts for this session only.
    }
    this.showInUsd$.next(showInUsd);
  }

  readStoredShowInUsd(): boolean {
    try {
      return localStorage.getItem(this.storageKey) === '1';
    } catch {
      return false;
    }
  }

  /** Today's rate from the currency to USD (1 for USD, null when it cannot be retrieved). Fetched once per currency. */
  getRateToUsd(currencyId: number | null | undefined): Observable<number | null> {
    const id = Number(currencyId ?? Currency.Usd);
    if (id === Currency.Usd) {
      return of(1);
    }
    const cached = this.rateToUsdByCurrencyId.get(id);
    if (cached) {
      return cached;
    }
    const code = getCurrency(id).substring(0, 3);
    const request = this.http.get<ExchangeRateResponse>(`${this.controller}exchange-rate/${code}`).pipe(
      map(response => {
        const rate = Number(response?.rate);
        return Number.isFinite(rate) && rate > 0 ? rate : null;
      }),
      catchError(() => {
        this.rateToUsdByCurrencyId.delete(id);
        return of(null);
      }),
      shareReplay(1)
    );
    this.rateToUsdByCurrencyId.set(id, request);
    return request;
  }
}
