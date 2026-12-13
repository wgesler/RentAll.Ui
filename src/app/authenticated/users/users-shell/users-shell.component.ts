import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, OnDestroy, OnInit, QueryList, ViewChildren, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, skip, startWith, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { OrganizationResponse } from '../../organizations/models/organization.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OrganizationService } from '../../organizations/services/organization.service';
import { isPartnerAdminEmployeesOnlyContext } from '../../shared/access/role-access';
import { getNumberQueryParam } from '../../shared/query-param.utils';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { UserGroups } from '../models/user-enums';
import { UserComponent } from '../user/user.component';
import { UserListComponent } from '../user-list/user-list.component';

@Component({
  standalone: true,
  selector: 'app-users-shell',
  templateUrl: './users-shell.component.html',
  styleUrl: './users-shell.component.scss',
  imports: [CommonModule, MaterialModule, FormsModule, TitleBarSelectComponent, UserListComponent, UserComponent]
})
export class UsersShellComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChildren(UserListComponent) userSections?: QueryList<UserListComponent>;

  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private commonService = inject(CommonService);
  private organizationService = inject(OrganizationService);
  private globalSelectionService = inject(GlobalSelectionService);

  selectedTabIndex = 0;
  showUserForm = false;
  formUserId: string | null = null;
  formTabIndex: number | null = null;
  activeUsersSectionRef?: UserListComponent;
  /** Page-level office filter shared across user tabs (does not write global selection). */
  selectedOfficeId: number | null = null;
  selectedOrganizationId: string | null = null;
  isSuperAdminUser = false;
  employeesOnlyPartnerAdmin = false;
  hasManagementAccess = false;
  organizationOptions: { value: string; label: string }[] = [];
  destroy$ = new Subject<void>();

  //#region Users Shell
  ngOnInit(): void {
    this.isSuperAdminUser = this.authService.hasRole(UserGroups.SuperAdmin);
    this.hasManagementAccess = this.authService.hasAccessToManagement();
    this.employeesOnlyPartnerAdmin = isPartnerAdminEmployeesOnlyContext(
      this.commonService.getOrganizationTypeId(),
      this.authService.getUser()?.userGroups as Array<string | number> | undefined
    );
    if (this.isSuperAdminUser) {
      this.loadOrganizations();
    }
    const tabIndex = getNumberQueryParam(this.route.snapshot.queryParams, 'tab', 0, 5);
    if (tabIndex !== null) {
      this.selectedTabIndex = this.clampTabIndex(tabIndex);
      if (this.selectedTabIndex !== tabIndex) {
        this.updateUrlWithCurrentState();
      }
    }
    this.selectedOfficeId = this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: []
    });

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.applyOfficeFromGlobal(officeId);
    });
  }

  ngAfterViewInit(): void {
    this.userSections?.changes.pipe(startWith(this.userSections), takeUntil(this.destroy$)).subscribe(() => {
      queueMicrotask(() => {
        this.syncActiveSection();
      });
    });
  }

  /** Page-level office follows global header; does not write global. */
applyOfficeFromGlobal(officeId: number | null): void {
    this.selectedOfficeId = this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: [],
      globalOfficeId: officeId
    });
    queueMicrotask(() => {
      this.userSections?.forEach(section => {
        if (section.offices.length > 0) {
          section.resolveOfficeScope(this.selectedOfficeId);
          section.markViewForCheck();
        }
      });
    });
  }

  updateUrlWithCurrentState(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: this.selectedTabIndex.toString() },
      queryParamsHandling: 'merge'
    });
  }
  //#endregion

  //#region Data Load Methods
  loadOrganizations(): void {
    this.organizationService.getOrganizations().pipe(take(1)).subscribe({
      next: (organizations: OrganizationResponse[]) => {
        this.organizationOptions = (organizations || []).map(organization => ({
          value: organization.organizationId,
          label: organization.name
        }));
      },
      error: () => {
        this.organizationOptions = [];
      }
    });
  }
  //#endregion

  //#region Form Response Methods
  onTabIndexChange(visibleIndex: number): void {
    const tabIndex = this.employeesOnlyPartnerAdmin ? 0 : (this.getVisibleTabIds()[visibleIndex] ?? 0);
    this.selectedTabIndex = tabIndex;
    this.showUserForm = false;
    this.formUserId = null;
    this.formTabIndex = null;
    this.updateUrlWithCurrentState();
    queueMicrotask(() => {
      this.syncActiveSection();
    });
  }

  onOpenUser(event: { userId: string; tabIndex?: number }): void {
    this.formUserId = event.userId;
    this.formTabIndex = this.selectedTabIndex;
    this.showUserForm = true;
  }

  onUserClosed(event: { saved?: boolean; userId?: string }): void {
    this.showUserForm = false;
    this.formUserId = null;
    this.formTabIndex = null;
    if (event.saved) {
      queueMicrotask(() => this.getActiveSection()?.loadUsers());
    }
  }

  onUserFormBack(): void {
    this.onUserClosed({});
  }

  onOrganizationDropdownChange(value: string | number | null): void {
    this.selectedOrganizationId = value == null || value === '' ? null : String(value);
  }

  onOfficeDropdownChange(value: string | number | null): void {
    this.selectedOfficeId = value == null || value === '' ? null : Number(value);
  }
  //#endregion

  //#region Get Methods
  get visibleTabIndex(): number {
    const index = this.getVisibleTabIds().indexOf(this.selectedTabIndex);
    return index >= 0 ? index : 0;
  }
  //#endregion

  //#region Helper Methods
  getVisibleTabIds(): number[] {
    const tabIds = [0, 1];
    if (this.hasManagementAccess) {
      tabIds.push(2, 3);
    }
    tabIds.push(4, 5);
    return tabIds;
  }

  clampTabIndex(tabIndex: number): number {
    if (this.employeesOnlyPartnerAdmin) {
      return 0;
    }
    return this.getVisibleTabIds().includes(tabIndex) ? tabIndex : 0;
  }

  getActiveSection(): UserListComponent | undefined {
    const sections = this.userSections?.toArray() || [];
    return sections.find(section => section.tabIndex === this.selectedTabIndex);
  }

  syncActiveSection(): void {
    this.activeUsersSectionRef = this.getActiveSection();
    this.activeUsersSectionRef?.setSelectedTabIndex(this.selectedTabIndex);
  }

  isActiveUserFormVisible(): boolean {
    return this.showUserForm && this.formTabIndex === this.selectedTabIndex;
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

}
