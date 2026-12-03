import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { LeaseAgreementRequest, LeaseAgreementResponse } from '../models/lease-agreement.model';

@Injectable({
  providedIn: 'root'
})
export class LeaseAgreementService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'reservation/lease-agreement/';

  // GET: Get the signed lease agreement for a reservation
  getLeaseAgreement(reservationId: string): Observable<LeaseAgreementResponse> {
    return this.http.get<LeaseAgreementResponse>(this.controller + reservationId);
  }

  // PUT: Upload / replace the signed lease agreement
  updateLeaseAgreement(reservationId: string, request: LeaseAgreementRequest): Observable<LeaseAgreementResponse> {
    return this.http.put<LeaseAgreementResponse>(this.controller + reservationId, request);
  }

  // DELETE: Remove the signed lease agreement
  deleteLeaseAgreement(reservationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + reservationId);
  }
}
