import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { ContactCardPanResponse, ContactCardRequest, ContactCardResponse } from '../models/contact.model';

@Injectable({ providedIn: 'root' })
export class ContactCardService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  private readonly controller = this.configService.config().apiUrl + 'contact/';

  /** All of the contact's cards, default first, then newest. */
  getContactCards(contactId: string): Observable<ContactCardResponse[]> {
    return this.http.get<ContactCardResponse[]>(this.controller + contactId + '/cards');
  }

  /** Make Default: the only way the default changes. Returns the contact's cards. */
  setDefaultContactCard(contactId: string, contactCardId: number): Observable<ContactCardResponse[]> {
    return this.http.put<ContactCardResponse[]>(this.controller + contactId + '/card/' + contactCardId + '/default', {});
  }

  setContactCardDisableSurcharge(contactId: string, contactCardId: number, disableSurcharge: boolean): Observable<ContactCardResponse[]> {
    return this.http.put<ContactCardResponse[]>(this.controller + contactId + '/card/' + contactCardId + '/disable-surcharge/' + disableSurcharge, {});
  }

  getContactCardPan(contactId: string, contactCardId: number): Observable<ContactCardPanResponse> {
    return this.http.get<ContactCardPanResponse>(this.controller + contactId + '/card/' + contactCardId + '/pan');
  }

  createContactCard(contactId: string, card: ContactCardRequest): Observable<ContactCardResponse> {
    return this.http.post<ContactCardResponse>(this.controller + contactId + '/card', card);
  }

  updateContactCard(contactId: string, contactCardId: number, card: ContactCardRequest): Observable<ContactCardResponse> {
    return this.http.put<ContactCardResponse>(this.controller + contactId + '/card/' + contactCardId, card);
  }

  deleteContactCard(contactId: string, contactCardId: number): Observable<void> {
    return this.http.delete<void>(this.controller + contactId + '/card/' + contactCardId);
  }
}
