import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, Subject, Subscription, map, shareReplay, take, takeUntil } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { MaterialModule } from '../../../../material.module';
import { JwtUser } from '../../../../public/login/models/jwt';
import { AuthService } from '../../../../services/auth.service';
import { BrandingService } from '../../../../services/branding.service';
import { DebugLayoutBandsService } from '../../../../services/debug-layout-bands.service';
import { CommonService } from '../../../../services/common.service';
import { DailyQuote } from '../../../../shared/models/daily-quote';
import { UserGroups } from '../../../users/models/user-enums';
import { UserResponse } from '../../../users/models/user.model';
import { UserService } from '../../../users/services/user.service';
import { UserAuditListComponent } from '../../../users/user-audit-list/user-audit-list.component';
import { UserComponent } from '../../../users/user/user.component';
import { OfficeResponse } from '../../../organizations/models/office.model';
import { OfficeService } from '../../../organizations/services/office.service';
import { GlobalSelectionService } from '../../../organizations/services/global-selection.service';
import { HelpGuideService } from '../../user-guide/help-guide/help-guide.service';
import { MobilePullToRefreshDirective } from '../../../mobile/mobile-pull-to-refresh.directive';
import { SidebarStateService } from '../services/sidebar-state.service';

@Component({
    standalone: true,
    selector: 'app-header',
    imports: [CommonModule, MaterialModule, MobilePullToRefreshDirective],
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class HeaderComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private brandingService = inject(BrandingService);
  private commonService = inject(CommonService);
  private breakpointObserver = inject(BreakpointObserver);
  private dialog = inject(MatDialog);
  private userService = inject(UserService);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private sidebarStateService = inject(SidebarStateService);
  private helpGuideService = inject(HelpGuideService);
  private debugLayoutBandsService = inject(DebugLayoutBandsService);
  private cdr = inject(ChangeDetectorRef);

  clearPinsEventName = 'rentall-clear-pins';
  isLoggedIn: Observable<boolean> = this.authService.getIsLoggedIn$();
  brandingLogoUrl$: Observable<string> = this.brandingService.getLogoUrl$();
  brandingCollapsedLogoUrl$: Observable<string> = this.brandingService.getCollapsedLogoUrl$();
  user: JwtUser = this.authService.getUser();
  dailyQuote: Observable<DailyQuote> = this.commonService.getDailyQuote();
  layoutDebugEnabled$: Observable<boolean> = this.debugLayoutBandsService.enabled$;
  showLayoutDebugToggle = !environment.production;
  isHandset$: Observable<boolean> = this.breakpointObserver.observe(Breakpoints.XSmall).pipe( map(result => result.matches), shareReplay() );
  isSidebarExpanded = true;
  offices: OfficeResponse[] = [];
  selectedGlobalOfficeId: number | null = null;
  organizationId = '';
  canViewUserAudit = false;
  globalOfficeOptionsInitialized = false;

  // Profile picture properties
  profilePictureUrl: string | null = null;
  userSubscription?: Subscription;

  destroy$ = new Subject<void>();

  //#region Header
  
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.canViewUserAudit = this.authService.hasRole(UserGroups.Admin) || this.authService.hasRole(UserGroups.SuperAdmin);
    // Stay in sync with global office selection (e.g. when app initializes from user default)
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(id => {
      this.selectedGlobalOfficeId = id;
      this.markViewForCheck();
    });
    // Load user profile picture when component initializes
    this.loadUserProfilePicture();
    this.sidebarStateService.isExpanded$.pipe(takeUntil(this.destroy$)).subscribe(isExpanded => {
      this.isSidebarExpanded = isExpanded;
      this.markViewForCheck();
    });
    this.loadGlobalOfficeOptions();
  }

  
  logout(): void {
    this.authService.logout();
  }

  clearPins(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const keysToRemove: string[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key) {
        continue;
      }
      if (this.isPinStorageKey(key)) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(key => localStorage.removeItem(key));
    window.dispatchEvent(new CustomEvent(this.clearPinsEventName));
  }

  openUserDialog(): void {
    if (!this.user?.userId) {
      return;
    }

    const dialogRef = this.dialog.open(UserComponent, {
      width: '90%',
      maxWidth: '800px',
      maxHeight: '90vh',
      panelClass: 'user-dialog',
      data: {
        userId: this.user.userId,
        isDialog: true,
        selfEdit: true
      }
    });
    
    // Reload profile picture when dialog closes (in case user updated it)
    dialogRef.afterClosed().pipe(take(1)).subscribe((result) => {
      if (result) {
        // User saved changes, reload profile picture
        this.loadUserProfilePicture();
      }
    });
  }

  openUserAuditDialog(): void {
    if (!this.canViewUserAudit) {
      return;
    }

    this.dialog.open(UserAuditListComponent, {
      width: '95%',
      maxWidth: '1200px',
      maxHeight: '90vh'
    });
  }

  toggleSidebar(): void {
    this.sidebarStateService.requestToggle();
  }

  openHelpGuide(): void {
    this.helpGuideService.open('welcome');
  }
  //#endregion

  //#region Data Load Methods
  
  loadUserProfilePicture(): void {
    const currentUser = this.authService.getUser();
    if (!currentUser?.userId) {
      return;
    }
    
    this.userSubscription = this.userService.getUserByGuid(currentUser.userId).pipe(take(1)).subscribe({
      next: (userResponse: UserResponse) => {
        // Set profile picture URL from fileDetails or profilePath
        if (userResponse.fileDetails && userResponse.fileDetails.file) {
          // Construct data URL from fileDetails
          const contentType = userResponse.fileDetails.contentType || 'image/png';
          this.profilePictureUrl = `data:${contentType};base64,${userResponse.fileDetails.file}`;
        } else if (userResponse.profilePath) {
          this.profilePictureUrl = userResponse.profilePath;
        } else {
          this.profilePictureUrl = null;
        }
        this.markViewForCheck();
      },
      error: () => {
        // Silently fail - just don't show profile picture
        this.profilePictureUrl = null;
        this.markViewForCheck();
      }
    });
  }

  loadGlobalOfficeOptions(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe(() => {
      this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(allOffices => {
        if (this.authService.isLoggingOut() || !this.authService.getIsLoggedIn()) {
          this.offices = [];
          this.selectedGlobalOfficeId = null;
          this.markViewForCheck();
          return;
        }
        const activeOffices = (allOffices || []).filter(office => office.isActive);
        this.offices = this.globalSelectionService.filterOfficeListForUser(activeOffices);
        if (!this.globalOfficeOptionsInitialized) {
          this.globalOfficeOptionsInitialized = true;
          this.globalSelectionService.reconcileGlobalOfficeWithAvailableOffices(this.offices);
          this.globalSelectionService.initializeUserGlobalOfficeIfUnset(this.offices);
        } else {
          this.reconcileGlobalOfficeSelection();
        }
        this.markViewForCheck();
      });
    });
  }
  //#endregion

  //#region Form Response Methods
  onLayoutDebugToggle(checked: boolean): void {
    this.debugLayoutBandsService.setEnabled(checked);
  }

  onGlobalOfficeSelect(officeId: number | null): void {
    this.globalSelectionService.setUserGlobalOfficeSelection(officeId);
  }
  //#endregion

  //#region Helper Methods
  stopMenuPropagation(event: Event): void {
    event.stopPropagation();
  }

  getSelectedOfficeName(): string {
    if (this.selectedGlobalOfficeId === null) {
      return 'All Offices';
    }

    return this.offices.find(office => office.officeId === this.selectedGlobalOfficeId)?.name || 'All Offices';
  }

  /** Keep header in sync when office cache reloads without re-seeding global office from defaults. */
reconcileGlobalOfficeSelection(): void {
    this.globalSelectionService.reconcileGlobalOfficeWithAvailableOffices(this.offices);
  }

  isPinStorageKey(key: string): boolean {
    const normalizedKey = (key || '').trim().toLowerCase();
    if (!normalizedKey) {
      return false;
    }

    if (normalizedKey.startsWith('rentall-accounting-shell-pinned-dates-')) {
      return true;
    }
    if (normalizedKey.startsWith('rentall-maintenance-shell-pinned-dates-')) {
      return true;
    }
    if (normalizedKey.startsWith('rentall-datatable-sticky-')) {
      return true;
    }
    if (normalizedKey.startsWith('rentall-reservation-board-sticky-dates-')) {
      return true;
    }

    return /(pin|pinned|sticky)/i.test(normalizedKey);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.userSubscription?.unsubscribe();
  }
  //#endregion

}
