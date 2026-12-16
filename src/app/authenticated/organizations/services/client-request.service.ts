import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { ClientRequestResponse, ClientRequestStatusUpdateRequest, ClientRequestUpdateRequest } from '../models/client-request.model';

/** Super Admin review of Get Started form requests. */
@Injectable({
  providedIn: 'root'
})
export class ClientRequestService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'organization/client-requests';

  getClientRequests(): Observable<ClientRequestResponse[]> {
    return this.http.get<ClientRequestResponse[]>(this.controller);
  }

  getClientRequestById(clientRequestId: string): Observable<ClientRequestResponse> {
    return this.http.get<ClientRequestResponse>(`${this.controller}/${clientRequestId}`);
  }

  updateClientRequest(clientRequestId: string, request: ClientRequestUpdateRequest): Observable<ClientRequestResponse> {
    return this.http.put<ClientRequestResponse>(`${this.controller}/${clientRequestId}`, request);
  }

  updateClientRequestStatus(clientRequestId: string, request: ClientRequestStatusUpdateRequest): Observable<ClientRequestResponse> {
    return this.http.put<ClientRequestResponse>(`${this.controller}/${clientRequestId}/status`, request);
  }
}
