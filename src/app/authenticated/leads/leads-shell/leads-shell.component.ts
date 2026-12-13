import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, QueryList, ViewChildren, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { forkJoin, of, Subject, skip, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { UtilityService } from '../../../services/utility.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { getNumberQueryParam, getStringQueryParam } from '../../shared/query-param.utils';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { GeneralComponent } from '../general/general.component';
import { GeneralLeadFormClosed } from '../models/lead-general.model';
import { GeneralListComponent } from '../general-list/general-list.component';
import { LeadStateType } from '../models/lead-enums';
import { OwnerComponent } from '../owner/owner.component';
import { OwnerEditSelection } from '../models/lead-owner.model';
import { OwnerListComponent } from '../owner-list/owner-list.component';
import { PartnerComponent } from '../partner/partner.component';
import { PartnerEditSelection, PartnerLeadFormClosed } from '../models/lead-partner.model';
import { PartnerListComponent } from '../partner-list/partner-list.component';
import { LeadsReportsComponent } from '../reports/leads-reports.component';
import { RentalComponent } from '../rental/rental.component';
import { RentalEditSelection, RentalLeadFormClosed } from '../models/lead-rental.model';
import { RentalListComponent } from '../rental-list/rental-list.component';
import { LeadsService } from '../services/leads.service';

@Component({
  standalone: true,
  selector: 'app-leads-shell',
  templateUrl: './leads-shell.component.html',
  styleUrls: ['./leads-shell.component.scss'],
  imports: [
    CommonModule,
    MaterialModule,
    FormsModule,
    TitleBarSelectComponent,
    RentalListComponent,
    RentalComponent,
    OwnerListComponent,
    OwnerComponent,
    GeneralListComponent,
    GeneralComponent,
    PartnerListComponent,
    PartnerComponent,
    LeadsReportsComponent
  ]
})
export class LeadsShellComponent implements OnInit, OnDestroy {
  @ViewChildren(RentalListComponent) rentalLists?: QueryList<RentalListComponent>;
  @ViewChildren(OwnerListComponent) ownerLists?: QueryList<OwnerListComponent>;
  @ViewChildren(GeneralListComponent) generalLists?: QueryList<GeneralListComponent>;
  @ViewChildren(PartnerListComponent) partnerLists?: QueryList<PartnerListComponent>;
  @ViewChildren(LeadsReportsComponent) reportsSections?: QueryList<LeadsReportsComponent>;

  private route = inject(ActivatedRoute);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private leadsService = inject(LeadsService);
  private cdr = inject(ChangeDetectorRef);
  private toastr = inject(ToastrService);
  private authService = inject(AuthService);
  private utilityService = inject(UtilityService);

  globalOfficeId: number | null = null;
  selectedTabIndex = 0;
  organizationId = '';
  selectedOfficeId: number | null = null;
  selectedOffice: OfficeResponse | null = null;
  offices: OfficeResponse[] = [];
  officeTitleBarShowError = false;
  isAdmin = false;
  isOwnerAdmin = false;
  hasNewRentalLeads = false;
  hasNewOwnerLeads = false;
  hasNewGeneralLeads = false;
  hasNewPartnerLeads = false;
  leadBadgeLoadId = 0;

  showRentalLeadForm = false;
  showOwnerLeadForm = false;
  showGeneralLeadForm = false;
  showPartnerLeadForm = false;
  rentalShellLeadId: string | null = null;
  ownerShellLeadId: string | null = null;
  generalShellLeadId: string | null = null;
  partnerShellLeadId: string | null = null;
  reportsStartDate: Date | null = null;
  reportsEndDate: Date | null = null;
  /** Tab index to restore when leaving embedded add via title bar Back (0 rental, 1 owner, 2 general). */
  embeddedLeadFormReturnTabIndex = 0;

  isApplyingQueryParamState = false;
  lastKnownQueryStateKey: string | null = null;
  initialOfficeScopeApplied = false;

  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Leads-Shell
  ngOnInit(): void {
    this.isAdmin = this.authService.isAdmin();
    this.isOwnerAdmin = this.authService.isOwnerAdmin();
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.selectedOfficeId = this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: this.offices
    });
    this.loadOffices();
    this.refreshLeadFolderBadges();
    this.leadsService.leadStateChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshLeadFolderBadges();
    });
    this.globalSelectionService
      .getSelectedOfficeId$()
      .pipe(skip(1), takeUntil(this.destroy$))
      .subscribe(officeId => {
        this.applyOfficeFromGlobal(officeId);
      });
    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe(queryParamMap => {
      const params: Record<string, unknown> = {};
      queryParamMap.keys.forEach(key => {
        params[key] = queryParamMap.get(key) ?? '';
      });
      this.applyRouteQueryState(params);
    });
  }

  get officeOptions(): { value: number; label: string }[] {
    return this.offices.map(office => ({
      value: office.officeId,
      label: office.name
    }));
  }
  //#endregion

  //#region Form Response Methods
  onOfficeDropdownChange(value: string | number | null): void {
    const officeId = value == null || value === '' ? null : Number(value);
    this.applyPageOfficeScope(officeId);
    this.cdr.markForCheck();
  }

  refreshLeadFolderBadges(): void {
    const loadId = ++this.leadBadgeLoadId;
    forkJoin({
      rentals: this.leadsService.getRentalLeads(),
      owners: this.isOwnerAdmin ? this.leadsService.getOwnerLeads() : of([]),
      generals: this.leadsService.getGeneralLeads(),
      partners: this.leadsService.getPartnerLeads()
    }).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: ({ rentals, owners, generals, partners }) => {
        if (loadId !== this.leadBadgeLoadId) {
          return;
        }
        this.hasNewRentalLeads = this.hasNewLeadState(rentals);
        this.hasNewOwnerLeads = this.isOwnerAdmin && this.hasNewLeadState(owners);
        this.hasNewGeneralLeads = this.hasNewLeadState(generals);
        this.hasNewPartnerLeads = this.hasNewLeadState(partners);
        this.cdr.markForCheck();
      },
      error: () => {
        if (loadId !== this.leadBadgeLoadId) {
          return;
        }
        this.hasNewRentalLeads = false;
        this.hasNewOwnerLeads = false;
        this.hasNewGeneralLeads = false;
        this.hasNewPartnerLeads = false;
        this.cdr.markForCheck();
      }
    });
  }

  hasNewLeadState(rows: Array<{ leadStateId?: number; officeId?: number }> | null | undefined): boolean {
    const officeId = this.selectedOfficeId != null && this.selectedOfficeId > 0 ? this.selectedOfficeId : null;
    return (rows || []).some(row => {
      if (row?.leadStateId !== LeadStateType.New) {
        return false;
      }
      if (officeId == null) {
        return true;
      }
      return Number(row.officeId) === officeId;
    });
  }

  onTabIndexChange(nextTabIndex: number): void {
    nextTabIndex = this.normalizeTabIndex(nextTabIndex);
    if (this.isApplyingQueryParamState || nextTabIndex === this.selectedTabIndex) {
      this.selectedTabIndex = nextTabIndex;
      return;
    }
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.showPartnerLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.partnerShellLeadId = null;
    this.selectedTabIndex = nextTabIndex;
    if (this.selectedTabIndex === this.getReportsTabIndex() && !this.reportsStartDate && !this.reportsEndDate) {
      this.setDefaultReportDateRange();
    }
  }

  onReportsDateRangeChange(changedField?: 'start' | 'end'): void {
    if (!this.reportsStartDate && !this.reportsEndDate) {
      this.setDefaultReportDateRange();
    } else if (this.reportsStartDate && !this.reportsEndDate) {
      const end = new Date(this.reportsStartDate);
      end.setMonth(end.getMonth() + 6);
      end.setHours(0, 0, 0, 0);
      this.reportsEndDate = end;
    } else if (!this.reportsStartDate && this.reportsEndDate) {
      const start = new Date(this.reportsEndDate);
      start.setMonth(start.getMonth() - 6);
      start.setHours(0, 0, 0, 0);
      this.reportsStartDate = start;
    }
    if (this.reportsStartDate) {
      this.reportsStartDate.setHours(0, 0, 0, 0);
    }
    if (this.reportsEndDate) {
      this.reportsEndDate.setHours(0, 0, 0, 0);
    }
    if (changedField === 'start') {
      const nextEnd = this.utilityService.endDateOneMonthAfterStart(this.reportsStartDate, this.reportsEndDate);
      if (nextEnd) {
        this.reportsEndDate = nextEnd;
      }
    } else if (this.reportsStartDate && this.reportsEndDate && this.reportsStartDate.getTime() > this.reportsEndDate.getTime()) {
      const temp = this.reportsStartDate;
      this.reportsStartDate = this.reportsEndDate;
      this.reportsEndDate = temp;
    }
  }

  onAddRentalLead(): void {
    this.officeTitleBarShowError = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.showPartnerLeadForm = false;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.partnerShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = 0;
    this.rentalShellLeadId = 'new';
    this.showRentalLeadForm = true;
    this.selectedTabIndex = 0;
  }

  onEditRentalLead(selection: RentalEditSelection): void {
    if (!selection?.rentalId) {
      return;
    }
    if ((this.selectedOfficeId == null || this.selectedOfficeId <= 0) && selection.officeId != null && selection.officeId > 0) {
      this.resolveOfficeScope(selection.officeId);
    }
    this.officeTitleBarShowError = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.showPartnerLeadForm = false;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.partnerShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = 0;
    this.rentalShellLeadId = String(selection.rentalId);
    this.showRentalLeadForm = true;
    this.selectedTabIndex = 0;
  }

  onRentalLeadFormClosed(result?: RentalLeadFormClosed): void {
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.rentalShellLeadId = null;
    this.selectedTabIndex = this.embeddedLeadFormReturnTabIndex;
    if (result?.saved) {
      this.restoreTitleBarOfficeFromGlobalSelection();
    }
  }

  onRentalOfficeSelectionRequired(): void {
    if (this.offices.length > 0) {
      this.officeTitleBarShowError = true;
    } else {
      this.toastr.warning('Please select a specific office in the title bar before saving.', 'Office required');
    }
    this.cdr.markForCheck();
  }

  onAddOwnerLead(): void {
    if (!this.isAdmin) {
      return;
    }
    this.showRentalLeadForm = false;
    this.showGeneralLeadForm = false;
    this.rentalShellLeadId = null;
    this.generalShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getOwnerTabIndex();
    this.ownerShellLeadId = 'new';
    this.showOwnerLeadForm = true;
    this.selectedTabIndex = this.getOwnerTabIndex();
  }

  onEditOwnerLead(selection: OwnerEditSelection): void {
    if (!this.isAdmin) {
      return;
    }
    if (!selection?.ownerId) {
      return;
    }
    if ((this.selectedOfficeId == null || this.selectedOfficeId <= 0) && selection.officeId != null && selection.officeId > 0) {
      this.resolveOfficeScope(selection.officeId);
    }
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.showGeneralLeadForm = false;
    this.rentalShellLeadId = null;
    this.generalShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getOwnerTabIndex();
    this.ownerShellLeadId = String(selection.ownerId);
    this.showOwnerLeadForm = true;
    this.selectedTabIndex = this.getOwnerTabIndex();
  }

  onOwnerLeadFormClosed(): void {
    this.showOwnerLeadForm = false;
    this.ownerShellLeadId = null;
    this.selectedTabIndex = this.embeddedLeadFormReturnTabIndex;
    this.restoreTitleBarOfficeFromGlobalSelection();
  }

  onAddGeneralLead(): void {
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showPartnerLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.partnerShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getGeneralTabIndex();
    this.generalShellLeadId = 'new';
    this.showGeneralLeadForm = true;
    this.selectedTabIndex = this.getGeneralTabIndex();
  }

  onEditGeneralLead(generalId: number): void {
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showPartnerLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.partnerShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getGeneralTabIndex();
    this.generalShellLeadId = String(generalId);
    this.showGeneralLeadForm = true;
    this.selectedTabIndex = this.getGeneralTabIndex();
  }

  onGeneralLeadFormClosed(result?: GeneralLeadFormClosed): void {
    this.showGeneralLeadForm = false;
    this.generalShellLeadId = null;
    this.selectedTabIndex = this.embeddedLeadFormReturnTabIndex;
    if (result?.saved) {
      this.restoreTitleBarOfficeFromGlobalSelection();
    }
  }

  onAddPartnerLead(): void {
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getPartnerTabIndex();
    this.partnerShellLeadId = 'new';
    this.showPartnerLeadForm = true;
    this.selectedTabIndex = this.getPartnerTabIndex();
  }

  onEditPartnerLead(selection: PartnerEditSelection): void {
    if (!selection?.partnerId) {
      return;
    }
    if ((this.selectedOfficeId == null || this.selectedOfficeId <= 0) && selection.officeId != null && selection.officeId > 0) {
      this.resolveOfficeScope(selection.officeId);
    }
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.embeddedLeadFormReturnTabIndex = this.getPartnerTabIndex();
    this.partnerShellLeadId = String(selection.partnerId);
    this.showPartnerLeadForm = true;
    this.selectedTabIndex = this.getPartnerTabIndex();
  }

  onPartnerLeadFormClosed(result?: PartnerLeadFormClosed): void {
    this.showPartnerLeadForm = false;
    this.partnerShellLeadId = null;
    this.selectedTabIndex = this.embeddedLeadFormReturnTabIndex;
    if (result?.saved) {
      this.restoreTitleBarOfficeFromGlobalSelection();
    }
  }

  onEmbeddedLeadFormBack(): void {
    this.officeTitleBarShowError = false;
    this.showRentalLeadForm = false;
    this.showOwnerLeadForm = false;
    this.showGeneralLeadForm = false;
    this.showPartnerLeadForm = false;
    this.rentalShellLeadId = null;
    this.ownerShellLeadId = null;
    this.generalShellLeadId = null;
    this.partnerShellLeadId = null;
    this.selectedTabIndex = this.embeddedLeadFormReturnTabIndex;
    this.restoreTitleBarOfficeFromGlobalSelection();
  }
  //#endregion

  //#region Office Methods
  applyRouteQueryState(params: Record<string, unknown>): void {
    const nextQueryStateKey = this.buildQueryStateKey(params);
    if (this.lastKnownQueryStateKey === nextQueryStateKey) {
      return;
    }
    this.lastKnownQueryStateKey = nextQueryStateKey;
    this.isApplyingQueryParamState = true;
    this.applyQueryParamState(params);
    this.applyLeadSelectionFromQueryParams(params);
    this.isApplyingQueryParamState = false;
  }

  applyLeadSelectionFromQueryParams(params: Record<string, unknown>): void {
    if (!this.isAdmin) {
      return;
    }
    const tab = String(params['tab'] || '').trim().toLowerCase();
    if (tab !== 'owner') {
      return;
    }
    const ownerId = getNumberQueryParam(params, 'leadOwnerId', 1);
    if (!ownerId) {
      return;
    }
    const officeId = getNumberQueryParam(params, 'officeId', 1);
    this.onEditOwnerLead({ ownerId, officeId });
  }

  applyQueryParamState(params: Record<string, unknown>): void {
    const tab = String(params['tab'] || '').trim().toLowerCase();
    const nextIndex =
      tab === 'reports'
        ? this.getReportsTabIndex()
        : tab === 'partner'
          ? this.getPartnerTabIndex()
          : tab === 'general'
            ? this.getGeneralTabIndex()
            : tab === 'owner'
              ? this.getOwnerTabIndex()
              : 0;
    if (this.selectedTabIndex !== nextIndex) {
      this.selectedTabIndex = nextIndex;
    }

    const startDateParam = getStringQueryParam(params, 'startDate');
    const endDateParam = getStringQueryParam(params, 'endDate');
    this.reportsStartDate = this.utilityService.parseDateOnlyStringToDate(startDateParam);
    this.reportsEndDate = this.utilityService.parseDateOnlyStringToDate(endDateParam);
    if (this.selectedTabIndex === this.getReportsTabIndex()) {
      this.onReportsDateRangeChange();
    }
  }

  /** Page-level office follows global header; does not write global. */
