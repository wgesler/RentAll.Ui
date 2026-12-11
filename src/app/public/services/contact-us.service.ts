import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../services/config.service';
import { ContactUsRequest } from '../models/contact-us.model';

@Injectable({
  providedIn: 'root'
})
export class ContactUsService {
  private configService = inject(ConfigService);

  private readonly commonController = this.configService.config().apiUrl + 'common/';
  // Anonymous call: bypass the auth interceptor.
  private readonly rawHttp = new HttpClient(inject(HttpBackend));

  sendContactUs(request: ContactUsRequest): Observable<void> {
    return this.rawHttp.post<void>(this.commonController + 'contact-us', request);
  }
}
