import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { MatSidenav } from '@angular/material/sidenav';
import { ActivatedRoute, NavigationCancel, NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { Observable, Subject, filter, map, shareReplay, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { CommonService } from '../../../../services/common.service';
import { LeadsService } from '../../../leads/services/leads.service';
import { getFilteredSidebarNavItems, getSidebarFilterOptions } from '../../access/role-access';
import { TicketService } from '../../../tickets/services/ticket.service';
import { SecurityDepositService } from '../../../accounting/services/security-deposit.service';
import { UserReceiptDraftNoticeService } from '../../../maintenance/services/user-receipt-draft-notice.service';
import { ReservationEventsService } from '../../../reservations/services/reservation-events.service';
import { OrganizationFeatureService } from '../../../organizations/services/organization-feature.service';
import { SidebarStateService } from '../services/sidebar-state.service';
import { SidebarAttentionService } from '../services/sidebar-attention.service';

@Component({
    standalone: true,
    selector: 'app-sidebar',
    imports: [CommonModule, MaterialModule, RouterOutlet],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class SidebarComponent implements OnInit, OnDestroy {
  @ViewChild('sideNav') sideNav: MatSidenav;

  protected router = inject(Router);
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private commonService = inject(CommonService);
  private breakpointObserver = inject(BreakpointObserver);
  private sidebarStateService = inject(SidebarStateService);
  private ticketService = inject(TicketService);
  private securityDepositService = inject(SecurityDepositService);
  private userReceiptDraftNoticeService = inject(UserReceiptDraftNoticeService);
  private reservationEvents = inject(ReservationEventsService);
  private leadsService = inject(LeadsService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private sidebarAttentionService = inject(SidebarAttentionService);
  private cdr = inject(ChangeDetectorRef);

  expandedSidebarWidth = 175;
  collapsedSidebarWidth = 64;
  isLoggedIn: Observable<boolean> = this.authService.getIsLoggedIn$();
  isExpanded: boolean = true;
  isHandset = false;
  isHandset$: Observable<boolean> = this.breakpointObserver.observe(Breakpoints.XSmall)
    .pipe(
      map(result => result.matches),
      shareReplay()
    );
  navItems: any[] = [];
  hasAssignedTicketBadge = false;
  hasNewLeadBadge = false;
  hasSecurityDepositsOutstanding = false;
  hasPendingUserReceiptDrafts = false;
  pendingNavUrl: string | null = null;
  destroy$ = new Subject<void>();

  //#region Sidebar
  ngOnInit(): void {
    this.filterNavItemsByRole();

    this.router.events.pipe(filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError), takeUntil(this.destroy$)).subscribe(() => {
      this.pendingNavUrl = null;
      this.markViewForCheck();
    });

    this.securityDepositService.securityDepositsOutstanding$.pipe(takeUntil(this.destroy$)).subscribe(outstanding => {
      this.hasSecurityDepositsOutstanding = outstanding;
      this.markViewForCheck();
    });

    this.userReceiptDraftNoticeService.hasPendingUserReceiptDrafts$.pipe(takeUntil(this.destroy$)).subscribe(pending => {
      this.hasPendingUserReceiptDrafts = pending;
      this.markViewForCheck();
    });

    this.sidebarStateService.isExpanded$.pipe(takeUntil(this.destroy$)).subscribe(isExpanded => {
      this.isExpanded = isExpanded;
      this.markViewForCheck();
    });

    this.sidebarStateService.toggleRequest$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.sideNavToggleHandler();
    });

    this.isHandset$.pipe(takeUntil(this.destroy$)).subscribe(isHandset => {
      this.isHandset = isHandset;
      if (isHandset) {
        // Mobile keeps the overlay behavior and always shows labels.
        this.sidebarStateService.setExpanded(true);
      }
      this.markViewForCheck();
    });
    
    // Re-filter when login status changes
    this.authService.getIsLoggedIn$().pipe(takeUntil(this.destroy$)).subscribe(isLoggedIn => {
      this.filterNavItemsByRole();
      this.refreshAttentionSummary();
      if (!isLoggedIn) {
        this.userReceiptDraftNoticeService.clearPendingNotice();
      }
      this.markViewForCheck();
    });

    this.organizationFeatureService.getAllFeatures().pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.filterNavItemsByRole();
      this.markViewForCheck();
    });

    this.commonService.getOrganization().pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.filterNavItemsByRole();
      this.markViewForCheck();
    });

    this.ticketService.ticketStateChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshAttentionSummary();
    });

    this.leadsService.leadStateChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshAttentionSummary();
    });

    this.reservationEvents.reservationSaved$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshSecurityDepositsOutstandingBadge();
    });

    if (this.authService.getIsLoggedIn()) {
      this.refreshAttentionSummary();
    }
  }

  /** Highlights the clicked item and paints it before navigating, so the click is acknowledged at once. */
  onNavItemClick(event: MouseEvent, url: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if (this.sideNav?.mode === 'over') {
      this.sideNav.toggle();
    }
    this.pendingNavUrl = url;
    this.cdr.detectChanges();
    setTimeout(() => this.router.navigateByUrl(this.getNavItemPath(url)));
  }

  refreshAttentionSummary(): void {
    if (!this.authService.getIsLoggedIn()) {
      this.hasAssignedTicketBadge = false;
      this.hasNewLeadBadge = false;
      this.hasSecurityDepositsOutstanding = false;
      return;
    }

    this.sidebarAttentionService.getSummary().pipe(take(1)).subscribe({
      next: summary => {
        this.hasAssignedTicketBadge = this.authService.hasTicketingAccess() && summary.assignedTicketCount > 0;
        this.hasNewLeadBadge = this.authService.hasAccessToLeads() && summary.newLeadCount > 0;
        this.hasSecurityDepositsOutstanding = this.authService.hasAccountingNavAccess() && summary.securityDepositCount > 0;
        this.securityDepositService.setSecurityDepositsOutstanding(this.hasSecurityDepositsOutstanding);
        this.userReceiptDraftNoticeService.setPendingNotice(summary.pendingReceiptDraftCount > 0);
        this.markViewForCheck();
      },
      error: () => this.markViewForCheck()
    });
  }

  refreshSecurityDepositsOutstandingBadge(): void {
    if (!this.authService.hasAccountingNavAccess()) {
      this.securityDepositService.clearSecurityDepositsOutstanding();
      this.markViewForCheck();
      return;
    }

    const hasAccountingNavItem = this.navItems.some(navItem => {
      const url = String(navItem?.url || '');
      return url === 'accounting' || url.startsWith('accounting/');
    });
    if (!hasAccountingNavItem) {
      this.securityDepositService.clearSecurityDepositsOutstanding();
      this.markViewForCheck();
      return;
    }

    this.refreshAttentionSummary();
  }
  //#endregion

  //#region Filter Methods
  filterNavItemsByRole(): void {
    const user = this.authService.getUser();
    const userGroups = user?.userGroups as Array<string | number> | undefined;
    this.navItems = getFilteredSidebarNavItems(userGroups, getSidebarFilterOptions(this.authService, this.commonService.getOrganizationTypeId()));
  }
  //#endregion

  //#region Get Methods
    
  get desktopSidebarWidth(): number {
    return this.isExpanded ? this.expandedSidebarWidth : this.collapsedSidebarWidth;
  }

  getNavItemPath(url: string): string {
    return this.router.serializeUrl(this.router.createUrlTree([url], { relativeTo: this.route }));
  }

  isNavItemActive(url: string): boolean {
    if (this.pendingNavUrl !== null) {
      return this.pendingNavUrl === url;
    }
    return this.router.isActive(this.getNavItemPath(url), { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' });
  }
  //#endregion

  //#region Helper Methods
  sideNavToggleHandler(): void {
    if (this.isHandset && this.sideNav) {
      this.sideNav.toggle();
    } else {
      this.sidebarStateService.toggleExpanded();
    }
  }
  //#endregion

  //#region Utility Methods
markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

}