applyOfficeFromGlobal(officeId: number | null): void {
    const resolvedId = this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: this.offices,
      globalOfficeId: officeId
    });
    if (this.offices.length > 0) {
      this.selectedOffice = this.offices.find(o => o.officeId === resolvedId) || null;
      this.selectedOfficeId = this.selectedOffice?.officeId ?? null;
    } else {
      this.selectedOffice = null;
      this.selectedOfficeId = resolvedId;
    }
    this.clearOfficeTitleBarErrorIfValid();
    this.propagateOfficeToLeadLists();
    this.refreshLeadFolderBadges();
    this.cdr.markForCheck();
  }

  /** Title-bar office change on this page only (never updates global selection). */
applyPageOfficeScope(officeId: number | null): void {
    if (this.offices.length > 0) {
      this.selectedOffice = this.offices.find(o => o.officeId === officeId) || null;
      this.selectedOfficeId = this.selectedOffice?.officeId ?? null;
    } else {
      this.selectedOffice = null;
      this.selectedOfficeId = officeId;
    }
    this.clearOfficeTitleBarErrorIfValid();
    this.propagateOfficeToLeadLists();
    this.refreshLeadFolderBadges();
  }

  resolveOfficeScope(officeId: number | null): void {
    this.applyPageOfficeScope(officeId);
  }

  restoreTitleBarOfficeFromGlobalSelection(): void {
    this.applyOfficeFromGlobal(this.globalOfficeId);
  }

