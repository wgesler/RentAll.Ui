
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { skip, Subject, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { GlobalSelectionService } from '../services/global-selection.service';
import { NavigationContextService } from '../../../services/navigation-context.service';
import { ChartOfAccountsListComponent } from '../../accounting/setup/chart-of-accounts-list/chart-of-accounts-list.component';
import { CostCodesListComponent } from '../../accounting/setup/cost-codes-list/cost-codes-list.component';
import { UserGroups } from '../../users/models/user-enums';
import { AccountingOfficeListComponent } from '../accounting-office-list/accounting-office-list.component';
import { AccountingOfficeComponent } from '../accounting-office/accounting-office.component';
import { AgentListComponent } from '../agent-list/agent-list.component';
import { AgentComponent } from '../agent/agent.component';
import { AreaListComponent } from '../area-list/area-list.component';
import { AreaComponent } from '../area/area.component';
import { BuildingListComponent } from '../building-list/building-list.component';
import { BuildingComponent } from '../building/building.component';
import { ColorListComponent } from '../color-list/color-list.component';
import { ColorComponent } from '../color/color.component';
import { AccountingOfficeResponse } from '../models/accounting-office.model';
import { FeatureType, OrganizationType } from '../models/organization-enum';
import { OrganizationPartnerOptionResponse, OrganizationResponse } from '../models/organization.model';
import { OrganizationFeatureService } from '../services/organization-feature.service';
import { OfficeCopyPayload, OfficeResponse } from '../models/office.model';
import { OfficeListComponent } from '../office-list/office-list.component';
import { OfficeComponent } from '../office/office.component';
import { RegionListComponent } from '../region-list/region-list.component';
import { RegionComponent } from '../region/region.component';
import { TerminologyListComponent } from '../terminology-list/terminology-list.component';
import { TerminologyComponent } from '../terminology/terminology.component';
import { TerminologyService } from '../services/terminology.service';
import { OrganizationService } from '../services/organization.service';
import { OfficeService } from '../services/office.service';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { TrackerListComponent } from '../tracker-list/tracker-list.component';
import { StateFormListComponent } from '../state-form-list/state-form-list.component';
import { StateFormComponent } from '../state-form/state-form.component';
import { EmailTemplateListComponent } from '../../email/email-template-list/email-template-list.component';
import { SendGridTemplateListComponent } from '../../email/sendgrid-template-list/sendgrid-template-list.component';

@Component({
    standalone: true,
    selector: 'app-configuration',
    imports: [
    MaterialModule,
    FormsModule,
    ReactiveFormsModule,
    AgentListComponent,
    AgentComponent,
    OfficeListComponent,
    OfficeComponent,
    AccountingOfficeListComponent,
    AccountingOfficeComponent,
    RegionListComponent,
    RegionComponent,
    TerminologyListComponent,
    TerminologyComponent,
    AreaListComponent,
    AreaComponent,
    BuildingListComponent,
    BuildingComponent,
    ChartOfAccountsListComponent,
    CostCodesListComponent,
    ColorListComponent,
    ColorComponent,
    TitleBarSelectComponent,
    TrackerListComponent,
    StateFormListComponent,
    StateFormComponent,
    EmailTemplateListComponent,
    SendGridTemplateListComponent
],
    templateUrl: './configuration.component.html',
    styleUrls: ['./configuration.component.scss']
})
export class ConfigurationComponent implements OnInit, OnDestroy {
  @ViewChild(OfficeListComponent) officeListComponent?: OfficeListComponent;
  @ViewChild(AgentListComponent) agentListComponent?: AgentListComponent;
  @ViewChild(RegionListComponent) regionListComponent?: RegionListComponent;
  @ViewChild(TerminologyListComponent) terminologyListComponent?: TerminologyListComponent;
  @ViewChild(AreaListComponent) areaListComponent?: AreaListComponent;
  @ViewChild(BuildingListComponent) buildingListComponent?: BuildingListComponent;
  @ViewChild(ChartOfAccountsListComponent) chartOfAccountsListComponent?: ChartOfAccountsListComponent;
  @ViewChild(CostCodesListComponent) costCodesListComponent?: CostCodesListComponent;
  @ViewChild(AccountingOfficeListComponent) accountingOfficeListComponent?: AccountingOfficeListComponent;
  @ViewChild(ColorListComponent) colorListComponent?: ColorListComponent;
  @ViewChild(StateFormListComponent) stateFormListComponent?: StateFormListComponent;

  private router = inject(Router);
  private navigationContext = inject(NavigationContextService);
  private organizationService = inject(OrganizationService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private officeService = inject(OfficeService);
  private authService = inject(AuthService);
  private commonService = inject(CommonService);
  private globalSelectionService = inject(GlobalSelectionService);
  private terminologyService = inject(TerminologyService);

  globalOfficeId: number | null = null;
  expandedSections = {offices: false, accountingOffices: false, partners: false, agents: false, regions: false, terminology: false, area: false, building: false, chartOfAccounts: false, costCodes: false, color: false, trackers: false, stateForms: false, email: false };
  agentsPanelTitle = 'Agents';
  isEditingAgent: boolean = false;
  agentId: string | null = null;
  isEditingOffice: boolean = false;
  officeId: string | number | null = null;
  copyOfficeData: OfficeResponse | null = null;
  shouldRefreshOffices: boolean = false;
  isEditingAccountingOffice: boolean = false;
  accountingOfficeId: string | number | null = null;
  copyAccountingOfficeData: AccountingOfficeResponse | null = null;
  shouldRefreshAccountingOffices: boolean = false;
  isEditingRegion: boolean = false;
  regionId: string | number | null = null;
  shouldRefreshRegions: boolean = false;
  isEditingTerminology: boolean = false;
  terminologyId: string | number | null = null;
  shouldRefreshTerminologies: boolean = false;
  isEditingArea: boolean = false;
  areaId: string | number | null = null;
  shouldRefreshAreas: boolean = false;
  isEditingBuilding: boolean = false;
  buildingId: string | number | null = null;
  shouldRefreshBuildings: boolean = false;
  selectedCostCodesOfficeId: number | null = null;
  isEditingColor: boolean = false;
  colorId: string | number | null = null;
  shouldRefreshColors: boolean = false;
  isEditingStateForm: boolean = false;
  stateFormId: string | number | null = null;
  shouldRefreshStateForms: boolean = false;

  // Organization dropdown (SuperAdmin only)
  isSuperAdmin: boolean = false;
  isAdminLikeSettingsUser: boolean = false;
  isOrgAdminLikeSettingsUser: boolean = false;
  isLimitedSettingsUser: boolean = false;
  isPartnerAdmin = false;
  organizations: OrganizationResponse[] = [];
  offices: OfficeResponse[] = [];
  selectedOrganizationId: string | null = null;
  currentUserOrganizationId: string | null = null;
  settingsOfficesInitialized = false;
  hasPartnerIntegrationFeature = false;
  hasOwnersFeature = false;
  hasManagementFeature = false;
  partnerOrganizations: OrganizationPartnerOptionResponse[] = [];
  partnersIn: string[] = [];
  partnersOut: string[] = [];
  isSavingPartnerShare = false;

  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Configuration
  ngOnInit(): void {
    // Set that we're in settings context
    this.navigationContext.setIsInSettingsContext(true);
    const user = this.authService.getUser();
    this.currentUserOrganizationId = user?.organizationId || null;
    this.selectedCostCodesOfficeId = this.globalOfficeId;

    this.isSuperAdmin = this.authService.hasRole(UserGroups.SuperAdmin);
    this.isPartnerAdmin = this.authService.hasRole(UserGroups.PartnerAdmin);
    this.isAdminLikeSettingsUser = this.authService.isAdmin() || this.isPartnerAdmin;
    this.isOrgAdminLikeSettingsUser = this.authService.isOrgAdmin() || this.authService.hasRole(UserGroups.SuperAdmin);
    this.isLimitedSettingsUser = !this.isAdminLikeSettingsUser &&
    (
      this.authService.hasRole(UserGroups.Agent) ||
      this.authService.hasRole(UserGroups.AgentAdmin) ||
      this.authService.hasRole(UserGroups.PropertyManager) ||
      this.authService.hasRole(UserGroups.PropertyManagerAdmin)
    );

    if (this.isSuperAdmin) {
      this.loadOrganizations();
    } else {
      this.loadSettingsOffices();
      this.loadPartnerSettings();
    }
    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.applySettingsOfficeFromGlobal(officeId);
    });
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentsPanelTitle());
    this.applyAgentsPanelTitle();
  }
  //#endregion

  //#region Data Load Methods
  loadOrganizations(): void {
    this.organizationService.getOrganizations().pipe(take(1)).subscribe({
      next: (organizations) => {
        this.organizations = organizations || [];
        if (this.organizations.length > 0 && !this.selectedOrganizationId) {
          const matchingOrganization = this.organizations.find(
            org => org.organizationId === this.currentUserOrganizationId
          );
          this.selectedOrganizationId = matchingOrganization?.organizationId || this.organizations[0].organizationId;
          this.onOrganizationChange();
        }
      },
      error: (err: HttpErrorResponse) => {
        console.error('Error loading organizations:', err);
      }
    });
  }

  loadSettingsOffices(): void {
    const organizationId = this.effectiveOrganizationId;
    if (!organizationId) {
      this.offices = [];
      this.selectedCostCodesOfficeId = null;
      return;
    }

    this.settingsOfficesInitialized = false;
    this.officeService.ensureOfficesLoaded(organizationId).pipe(take(1)).subscribe({
      next: (offices) => {
        this.offices = (offices || []).filter(office => office.isActive && office.organizationId === organizationId);
        this.settingsOfficesInitialized = true;
        this.initializeSettingsOfficeScope();
        this.applyAgentsPanelTitle();
      },
      error: () => {
        this.offices = [];
        this.selectedCostCodesOfficeId = null;
      }
    });
  }

  /** Resolve title-bar office from global seed and loaded offices without mutating global selection. */
