import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, input, OnChanges, OnDestroy, OnInit, output, SimpleChanges, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, concatMap, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OfficeService } from '../../organizations/services/office.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { LeadGeneralListDisplay } from '../models/lead-general.model';
import { formatLeadStateLabel, LEAD_STATE_SELECT_OPTIONS, LeadStateDropdownCell, LeadStateType } from '../models/lead-enums';
import { LeadsService } from '../services/leads.service';

@Component({
  standalone: true,
  selector: 'app-general-list',
  templateUrl: './general-list.component.html',
  styleUrls: ['./general-list.component.scss'],
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GeneralListComponent implements OnInit, OnChanges, OnDestroy {
  officeId = input<number | null>(null);
  requestNewGeneral = output<void>();
  requestEditGeneral = output<number>();

  private toastr = inject(ToastrService);
  private mappingService = inject(MappingService);
  private formatterService = inject(FormatterService);
  private leadsService = inject(LeadsService);
  private utilityService = inject(UtilityService);
  private officeService = inject(OfficeService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  showInactive = false;
  allGenerals: LeadGeneralListDisplay[] = [];
  generalsDisplay: LeadGeneralListDisplay[] = [];

  organizationId = '';
  offices: OfficeResponse[] = [];
  selectedOffice: OfficeResponse | null = null;

  generalsDisplayedColumns: ColumnSet = {
    leadAttentionDot: { displayAs: ' ', maxWidth: '4ch', alignment: 'center', wrap: false },
    fullName: { displayAs: 'Name', maxWidth: '25ch', wrap: false },
    email: { displayAs: 'Email', maxWidth: '30ch', wrap: false },
    phone: { displayAs: 'Phone', maxWidth: '20ch', wrap: false },
    modifiedOn: { displayAs: 'Modified On', maxWidth: '22ch', wrap: false, alignment: 'center' },
    leadStateDropdown: { displayAs: 'Status', wrap: false, maxWidth: '20ch', options: LEAD_STATE_SELECT_OPTIONS.map(o => o.label) },
    messagePreview: { displayAs: 'Message', maxWidth: '25ch', wrap: false },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '12ch' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['general-leads']));
  destroy$ = new Subject<void>();

  //#region General-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';

    this.loadOffices();
    this.loadGeneralLeads();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['officeId']) {
      this.resolveOfficeScope(this.officeId());
    }
  }

  addGeneralLead(): void {
    this.requestNewGeneral.emit();
  }

  goToGeneral(event: LeadGeneralListDisplay): void {
    if (!event?.generalId) {
      return;
    }
    this.requestEditGeneral.emit(event.generalId);
  }

  deleteGeneral(event: LeadGeneralListDisplay): void {
    if (!event?.generalId) {
      return;
    }
    this.leadsService.deleteGeneralLead(event.generalId).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('General lead deleted.', CommonMessage.Success);
        this.loadGeneralLeads();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The general lead could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  convertGeneralToRental(event: LeadGeneralListDisplay): void {
    if (!event?.generalId) {
      return;
    }

    const createBody = this.mappingService.mapLeadGeneralToRentalRequest(event);
    this.leadsService.createRentalLead(createBody).pipe(take(1), concatMap(() => this.leadsService.deleteGeneralLead(event.generalId))).subscribe({
      next: () => {
        this.toastr.success('General lead moved to Rental leads.', CommonMessage.Success);
        this.loadGeneralLeads();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The general lead could not be moved to Rental leads. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  convertGeneralToOwner(event: LeadGeneralListDisplay): void {
    if (!event?.generalId) {
      return;
    }

    const createBody = this.mappingService.mapLeadGeneralToOwnerRequest(event);
    this.leadsService.createOwnerLead(createBody).pipe(take(1),concatMap(() => this.leadsService.deleteGeneralLead(event.generalId))).subscribe({
      next: () => {
        this.toastr.success('General lead moved to Owner leads.', CommonMessage.Success);
        this.loadGeneralLeads();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The general lead could not be moved to Owner leads. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  convertGeneralToPartner(event: LeadGeneralListDisplay): void {
    if (!event?.generalId) {
      return;
    }

    const createBody = this.mappingService.mapLeadGeneralToPartnerRequest(event);
    this.leadsService.createPartnerLead(createBody).pipe(take(1), concatMap(() => this.leadsService.deleteGeneralLead(event.generalId))).subscribe({
      next: () => {
        this.toastr.success('General lead moved to Partner leads.', CommonMessage.Success);
        this.loadGeneralLeads();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The general lead could not be moved to Partner leads. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Form Build methods
  buildLeadStateDropdownCell(leadStateId: number): LeadStateDropdownCell {
    const value = formatLeadStateLabel(leadStateId);
    return {
      value,
      isOverridable: true,
      toString: () => value
    };
  }
  //#endregion

  //#region Form Response Methods
  onGeneralLeadStateDropdownChange(event: LeadGeneralListDisplay & { __changedDropdownColumn?: string }): void {
    if ((event as { __changedDropdownColumn?: string }).__changedDropdownColumn !== 'leadStateDropdown') {
      return;
    }
    const selectedLabel = String(event.leadStateDropdown?.value ?? '').trim();
    const match = LEAD_STATE_SELECT_OPTIONS.find(o => o.label === selectedLabel);
    if (!match) {
      event.leadStateDropdown = this.buildLeadStateDropdownCell(event.leadStateId);
      return;
    }
    const nextLeadStateId = match.value;
    if (nextLeadStateId === event.leadStateId) {
      return;
    }
    const previousLeadStateId = event.leadStateId;
    this.applyGeneralLeadStateId(event.generalId, nextLeadStateId);
    const row = this.allGenerals.find(r => r.generalId === event.generalId);
    if (!row) {
      return;
    }
    this.leadsService.updateGeneralLead(this.mappingService.mapLeadGeneralListRowToUpdateRequest(row, row.isActive)).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('General lead updated.', CommonMessage.Success);
        this.leadsService.notifyLeadStateChanged();
        this.markViewForCheck();
      },
      error: () => {
        this.applyGeneralLeadStateId(event.generalId, previousLeadStateId);
        this.toastr.error('The general lead could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onGeneralCheckboxChange(
    event: LeadGeneralListDisplay & { __changedCheckboxColumn?: string; __previousCheckboxValue?: boolean; __checkboxValue?: boolean }
  ): void {
    if ((event as { __changedCheckboxColumn?: string }).__changedCheckboxColumn !== 'isActive') {
      return;
    }
    const previousValue = (event as { __previousCheckboxValue?: boolean }).__previousCheckboxValue === true;
    const nextValue = (event as { __checkboxValue?: boolean }).__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }
    this.applyGeneralIsActiveValue(event.generalId, nextValue);
    const body = this.mappingService.mapLeadGeneralListRowToUpdateRequest(event, nextValue);
    this.leadsService.updateGeneralLead(body).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('General lead updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        this.applyGeneralIsActiveValue(event.generalId, previousValue);
        this.toastr.error('The general lead could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  applyGeneralLeadStateId(generalId: number, leadStateId: number): void {
    const patch = (rows: LeadGeneralListDisplay[]) => {
      const r = rows.find(x => x.generalId === generalId);
      if (r) {
        r.leadStateId = leadStateId;
        r.leadStateDropdown = this.buildLeadStateDropdownCell(leadStateId);
      }
    };
    patch(this.allGenerals);
    patch(this.generalsDisplay);
  }

  applyGeneralIsActiveValue(generalId: number, isActive: boolean): void {
    const patch = (rows: LeadGeneralListDisplay[]) => {
      const row = rows.find(r => r.generalId === generalId);
      if (row) {
        row.isActive = isActive;
      }
    };
    patch(this.allGenerals);
    patch(this.generalsDisplay);
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          const initialOfficeId = this.officeId();
          this.resolveOfficeScope(initialOfficeId ?? null);
          this.markViewForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.markViewForCheck();
      }
    });
  }

  loadGeneralLeads(): void {
    this.isServiceError = false;
    this.leadsService.getGeneralLeads().pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'general-leads'))).subscribe({
      next: rows => {
        this.allGenerals = (rows || []).map(row => this.mappingService.mapLeadGeneralListRow(row));
        this.applyGeneralFilters();
        this.leadsService.notifyLeadStateChanged();
        this.markViewForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.allGenerals = [];
        this.generalsDisplay = [];
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Filter Methods
  scopeOfficeIdForListFilter(): number | null {
    const id = this.officeId();
    return id != null && id > 0 ? id : null;
  }

  toggleInactive(): void {
    this.showInactive = !this.showInactive;
    this.applyGeneralFilters();
  }

  applyGeneralFilters(): void {
    let rows = [...this.allGenerals];
    const scopeOfficeId = this.scopeOfficeIdForListFilter();
    if (scopeOfficeId != null) {
      rows = rows.filter(r => this.generalPassesOfficeFilter(r, scopeOfficeId));
    }
    rows = this.showInactive
      ? rows.filter(r => r.isActive === false)
      : rows.filter(r => r.isActive !== false);
    this.generalsDisplay = rows.map(row => ({
      ...row,
      phone: this.formatterService.phoneNumber(row.phone || '') || '',
      leadAttentionDot: this.getLeadAttentionDotValue(row.leadStateId)
    }));
  }

  generalPassesOfficeFilter(row: LeadGeneralListDisplay, scopeOfficeId: number): boolean {
    const rowOffice = Number(row.officeId);
    return !Number.isNaN(rowOffice) && rowOffice === Number(scopeOfficeId);
  }

  resolveOfficeScope(officeId: number | null): void {
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, officeId);
    this.applyGeneralFilters();
  }

  getLeadAttentionDotValue(leadStateId: number): string {
    return leadStateId === LeadStateType.New ? '●' : '';
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