propagateOfficeToLeadLists(): void {
    const scopeOfficeId = this.selectedOfficeId;
    queueMicrotask(() => {
      this.rentalLists?.forEach(section => {
        if (section.offices.length > 0) {
          section.resolveOfficeScope(scopeOfficeId);
          section.markViewForCheck();
        }
      });
      this.ownerLists?.forEach(section => {
        if (section.offices.length > 0) {
          section.resolveOfficeScope(scopeOfficeId);
          section.markViewForCheck();
        }
      });
      this.generalLists?.forEach(section => {
        if (section.offices.length > 0) {
          section.resolveOfficeScope(scopeOfficeId);
          section.markViewForCheck();
        }
      });
      this.partnerLists?.forEach(section => {
        if (section.offices.length > 0) {
          section.resolveOfficeScope(scopeOfficeId);
          section.markViewForCheck();
        }
      });
    });
  }

clearOfficeTitleBarErrorIfValid(): void {
    if (this.selectedOfficeId != null && this.selectedOfficeId > 0) {
      this.officeTitleBarShowError = false;
    }
  }

  setDefaultReportDateRange(): void {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    start.setHours(0, 0, 0, 0);
    this.reportsStartDate = start;
    this.reportsEndDate = today;
  }

  buildQueryStateKey(params: Record<string, unknown>): string {
    const tab = params['tab'] == null || String(params['tab']).trim() === '' ? null : String(params['tab']).trim().toLowerCase();
    const officeId = params['officeId'] == null || String(params['officeId']).trim() === '' ? null : String(params['officeId']).trim();
    const leadOwnerId = params['leadOwnerId'] == null || String(params['leadOwnerId']).trim() === '' ? null : String(params['leadOwnerId']).trim();
    const startDate = params['startDate'] == null || String(params['startDate']).trim() === '' ? null : String(params['startDate']).trim();
    const endDate = params['endDate'] == null || String(params['endDate']).trim() === '' ? null : String(params['endDate']).trim();
    return `${tab ?? ''}|${officeId ?? ''}|${leadOwnerId ?? ''}|${startDate ?? ''}|${endDate ?? ''}`;
  }

  getOwnerTabIndex(): number {
    return this.isOwnerAdmin ? 1 : -1;
  }

  getGeneralTabIndex(): number {
    return this.isOwnerAdmin ? 2 : 1;
  }

  getPartnerTabIndex(): number {
    return this.isOwnerAdmin ? 3 : 2;
  }

  getReportsTabIndex(): number {
    return this.isOwnerAdmin ? 4 : 3;
  }

  normalizeTabIndex(index: number): number {
    const max = this.getReportsTabIndex();
    return Math.min(Math.max(index, 0), max);
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];

          if (!this.initialOfficeScopeApplied) {
            this.initialOfficeScopeApplied = true;
            if (this.offices.length === 1) {
              this.applyPageOfficeScope(this.offices[0].officeId);
            } else {
              this.applyOfficeFromGlobal(this.globalOfficeId);
            }
          }
          this.cdr.markForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.cdr.markForCheck();
      }
    });
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