initializeSettingsOfficeScope(): void {
    this.normalizeSettingsOfficeScope();
  }

  /** Settings title-bar office follows global header; does not write global. */
applySettingsOfficeFromGlobal(officeId: number | null): void {
    this.selectedCostCodesOfficeId = officeId;
    this.normalizeSettingsOfficeScope();
    queueMicrotask(() => this.refreshSettingsOfficeScopedLists());
    this.applyAgentsPanelTitle();
  }

  applyAgentsPanelTitle(): void {
    this.agentsPanelTitle = this.terminologyService.labelFor('Agents', this.selectedCostCodesOfficeId);
  }

normalizeSettingsOfficeScope(): void {
    if (this.offices.length === 1) {
      this.selectedCostCodesOfficeId = this.offices[0].officeId;
      return;
    }

    if (this.offices.length === 0) {
      return;
    }

    const seededOfficeId = this.selectedCostCodesOfficeId;
    if (seededOfficeId != null && this.offices.some(office => office.officeId === seededOfficeId)) {
      return;
    }

    this.selectedCostCodesOfficeId = null;
  }

refreshSettingsOfficeScopedLists(): void {
    const officeId = this.selectedCostCodesOfficeId;
    if (this.regionListComponent?.offices?.length) {
      this.regionListComponent.resolveOfficeScope(officeId);
      this.regionListComponent.markViewForCheck();
    }
    if (this.terminologyListComponent) {
      this.terminologyListComponent.officeId = officeId;
      this.terminologyListComponent.applyFilters();
      this.terminologyListComponent.markViewForCheck();
    }
    if (this.areaListComponent?.offices?.length) {
      this.areaListComponent.resolveOfficeScope(officeId);
      this.areaListComponent.markViewForCheck();
    }
    if (this.buildingListComponent?.offices?.length) {
      this.buildingListComponent.resolveOfficeScope(officeId);
      this.buildingListComponent.markViewForCheck();
    }
    if (this.chartOfAccountsListComponent?.offices?.length) {
      this.chartOfAccountsListComponent.resolveOfficeScope(officeId, false);
    }
    if (this.costCodesListComponent?.offices?.length) {
      this.costCodesListComponent.resolveOfficeScope(officeId, false);
    }
    if (this.agentListComponent?.offices?.length) {
      this.agentListComponent.resolveOfficeScope(officeId);
      this.agentListComponent.markViewForCheck();
    }
  }
  //#endregion

  //#region Form Response Methods
  get organizationTitleBarOptions(): { value: string, label: string }[] {
    return (this.organizations || []).map((organization) => ({
      value: organization.organizationId,
      label: organization.name || ''
    }));
  }

  onSettingsOrganizationDropdownChange(value: string | number | null): void {
    this.selectedOrganizationId = value == null || value === '' ? null : String(value);
    this.onOrganizationChange();
  }

  onOrganizationChange(): void {
    this.isEditingOffice = false;
    this.officeId = null;
    this.copyOfficeData = null;
    this.isEditingAccountingOffice = false;
    this.accountingOfficeId = null;
    this.copyAccountingOfficeData = null;
    this.settingsOfficesInitialized = false;
    this.selectedCostCodesOfficeId = this.globalOfficeId;
    this.loadSettingsOffices();
    this.loadPartnerSettings();
  }

  get effectiveOrganizationId(): string | null {
    return this.selectedOrganizationId || this.currentUserOrganizationId;
  }

  /** Partner sharing applies to the whole organization, so Office Admins can see it but not change it. */
  get canEditPartners(): boolean {
    return this.isOrgAdminLikeSettingsUser || this.isPartnerAdmin;
  }

  get isPartnerLimitedSettings(): boolean {
    return this.isPartnerAdmin || this.isPartnerOrganization;
  }

  get isPartnerOrganization(): boolean {
    const organizationId = this.effectiveOrganizationId;
    if (!organizationId) {
      return false;
    }
    const selected = (this.organizations || []).find(organization => organization.organizationId === organizationId);
    if (selected) {
      return Number(selected.organizationTypeId) === OrganizationType.Partner;
    }
    const cached = this.commonService.getOrganizationValue();
    return cached?.organizationId === organizationId && Number(cached.organizationTypeId) === OrganizationType.Partner;
  }

  get settingsOrganizationName(): string {
    const organizationId = this.effectiveOrganizationId;
    const selected = (this.organizations || []).find(organization => organization.organizationId === organizationId);
    if (selected?.name) {
      return selected.name;
    }
    const cached = this.commonService.getOrganizationValue();
    return cached?.organizationId === organizationId ? (cached.name || '') : '';
  }

  get settingsOfficeName(): string {
    if (this.selectedCostCodesOfficeId == null || this.selectedCostCodesOfficeId <= 0) {
      return '';
    }
    return this.offices.find(office => office.officeId === this.selectedCostCodesOfficeId)?.name || '';
  }

  get officeTitleBarOptions(): { value: number; label: string }[] {
    return (this.offices || []).map((office) => ({
      value: office.officeId,
      label: office.name || ''
    }));
  }

  get shouldShowOfficeTitleBarDropdown(): boolean {
    return this.isSuperAdmin || (this.offices || []).length > 1;
  }

  onSettingsOfficeDropdownChange(value: string | number | null): void {
    const officeId = value == null || value === '' ? null : Number(value);
    this.selectedCostCodesOfficeId = Number.isFinite(officeId as number) ? officeId : null;
    this.refreshSettingsOfficeScopedLists();
  }

  onOfficeSelected(officeId: string | number | null): void {
    this.officeId = officeId;
    this.copyOfficeData = null;
    this.isEditingOffice = officeId !== null;
    if (this.isEditingOffice) {
      this.expandedSections.offices = true;
    }
  }

  onCopyOffice(payload: OfficeCopyPayload): void {
    this.copyOfficeData = payload.office;
    this.officeId = 'new';
    this.isEditingOffice = true;
    this.expandedSections.offices = true;
  }

  onOfficeBack(): void {
    if (this.shouldRefreshOffices) {
      this.officeListComponent?.getOffices(true);
    }
    this.shouldRefreshOffices = false;
    this.officeId = null;
    this.copyOfficeData = null;
    this.isEditingOffice = false;
  }

  onOfficeSaved(): void {
    this.shouldRefreshOffices = true;
  }

  onAccountingOfficeSelected(accountingOfficeId: string | number | null): void {
    this.accountingOfficeId = accountingOfficeId;
    this.copyAccountingOfficeData = null;
    this.isEditingAccountingOffice = accountingOfficeId !== null;
    if (this.isEditingAccountingOffice) {
      this.expandedSections.accountingOffices = true;
    }
  }

  onCopyAccountingOffice(accountingOffice: AccountingOfficeResponse): void {
    this.copyAccountingOfficeData = accountingOffice;
    this.accountingOfficeId = 'new';
    this.isEditingAccountingOffice = true;
    this.expandedSections.accountingOffices = true;
  }

  onAccountingOfficeBack(): void {
    if (this.shouldRefreshAccountingOffices) {
      this.accountingOfficeListComponent?.getAccountingOffices(true);
    }
    this.shouldRefreshAccountingOffices = false;
    this.accountingOfficeId = null;
    this.copyAccountingOfficeData = null;
    this.isEditingAccountingOffice = false;
  }

  onAccountingOfficeSaved(): void {
    this.shouldRefreshAccountingOffices = true;
  }

  onAgentSelected(agentId: string | number | null): void {
    this.agentId = agentId !== null ? agentId.toString() : null;
    this.isEditingAgent = agentId !== null;
    if (this.isEditingAgent) {
      this.expandedSections.agents = true;
    }
  }

  onAgentBack(): void {
    this.agentId = null;
    this.isEditingAgent = false;
  }

  onAgentSaved(): void {
  }

  onRegionSelected(regionId: string | number | null): void {
    this.regionId = regionId;
    this.isEditingRegion = regionId !== null;
    if (this.isEditingRegion) {
      this.expandedSections.regions = true;
    }
  }

  onRegionBack(): void {
    if (this.shouldRefreshRegions) {
      this.regionListComponent?.getRegions();
    }
    this.shouldRefreshRegions = false;
    this.regionId = null;
    this.isEditingRegion = false;
  }

  onRegionSaved(): void {
    this.shouldRefreshRegions = true;
  }

  onTerminologySelected(terminologyId: string | number | null): void {
    this.terminologyId = terminologyId;
    this.isEditingTerminology = terminologyId !== null;
    if (this.isEditingTerminology) {
      this.expandedSections.terminology = true;
    }
  }

  onTerminologyBack(): void {
    if (this.shouldRefreshTerminologies) {
      this.terminologyListComponent?.getTerminologies();
    }
    this.shouldRefreshTerminologies = false;
    this.terminologyId = null;
    this.isEditingTerminology = false;
  }

  onTerminologySaved(): void {
    this.shouldRefreshTerminologies = true;
  }

  onAreaSelected(areaId: string | number | null): void {
    this.areaId = areaId;
    this.isEditingArea = areaId !== null;
    if (this.isEditingArea) {
      this.expandedSections.area = true;
    }
  }

  onAreaBack(): void {
    if (this.shouldRefreshAreas) {
      this.areaListComponent?.getAreas();
    }
    this.shouldRefreshAreas = false;
    this.areaId = null;
    this.isEditingArea = false;
  }

  onAreaSaved(): void {
    this.shouldRefreshAreas = true;
  }

  onBuildingSelected(buildingId: string | number | null): void {
    this.buildingId = buildingId;
    this.isEditingBuilding = buildingId !== null;
    if (this.isEditingBuilding) {
      this.expandedSections.building = true;
    }
  }

  onBuildingBack(): void {
    if (this.shouldRefreshBuildings) {
      this.buildingListComponent?.getBuildings();
    }
    this.shouldRefreshBuildings = false;
    this.buildingId = null;
    this.isEditingBuilding = false;
  }

  onBuildingSaved(): void {
    this.shouldRefreshBuildings = true;
  }

  onColorSelected(colorId: string | number | null): void {
    this.colorId = colorId;
    this.isEditingColor = colorId !== null;
    if (this.isEditingColor) {
      this.expandedSections.color = true;
    }
  }

  onColorBack(): void {
    if (this.shouldRefreshColors) {
      this.colorListComponent?.getColors();
    }
    this.shouldRefreshColors = false;
    this.colorId = null;
    this.isEditingColor = false;
  }

  onColorSaved(): void {
    this.shouldRefreshColors = true;
  }

  onStateFormSelected(stateFormId: string | number | null): void {
    this.stateFormId = stateFormId;
    this.isEditingStateForm = stateFormId !== null;
    if (this.isEditingStateForm) {
      this.expandedSections.stateForms = true;
    }
  }

  onStateFormBack(): void {
    if (this.shouldRefreshStateForms) {
      this.stateFormListComponent?.getStateForms();
    }
    this.shouldRefreshStateForms = false;
    this.stateFormId = null;
    this.isEditingStateForm = false;
  }

  onStateFormSaved(): void {
    this.shouldRefreshStateForms = true;
  }

  loadPartnerSettings(): void {
    const organizationId = this.effectiveOrganizationId;
    if (!organizationId || !this.isAdminLikeSettingsUser) {
      this.hasPartnerIntegrationFeature = false;
      this.hasOwnersFeature = false;
      this.hasManagementFeature = !!organizationId && this.authService.hasAccessToManagement();
      this.partnerOrganizations = [];
      this.partnersIn = [];
      this.partnersOut = [];
      return;
    }

    this.organizationFeatureService.getFeaturesByOrganization(organizationId).pipe(take(1)).subscribe({
      next: (features) => {
        this.hasOwnersFeature = (features || []).some(feature =>
          Number(feature.featureTypeId) === FeatureType.Owners && !!feature.hasAccess);
        this.hasManagementFeature = (features || []).some(feature =>
          Number(feature.featureTypeId) === FeatureType.Management && !!feature.hasAccess);
        this.hasPartnerIntegrationFeature = (features || []).some(feature =>
          Number(feature.featureTypeId) === FeatureType.PartnerIntegration && !!feature.hasAccess);
        if (!this.hasPartnerIntegrationFeature) {
          this.partnerOrganizations = [];
          this.partnersIn = [];
          this.partnersOut = [];
          return;
        }

        this.organizationService.getPartnerSettings(organizationId).pipe(take(1)).subscribe({
          next: (settings) => {
            this.partnerOrganizations = settings?.partnerOrganizations || [];
            this.partnersIn = (settings?.partnersIn || []).map(id => String(id));
            this.partnersOut = (settings?.partnersOut || []).map(id => String(id));
            if (this.partnerOrganizations.length === 0) {
              this.loadPartnerOrganizationsFallback(organizationId);
            }
          },
          error: () => this.loadPartnerOrganizationsFallback(organizationId)
        });
      }
    });
  }

  loadPartnerOrganizationsFallback(organizationId: string): void {
    this.organizationService.getOrganizations().pipe(take(1)).subscribe({
      next: (organizations) => {
        this.partnerOrganizations = (organizations || [])
          .filter(organization => organization.organizationId !== organizationId && organization.isActive !== false)
          .map(organization => ({
            organizationId: organization.organizationId,
            organizationCode: organization.organizationCode,
            name: organization.name
          }));
      }
    });
  }

  onPartnersInChange(selected: string[]): void {
    this.updatePartnerShare(this.partnersIn, selected || [], true);
  }

  onPartnersOutChange(selected: string[]): void {
    this.updatePartnerShare(this.partnersOut, selected || [], false);
  }

  updatePartnerShare(current: string[], next: string[], isIn: boolean): void {
    const organizationId = this.effectiveOrganizationId;
    if (!organizationId || this.isSavingPartnerShare) {
      return;
    }

    const currentSet = new Set(current);
    const nextSet = new Set(next);
    const added = next.filter(id => !currentSet.has(id));
    const removed = current.filter(id => !nextSet.has(id));
    if (added.length === 0 && removed.length === 0) {
      return;
    }

    this.isSavingPartnerShare = true;
    const request = added.length
      ? (isIn
        ? this.organizationService.addPartnerIn(organizationId, added[0])
        : this.organizationService.addPartnerOut(organizationId, added[0]))
      : (isIn
        ? this.organizationService.deletePartnerIn(organizationId, removed[0])
        : this.organizationService.deletePartnerOut(organizationId, removed[0]));

    request.pipe(take(1)).subscribe({
      next: () => {
        if (isIn) {
          this.partnersIn = next;
        } else {
          this.partnersOut = next;
        }
        this.isSavingPartnerShare = false;
        if (added.length + removed.length > 1) {
          this.updatePartnerShare(isIn ? this.partnersIn : this.partnersOut, next, isIn);
        }
      },
      error: () => {
        this.isSavingPartnerShare = false;
        this.loadPartnerSettings();
      }
    });
  }

  onPanelOpened(section: string): void {
    this.expandedSections[section] = true;
    if (section === 'partners') {
      this.loadPartnerSettings();
    }
  }

  onPanelClosed(section: string): void {
    this.expandedSections[section] = false;
  }
  //#endregion

  //#region Utility Methods
  back(): void {
    this.router.navigateByUrl(RouterUrl.OrganizationList);
  }
  
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.navigationContext.clearContext();
  }
  //#endregion
}

