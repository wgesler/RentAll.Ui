import { Component, OnDestroy, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { RouterToken } from './app.routes.tokens';
import { teardownCdkOverlayStateAfterPaint } from './shared/utils/cdk-overlay.util';
import { BehaviorSubject, Observable, Subject, asapScheduler, catchError, distinctUntilChanged, filter, finalize, forkJoin, map, observeOn, of, switchMap, take, takeUntil } from 'rxjs';
import { ChartOfAccountsService } from './authenticated/accounting/services/chart-of-accounts.service';
import { CostCodesService } from './authenticated/accounting/services/cost-codes.service';
import { ContactService } from './authenticated/contacts/services/contact.service';
import { AgentService } from './authenticated/organizations/services/agent.service';
import { AccountingOfficeService } from './authenticated/organizations/services/accounting-office.service';
import { GlobalSelectionService } from './authenticated/organizations/services/global-selection.service';
import { AreaService } from './authenticated/organizations/services/area.service';
import { BuildingService } from './authenticated/organizations/services/building.service';
import { OfficeService } from './authenticated/organizations/services/office.service';
import { RegionService } from './authenticated/organizations/services/region.service';
import { TerminologyService } from './authenticated/organizations/services/terminology.service';
import { OrganizationFeatureService } from './authenticated/organizations/services/organization-feature.service';
import { EmailHtmlService } from './authenticated/email/services/email-html.service';
import { FeatureResponse } from './authenticated/organizations/models/organization-feature.model';
import { OrganizationListService } from './authenticated/organizations/services/organization-list.service';
import { OrganizationService } from './authenticated/organizations/services/organization.service';
import { startupRequest } from './interceptor/http-context';
import { AuthService } from './services/auth.service';
import { BrandingService } from './services/branding.service';
import { CommonService } from './services/common.service';
import { PropertySelectionFilterService } from './authenticated/properties/services/property-selection-filter.service';
import { PropertyService } from './authenticated/properties/services/property.service';
import { ReservationService } from './authenticated/reservations/services/reservation.service';
import { SecurityDepositService } from './authenticated/accounting/services/security-deposit.service';
import { DebugLayoutBandsService } from './services/debug-layout-bands.service';
import { AppDeployVersionService } from './services/app-deploy-version.service';
import { UtilityService } from './services/utility.service';
import { UserGroups } from './authenticated/users/models/user-enums';

@Component({
    standalone: true,
    selector: 'app-root',
    imports: [RouterOutlet],
    templateUrl: './app.component.html'
})

export class AppComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private brandingService = inject(BrandingService);
  private commonService = inject(CommonService);
  private contactService = inject(ContactService);
  private agentService = inject(AgentService);
  private organizationListService = inject(OrganizationListService);
  private organizationService = inject(OrganizationService);
  private officeService = inject(OfficeService);
  private regionService = inject(RegionService);
  private terminologyService = inject(TerminologyService);
  private areaService = inject(AreaService);
  private buildingService = inject(BuildingService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private emailHtmlService = inject(EmailHtmlService);
  private globalSelectionService = inject(GlobalSelectionService);
  private chartOfAccountsService = inject(ChartOfAccountsService);
  private costCodesService = inject(CostCodesService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  private reservationService = inject(ReservationService);
  private securityDepositService = inject(SecurityDepositService);
  private propertySelectionFilterService = inject(PropertySelectionFilterService);
  private debugLayoutBandsService = inject(DebugLayoutBandsService);
  private router = inject(Router);
  private appDeployVersionService = inject(AppDeployVersionService);

  globalOfficeId: number | null = null;
  title = 'RentAll.Ui';
  organizationId: string = '';
  isLoggedIn: Observable<boolean> = this.authService.getIsLoggedIn$();
  propertySelectionDomains: Array<{ name: string; prefixes: string[] }> = [
    { name: 'reservation', prefixes: ['/auth/reservations'] },
    { name: 'board', prefixes: ['/auth/boards'] },
    { name: 'property', prefixes: ['/auth/properties'] }
  ];

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['states', 'dailyQuote', 'organizations', 'branding']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region App
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.debugLayoutBandsService.setEnabled(false);
    this.appDeployVersionService.start();

    // Load anonymous data on app startup
    this.loadDailyQuote();
    this.loadStates();

    // Prime shared application caches once per signed-in user. A token refresh also reports "logged in" and must not load everything again.
    this.authService.getIsLoggedIn$().pipe(
      map(isLoggedIn => ({ isLoggedIn, user: isLoggedIn ? this.authService.getUser() : null })),
      distinctUntilChanged((previous, current) => previous.isLoggedIn === current.isLoggedIn && previous.user?.userId === current.user?.userId && previous.user?.organizationId === current.user?.organizationId),
      takeUntil(this.destroy$)
    ).subscribe(({ isLoggedIn }) => {
      if (isLoggedIn) {
        this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
        this.loadBranding();
        this.initializeOrganizationList();
        this.loadContacts();
        this.loadAgents();
        this.loadOffices();
        this.loadPropertyCodes();
        this.loadReservationCodes();
        this.loadPropertySelectionFilterState();
        this.loadTerminologies();
      } else {
        this.organizationId = '';
        this.securityDepositService.clearSecurityDepositsOutstanding();
        this.brandingService.clearBranding();
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'branding');
        this.organizationListService.clearOrganizations();
        this.contactService.clearContacts();
        this.agentService.clearAgents();
        this.officeService.clearOffices();
        this.regionService.clearRegions();
        this.areaService.clearAreas();
        this.buildingService.clearBuildings();
        this.propertyService.clearPropertyCodes();
        this.reservationService.clearReservationCodes();
        this.organizationFeatureService.clearFeatures();
        this.emailHtmlService.clearEmailHtml();
        this.accountingOfficeService.clearAccountingOffices();
        this.chartOfAccountsService.clearChartOfAccounts();
        this.costCodesService.clearCostCodes();
        this.terminologyService.clearTerminologies();
        this.propertySelectionFilterService.clear();
      }
    });

    // Every token refresh brings the organization's current features, so check that this program is still enabled.
    this.authService.getIsLoggedIn$().pipe(filter(isLoggedIn => isLoggedIn), observeOn(asapScheduler), takeUntil(this.destroy$)).subscribe(() => {
      const onLoginRoute = this.normalizePath(this.router.url) === '/login';
      if (!onLoginRoute && this.organizationFeatureService.isFeaturesLoadedForOrganization(this.organizationId)) {
        this.verifyMainProgramAccess();
      }
    });

    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntil(this.destroy$)).subscribe(event => {
      const url = (event as NavigationEnd).urlAfterRedirects;
      if (url === `/${RouterToken.Login}` || url.startsWith(`/${RouterToken.Login}?`)) {
        teardownCdkOverlayStateAfterPaint();
      }
    });

    this.router.events.pipe(filter(event => event instanceof NavigationStart), takeUntil(this.destroy$)).subscribe(event => {
      const navigationStart = event as NavigationStart;
      if (!this.shouldAutoResetPropertySelectionOnDomainExit(this.router.url, navigationStart.url)) {
        return;
      }
      this.autoResetPropertySelection();
    });
  }
  //#endregion

  //#region Data Load Methods
  loadBranding(): void {
    this.brandingService.loadBrandingForCurrentOrganization(startupRequest()).pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'branding');
    })).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadStates(): void {
    this.commonService.loadStates();
    this.commonService.getStates().pipe(filter(states => states && states.length > 0),take(1),finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'states'); })).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadDailyQuote(): void {
    this.commonService.loadDailyQuote();
    this.commonService.getDailyQuote().pipe(filter(quote => quote !== null), take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'dailyQuote'); })).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadContacts(): void {
    this.contactService.ensureContactsLoaded(startupRequest()).pipe(take(1)).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadAgents(): void {
    this.agentService.ensureAgentsLoaded(startupRequest()).pipe(take(1)).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadOffices(): void {
    if (!this.organizationId) {
      this.officeService.clearOffices();
      this.regionService.clearRegions();
      this.areaService.clearAreas();
      this.buildingService.clearBuildings();
      this.propertyService.clearPropertyCodes();
      this.reservationService.clearReservationCodes();
      this.organizationFeatureService.clearFeatures();
      this.emailHtmlService.clearEmailHtml();
      this.accountingOfficeService.clearAccountingOffices();
      this.globalSelectionService.clearGlobalOfficeSelection();
      this.terminologyService.clearTerminologies();
      return;
    }
    this.officeService.ensureOfficesLoaded(this.organizationId, startupRequest()).pipe(
      take(1),
      switchMap(offices => {
        const activeOffices = (offices || []).filter(office => office.isActive);
        return forkJoin({
          accountingOffices: this.accountingOfficeService.ensureAccountingOfficesLoaded(undefined, startupRequest()).pipe(take(1)),
          features: this.organizationFeatureService.ensureFeaturesLoaded(this.organizationId, startupRequest()).pipe(take(1))
        }).pipe(
          map(({ features }) => {
            // An empty list after a failed load says nothing about the user's offices, so their saved office is kept.
            if (!this.officeService.isOfficeLoadFailed()) {
              this.globalSelectionService.reconcileGlobalOfficeWithAvailableOffices(activeOffices);
            }
            const templateOfficeId = activeOffices.length > 1
              ? this.globalOfficeId
              : null;
            this.emailHtmlService.ensureEmailHtmlLoaded(this.organizationId, templateOfficeId, startupRequest()).pipe(take(1)).subscribe();
            return features || [];
          })
        );
      })
    ).subscribe({
      next: (features) => {
        const onLoginRoute = this.normalizePath(this.router.url) === '/login';
        if (!onLoginRoute && !this.verifyMainProgramAccess(features)) {
          return;
        }
        this.loadCostCodes();
      },
      error: () => {}
    });
  }

  loadPropertyCodes(): void {
    if (!this.organizationId) {
      this.propertyService.clearPropertyCodes();
      return;
    }
    this.propertyService.ensurePropertyCodesLoaded(startupRequest()).pipe(take(1)).subscribe({ error: () => {} });
  }

  loadReservationCodes(): void {
    if (!this.organizationId) {
      this.reservationService.clearReservationCodes();
      return;
    }
    this.reservationService.ensureReservationCodesLoaded(startupRequest()).pipe(take(1)).subscribe({ error: () => {} });
  }

  loadCostCodes(): void {
    forkJoin({
      costCodes: this.costCodesService.ensureCostCodesLoaded(startupRequest()).pipe(take(1)),
      chartOfAccounts: this.chartOfAccountsService.ensureChartOfAccountsLoaded(startupRequest()).pipe(take(1))
    }).pipe(take(1)).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  loadTerminologies(): void {
    if (!this.organizationId) {
      this.terminologyService.clearTerminologies();
      return;
    }
    this.terminologyService.ensureTerminologiesLoaded(startupRequest()).pipe(take(1)).subscribe({ error: () => {} });
  }

  loadPropertySelectionFilterState(): void {
    const userId = this.authService.getUser()?.userId?.trim() ?? '';
    if (!userId) {
      this.propertySelectionFilterService.clear();
      return;
    }
    this.propertyService
      .getPropertySelection(userId, startupRequest())
      .pipe(
        take(1),
        catchError((err: { status?: number }) => {
          if (err?.status === 404) {
            return of(null);
          }
          return of(null);
        })
      )
      .subscribe((selection) => this.propertySelectionFilterService.setFromResponse(selection));
  }
  //#endregion

  //#region Helper Methods
  verifyMainProgramAccess(features?: FeatureResponse[]): boolean {
    if (this.globalSelectionService.verifyMainProgramAccess(features)) {
      return true;
    }

    this.authService.logout();
    return false;
  }

  shouldAutoResetPropertySelectionOnDomainExit(fromUrl: string, toUrl: string): boolean {
    const fromPath = this.normalizePath(fromUrl);
    const toPath = this.normalizePath(toUrl);
    const fromDomain = this.getPropertySelectionDomain(fromPath);
    const toDomain = this.getPropertySelectionDomain(toPath);
    if (!this.authService.getIsLoggedIn()) {
      return false;
    }
    if (this.isPropertySelectionPage(fromPath) || this.isPropertySelectionPage(toPath)) {
      return false;
    }
    const userId = this.authService.getUser()?.userId?.trim() ?? '';
    if (userId && this.propertySelectionFilterService.isSelectionSticky(userId)) {
      return false;
    }
    return fromDomain !== toDomain;
  }

  isPropertySelectionPage(path: string): boolean {
    return path === '/auth/selection';
  }

  getPropertySelectionDomain(path: string): string | null {
    for (const domain of this.propertySelectionDomains) {
      if (domain.prefixes.some(prefix => path === prefix || path.startsWith(prefix + '/'))) {
        return domain.name;
      }
    }
    return null;
  }

  normalizePath(url: string): string {
    const raw = (url || '').trim();
    if (!raw) {
      return '';
    }
    const withoutQuery = raw.split('?')[0];
    const withoutHash = withoutQuery.split('#')[0];
    return withoutHash.toLowerCase();
  }

  autoResetPropertySelection(): void {
    const userId = this.authService.getUser()?.userId?.trim() ?? '';
    if (!userId) {
      this.propertySelectionFilterService.clear();
      return;
    }

    this.propertyService.resetPropertySelection(userId).pipe(take(1), catchError(() => of(null))).subscribe(selection => {
      this.propertySelectionFilterService.setFromResponse(selection);
      this.propertySelectionFilterService.setDateRange(null, null);
    });
  }

  initializeOrganizationList(): void {
    const user = this.authService.getUser();
    const userGuid = user.userGuid || user.userId;
    const adminUserGuid = '00000000-0000-0000-0000-000000000000';

    if (userGuid === adminUserGuid || this.authService.hasRole(UserGroups.SuperAdmin)) {
      this.organizationService.getOrganizations(startupRequest()).pipe(take(1),finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organizations'); })).subscribe({
        next: (organizations) => {
          this.organizationListService.setOrganizations(organizations);
        },
        error: () => {}
      });
    } else {
      // Regular user: Load and add their single organization to the list
      this.commonService.loadOrganization(startupRequest());
      this.commonService.getOrganization().pipe(filter(org => org !== null), take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organizations'); })).subscribe({
        next: (organization) => {
          if (organization) {
            this.organizationListService.setOrganizations([organization]);
          }
        },
        error: () => {}
      });
    }
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.appDeployVersionService.stop();
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion

}
