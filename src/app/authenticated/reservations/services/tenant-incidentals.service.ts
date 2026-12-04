import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { TenantIncidentalsRequest, TenantIncidentalsResponse } from '../models/tenant-incidentals.model';

@Injectable({
  providedIn: 'root'
})
export class TenantIncidentalsService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'reservation/tenant-incidentals/';

  // GET: The reservation's tenant incidentals (null when it has none)
  getTenantIncidentals(reservationId: string): Observable<TenantIncidentalsResponse | null> {
    return this.http.get<TenantIncidentalsResponse | null>(this.controller + reservationId).pipe(map(response => response ?? null));
  }

  // GET: The reservations where the contact is the Tenant Incidentals tenant
  getReservationIdsByTenantContact(contactId: string): Observable<string[]> {
    return this.http.get<string[]>(this.controller + 'by-contact/' + contactId).pipe(map(ids => ids ?? []));
  }

  // PUT: Add or update the reservation's tenant incidentals
  saveTenantIncidentals(reservationId: string, request: TenantIncidentalsRequest): Observable<TenantIncidentalsResponse> {
    return this.http.put<TenantIncidentalsResponse>(this.controller + reservationId, request);
  }

  // DELETE: Remove the reservation's tenant incidentals
  deleteTenantIncidentals(reservationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + reservationId);
  }
}
