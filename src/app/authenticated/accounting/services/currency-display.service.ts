import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, map, of } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { Currency, getCurrency } from '../models/accounting-enum';
import { ExchangeRateResponse } from '../models/invoice.model';

/** The "ShowUSD" toggle shared by the lists and documents (remembered in this browser), and today's rates to USD. */
@Injectable({
  providedIn: 'root'
})
export class CurrencyDisplayService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'accounting/';
  private readonly storageKey = 'rentall-show-amounts-in-usd';
  private showInUsd$ = new BehaviorSubject<boolean>(this.readStoredShowInUsd());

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

  /** Today's rate from the currency to USD (1 for USD, null when it cannot be retrieved). Always a fresh call: rates are only saved on documents. */
  getRateToUsd(currencyId: number | null | undefined): Observable<number | null> {
    const id = Number(currencyId ?? Currency.Usd);
    if (id === Currency.Usd) {
      return of(1);
    }
    const code = getCurrency(id).substring(0, 3);
    return this.http.get<ExchangeRateResponse>(`${this.controller}exchange-rate/${code}`).pipe(
      map(response => {
        const rate = Number(response?.rate);
        return Number.isFinite(rate) && rate > 0 ? rate : null;
      }),
      catchError(() => of(null))
    );
  }
}
