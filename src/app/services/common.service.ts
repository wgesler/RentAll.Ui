import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, finalize, take } from 'rxjs';
import { EmailRequest, EmailResponse } from '../authenticated/email/models/email.model';
import { getOrganizationType } from '../authenticated/organizations/models/organization-enum';
import { OrganizationResponse } from '../authenticated/organizations/models/organization.model';
import { ExternalCalendarImportRequest, ExternalCalendarImportResponse } from '../authenticated/reservations/models/external-calendar-import.model';
import { OrganizationService } from '../authenticated/organizations/services/organization.service';
import { DailyQuote } from '../shared/models/daily-quote';
import { StateResponse } from '../shared/models/state-response';
import { retryTemporaryFailure } from '../shared/utils/startup-load.util';
import { AuthService } from './auth.service';
import { ConfigService } from './config.service';
@Injectable({
  providedIn: 'root'
})
export class CommonService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);
  private authService = inject(AuthService);
  private organizationService = inject(OrganizationService);

  private dailyQuote$ = new BehaviorSubject<DailyQuote>(null);
  private states$ = new BehaviorSubject<StateResponse[]>([]);
  private validStates$ = new BehaviorSubject<string[]>([]);
  private organization$ = new BehaviorSubject<OrganizationResponse>(null);
  private loadingOrganizationId: string | null = null;
  private readonly controller = this.configService.config().apiUrl + 'common/';

  // Daily Quote Methods
  getDailyQuote(): Observable<DailyQuote> {
    return this.dailyQuote$;
  }

  loadDailyQuote(): void {
    this.http.get<DailyQuote>(this.controller + 'daily-quote').pipe(retryTemporaryFailure(), take(1)).subscribe({
      next: (response) => {
        this.dailyQuote$.next(response);
      },
      error: () => {}
    });
  }

  
  // State Methods
  getStates(): Observable<string[]> {
    return this.validStates$;
  }

  getStatesValue(): string[] {
    return this.validStates$.value;
  }

  getStatesFullValue(): StateResponse[] {
    return this.states$.value;
  }

  loadStates(): void {
    this.http.get<StateResponse[]>(this.controller + 'state').pipe(retryTemporaryFailure(), take(1)).subscribe({
      next: (response) => {
        const states = response || [];
        // Save the entire structure
        this.states$.next(states);
        // Cache just the code values as string[]
        const stateCodes = states.map(state => state.code).filter(code => code && code !== '');
        this.validStates$.next(stateCodes);
      },
      error: () => {}
    });
  }

  // Organization Methods
  getOrganization(): Observable<OrganizationResponse> {
    return this.organization$;
  }

  getOrganizationValue(): OrganizationResponse {
    return this.organization$.value;
  }

  loadOrganization(context?: HttpContext): void {
    if (!this.authService.getIsLoggedIn()) {
      return;
    }

    const user = this.authService.getUser();
    if (!user || !user.organizationId) {
      return;
    }

    // At login the app and the start page both ask for this, so a request already on its way is not repeated.
    const organizationId = user.organizationId;
    if (this.loadingOrganizationId === organizationId) {
      return;
    }

    this.loadingOrganizationId = organizationId;
    this.organizationService.getOrganizationByGuid(organizationId, context).pipe(take(1), finalize(() => {
      if (this.loadingOrganizationId === organizationId) {
        this.loadingOrganizationId = null;
      }
    })).subscribe({
      next: (response) => {
        this.organization$.next(this.withOrganizationType(response));
      },
      error: () => {}
    });
  }

  getOrganizationTypeId(): number {
    return Number(this.organization$.value?.organizationTypeId ?? 0);
  }

  withOrganizationType(organization: OrganizationResponse | null): OrganizationResponse | null {
    if (!organization) {
      return organization;
    }
    return {
      ...organization,
      organizationType: getOrganizationType(organization.organizationTypeId)
    };
  }

  sendEmail(request: EmailRequest): Observable<EmailResponse> {
    return this.http.post<EmailResponse>(this.controller + 'send-email', request);
  }

  importExternalCalendar(externalCalendarUrl: string, propertyCode?: string): Observable<ExternalCalendarImportResponse> {
    const request: ExternalCalendarImportRequest = { externalCalendarUrl, propertyCode };
    return this.http.post<ExternalCalendarImportResponse>(this.controller + 'calendar/import', request);
  }
}
