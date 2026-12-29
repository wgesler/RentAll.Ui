import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, finalize, map, of, shareReplay, switchMap, take, tap, throwError } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { MappingService } from '../../../services/mapping.service';
import { LeadOwnerUpdateRequest } from '../../leads/models/lead-owner.model';
import { EntityType } from '../models/contact-enum';
import { AppendPropertyCodeToContactsRequest, AppendPropertyCodeToContactsResponse, ContactRequest, ContactResponse, W9ExtractResponse } from '../models/contact.model';
import { FileDetails } from '../../documents/models/document.model';
import { FailedLoad } from '../../../shared/utils/startup-load.util';

@Injectable({
    providedIn: 'root'
})

export class ContactService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private mappingService = inject(MappingService);

  
  private readonly controller = this.configService.config().apiUrl + 'contact/';
  private allContacts$ = new BehaviorSubject<ContactResponse[]>([]);
  private contactsLoaded$ = new BehaviorSubject<boolean>(false);
  private contactsLoad$: Observable<ContactResponse[]> | null = null;
  private failedLoad = new FailedLoad();

  loadAllContacts(context?: HttpContext): Observable<ContactResponse[]> {
    const url = this.controller;
    return this.http.get<ContactResponse[]>(url, { context }).pipe(
      map(contacts =>(contacts || []).map(c => this.mappingService.mapContactResponse(c as unknown as Record<string, unknown>))),
      tap(contacts => {
        this.failedLoad.clear();
        this.allContacts$.next(contacts || []);
        this.contactsLoaded$.next(true);
      }),
      catchError((err: HttpErrorResponse) => {
        console.error('Contact Service - Error loading all contacts:', err);
        this.failedLoad.markFailed();
        this.allContacts$.next([]);
        this.contactsLoaded$.next(true);
        return of([]);
      })
    );
  }

  ensureContactsLoaded(context?: HttpContext): Observable<ContactResponse[]> {
    if (this.contactsLoaded$.value && !this.failedLoad.isTimeToTryAgain()) return this.getAllContacts().pipe(take(1));
    if (!this.contactsLoad$) {
      this.contactsLoad$ = this.loadAllContacts(context).pipe(
        take(1),
        switchMap(() => this.getAllContacts().pipe(take(1))),
        finalize(() => this.contactsLoad$ = null),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.contactsLoad$;
  }

  refreshContacts(): Observable<ContactResponse[]> {
    return this.loadAllContacts().pipe(take(1), switchMap(() => this.getAllContacts().pipe(take(1))));
  }

  /** Reload the global contact cache and push to all getAllContacts() subscribers. */
  refreshCacheAfterMutation<T>(source: Observable<T>): Observable<T> {
    return source.pipe(
      switchMap(result =>
        this.loadAllContacts().pipe(
          map(() => result),
          catchError((err: HttpErrorResponse) => {
            console.error('Contact Service - Error refreshing contacts after mutation:', err);
            return throwError(() => err);
          })
        )
      )
    );
  }

  clearContacts(): void {
    this.failedLoad.clear();
    this.contactsLoad$ = null;
    this.allContacts$.next([]);
    this.contactsLoaded$.next(false);
  }

  getAllContacts(): Observable<ContactResponse[]> {
    return this.allContacts$;
  }

  getAllContactsValue(): ContactResponse[] {
    return this.allContacts$.value;
  }

  getAllCompanyContacts(): Observable<ContactResponse[]> {
    return this.allContacts$.pipe(map(contacts => contacts.filter(c => c.entityTypeId === EntityType.Company)));
  }

  getContacts(): Observable<ContactResponse[]> {
    return this.http.get<ContactResponse[]>(this.controller).pipe(
      map(contacts =>
        (contacts || []).map(c => this.mappingService.mapContactResponse(c as unknown as Record<string, unknown>))
      )
    );
  }

  /** SuperAdmin only: contacts for one organization (does not update the global contact cache). */
  getContactsByOrganization(organizationId: string): Observable<ContactResponse[]> {
    const id = String(organizationId || '').trim();
    if (!id) {
      return of([]);
    }
    return this.http.get<ContactResponse[]>(`${this.controller}organization/${id}`).pipe(
      map(contacts =>
        (contacts || []).map(c => this.mappingService.mapContactResponse(c as unknown as Record<string, unknown>))
      ),
      catchError((err: HttpErrorResponse) => {
        console.error('Contact Service - Error loading contacts by organization:', err);
        return throwError(() => err);
      })
    );
  }

  getContactByGuid(contactId: string): Observable<ContactResponse> {
    return this.http.get<ContactResponse>(this.controller + contactId).pipe(
      map(dto => this.mappingService.mapContactResponse(dto as unknown as Record<string, unknown>))
    );
  }

  createContact(contact: ContactRequest): Observable<ContactResponse> {
    return this.refreshCacheAfterMutation(
      this.http.post<ContactResponse>(this.controller, contact).pipe(
        map(dto => this.mappingService.mapContactResponse(dto as unknown as Record<string, unknown>))
      )
    );
  }

  updateContact(contact: ContactRequest): Observable<ContactResponse> {
    return this.refreshCacheAfterMutation(
      this.http.put<ContactResponse>(this.controller, contact).pipe(
        map(dto => this.mappingService.mapContactResponse(dto as unknown as Record<string, unknown>))
      )
    );
  }

  encryptStoredAccountNumbers(organizationId: string): Observable<{ converted: number }> {
    return this.http.post<{ converted: number }>(`${this.controller}account-numbers/encrypt-stored`, {
      organizationId
    });
  }

  clearBankInformation(contactId: string): Observable<void> {
    return this.http.delete<void>(`${this.controller}${contactId}/bank-information`);
  }

  getAccountNumber(contactId: string): Observable<{ accountNumber: string }> {
    return this.http.get<{ accountNumber: string }>(`${this.controller}${contactId}/account-number`);
  }

  retriggerOwnerLogin(contactId: string): Observable<ContactResponse> {
    return this.refreshCacheAfterMutation(
      this.http.post<ContactResponse>(`${this.controller}${contactId}/retrigger-owner-login`, {}).pipe(
        map(dto => this.mappingService.mapContactResponse(dto as unknown as Record<string, unknown>))
      )
    );
  }

  matchContactToLead(ownerLead: LeadOwnerUpdateRequest): Observable<ContactResponse> {
    return this.refreshCacheAfterMutation(
      this.http.put<ContactResponse>(this.controller + 'by-lead', ownerLead).pipe(
        map(dto => this.mappingService.mapContactResponse(dto as unknown as Record<string, unknown>))
      )
    );
  }

  deleteContact(contactId: string): Observable<void> {
    return this.refreshCacheAfterMutation(this.http.delete<void>(this.controller + contactId));
  }

  extractW9(organizationId: string, fileDetails: FileDetails): Observable<W9ExtractResponse> {
    return this.http.post<W9ExtractResponse>(`${this.controller}w9/extract`, {
      organizationId,
      fileDetails
    });
  }

  appendPropertyCodeToContacts(request: AppendPropertyCodeToContactsRequest): Observable<AppendPropertyCodeToContactsResponse> {
    return this.refreshCacheAfterMutation(this.http.post<AppendPropertyCodeToContactsResponse>(`${this.controller}append-property-code`, request));
  }
}
