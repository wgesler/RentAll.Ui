import { CommonModule } from "@angular/common";
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import {BehaviorSubject, concatMap, EMPTY, finalize, from, map, switchMap, take, toArray, Subject, takeUntil} from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OfficeService } from '../../organizations/services/office.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { ReservationService } from '../../reservations/services/reservation.service';
import { UserResponse } from '../../users/models/user.model';
import { UserService } from '../../users/services/user.service';
import { canBeAssignedTicket, hasCompanyRole } from '../../shared/access/role-access';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { GenericModalComponent } from '../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../shared/modals/generic/models/generic-modal-data';
import { getTicketStateType, getTicketStateTypes, TicketStateType } from '../models/ticket-enum';
import { TicketAssigneeDropdownCell, TicketListDisplay, TicketOfficeFilterOption, TicketPropertyFilterOption, TicketReservationFilterOption, TicketResponse } from '../models/ticket-models';
import { TicketService } from '../services/ticket.service';
import { TicketPrintService } from '../services/ticket-print.service';
import { PropertySortService } from '../../properties/services/property-sort.service';

@Component({
  standalone: true,
  selector: 'app-ticket-list',
  templateUrl: './ticket-list.component.html',
  styleUrls: ['./ticket-list.component.scss'],
  imports: [CommonModule, MaterialModule, FormsModule, DataTableComponent, DataTableFilterActionsDirective],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TicketListComponent implements OnInit, OnChanges, OnDestroy {

  @Input() assigneeFilterMode: 'assignedToMe' | 'allOthers' | 'closed' | 'rentAll' | 'review' | 'complete' = 'assignedToMe';
  @Input() currentUserId: string | null = null;
  @Input() currentUserAgentId: string | null = null;
  @Input() showListFiltersAndActions: boolean = true;
  @Input() shellOfficeId: number | null = null;
  @Input() shellPropertyId: string | null = null;
  @Input() shellReservationId: string | null = null;
  @Input() forRentAllTickets = false;
  @Output() ticketSelected = new EventEmitter<{ ticketId: string | number | null; ticketCode: string | null; propertyId: string | null; propertyCode: string | null; reservationId: string | null; reservationCode: string | null; officeId: number | null; officeName: string | null }>();
  @Output() ticketUpdated = new EventEmitter<void>();

  private router = inject(Router);

  private propertySortService = inject(PropertySortService);
  private terminologyService = inject(TerminologyService);
  private dialog = inject(MatDialog);
  private toastr = inject(ToastrService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private officeService = inject(OfficeService);
  private ticketService = inject(TicketService);
  private reservationService = inject(ReservationService);
  private userService = inject(UserService);
  private utilityService = inject(UtilityService);
  private ticketPrintService = inject(TicketPrintService);
  private cdr = inject(ChangeDetectorRef);

  showInactive = false;
  selectedOfficeId: number | null = null;
  selectedOffice: TicketOfficeFilterOption | null = null;
  selectedPropertyId: string | null = null;
  selectedReservationId: string | null = null;
  allTickets: TicketListDisplay[] = [];
  ticketsDisplay: TicketListDisplay[] = [];
  ticketStateTypeOptions = getTicketStateTypes().map(state => state.label);
  officeFilterOptions: TicketOfficeFilterOption[] = [];
  propertyFilterOptions: TicketPropertyFilterOption[] = [];
  reservationFilterOptions: TicketReservationFilterOption[] = [];
  users: UserResponse[] = [];
  offices: OfficeResponse[] = [];
  organizationId = '';
  isAdmin = false;

  ticketsDisplayedColumns: ColumnSet = {
    'ticketAttentionDot': { displayAs: ' ', maxWidth: '4ch', alignment: 'center', wrap: false },
    'ticketCode': { displayAs: 'Ticket', maxWidth: '15ch', sortType: 'natural' },
    'propertyCode': { displayAs: 'Property', maxWidth: '16ch', sortType: 'natural' },
    'reservationCode': { displayAs: 'Reservation', maxWidth: '16ch', sortType: 'natural' },
    'created': { displayAs: 'Created', maxWidth: '18ch', alignment: 'center' },
    'modified': { displayAs: 'Modified', maxWidth: '18ch', alignment: 'center' },
    'ticketStateTypeText': { displayAs: 'State', maxWidth: '18ch' },
    'assigneeDropdown': { displayAs: 'Assignee', maxWidth: '20ch' },
    'agentName': { displayAs: 'Agent', maxWidth: '20ch' },
    'title': { displayAs: 'Title', maxWidth: '25ch' },
    'isActive': { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '15ch' }
  };

  rentAllTicketsDisplayedColumns: ColumnSet = {
    'ticketAttentionDot': { displayAs: ' ', maxWidth: '4ch', alignment: 'center', wrap: false },
    'ticketCode': { displayAs: 'Ticket', maxWidth: '15ch', sortType: 'natural' },
    'created': { displayAs: 'Created', maxWidth: '18ch', alignment: 'center' },
    'modified': { displayAs: 'Modified', maxWidth: '18ch', alignment: 'center' },
    'ticketStateTypeText': { displayAs: 'State', maxWidth: '18ch' },
    'assigneeDropdown': { displayAs: 'Assignee', maxWidth: '20ch' },
    'title': { displayAs: 'Title', maxWidth: '40ch' },
    'isForRentAll': { displayAs: 'For RentAll', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '15ch' },
    'isActive': { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '15ch' }
  };

  isPageReady: boolean = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['tickets']));
  destroy$ = new Subject<void>();

  get activeTicketsDisplayedColumns(): ColumnSet {
    return this.forRentAllTickets ? this.rentAllTicketsDisplayedColumns : this.ticketsDisplayedColumns;
  }

  //#region Ticket-List
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['shellOfficeId'] || changes['shellPropertyId'] || changes['shellReservationId']) {
      this.applyShellFiltersFromInputs();
      this.applyAgentColumnLabel();
    }
  }

  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.organizationId = this.authService.getUser()?.organizationId?.trim() || '';
    this.isAdmin = this.authService.canViewRentAllTickets();
    this.loadOffices();
    this.loadUsers();
    this.getTickets();
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentColumnLabel());
    this.applyAgentColumnLabel();
  }

  applyAgentColumnLabel(): void {
    const label = this.terminologyService.labelFor('Agent', this.shellOfficeId);
    this.ticketsDisplayedColumns = {
      ...this.ticketsDisplayedColumns,
      agentName: { ...this.ticketsDisplayedColumns['agentName'], displayAs: label }
    };
    this.markViewForCheck();
  }

  addTicket(): void {
    this.ticketSelected.emit({
      ticketId: 'new',
      ticketCode: null,
      propertyId: null,
      propertyCode: null,
      reservationId: null,
      reservationCode: null,
      officeId: this.selectedOfficeId,
      officeName: this.selectedOffice?.officeName ?? null
    });
  }

  getTickets(): void {
    this.ticketService.getTickets().pipe(take(1),finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'tickets'))).subscribe({
      next: (tickets) => {
        this.allTickets = (tickets || []).map(ticket => this.withAssigneeDropdownCell(this.mappingService.mapTicketToDisplay(ticket, this.ticketStateTypeOptions)));
        this.rebuildFilterOptions();
        this.rebuildAssigneeDropdowns();
        this.applyShellFiltersFromInputs();
        this.markViewForCheck();
      },
      error: () => {
        this.allTickets = [];
        this.ticketsDisplay = [];
        this.markViewForCheck();
      }
    });
  }

  deleteTicket(event: TicketListDisplay): void {
    if (!event || event.ticketId === null || event.ticketId === undefined) {
      return;
    }

    this.ticketService.deleteTicket(event.ticketId).pipe(take(1)).subscribe({
      next: () => {
        this.allTickets = this.allTickets.filter(ticket => ticket.ticketId !== event.ticketId);
        this.rebuildFilterOptions();
        this.applyFilters();
        this.toastr.success('Ticket deleted successfully', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The ticket could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Form Response Methods
  onTicketDropdownChange(event: TicketListDisplay): void {
    const changedDropdownColumn = (event as unknown as { __changedDropdownColumn?: string }).__changedDropdownColumn;
    if (changedDropdownColumn === 'ticketStateTypeText') {
      this.onTicketStateDropdownChange(event);
      return;
    }
    if (changedDropdownColumn === 'assigneeDropdown') {
      this.onTicketAssigneeDropdownChange(event);
    }
  }

  goToTicket(event: TicketListDisplay): void {
    if (!event || event.ticketId === null || event.ticketId === undefined) {
      return;
    }

    this.ticketSelected.emit({
      ticketId: event.ticketId,
      ticketCode: event.ticketCode || null,
      propertyId: String(event.propertyId || '').trim() || null,
      propertyCode: String(event.propertyCode || '').trim() || null,
      reservationId: String(event.reservationId || '').trim() || null,
      reservationCode: String(event.reservationCode || '').trim() || null,
      officeId: event.officeId ?? null,
      officeName: String(event.officeName || '').trim() || null
    });
  }

  printTicket(event: TicketListDisplay): void {
    if (!event?.ticketId) {
      return;
    }

    this.ticketService.getTicketById(String(event.ticketId)).pipe(take(1)).subscribe({
      next: ticket => this.ticketPrintService.printFromTicket(ticket),
      error: () => this.toastr.error('The ticket could not be loaded for printing. Please try again later, or contact your administrator.', CommonMessage.Error)
    });
  }

  goToProperty(event: TicketListDisplay): void {
    const propertyId = String(event?.propertyId || '').trim();
    if (!propertyId) {
      return;
    }
    this.router.navigateByUrl(`/${RouterUrl.replaceTokens(RouterUrl.Property, [propertyId])}`);
  }

  goToReservation(event: TicketListDisplay): void {
    const reservationId = String(event?.reservationId || '').trim();
    if (!reservationId) {
      return;
    }
    this.router.navigateByUrl(`/${RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId])}`);
  }

  onTicketStateDropdownChange(event: TicketListDisplay): void {
    const changedDropdownColumn = (event as unknown as { __changedDropdownColumn?: string }).__changedDropdownColumn;
    if (changedDropdownColumn !== 'ticketStateTypeText') {
      return;
    }

    const selectedStateLabel = String(event.ticketStateTypeText?.value || '').trim();
    if (!selectedStateLabel) {
      return;
    }

    const selectedState = getTicketStateTypes().find(state => state.label === selectedStateLabel);
    if (!selectedState || selectedState.value === event.ticketStateTypeId) {
      return;
    }
    const sourceTicket = this.allTickets.find(ticket => ticket.ticketId === event.ticketId) || null;
    if (!sourceTicket) {
      return;
    }

    const previousStateId = event.ticketStateTypeId;
    const previousAssigneeId = this.utilityService.normalizeIdOrNull(event.assigneeId ?? null);
    const previousAssigneeLabel = previousAssigneeId
      ? this.getAssigneeCandidatesForOffice(event.officeId ?? null).find(option => option.userId === previousAssigneeId)?.displayName || 'Unassigned'
      : 'Unassigned';
    const stateDecision = this.confirmTicketState({
      currentStateTypeId: selectedState.value,
      previousStateTypeId: previousStateId,
      assigneeChanged: false,
      currentAssigneeId: previousAssigneeId,
      hasReservation: !!this.utilityService.normalizeIdOrNull(sourceTicket.reservationId ?? null),
      useStrictOnTickets: this.resolveUseStrictOnTickets(sourceTicket.officeId),
      areAllCommunicationCheckboxesChecked: this.areAllCommunicationCheckboxesChecked(sourceTicket)
    });
    if (!stateDecision.isAllowed) {
      this.applyTicketStateValue(event.ticketId, previousStateId);
      this.openCannotCloseDialog();
      return;
    }

    const nextAssigneeId = stateDecision.assigneeId;
    const nextAssigneeLabel = nextAssigneeId
      ? this.getAssigneeCandidatesForOffice(event.officeId ?? null).find(option => option.userId === nextAssigneeId)?.displayName || 'Unassigned'
      : 'Unassigned';
    if (nextAssigneeId !== previousAssigneeId) {
      this.applyTicketAssigneeValue(event.ticketId, nextAssigneeId, nextAssigneeLabel);
    }
    this.applyTicketStateValue(event.ticketId, stateDecision.ticketStateTypeId);
    this.ticketService.updateTicket(this.mappingService.mapTicketUpdateRequest(sourceTicket, {
      ticketStateTypeId: stateDecision.ticketStateTypeId,
      assigneeId: nextAssigneeId
    })).pipe(take(1)).subscribe({
      next: () => {
        this.ticketService.notifyTicketStateChanged();
        this.getTickets();
        this.ticketUpdated.emit();
        this.toastr.success('Ticket state updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        if (nextAssigneeId !== previousAssigneeId) {
          this.applyTicketAssigneeValue(event.ticketId, previousAssigneeId, previousAssigneeLabel);
        }
        this.applyTicketStateValue(event.ticketId, previousStateId);
        this.toastr.error('The ticket status could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onTicketAssigneeDropdownChange(event: TicketListDisplay): void {
    const changedDropdownColumn = (event as unknown as { __changedDropdownColumn?: string }).__changedDropdownColumn;
    if (changedDropdownColumn !== 'assigneeDropdown') {
      return;
    }

    const selectedAssigneeLabel = this.getAssigneeLabel(event);
    const nextAssigneeId = this.getAssigneeIdByLabel(selectedAssigneeLabel, event.officeId ?? null, !!event.isForRentAll);
    const previousAssigneeId = this.utilityService.normalizeIdOrNull(event.assigneeId ?? null);
    if (nextAssigneeId === previousAssigneeId) {
      return;
    }

    const previousAssigneeLabel = previousAssigneeId
      ? this.getAssigneeCandidatesForOffice(event.officeId ?? null).find(option => option.userId === previousAssigneeId)?.displayName || 'Unassigned'
      : 'Unassigned';
    const previousStateId = event.ticketStateTypeId;
    const ticketId = String(event.ticketId);
    this.ticketService.getTicketById(ticketId).pipe(take(1), switchMap(ticket => {
      const officeId = ticket.officeId > 0 ? ticket.officeId : (this.shellOfficeId && this.shellOfficeId > 0 ? this.shellOfficeId : ticket.officeId);
      const reservationId = this.utilityService.normalizeIdOrNull(ticket.reservationId);
      const propertyId = this.utilityService.normalizeIdOrNull(ticket.propertyId);
      const communicationComplete = !!ticket.isForRentAll || (!!ticket.needPermissionToEnter && !!ticket.permissionGranted && !!ticket.ownerContacted && !!ticket.confirmedWithTenant && !!ticket.followedUpWithOwner && !!ticket.workOrderCompleted);
      const stateDecision = this.confirmTicketState({
        currentStateTypeId: ticket.ticketStateTypeId,
        previousStateTypeId: ticket.ticketStateTypeId,
        assigneeChanged: true,
        currentAssigneeId: nextAssigneeId,
        hasReservation: !!reservationId,
        useStrictOnTickets: this.resolveUseStrictOnTickets(officeId),
        areAllCommunicationCheckboxesChecked: communicationComplete
      });
      if (!stateDecision.isAllowed) {
        this.applyTicketAssigneeValue(ticketId, previousAssigneeId, previousAssigneeLabel);
        this.applyTicketStateValue(ticketId, previousStateId);
        this.openCannotCloseDialog();
        this.markViewForCheck();
        return EMPTY;
      }
      const assigneeIdForSave = stateDecision.ticketStateTypeId === TicketStateType.caseCreated ? null : stateDecision.assigneeId;
      const resolvedAssigneeLabel = assigneeIdForSave
        ? this.getAssigneeCandidatesForOffice(officeId).find(option => option.userId === assigneeIdForSave)?.displayName || selectedAssigneeLabel
        : 'Unassigned';
      this.applyTicketAssigneeValue(ticketId, assigneeIdForSave, resolvedAssigneeLabel);
      this.applyTicketStateValue(ticketId, stateDecision.ticketStateTypeId);
      const request = this.mappingService.mapTicketUpdateRequest(ticket, {
        officeId,
        propertyId,
        reservationId,
        assigneeId: assigneeIdForSave,
        agentId: this.utilityService.normalizeIdOrNull(ticket.agentId ?? null),
        ticketStateTypeId: stateDecision.ticketStateTypeId
      });
      const auditNotes = this.assigneeChangeNotes(ticket, assigneeIdForSave, resolvedAssigneeLabel, stateDecision.ticketStateTypeId);
      if (auditNotes.length > 0) {
        request.notes = [...(request.notes ?? []), ...auditNotes.map(note => ({ ticketId: ticket.ticketId, note }))];
      }
      return this.ticketService.updateTicket(request).pipe(take(1));
    })).subscribe({
      next: () => {
        this.ticketService.notifyTicketStateChanged();
        this.getTickets();
        this.ticketUpdated.emit();
        this.toastr.success('Ticket assignee updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        this.applyTicketAssigneeValue(ticketId, previousAssigneeId, previousAssigneeLabel);
        this.applyTicketStateValue(ticketId, previousStateId);
        this.toastr.error('The ticket assignee could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  assigneeChangeNotes(ticket: TicketResponse, nextAssigneeId: string | null, nextAssigneeLabel: string, nextStateTypeId: number): string[] {
    const notes: string[] = [];
    const previousAssigneeId = this.utilityService.normalizeIdOrNull(ticket.assigneeId ?? null);
    if (previousAssigneeId !== nextAssigneeId) {
      const before = previousAssigneeId
        ? this.getAssigneeCandidatesForOffice(ticket.officeId).find(option => option.userId === previousAssigneeId)?.displayName || ticket.assigneeName || ticket.assignee || 'Unassigned'
        : 'Unassigned';
      notes.push(`Assignee changed from ${before} to ${nextAssigneeLabel}`);
    }
    if (Number(ticket.ticketStateTypeId ?? 0) !== nextStateTypeId) {
      notes.push(`Ticket Status changed from ${getTicketStateType(ticket.ticketStateTypeId)} to ${getTicketStateType(nextStateTypeId)}`);
    }
    return notes;
  }

  onTicketCheckboxChange(event: TicketListDisplay): void {
    const changedCheckboxColumn = (event as unknown as { __changedCheckboxColumn?: string }).__changedCheckboxColumn;
    if (changedCheckboxColumn !== 'isActive' && changedCheckboxColumn !== 'isForRentAll') {
      return;
    }
    if (changedCheckboxColumn === 'isForRentAll' && !this.isAdmin) {
      return;
    }

    const previousValue = (event as unknown as { __previousCheckboxValue?: boolean }).__previousCheckboxValue === true;
    const nextValue = (event as unknown as { __checkboxValue?: boolean }).__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }
    const sourceTicket = this.allTickets.find(ticket => ticket.ticketId === event.ticketId) || null;
    if (!sourceTicket) {
      return;
    }

    if (changedCheckboxColumn === 'isActive') {
      this.applyTicketIsActiveValue(event.ticketId, nextValue);
    } else {
      this.applyTicketIsForRentAllValue(event.ticketId, nextValue);
    }

    // The assignee may not be someone the other kind of ticket can go to.
    const unassign = changedCheckboxColumn === 'isForRentAll' && (this.users || []).some(user => user.userId === sourceTicket.assigneeId && !canBeAssignedTicket(user, nextValue));
    const unassignedStateTypeId = sourceTicket.ticketStateTypeId === TicketStateType.closed ? TicketStateType.closed : TicketStateType.caseCreated;
    const updates = changedCheckboxColumn === 'isActive'
      ? { isActive: nextValue }
      : { isForRentAll: nextValue, ...(unassign ? { assigneeId: null, ticketStateTypeId: unassignedStateTypeId } : {}) };

    this.ticketService.updateTicket(this.mappingService.mapTicketUpdateRequest(sourceTicket, updates)).pipe(take(1)).subscribe({
      next: () => {
        this.getTickets();
        this.ticketUpdated.emit();
        this.toastr.success('Ticket updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        if (changedCheckboxColumn === 'isActive') {
          this.applyTicketIsActiveValue(event.ticketId, previousValue);
        } else {
          this.applyTicketIsForRentAllValue(event.ticketId, previousValue);
        }
        this.toastr.error('The ticket could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  applyTicketIsForRentAllValue(ticketId: string, isForRentAll: boolean): void {
    const nextValue = !!isForRentAll;
    this.allTickets = this.allTickets.map(ticket =>
      ticket.ticketId === ticketId
        ? this.withAssigneeDropdownCell({ ...ticket, isForRentAll: nextValue })
        : ticket
    );
    this.ticketsDisplay = this.ticketsDisplay.map(ticket =>
      ticket.ticketId === ticketId
        ? this.withAssigneeDropdownCell({ ...ticket, isForRentAll: nextValue })
        : ticket
    );
  }

  applyTicketIsActiveValue(ticketId: string, isActive: boolean): void {
    const nextValue = !!isActive;
    this.allTickets = this.allTickets.map(ticket =>
      ticket.ticketId === ticketId
        ? { ...ticket, isActive: nextValue }
        : ticket
    );
    this.ticketsDisplay = this.ticketsDisplay.map(ticket =>
      ticket.ticketId === ticketId
        ? { ...ticket, isActive: nextValue }
        : ticket
    );
  }

  applyTicketStateValue(ticketId: string, ticketStateTypeId: number): void {
    const ticketStateTypeText = this.mappingService.mapTicketStateDropdownCell(getTicketStateType(ticketStateTypeId), this.ticketStateTypeOptions);
    this.allTickets = this.allTickets.map(ticket =>
      ticket.ticketId === ticketId
        ? { ...ticket, ticketStateTypeId, ticketStateTypeText }
        : ticket
    );
    this.ticketsDisplay = this.ticketsDisplay.map(ticket =>
      ticket.ticketId === ticketId
        ? { ...ticket, ticketStateTypeId, ticketStateTypeText }
        : ticket
    );
  }

  applyTicketAssigneeValue(ticketId: string, assigneeId: string | null, assigneeLabel: string): void {
    this.allTickets = this.allTickets.map(ticket => {
      if (ticket.ticketId !== ticketId) {
        return ticket;
      }
      return {
        ...ticket,
        assigneeId,
        assigneeName: assigneeLabel,
        assigneeDropdown: this.mapAssigneeDropdownCell(assigneeLabel, ticket.officeId ?? null, !!ticket.isForRentAll)
      };
    });
    this.ticketsDisplay = this.ticketsDisplay.map(ticket => {
      if (ticket.ticketId !== ticketId) {
        return ticket;
      }
      return {
        ...ticket,
        assigneeId,
        assigneeName: assigneeLabel,
        assigneeDropdown: this.mapAssigneeDropdownCell(assigneeLabel, ticket.officeId ?? null, !!ticket.isForRentAll)
      };
    });
  }
  //#endregion

  //#region Filter Methods
  applyShellFiltersFromInputs(): void {
    this.selectedOfficeId = this.shellOfficeId == null ? null : Number(this.shellOfficeId);
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.officeFilterOptions, this.selectedOfficeId);
    this.selectedPropertyId = this.shellPropertyId;
    this.selectedReservationId = this.shellReservationId;
    this.applyFilters();
  }

  applyFilters(): void {
    const normalizedCurrentUserId = this.utilityService.normalizeIdOrNull(this.currentUserId);
    const normalizedCurrentUserAgentId = this.utilityService.normalizeIdOrNull(this.currentUserAgentId);
    const byInactive = this.showInactive
      ? this.allTickets.filter(ticket => ticket.isActive === false)
      : this.allTickets.filter(ticket => ticket.isActive === true);

    const isMine = (ticket: TicketListDisplay): boolean => this.isTicketMineForListScope(ticket, normalizedCurrentUserId, normalizedCurrentUserAgentId);

    const byTicketBucket =
      this.assigneeFilterMode === 'closed'
        ? byInactive.filter(ticket => ticket.ticketStateTypeId === TicketStateType.closed && !ticket.isForRentAll)
        : this.assigneeFilterMode === 'rentAll'
          ? byInactive.filter(ticket => !!ticket.isForRentAll && this.isRentAllQueueState(ticket.ticketStateTypeId))
          : this.assigneeFilterMode === 'review'
            ? byInactive.filter(ticket => !!ticket.isForRentAll && ticket.ticketStateTypeId === TicketStateType.inReview)
            : this.assigneeFilterMode === 'complete'
              ? byInactive.filter(ticket => !!ticket.isForRentAll && (ticket.ticketStateTypeId === TicketStateType.workComplete || ticket.ticketStateTypeId === TicketStateType.closed))
              : (this.assigneeFilterMode === 'assignedToMe' || this.assigneeFilterMode === 'allOthers')
              ? byInactive.filter(ticket => ticket.ticketStateTypeId !== TicketStateType.closed && !ticket.isForRentAll)
              : byInactive;

    const byAssigneeScope =
      this.assigneeFilterMode === 'assignedToMe'
        ? normalizedCurrentUserId
          ? byTicketBucket.filter(ticket => isMine(ticket))
          : []
        : this.assigneeFilterMode === 'allOthers'
          ? normalizedCurrentUserId
            ? byTicketBucket.filter(ticket => !isMine(ticket))
            : byTicketBucket
          : byTicketBucket;

    const scopedOfficeId = this.selectedOfficeId == null ? null : Number(this.selectedOfficeId);
    const byOffice = scopedOfficeId == null
      ? byAssigneeScope
      : byAssigneeScope.filter(ticket => Number(ticket.officeId) === scopedOfficeId);

    const byProperty = this.selectedPropertyId == null
      ? byOffice
      : byOffice.filter(ticket => String(ticket.propertyId || '').trim() === this.selectedPropertyId);

    const filteredTickets = this.selectedReservationId == null
      ? byProperty
      : byProperty.filter(ticket => String(ticket.reservationId || '').trim() === this.selectedReservationId);
    this.ticketsDisplay = this.sortTickets(filteredTickets).map(ticket => ({
      ...ticket,
      ticketAttentionDot: this.shouldShowTicketAttentionDot(ticket, normalizedCurrentUserId, normalizedCurrentUserAgentId) ? '●' : ''
    }));

    // Keep dropdown contents scoped by upstream selections.
    this.propertyFilterOptions = Array.from(
      new Map(
        byOffice
          .filter(ticket => String(ticket.propertyId || '').trim() !== '')
          .map(ticket => [String(ticket.propertyId || '').trim(), String(ticket.propertyCode || ticket.propertyId || '').trim()])
      ).entries()
    ).map(([propertyId, propertyCode]) => ({ propertyId, propertyCode }))
      .sort((a, b) => this.propertySortService.compare(a.propertyCode, b.propertyCode));

    this.reservationFilterOptions = Array.from(
      new Map(
        byProperty
          .filter(ticket => String(ticket.reservationId || '').trim() !== '')
          .map(ticket => [String(ticket.reservationId || '').trim(), String(ticket.reservationCode || ticket.reservationId || '').trim()])
      ).entries()
    ).map(([reservationId, reservationCode]) => ({ reservationId, reservationCode }))
      .sort((a, b) => a.reservationCode.localeCompare(b.reservationCode, undefined, { sensitivity: 'base' }));
    this.markViewForCheck();
  }

  onInactiveChange(checked: boolean): void {
    this.showInactive = checked;
    this.applyFilters();
  }

  rebuildFilterOptions(): void {
    const officeMap = new Map<number, string>();
    const propertyMap = new Map<string, string>();
    const reservationMap = new Map<string, string>();

    for (const ticket of this.allTickets) {
      if (ticket.officeId) {
        officeMap.set(ticket.officeId, String(ticket.officeName || `Office ${ticket.officeId}`));
      }

      const propertyId = String(ticket.propertyId || '').trim();
      if (propertyId) {
        propertyMap.set(propertyId, String(ticket.propertyCode || propertyId));
      }

      const reservationId = String(ticket.reservationId || '').trim();
      if (reservationId) {
        reservationMap.set(reservationId, String(ticket.reservationCode || reservationId));
      }
    }

    this.officeFilterOptions = Array.from(officeMap.entries())
      .map(([officeId, officeName]) => ({ officeId, officeName }))
      .sort((a, b) => a.officeName.localeCompare(b.officeName, undefined, { sensitivity: 'base' }));
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.officeFilterOptions, this.selectedOfficeId);
    if (this.selectedOfficeId == null) {
      this.selectedOfficeId = this.selectedOffice?.officeId ?? null;
    }

    this.propertyFilterOptions = Array.from(propertyMap.entries())
      .map(([propertyId, propertyCode]) => ({ propertyId, propertyCode }))
      .sort((a, b) => this.propertySortService.compare(a.propertyCode, b.propertyCode));

    this.reservationFilterOptions = Array.from(reservationMap.entries())
      .map(([reservationId, reservationCode]) => ({ reservationId, reservationCode }))
      .sort((a, b) => a.reservationCode.localeCompare(b.reservationCode, undefined, { sensitivity: 'base' }));
  }
  //#endregion 

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
        });
      },
      error: () => {
        this.offices = [];
      }
    });
  }

  loadUsers(): void {
    this.userService.getUsers().pipe(take(1)).subscribe({
      next: users => {
        this.users = users || [];
        this.rebuildAssigneeDropdowns();
        this.applyFilters();
        this.markViewForCheck();
      },
      error: () => {
        this.users = [];
        this.rebuildAssigneeDropdowns();
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Agent and Assignee Methods
  syncTicketsForReservation(reservationId: string): void {
    const normalizedReservationId = this.utilityService.normalizeIdOrNull(reservationId);
    if (!normalizedReservationId) {
      return;
    }
    const ticketsForReservation = this.allTickets.filter(ticket =>
      this.utilityService.normalizeIdOrNull(ticket.reservationId ?? null) === normalizedReservationId
    );

    this.reservationService.getReservationByGuid(normalizedReservationId).pipe(take(1),
      switchMap(reservation => {
        const latestAgentId = this.utilityService.normalizeIdOrNull(reservation.agentId ?? null);
        return from(ticketsForReservation).pipe(
          concatMap(ticket =>
            this.ticketService.updateTicket(this.mappingService.mapTicketUpdateRequest(ticket, {
              agentId: latestAgentId
            })).pipe(take(1))
          ),
          toArray(),
          map(() => latestAgentId)
        );
      })
    ).subscribe({
      next: (latestAgentId) => {
      this.allTickets = this.allTickets.map(ticket =>
        this.utilityService.normalizeIdOrNull(ticket.reservationId ?? null) === normalizedReservationId
          ? { ...ticket, agentId: latestAgentId }
          : ticket
      );
      this.ticketsDisplay = this.ticketsDisplay.map(ticket =>
        this.utilityService.normalizeIdOrNull(ticket.reservationId ?? null) === normalizedReservationId
          ? { ...ticket, agentId: latestAgentId }
          : ticket
      );
      this.ticketService.notifyTicketStateChanged();
      this.applyFilters();
      this.markViewForCheck();
      },
      error: () => {
        this.markViewForCheck();
      }
    });
  }

  mapAssigneeDropdownCell(value: string, officeId: number | null, isForRentAll: boolean): TicketAssigneeDropdownCell {
    const normalizedValue = String(value || '').trim() || 'Unassigned';
    const candidates = this.getAssigneeCandidatesForOffice(officeId, isForRentAll);
    const optionsForOffice = ['Unassigned', ...candidates.map(option => option.startsStaff ? { value: option.displayName, label: option.displayName, startsGroup: true } : option.displayName)];
    const options = normalizedValue === 'Unassigned' || candidates.some(option => option.displayName === normalizedValue)
      ? optionsForOffice
      : [normalizedValue, ...optionsForOffice];
    return {
      value: normalizedValue,
      isOverridable: true,
      options,
      panelClass: ['datatable-dropdown-panel', 'datatable-dropdown-panel-open-left'],
      toString: () => normalizedValue
    };
  }

  getAssigneeLabel(ticket: TicketListDisplay): string {
    return String(ticket.assigneeDropdown?.value || ticket.assigneeName || '').trim() || 'Unassigned';
  }

  withAssigneeDropdownCell(ticket: TicketListDisplay): TicketListDisplay {
    const assigneeLabel = this.getAssigneeLabel(ticket);
    const officeId = ticket.officeId ?? null;
    return {
      ...ticket,
      assigneeName: assigneeLabel,
      assigneeDropdown: this.mapAssigneeDropdownCell(assigneeLabel, officeId, !!ticket.isForRentAll)
    };
  }

  rebuildAssigneeDropdowns(): void {
    this.allTickets = this.allTickets.map(ticket => this.withAssigneeDropdownCell(ticket));
    this.ticketsDisplay = this.ticketsDisplay.map(ticket => this.withAssigneeDropdownCell(ticket));
  }

  /** The users a ticket can go to; without isForRentAll, anyone who may already be assigned (to look up a name). Employees first, then staff. */
  getAssigneeCandidatesForOffice(officeId: number | null, isForRentAll: boolean | null = null): { userId: string; displayName: string; startsStaff?: boolean }[] {
    const scopedOfficeId = officeId === 0 ? null : officeId;
    return (this.users || [])
      .filter(user => {
        const isCandidate = isForRentAll === null
          ? hasCompanyRole(user.userGroups) || canBeAssignedTicket(user, true) || canBeAssignedTicket(user, false)
          : canBeAssignedTicket(user, isForRentAll);
        if (!user.isActive || !isCandidate) {
          return false;
        }
        if (scopedOfficeId == null) {
          return true;
        }
        const normalizedOfficeAccess = (user.officeAccess || []).map(accessId => Number(accessId)).filter(accessId => !isNaN(accessId));
        return normalizedOfficeAccess.includes(scopedOfficeId);
      })
      .map(user => ({
        userId: user.userId,
        displayName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        isStaff: !hasCompanyRole(user.userGroups)
      }))
      .sort((a, b) => Number(a.isStaff) - Number(b.isStaff) || a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }))
      .map((option, index, options) => ({ ...option, startsStaff: option.isStaff && index > 0 && !options[index - 1].isStaff }));
  }

  getAssigneeIdByLabel(label: string, officeId: number | null, isForRentAll: boolean): string | null {
    const normalizedLabel = String(label || '').trim();
    if (!normalizedLabel || normalizedLabel === 'Unassigned') {
      return null;
    }
    const candidates = [...this.getAssigneeCandidatesForOffice(officeId, isForRentAll), ...this.getAssigneeCandidatesForOffice(officeId)];
    return candidates.find(option => option.displayName === normalizedLabel)?.userId ?? null;
  }

  sortTickets(tickets: TicketListDisplay[]): TicketListDisplay[] {
    return (tickets || []).slice().sort((a, b) => {
      const stateOrder = (a.ticketStateTypeId ?? 0) - (b.ticketStateTypeId ?? 0);
      if (stateOrder !== 0) {
        return stateOrder;
      }
      const aCreated = Date.parse(String(a.createdOn || '')) || 0;
      const bCreated = Date.parse(String(b.createdOn || '')) || 0;
      return bCreated - aCreated;
    });
  }

  isTicketAssignedToCurrentUser(ticket: TicketListDisplay, normalizedCurrentUserId: string | null, normalizedCurrentUserAgentId: string | null): boolean {
    if (!normalizedCurrentUserId) {
      return false;
    }
    const assigneeId = this.utilityService.normalizeIdOrNull(ticket.assigneeId ?? null);
    const agentId = this.utilityService.normalizeIdOrNull(ticket.agentId ?? null);
    return assigneeId === normalizedCurrentUserId || (normalizedCurrentUserAgentId != null && agentId === normalizedCurrentUserAgentId);
  }

  isTicketCreatedByCurrentUser(ticket: TicketListDisplay, normalizedCurrentUserId: string | null): boolean {
    if (!normalizedCurrentUserId) {
      return false;
    }
    const createdBy = this.utilityService.normalizeIdOrNull(ticket.createdBy ?? null);
    return createdBy === normalizedCurrentUserId;
  }

  isRentAllQueueState(ticketStateTypeId: number | null | undefined): boolean {
    return ticketStateTypeId === TicketStateType.caseCreated
      || ticketStateTypeId === TicketStateType.assigned
      || ticketStateTypeId === TicketStateType.scheduled
      || ticketStateTypeId === TicketStateType.inProgress
      || ticketStateTypeId === TicketStateType.hold;
  }

  isTicketMineForListScope(ticket: TicketListDisplay, normalizedCurrentUserId: string | null, normalizedCurrentUserAgentId: string | null): boolean {
    if (ticket.ticketStateTypeId === TicketStateType.caseCreated) {
      return this.isTicketCreatedByCurrentUser(ticket, normalizedCurrentUserId);
    }
    return this.isTicketAssignedToCurrentUser(ticket, normalizedCurrentUserId, normalizedCurrentUserAgentId);
  }

  shouldShowTicketAttentionDot(ticket: TicketListDisplay, normalizedCurrentUserId: string | null, normalizedCurrentUserAgentId: string | null): boolean {
    if (this.assigneeFilterMode === 'review') {
      return ticket.ticketStateTypeId === TicketStateType.inReview;
    }
    if (this.assigneeFilterMode === 'rentAll') {
      return ticket.ticketStateTypeId === TicketStateType.caseCreated;
    }
    const isCreatedOrAssigned = ticket.ticketStateTypeId === TicketStateType.caseCreated || ticket.ticketStateTypeId === TicketStateType.assigned;
    return this.isTicketMineForListScope(ticket, normalizedCurrentUserId, normalizedCurrentUserAgentId) && isCreatedOrAssigned;
  }

  areAllCommunicationCheckboxesChecked(ticket: TicketListDisplay): boolean {
    return !!ticket.needPermissionToEnter
      && !!ticket.permissionGranted
      && !!ticket.ownerContacted
      && !!ticket.confirmedWithTenant
      && !!ticket.followedUpWithOwner
      && !!ticket.workOrderCompleted;
  }

  resolveUseStrictOnTickets(officeId: number | null | undefined): boolean {
    const resolvedOfficeId = officeId == null ? 0 : officeId;
    if (resolvedOfficeId <= 0) {
      return false;
    }
    return this.offices.some(office => office.officeId === resolvedOfficeId && office.useStrictOnTickets === true);
  }

  confirmTicketState(params: {
    currentStateTypeId: number;
    previousStateTypeId?: number;
    assigneeChanged: boolean;
    currentAssigneeId: string | null;
    hasReservation: boolean;
    useStrictOnTickets: boolean;
    areAllCommunicationCheckboxesChecked: boolean;
  }): { ticketStateTypeId: number; assigneeId: string | null; isAllowed: boolean } {
    let resolvedStateTypeId = Number(params.currentStateTypeId ?? 0);
    let resolvedAssigneeId = params.currentAssigneeId;

    if (params.assigneeChanged) {
      if (!resolvedAssigneeId) {
        resolvedStateTypeId = TicketStateType.caseCreated;
      } else {
        resolvedStateTypeId = TicketStateType.assigned;
      }
    }

    if (resolvedStateTypeId === TicketStateType.caseCreated) {
      resolvedAssigneeId = null;
    }

    const isAttemptingClose = resolvedStateTypeId === TicketStateType.closed;
    if (isAttemptingClose && params.hasReservation && params.useStrictOnTickets && !params.areAllCommunicationCheckboxesChecked) {
      return {
        ticketStateTypeId: Number(params.previousStateTypeId ?? TicketStateType.caseCreated),
        assigneeId: resolvedAssigneeId,
        isAllowed: false
      };
    }

    return {
      ticketStateTypeId: resolvedStateTypeId,
      assigneeId: resolvedAssigneeId,
      isAllowed: true
    };
  }

  openCannotCloseDialog(): void {
    const dialogData: GenericModalData = {
      title: 'Ticket Cannot Be Closed',
      message: 'This ticket cannot be closed until all tenant and owner communications have occurred and all work orders are completed.',
      icon: 'warning' as any,
      iconColor: 'accent',
      no: '',
      yes: 'OK',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false,
      hideClose: false
    };
    this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });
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
