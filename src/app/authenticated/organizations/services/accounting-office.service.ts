import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, finalize, map, of, shareReplay, switchMap, take, tap } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { AccountingOfficeRequest, AccountingOfficeResponse, AccountingOfficeCheckNumberUpdateRequest, AccountingOfficeCheckNumberUpdateResponse, AccountingOfficeCheckStockUpdateRequest, AccountingOfficeCheckStockUpdateResponse, AccountingOfficeWorkOrderNoUpdateRequest, AccountingOfficeWorkOrderNoUpdateResponse, ResyncAccountingOfficePostingStatusRequest, ReopenHardClosedPostingStatusRequest, ResyncAccountingOfficeClosedPeriodResult } from '../models/accounting-office.model';
import { FailedLoad } from '../../../shared/utils/startup-load.util';

@Injectable({
  providedIn: 'root'
})

export class AccountingOfficeService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);


  private allAccountingOffices$ = new BehaviorSubject<AccountingOfficeResponse[]>([]);
  private accountingOfficesLoaded$ = new BehaviorSubject<boolean>(false);
  private loadedOrganizationId: string | null = null;
  private accountingOfficesLoad$: Observable<AccountingOfficeResponse[]> | null = null;
  private failedLoad = new FailedLoad();
  private accountingOfficesLoadOrganizationId: string | null = null;
  private readonly controller = this.configService.config().apiUrl + 'organization/accounting-office/';

  getBankAccount(officeId: number): Observable<{ accountNo: string }> {
    return this.http.get<{ accountNo: string }>(`${this.controller}${officeId}/bank-account`);
  }

  resolveClearBankAccountNo(office: AccountingOfficeResponse | null): Observable<string> {
    if (!office?.officeId) {
      return of('');
    }
    const invoiceBank = (office.banks || []).find(bank => bank.useOnInvoices);
    const stored = (invoiceBank?.accountNo || office.accountNo || '').trim();
    if (stored && !stored.includes('*')) {
      return of(stored);
    }
    if (invoiceBank?.bankAccountId) {
      return this.http.get<{ accountNo: string }>(`${this.controller}${office.officeId}/bank/${invoiceBank.bankAccountId}/account-number`).pipe(
        map(result => (result?.accountNo || '').trim()),
        catchError(() => of(''))
      );
    }
    return this.getBankAccount(office.officeId).pipe(
      map(result => (result?.accountNo || '').trim()),
      catchError(() => of(''))
    );
  }

  resolveOfficeBankAccountNo(office: AccountingOfficeResponse | null): Observable<string> {
    if (!office?.officeId) {
      return of('');
    }
    const stored = (office.accountNo || '').trim();
    if (stored && !stored.includes('*')) {
      return of(stored);
    }
    return this.getBankAccount(office.officeId).pipe(
      map(result => (result?.accountNo || '').trim()),
      catchError(() => of(''))
    );
  }

  /** GET api/organization/accounting-office; SuperAdmin may pass organizationId to scope the list. */
  loadAllAccountingOffices(organizationId?: string, context?: HttpContext): Observable<AccountingOfficeResponse[]> {
    const id = organizationId?.trim() || '';
    const url = id ? `${this.controller}?organizationId=${encodeURIComponent(id)}` : this.controller;
    return this.http.get<AccountingOfficeResponse[]>(url, { context }).pipe(
      tap((rows) => {
        this.failedLoad.clear();
        this.allAccountingOffices$.next(rows || []);
        this.accountingOfficesLoaded$.next(true);
        this.loadedOrganizationId = id;
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Accounting Office Service - Error loading all accounting offices:', err);
        this.failedLoad.markFailed();
        this.allAccountingOffices$.next([]);
        this.accountingOfficesLoaded$.next(true);
        this.loadedOrganizationId = id;
        return of([]);
      })
    );
  }

  ensureAccountingOfficesLoaded(organizationId?: string, context?: HttpContext): Observable<AccountingOfficeResponse[]> {
    const id = organizationId?.trim() || '';
    if (this.accountingOfficesLoaded$.value && this.loadedOrganizationId === id && !this.failedLoad.isTimeToTryAgain()) {
      return this.getAllAccountingOffices().pipe(take(1));
    }
    if (!this.accountingOfficesLoad$ || this.accountingOfficesLoadOrganizationId !== id) {
      this.accountingOfficesLoadOrganizationId = id;
      this.accountingOfficesLoad$ = this.loadAllAccountingOffices(id || undefined, context).pipe(
        take(1),
        switchMap(() => this.getAllAccountingOffices().pipe(take(1))),
        finalize(() => {
          this.accountingOfficesLoad$ = null;
          this.accountingOfficesLoadOrganizationId = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.accountingOfficesLoad$;
  }

  refreshAccountingOffices(organizationId?: string): Observable<AccountingOfficeResponse[]> {
    this.accountingOfficesLoaded$.next(false);
    this.loadedOrganizationId = null;
    return this.loadAllAccountingOffices(organizationId).pipe(take(1), switchMap(() => this.getAllAccountingOffices().pipe(take(1))));
  }

  /** Reload the global accounting-office cache and push to all getAllAccountingOffices() subscribers. */
  notifyAccountingOfficesChanged(): void {
    this.refreshAccountingOffices().pipe(take(1)).subscribe();
  }

  clearAccountingOffices(): void {
    this.failedLoad.clear();
    this.accountingOfficesLoad$ = null;
    this.accountingOfficesLoadOrganizationId = null;
    this.allAccountingOffices$.next([]);
    this.accountingOfficesLoaded$.next(false);
    this.loadedOrganizationId = null;
  }

  getAllAccountingOffices(): Observable<AccountingOfficeResponse[]> {
    return this.allAccountingOffices$.asObservable();
  }

  getAllAccountingOfficesValue(): AccountingOfficeResponse[] {
    return this.allAccountingOffices$.value;
  }

  getAccountingOfficeById(officeId: number): Observable<AccountingOfficeResponse> {
    return this.http.get<AccountingOfficeResponse>(this.controller + officeId);
  }

  createAccountingOffice(office: AccountingOfficeRequest): Observable<AccountingOfficeResponse> {
    return this.http.post<AccountingOfficeResponse>(this.controller, office);
  }

  updateAccountingOffice(office: AccountingOfficeRequest): Observable<AccountingOfficeResponse> {
    return this.http.put<AccountingOfficeResponse>(this.controller, office);
  }

  updateAccountingOfficeWorkOrderNo(officeId: number, workOrderNo: number): Observable<AccountingOfficeWorkOrderNoUpdateResponse> {
    const body: AccountingOfficeWorkOrderNoUpdateRequest = { workOrderNo };
    return this.http.put<AccountingOfficeWorkOrderNoUpdateResponse>(this.controller + officeId + '/work-order-no', body);
  }

  updateAccountingOfficeCheckNumber(officeId: number, currentCheckNumber: number): Observable<AccountingOfficeCheckNumberUpdateResponse> {
    const body: AccountingOfficeCheckNumberUpdateRequest = { currentCheckNumber };
    return this.http.put<AccountingOfficeCheckNumberUpdateResponse>(this.controller + officeId + '/check-number', body);
  }

  updateAccountingOfficeCheckStock(officeId: number, body: AccountingOfficeCheckStockUpdateRequest): Observable<AccountingOfficeCheckStockUpdateResponse> {
    return this.http.put<AccountingOfficeCheckStockUpdateResponse>(this.controller + officeId + '/check-stock', body);
  }

  deleteAccountingOffice(officeId: number): Observable<void> {
    return this.http.delete<void>(this.controller + officeId);
  }

  resyncPostingStatus(officeId: number, request: ResyncAccountingOfficePostingStatusRequest): Observable<ResyncAccountingOfficeClosedPeriodResult> {
    return this.http.post<ResyncAccountingOfficeClosedPeriodResult>(`${this.controller}${officeId}/resync-posting-status`, request).pipe(
      map(result => this.mapResyncClosedPeriodResult(result))
    );
  }

  reopenHardClosedPostingStatus(officeId: number, request: ReopenHardClosedPostingStatusRequest): Observable<ResyncAccountingOfficeClosedPeriodResult> {
    return this.http.post<ResyncAccountingOfficeClosedPeriodResult>(`${this.controller}${officeId}/reopen-hard-closed-posting-status`, request).pipe(
      map(result => this.mapResyncClosedPeriodResult(result))
    );
  }

  private mapResyncClosedPeriodResult(result: ResyncAccountingOfficeClosedPeriodResult | Record<string, unknown>): ResyncAccountingOfficeClosedPeriodResult {
    return {
      successCount: Number(result['successCount'] ?? result['SuccessCount'] ?? 0),
      failedCount: Number(result['failedCount'] ?? result['FailedCount'] ?? 0),
      closedDateId: (result['closedDateId'] ?? result['ClosedDateId'] ?? null) as number | null | undefined,
      errors: (result['errors'] ?? result['Errors'] ?? []) as string[]
    };
  }

  getAccountingStartDate(office: AccountingOfficeResponse): Date {
    return new Date(office.startYear, office.startMonth - 1, 1);
  }

  getEarliestAccountingStartDate(offices: AccountingOfficeResponse[], officeIds?: number[]): Date | null {
    const scopedOffices = officeIds?.length
      ? offices.filter(office => officeIds.includes(Number(office.officeId)))
      : offices;

    if (!scopedOffices.length) {
      return null;
    }

    return scopedOffices.reduce<Date | null>((earliest, office) => {
      const start = this.getAccountingStartDate(office);
      return earliest == null || start < earliest ? start : earliest;
    }, null);
  }
}
