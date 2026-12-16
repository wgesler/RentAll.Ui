import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../services/config.service';
import { StateResponse } from '../../shared/models/state-response';
import { ClientRequestCreateRequest } from '../models/client-request.model';

@Injectable({
  providedIn: 'root'
})
export class NewClientService {
  private configService = inject(ConfigService);

  private readonly commonController = this.configService.config().apiUrl + 'common/';
  // Anonymous call: bypass the auth interceptor.
  private readonly rawHttp = new HttpClient(inject(HttpBackend));

  getStates(): Observable<StateResponse[]> {
    return this.rawHttp.get<StateResponse[]>(this.commonController + 'state');
  }

  submitClientRequest(request: ClientRequestCreateRequest): Observable<void> {
    return this.rawHttp.post<void>(this.commonController + 'client-request', request);
  }
}
