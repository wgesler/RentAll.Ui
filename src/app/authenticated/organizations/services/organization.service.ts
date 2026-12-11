import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../../services/config.service';
import { BrandingRequest, BrandingResponse } from '../models/branding.model';
import { OrganizationPartnerSettingsResponse, OrganizationRequest, OrganizationResponse } from '../models/organization.model';

@Injectable({
    providedIn: 'root'
})

export class OrganizationService {
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  
  private readonly controller = this.configService.config().apiUrl + 'organization/';

  // GET: Get all organizations
  getOrganizations(): Observable<OrganizationResponse[]> {
    return this.http.get<OrganizationResponse[]>(this.controller);
  }

  // GET: Get organization by ID
  getOrganizationByGuid(organizationId: string): Observable<OrganizationResponse> {
    return this.http.get<OrganizationResponse>(this.controller + organizationId);
  }

  // POST: Create a new organization
  createOrganization(organization: OrganizationRequest): Observable<OrganizationResponse> {
    return this.http.post<OrganizationResponse>(this.controller, organization);
  }

  // PUT: Update entire organization
  updateOrganization(organization: OrganizationRequest): Observable<OrganizationResponse> {
    return this.http.put<OrganizationResponse>(this.controller, organization);
  }

  // DELETE: Delete organization
  deleteOrganization(organizationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + organizationId);
  }

  getPartnerSettings(organizationId: string): Observable<OrganizationPartnerSettingsResponse> {
    return this.http.get<OrganizationPartnerSettingsResponse>(this.controller + organizationId + '/partners');
  }

  addPartnerIn(organizationId: string, partnerOrganizationId: string): Observable<void> {
    return this.http.post<void>(this.controller + organizationId + '/partners/in/' + partnerOrganizationId, {});
  }

  deletePartnerIn(organizationId: string, partnerOrganizationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + organizationId + '/partners/in/' + partnerOrganizationId);
  }

  addPartnerOut(organizationId: string, partnerOrganizationId: string): Observable<void> {
    return this.http.post<void>(this.controller + organizationId + '/partners/out/' + partnerOrganizationId, {});
  }

  deletePartnerOut(organizationId: string, partnerOrganizationId: string): Observable<void> {
    return this.http.delete<void>(this.controller + organizationId + '/partners/out/' + partnerOrganizationId);
  }

  getBranding(): Observable<BrandingResponse> {
    return this.http.get<BrandingResponse>(this.controller + 'branding');
  }

  updateBranding(branding: BrandingRequest): Observable<BrandingResponse> {
    return this.http.put<BrandingResponse>(this.controller + 'branding', branding);
  }
}






