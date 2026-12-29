import { HttpClient } from '@angular/common/http';
import { Injector, Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { JwtHelperService } from '@auth0/angular-jwt';
import { BehaviorSubject, Observable, catchError, map, of, take, tap } from 'rxjs';
import { RouterToken } from '../app.routes';
import { FeatureType } from '../authenticated/organizations/models/organization-enum';
import { FeatureResponse } from '../authenticated/organizations/models/organization-feature.model';
import { StartupPage } from '../authenticated/users/models/user-enums';
import { getSidebarFilterOptions, getStartupPageUrlForUser, hasAccountingFullAccess, hasAccountingNavAccess, seesOnlyOwnTickets } from '../authenticated/shared/access/role-access';
import { StorageKey } from '../enums/storage-keys-enum';
import { AuthResponse } from '../public/login/models/auth-response';
import { JwtContainer, JwtUser } from '../public/login/models/jwt';
import { LoginRequest } from '../public/login/models/login-request';
import { RefreshTokenRequest } from '../public/login/models/refresh-token-request';
import { UserGroups } from '../authenticated/users/models/user-enums';
import { GlobalSelectionService } from '../authenticated/organizations/services/global-selection.service';
import { AreaService } from '../authenticated/organizations/services/area.service';
import { BuildingService } from '../authenticated/organizations/services/building.service';
import { OfficeService } from '../authenticated/organizations/services/office.service';
import { RegionService } from '../authenticated/organizations/services/region.service';
import { OrganizationFeatureService } from '../authenticated/organizations/services/organization-feature.service';
import { AccountingOfficeService } from '../authenticated/organizations/services/accounting-office.service';
import { PropertyService } from '../authenticated/properties/services/property.service';
import { ReservationService } from '../authenticated/reservations/services/reservation.service';
import { resetViewportScroll, teardownCdkOverlayState, teardownCdkOverlayStateAfterPaint } from '../shared/utils/cdk-overlay.util';
import { ConfigService } from './config.service';
import { StorageService } from './storage.service';

@Injectable({
    providedIn: 'root'
})

export class AuthService {
    private http = inject(HttpClient);
    private router = inject(Router);
    private dialog = inject(MatDialog);
    private storageService = inject(StorageService);
    private configService = inject(ConfigService);
    private injector = inject(Injector);

    public jwtChanged$ = new BehaviorSubject<boolean>(false);
    private authData$ = new BehaviorSubject<AuthResponse>(new AuthResponse());
    private jwtContainer$ = new BehaviorSubject<JwtContainer | undefined>(undefined);
    private jwtHelperService = new JwtHelperService();
    private isLoggedIn$ = new BehaviorSubject<boolean>(false);
    private isLoggingOut$ = new BehaviorSubject<boolean>(false);

    private readonly controller = this.configService.config().apiUrl + 'auth/';

    constructor()
    {
        const authData = this.storageService.getItem(StorageKey.AuthData);
        const storageAuthData = authData !== null ? JSON.parse(authData) as AuthResponse : null;
        if (storageAuthData) { this.setAuthData(storageAuthData); }

        this.jwtContainer$.subscribe(() => { this.jwtChanged$.next(!this.jwtChanged$); });
    }

    login(request: LoginRequest): Observable<AuthResponse> {
        this.isLoggingOut$.next(false);
        this.clearSensitiveData();
        // Signing in again without signing out first must also reload the shared lists.
        this.isLoggedIn$.next(false);
        this.clearBootstrapCaches();
        return this.http.post<AuthResponse>(this.controller + 'login', request).pipe(
            tap(() => {
                const globalSelection = this.injector.get(GlobalSelectionService);
                globalSelection.resetFurnishedPropertySelection();
                globalSelection.resetPartnersBoardSelection();
            }),
            tap((response: AuthResponse) => this.setAuthData(response))
        );
    }

    logout(): Observable<boolean> {
        if (this.isLoggingOut$.value) {
            return of(true);
        }

        this.isLoggingOut$.next(true);

        const refreshToken = (this.authData$.value?.refreshToken || this.getAuthData()?.refreshToken || '').trim();
        const hasRefreshToken = refreshToken && refreshToken !== 'undefined' && refreshToken !== 'null';

        this.clearSensitiveData();
        this.isLoggedIn$.next(false);
        this.dialog.closeAll();
        teardownCdkOverlayState();
        resetViewportScroll();

        // Navigate immediately so login paints; clean overlays after paint (not before navigate).
        void this.router.navigateByUrl(RouterToken.Login, { replaceUrl: true }).finally(() => {
            teardownCdkOverlayStateAfterPaint(() => {
                resetViewportScroll();
                this.isLoggingOut$.next(false);
            });
        });
        if (hasRefreshToken) {
            const request: RefreshTokenRequest = { refreshToken };
            this.http.post<boolean>(this.controller + 'logout', request).pipe(
                take(1),
                catchError(() => of(false))
            ).subscribe();
        }

        return of(true);
    }

    refresh(): Observable<AuthResponse> {
        if (this.isLoggingOut$.value || !this.authData$.value?.refreshToken) {
            return of(new AuthResponse());
        }
        const request: RefreshTokenRequest = { refreshToken: this.authData$.value.refreshToken! };

        return this.http.post<AuthResponse>(this.controller + 'refresh', request).pipe(
            tap((response: AuthResponse) => this.buildRefreshAuthData(response)));
    }

    updatePassword(password: string, newPassword: string): Observable<any> {
        return this.http.put<any>(this.controller + 'password', { password, newPassword });
    }

    confirmPassword(password: string): Observable<boolean> {
        const candidate = (password || '').trim();
        if (!candidate) {
            throw new Error('Password is required for confirmation.');
        }

        return this.http.post<{ isConfirmed?: boolean }>(this.controller + 'confirm-password', { password: candidate }).pipe(
            map(response => response?.isConfirmed === true)
        );
    }

    getAuthData(): AuthResponse | null {
        return JSON.parse(this.storageService.getItem(StorageKey.AuthData) || null);
    }

    getIsAuth(): boolean {
        return !!this.jwtContainer$.value;
    }

    getUser(): JwtUser | null {
        return this.jwtContainer$.value?.user;
    }

    updateCurrentUserProfile(patch: Partial<JwtUser>): void {
        const currentContainer = this.jwtContainer$.value;
        if (!currentContainer?.user) {
            return;
        }

        const nextUser = {
            ...currentContainer.user,
            ...patch
        } as JwtUser;

        if (nextUser.startupPage !== undefined) {
            nextUser.startupPageId = nextUser.startupPage;
        } else if (nextUser.startupPageId !== undefined) {
            nextUser.startupPage = nextUser.startupPageId;
        }

        const nextContainer = new JwtContainer(currentContainer.sub, currentContainer.exp, nextUser);
        this.jwtContainer$.next(nextContainer);
    }

    /** Whether `groups` (default: signed-in user) includes the given role (string or numeric token from JWT). */
    hasRole(role: UserGroups, groups?: Array<string | number> | undefined): boolean {
        const userGroups = groups ?? this.getUser()?.userGroups;
        if (!userGroups?.length) {
            return false;
        }
        return userGroups.some(group => {
            if (typeof group === 'string') {
                if (group === UserGroups[role]) {
                    return true;
                }
                const parsed = Number(group);
                return !isNaN(parsed) && parsed === role;
            }
            return typeof group === 'number' && group === role;
        });
    }

    /** Organization Admin role only (not OfficeAdmin or SuperAdmin). */
    isOrgAdmin(): boolean {
        return this.hasRole(UserGroups.Admin);
    }

    /** Admin and IT Admin can open the RentAll ticket tabs without the ticketing feature. */
    canViewRentAllTickets(): boolean {
        return this.isOrgAdmin() || this.hasRole(UserGroups.ITAdmin);
    }

    /** Facilities, Housekeeping and Inspector users: My Tickets and Closed only, with just their own tickets. */
    seesOnlyOwnTickets(): boolean {
        return seesOnlyOwnTickets(this.getUser()?.userGroups as Array<string | number> | undefined);
    }

    /** Admin, SuperAdmin, or OfficeAdmin. */
    isAdmin(): boolean {
        return this.isOrgAdmin()
            || this.hasRole(UserGroups.SuperAdmin)
            || this.hasRole(UserGroups.OfficeAdmin);
    }

    isOwnerAdmin(): boolean {
        return this.hasRole(UserGroups.Admin)
            || this.hasRole(UserGroups.OwnerAdmin)
            || this.hasRole(UserGroups.OfficeAdmin);
    }

    isInAccounting(): boolean {
        return this.hasRole(UserGroups.SuperAdmin)
            || this.hasRole(UserGroups.Admin)
            || this.hasRole(UserGroups.Accounting)
            || this.hasRole(UserGroups.AccountingAdmin);
    }

    canViewCommissions(): boolean {
        return this.hasRole(UserGroups.SuperAdmin)
            || this.hasRole(UserGroups.Admin)
            || this.hasRole(UserGroups.Agent)
            || this.hasRole(UserGroups.AgentAdmin);
    }

    //#region Organization feature access
    /** Org-scoped feature flag from JWT bootstrap and live feature cache. SuperAdmin bypasses all checks. */
    hasOrganizationFeature(featureType: FeatureType, features?: FeatureResponse[]): boolean {
        if (this.hasRole(UserGroups.SuperAdmin)) {
            return true;
        }

        const organizationId = this.getUser()?.organizationId?.trim() ?? '';
        if (!organizationId) {
            return false;
        }

        const featureService = this.injector.get(OrganizationFeatureService);
        if (features?.length) {
            return featureService.hasFeatureAccess(organizationId, featureType, features);
        }

        if (featureService.isFeaturesLoadedForOrganization(organizationId)) {
            return featureService.hasFeatureAccess(organizationId, featureType);
        }

        const enabledFeatureTypeIds = this.getUser()?.enabledFeatureTypeIds;
        if (enabledFeatureTypeIds !== undefined) {
            return enabledFeatureTypeIds.includes(featureType);
        }

        return featureService.hasFeatureAccess(organizationId, featureType);
    }

    hasMainProgramAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.MainProgram, features);
    }

    hasTicketingAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Ticketing, features);
    }

    hasDocuSignAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.DocuSign, features);
    }

    hasDocuSignUserId(): boolean {
        return (this.getUser()?.docuSignUserId?.trim() ?? '').length > 0;
    }

    canUseDocuSign(features?: FeatureResponse[]): boolean {
        return this.hasDocuSignAccess(features) && this.hasDocuSignUserId();
    }

    hasQuickBooksAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.QuickBooks, features);
    }

    /** Organization Accounting feature flag (not the same as user role checks such as isInAccounting). */
    hasAccountingAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Accounting, features);
    }

    hasAccountingNavAccess(): boolean {
        return hasAccountingNavAccess(this.getUser()?.userGroups as Array<string | number> | undefined);
    }

    /** General Ledger within Accounting (Admins only). Owners and Reports need only hasAccountingNavAccess. */
    hasAccountingFullAccess(): boolean {
        return hasAccountingFullAccess(this.getUser()?.userGroups as Array<string | number> | undefined);
    }

    hasAccessToLeads(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Leads, features);
    }

    hasAccessToOwners(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Owners, features);
    }

    hasLeasingAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Leasing, features);
    }

    hasAccessToManagement(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.Management, features);
    }

    hasPartnerIntegrationAccess(features?: FeatureResponse[]): boolean {
        return this.hasOrganizationFeature(FeatureType.PartnerIntegration, features);
    }
    //#endregion

    getSessionId(): string | null {
        return this.jwtContainer$?.value?.sub;
    }

    getStartupPageUrl(organizationTypeId?: number | null): string {
        const user = this.getUser();
        const userGroups = user?.userGroups as Array<string | number> | undefined;
        const startupPageId = user?.startupPage ?? user?.startupPageId ?? StartupPage.Dashboard;
        const options = getSidebarFilterOptions(this, organizationTypeId);
        return getStartupPageUrlForUser(startupPageId, userGroups, options);
    }

    setAuthData(response: AuthResponse): void {
        try {
            if (!response) {
                console.error('Response is null or undefined');
                return;
            }

            this.authData$.next(response);
            this.storageService.addItem(StorageKey.AccessEvent, 'true');

            const authorizationDataStorage = JSON.stringify(this.storageService.getItem(StorageKey.AuthData));
            if (authorizationDataStorage) { this.storageService.removeItem(StorageKey.AuthData); }

            // Use the response parameter directly - API returns camelCase
            const accessToken = response?.accessToken;
            if (!accessToken) {
                console.error('No accessToken found in response. Response object:', response);
                return;
            }

            const tokenEnc = this.jwtHelperService.decodeToken(accessToken);
            if (!tokenEnc) {
                console.error('Failed to decode JWT token');
                return;
            }

            const token = tokenEnc as any;
            
            // Check if token has the expected structure
            if (!token.sub) {
                console.error('JWT token does not contain sub property. Token structure:', token);
                return;
            }

            // The user property might be in different formats
            let jwtUserObj: any = null;
            
            if (token.user) {
                // If user is a base64-encoded string, decode it
                try {
                    jwtUserObj = JSON.parse(atob(token.user));
                } catch (e) {
                    // If it's not base64, try parsing directly
                    try {
                        jwtUserObj = typeof token.user === 'string' ? JSON.parse(token.user) : token.user;
                    } catch (parseError) {
                        console.error('Error parsing token.user:', parseError);
                        console.error('Token.user value:', token.user);
                        // If parsing fails, try using token.user directly if it's already an object
                        jwtUserObj = typeof token.user === 'object' ? token.user : null;
                    }
                }
            } else if (token.UserGuid || token.userGuid || token.UserId || token.userId) {
                // If user properties are directly on the token
                jwtUserObj = token;
            } else {
                console.error('JWT token does not contain user property or user data. Token structure:', token);
                console.error('Available token keys:', Object.keys(token));
                return;
            }

            if (!jwtUserObj) {
                console.error('Failed to parse user object from JWT');
                console.error('Token structure:', token);
                return;
            }

            // Normalize properties on decoded jwt.user as lowercase member.
            if (jwtUserObj.properties === undefined && jwtUserObj.Properties !== undefined) {
                jwtUserObj.properties = jwtUserObj.Properties;
            }
            if (jwtUserObj.properties === undefined && token.Properties !== undefined) {
                jwtUserObj.properties = token.Properties;
            }
            if (jwtUserObj.properties === undefined) {
                jwtUserObj.properties = '';
            }

            try {
                const jwtContainer = new JwtContainer(token.sub || '', token.exp || 0, jwtUserObj);
                
                this.storageService.addItem(StorageKey.AuthData, JSON.stringify(response));
                this.jwtContainer$.next(jwtContainer);
                this.isLoggedIn$.next(this.getIsLoggedIn());
                this.seedOrganizationFeaturesFromJwt(jwtContainer.user);
            } catch (containerError) {
                console.error('Error creating JwtContainer:', containerError);
                console.error('JWT User Object:', jwtUserObj);
                console.error('Token:', token);
                // Clear any partial state
                this.jwtContainer$.next(undefined);
                this.isLoggedIn$.next(false);
                return;
            }
        } catch (error) {
            console.error('Error in setAuthData:', error);
            // Clear any partial state
            this.jwtContainer$.next(undefined);
            this.isLoggedIn$.next(false);
        }
    }

    getIsLoggedIn(): boolean {
        return !!(this.getAuthData() && this.getIsAuth());
    }

    getIsLoggedIn$(): Observable<boolean> {
        return this.isLoggedIn$;
    }

    isLoggingOut(): boolean {
        return this.isLoggingOut$.value;
    }

    clearSensitiveData(): void {
        this.authData$.next(new AuthResponse());
        this.jwtContainer$.next(undefined);
        this.storageService.removeItem(StorageKey.AuthData);
        this.storageService.removeItem(StorageKey.AccessEvent);
        try {
            const globalSelection = this.injector.get(GlobalSelectionService);
            globalSelection.resetFurnishedPropertySelection();
            globalSelection.resetPartnersBoardSelection();
        } catch {
            /* GlobalSelectionService may not be available during teardown */
        }
    }

    clearBootstrapCaches(): void {
        try {
            this.injector.get(OfficeService).clearOffices();
            this.injector.get(RegionService).clearRegions();
            this.injector.get(AreaService).clearAreas();
            this.injector.get(BuildingService).clearBuildings();
            this.injector.get(PropertyService).clearPropertyCodes();
            this.injector.get(ReservationService).clearReservationCodes();
            this.injector.get(OrganizationFeatureService).clearFeatures();
            this.injector.get(AccountingOfficeService).clearAccountingOffices();
        } catch {
            /* Bootstrap services may not be available during teardown */
        }
    }


  buildRefreshAuthData(response: AuthResponse): void {
        this.setAuthData(response);
  }

seedOrganizationFeaturesFromJwt(user: JwtUser | null | undefined): void {
        if (!user || user.enabledFeatureTypeIds === undefined) {
            return;
        }

        try {
            this.injector.get(OrganizationFeatureService).seedFeaturesFromJwt(user.organizationId, user.enabledFeatureTypeIds);
        } catch {
            /* OrganizationFeatureService may not be available during teardown */
        }
    }
}
