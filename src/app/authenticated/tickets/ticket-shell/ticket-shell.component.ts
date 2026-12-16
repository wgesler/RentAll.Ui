import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, skip, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CanComponentDeactivate } from '../../../guards/can-deactivate-guard';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { UtilityService } from '../../../services/utility.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OrganizationFeatureService } from '../../organizations/services/organization-feature.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { PropertyCodeResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { ReservationCodeResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { AddAlertDialogComponent } from '../../shared/modals/add-alert-dialog/add-alert-dialog.component';
import { AddAlertDialogData } from '../../shared/models/dialog.model';
import { UserService } from '../../users/services/user.service';
import { TicketStateType } from '../models/ticket-enum';
import { TicketResponse } from '../models/ticket-models';
import { TicketService } from '../services/ticket.service';
import { TicketComponent } from '../ticket/ticket.component';
import { TicketListComponent } from '../ticket-list/ticket-list.component';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { PropertySortService } from '../../properties/services/property-sort.service';

@Component({
  standalone: true,
  selector: 'app-ticket-shell',
  imports: [CommonModule, FormsModule, MaterialModule, TitleBarSelectComponent, TicketListComponent, TicketComponent],
  templateUrl: './ticket-shell.component.html',
  styleUrl: './ticket-shell.component.scss'
})
export class TicketShellComponent implements OnInit, OnDestroy, CanComponentDeactivate {
  @ViewChild('myTicketListSection') set myTicketListSection(value: TicketListComponent | undefined) {
    this.myTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('otherTicketListSection') set otherTicketListSection(value: TicketListComponent | undefined) {
    this.otherTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('closedTicketListSection') set closedTicketListSection(value: TicketListComponent | undefined) {
    this.closedTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('rentAllTicketListSection') set rentAllTicketListSection(value: TicketListComponent | undefined) {
    this.rentAllTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('reviewTicketListSection') set reviewTicketListSection(value: TicketListComponent | undefined) {
    this.reviewTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('completeTicketListSection') set completeTicketListSection(value: TicketListComponent | undefined) {
    this.completeTicketListSectionRef = value;
    if (value) {
      this.syncFiltersToList();
    }
  }
  @ViewChild('ticketSection') ticketSection?: TicketComponent;

  private route = inject(ActivatedRoute);

  private propertySortService = inject(PropertySortService);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private authService = inject(AuthService);
  private officeService = inject(OfficeService);
  private propertyService = inject(PropertyService);
  private reservationService = inject(ReservationService);
  private contactService = inject(ContactService);
  private globalSelectionService = inject(GlobalSelectionService);
  private userService = inject(UserService);
  private ticketService = inject(TicketService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  globalOfficeId: number | null = null;
  myTicketListSectionRef?: TicketListComponent;
  otherTicketListSectionRef?: TicketListComponent;
  closedTicketListSectionRef?: TicketListComponent;
  rentAllTicketListSectionRef?: TicketListComponent;
  reviewTicketListSectionRef?: TicketListComponent;
  completeTicketListSectionRef?: TicketListComponent;

  showTicketForm = false;
  isAdmin = false;
  showStandardTicketTabs = true;
  ownTicketsOnly = false;
  selectedTabIndex = 0;
  lastListTabIndex = 0;
  currentTicketId: string | number | null = null;
  currentTicketCode: string | null = null;
  currentUserId: string | null = null;
  currentUserAgentId: string | null = null;
  selectedOfficeId: number | null = null;
  selectedPropertyId: string | null = null;
  selectedReservationId: string | null = null;
  selectedOfficeNameFallback: string | null = null;
  selectedPropertyCodeFallback: string | null = null;
  selectedReservationCodeFallback: string | null = null;
  isOfficeSelectionInvalidOnSave = false;
  organizationId = '';
  offices: OfficeResponse[] = [];
  /** Page-level office filter: seeded from global; does not write global. */
  initialOfficeScopeApplied = false;
  properties: PropertyCodeResponse[] = [];
  reservations: ReservationCodeResponse[] = [];
  allProperties: PropertyCodeResponse[] = [];
  allReservations: ReservationCodeResponse[] = [];
  contacts: ContactResponse[] = [];

  isApplyingTicketSelectionContext = false;
  hasMyTicketsAttention = false;
  hasRentAllTicketsAttention = false;
  hasReviewTicketsAttention = false;
  myTicketsBadgeLoadId = 0;

  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Ticket-Shell
  ngOnInit(): void {
    this.isAdmin = this.authService.canViewRentAllTickets();
    this.ownTicketsOnly = this.authService.seesOnlyOwnTickets();
    this.showStandardTicketTabs = this.authService.hasTicketingAccess();
    this.organizationFeatureService.getAllFeatures().pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.showStandardTicketTabs = this.authService.hasTicketingAccess();
      this.selectedTabIndex = this.clampTabIndex(this.selectedTabIndex);
      this.lastListTabIndex = this.clampTabIndex(this.lastListTabIndex);
      this.markViewForCheck();
    });
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.currentUserId = String(this.authService.getUser()?.userId || '').trim() || null;
    this.selectedOfficeId = this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: this.offices
    });

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.applyOfficeFromGlobal(officeId);
    });
    
    this.loadCurrentUserAgentId();
    this.loadOffices();
    this.loadPropertyCodes();
    this.loadContacts();
    this.loadReservationCodes();
    this.refreshMyTicketsFolderBadge();
    this.ticketService.ticketStateChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.refreshMyTicketsFolderBadge();
    });

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(paramMap => {
      const id = paramMap.get('id');
      const hadDetailRoute = this.showTicketForm;
      this.showTicketForm = !!id;
      this.currentTicketId = id;
      this.selectedTabIndex = this.lastListTabIndex;
      if (!id && hadDetailRoute) {
        this.applyOfficeFromGlobal(this.globalOfficeId);
        this.cdr.markForCheck();
      }
    });

    this.reservationService.reservationSaved$.pipe(takeUntil(this.destroy$)).subscribe(event => {
      this.myTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
      this.otherTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
      this.closedTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
      this.rentAllTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
      this.reviewTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
      this.completeTicketListSectionRef?.syncTicketsForReservation(event.reservationId);
    });
  }
  //#endregion

  //#region Form Response Methods
  onTicketSelected(event: { ticketId: string | number | null; ticketCode: string | null; propertyId: string | null; propertyCode: string | null; reservationId: string | null; reservationCode: string | null; officeId: number | null; officeName: string | null }): void {
    if (!event || event.ticketId === null || event.ticketId === undefined) {
      return;
    }

    const isAddTicketFlow = event.ticketId === 'new';
    if (isAddTicketFlow) {
      // Add flow must preserve title-bar filter context exactly as-is.
      this.lastListTabIndex = this.selectedTabIndex;
      this.showTicketForm = true;
      this.selectedTabIndex = this.lastListTabIndex;
      this.currentTicketId = event.ticketId;
      this.currentTicketCode = String(event.ticketCode || '').trim() || null;
      this.isApplyingTicketSelectionContext = false;
      return;
    }

    const nextOfficeId = this.normalizeOfficeId(event.officeId);
    const nextPropertyId = this.utilityService.normalizeIdOrNull(event.propertyId);
    const nextReservationId = this.utilityService.normalizeIdOrNull(event.reservationId);
    this.selectedOfficeNameFallback = this.utilityService.trimOrNull(event.officeName) ?? this.selectedOfficeNameFallback;
    this.selectedPropertyCodeFallback = this.utilityService.trimOrNull(event.propertyCode) ?? this.selectedPropertyCodeFallback;
    this.selectedReservationCodeFallback = this.utilityService.trimOrNull(event.reservationCode) ?? this.selectedReservationCodeFallback;

    this.isApplyingTicketSelectionContext = true;
    this.selectedOfficeId = nextOfficeId;
    this.resolveOfficeScope(nextOfficeId);
    this.selectedPropertyId = nextPropertyId;
    this.selectedReservationId = nextReservationId;
    this.lastListTabIndex = this.selectedTabIndex;
    this.showTicketForm = true;
    this.selectedTabIndex = this.lastListTabIndex;
    this.currentTicketId = event.ticketId;
    this.currentTicketCode = String(event.ticketCode || '').trim() || null;
    this.refreshReservationScope(nextReservationId, nextPropertyId);
    this.syncFiltersToList();
    this.markViewForCheck();
  }

  onTicketSelectedFromTab(event: { ticketId: string | number | null; ticketCode: string | null; propertyId: string | null; propertyCode: string | null; reservationId: string | null; reservationCode: string | null; officeId: number | null; officeName: string | null }, tabIndex: number): void {
    this.selectedTabIndex = tabIndex;
    this.lastListTabIndex = tabIndex;
    this.onTicketSelected(event);
  }

  onTicketBack(): void {
    this.resetShellFiltersForListReturn();
    this.showTicketForm = false;
    this.selectedTabIndex = this.lastListTabIndex;
    this.currentTicketId = null;
    this.currentTicketCode = null;
    this.router.navigateByUrl(`/${RouterUrl.TicketList}`);
  }

  onTabIndexChange(index: number): void {
    if (this.showTicketForm && this.isListTabIndex(index)) {
      this.showTicketForm = false;
      this.currentTicketId = null;
      this.currentTicketCode = null;
      this.lastListTabIndex = index;
      this.selectedTabIndex = index;
      this.router.navigateByUrl(`/${RouterUrl.TicketList}`);
      return;
    }

    this.selectedTabIndex = index;
    if (!this.showTicketForm && this.isListTabIndex(index)) {
      this.lastListTabIndex = index;
    }
  }

  getClosedTabIndex(): number {
    return this.ownTicketsOnly ? 1 : 2;
  }

  getRentAllTabIndex(): number {
    if (!this.isAdmin) {
      return -1;
    }
    return this.showStandardTicketTabs ? 3 : 0;
  }

  getReviewTabIndex(): number {
    if (!this.isAdmin) {
      return -1;
    }
    return this.showStandardTicketTabs ? 4 : 1;
  }

  getCompleteTabIndex(): number {
    if (!this.isAdmin) {
      return -1;
    }
    return this.showStandardTicketTabs ? 5 : 2;
  }

  clampTabIndex(index: number): number {
    const lastIndex = this.getListTabCount() - 1;
    if (lastIndex < 0) {
      return 0;
    }
    return Math.max(0, Math.min(lastIndex, index));
  }

  get defaultTicketIsForRentAll(): boolean {
    const index = this.lastListTabIndex;
    return index === this.getRentAllTabIndex() || index === this.getReviewTabIndex() || index === this.getCompleteTabIndex();
  }

  getListTabCount(): number {
    if (!this.showStandardTicketTabs) {
      return this.isAdmin ? 3 : 0;
    }
    if (this.ownTicketsOnly) {
      return 2;
    }
    return this.isAdmin ? 6 : 3;
  }

  isListTabIndex(index: number): boolean {
    return index >= 0 && index < this.getListTabCount();
  }

  onTicketSaved(): void {
    this.myTicketListSectionRef?.getTickets();
    this.otherTicketListSectionRef?.getTickets();
    this.closedTicketListSectionRef?.getTickets();
    this.rentAllTicketListSectionRef?.getTickets();
    this.reviewTicketListSectionRef?.getTickets();
    this.completeTicketListSectionRef?.getTickets();
    this.refreshMyTicketsFolderBadge();
  }

  onTicketListUpdated(): void {
    this.myTicketListSectionRef?.getTickets();
    this.otherTicketListSectionRef?.getTickets();
    this.closedTicketListSectionRef?.getTickets();
    this.rentAllTicketListSectionRef?.getTickets();
    this.reviewTicketListSectionRef?.getTickets();
    this.completeTicketListSectionRef?.getTickets();
    this.refreshMyTicketsFolderBadge();
  }

  refreshMyTicketsFolderBadge(): void {
    const loadId = ++this.myTicketsBadgeLoadId;
    const currentUserId = String(this.currentUserId || '').trim();
    if (!currentUserId) {
      this.hasMyTicketsAttention = false;
    }

    this.ticketService.getTickets().pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: tickets => {
        if (loadId !== this.myTicketsBadgeLoadId) {
          return;
        }
        this.hasMyTicketsAttention = !!currentUserId && (tickets || []).some(ticket => this.shouldShowMyTicketsAttention(ticket));
        this.hasRentAllTicketsAttention = this.isAdmin && (tickets || []).some(ticket => this.shouldShowRentAllTicketsAttention(ticket));
        this.hasReviewTicketsAttention = this.isAdmin && (tickets || []).some(ticket => this.shouldShowReviewTicketsAttention(ticket));
        this.markViewForCheck();
      },
      error: () => {
        if (loadId !== this.myTicketsBadgeLoadId) {
          return;
        }
        this.hasMyTicketsAttention = false;
        this.hasRentAllTicketsAttention = false;
        this.hasReviewTicketsAttention = false;
        this.markViewForCheck();
      }
    });
  }

  isTicketInSelectedOfficeScope(ticket: TicketResponse): boolean {
    const officeId = this.selectedOfficeId != null && this.selectedOfficeId > 0 ? this.selectedOfficeId : null;
    return officeId == null || Number(ticket.officeId) === officeId;
  }

  shouldShowRentAllTicketsAttention(ticket: TicketResponse): boolean {
    return this.isTicketInSelectedOfficeScope(ticket)
      && !!ticket.isForRentAll
      && ticket.isActive !== false
      && ticket.ticketStateTypeId === TicketStateType.caseCreated;
  }

  shouldShowReviewTicketsAttention(ticket: TicketResponse): boolean {
    return this.isTicketInSelectedOfficeScope(ticket)
      && !!ticket.isForRentAll
      && ticket.isActive !== false
      && ticket.ticketStateTypeId === TicketStateType.inReview;
  }

  shouldShowMyTicketsAttention(ticket: TicketResponse): boolean {
    if (!this.isTicketInSelectedOfficeScope(ticket)) {
      return false;
    }

    const currentUserId = String(this.currentUserId || '').trim();
    const currentUserAgentId = String(this.currentUserAgentId || '').trim();
    const assigneeId = String(ticket.assigneeId || '').trim();
    const agentId = String(ticket.agentId || '').trim();
    const createdBy = String(ticket.createdBy || '').trim();
    const isAssignedToCurrentUser = assigneeId === currentUserId
      || (currentUserAgentId !== '' && agentId === currentUserAgentId);
    const isCreatedByCurrentUser = createdBy === currentUserId;

    if (ticket.ticketStateTypeId === TicketStateType.caseCreated) {
      return isCreatedByCurrentUser;
    }
    if (ticket.ticketStateTypeId === TicketStateType.assigned) {
      return isAssignedToCurrentUser;
    }
    return false;
  }

  onOfficeDropdownChange(value: string | number | null): void {
    const officeId = value == null || value === '' ? null : Number(value);
    this.applyPageOfficeScope(officeId);
    this.applyPageOfficeChangeEffects();
  }

  applyPageOfficeChangeEffects(): void {
    if (this.isApplyingTicketSelectionContext) {
      return;
    }
    const nextOfficeId = this.normalizeOfficeId(this.selectedOfficeId);
    this.isOfficeSelectionInvalidOnSave = false;
    this.resolveOfficeScope(nextOfficeId);
    this.refreshPropertyScope();
    this.refreshReservationScope(this.selectedReservationId);
    this.syncFiltersToList();
    this.refreshMyTicketsFolderBadge();
    this.markViewForCheck();
  }

  applyOfficeFromGlobal(officeId: number | null): void {
    if (this.isApplyingTicketSelectionContext) {
      return;
    }
    this.applyPageOfficeScope(this.globalSelectionService.resolvePageOfficeId({
      topBarPinned: false,
      pageOfficeId: this.selectedOfficeId,
      offices: this.offices,
      globalOfficeId: officeId
    }));
    this.applyPageOfficeChangeEffects();
  }

  applyPageOfficeScope(officeId: number | null): void {
    this.selectedOfficeId = this.normalizeOfficeId(officeId);
  }

  onPropertyFilterChange(propertyId: string | null): void {
    if (this.isApplyingTicketSelectionContext) {
      return;
    }
    this.selectedPropertyId = propertyId;
    if (this.selectedPropertyId) {
      this.isOfficeSelectionInvalidOnSave = false;
    }
    this.refreshReservationScope(this.selectedReservationId);
    this.syncFiltersToList();
    this.markViewForCheck();
  }

  onReservationFilterChange(reservationId: string | null): void {
    this.selectedReservationId = reservationId;
    this.syncFiltersToList();
    this.markViewForCheck();
  }

  onTicketPropertySelectionChange(event: { propertyId: string | null; officeId: number | null; reservationId: string | null }): void {
    if (this.isApplyingTicketSelectionContext) {
      return;
    }
    const isAddTicketFlow = this.currentTicketId === 'new';
    if (isAddTicketFlow) {
      return;
    }
    const nextPropertyId = this.utilityService.normalizeIdOrNull(event.propertyId);
    const nextReservationId = this.utilityService.normalizeIdOrNull(event.reservationId);
    const nextOfficeId = this.normalizeOfficeId(event.officeId);
    const isAddInitializationClearEvent = isAddTicketFlow
      && !nextPropertyId
      && !nextReservationId
      && (nextOfficeId == null || nextOfficeId === this.selectedOfficeId);
    if (isAddInitializationClearEvent) {
      return;
    }
    this.selectedPropertyId = nextPropertyId;
    if (this.selectedPropertyId) {
      this.isOfficeSelectionInvalidOnSave = false;
    }
    this.selectedReservationId = nextReservationId;
    if (nextOfficeId != null) {
      this.selectedOfficeId = nextOfficeId;
      this.resolveOfficeScope(this.selectedOfficeId);
    }
  }

  onOfficeSelectionInvalidOnSave(): void {
    this.isOfficeSelectionInvalidOnSave = this.selectedOfficeId == null && !this.selectedPropertyId;
  }

  openAddAlertDialog(): void {
    const selectedTicketId = this.currentTicketId != null && this.currentTicketId !== 'new'
      ? String(this.currentTicketId)
      : null;
    const selectedTicketCode = this.currentTicketCode || String(this.ticketSection?.ticketCodeDisplay || '').trim() || null;
    const ticketOfficeId = this.ticketSection?.ticket?.officeId ?? null;
    const ticketPropertyId = this.ticketSection?.ticket?.propertyId ?? null;
    const ticketReservationId = this.ticketSection?.ticket?.reservationId ?? null;
    const dialogData: AddAlertDialogData = {
      officeId: ticketOfficeId ?? this.selectedOfficeId,
      propertyId: ticketPropertyId ?? this.selectedPropertyId,
      reservationId: ticketReservationId ?? this.selectedReservationId,
      ticketId: selectedTicketId,
      ticketCode: selectedTicketCode,
      source: 'ticket'
    };
    this.dialog.open(AddAlertDialogComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '95vh',
      panelClass: 'add-alert-dialog-panel',
      data: dialogData
    });
  }
  //#endregion

  //#region Data Load Methods
  loadCurrentUserAgentId(): void {
    const currentUserId = this.currentUserId;
    if (!currentUserId) {
      this.currentUserAgentId = null;
      return;
    }
    this.userService.getAgentId(currentUserId).pipe(take(1)).subscribe({
      next: agentId => {
        this.currentUserAgentId = agentId;
        this.syncFiltersToList();
        this.refreshMyTicketsFolderBadge();
      },
      error: () => {
        this.currentUserAgentId = null;
        this.refreshMyTicketsFolderBadge();
      }
    });
  }

  loadOffices(): void {
    if (!this.organizationId) {
      return;
    }

    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = (offices || []).filter(
            o => o.organizationId === this.organizationId && o.isActive
          );

          if (!this.initialOfficeScopeApplied) {
            this.initialOfficeScopeApplied = true;
            if (this.offices.length === 1) {
              this.applyPageOfficeScope(this.offices[0].officeId);
            } else {
              this.applyOfficeFromGlobal(this.globalOfficeId);
            }
          }
          this.syncFiltersToList();
          this.cdr.markForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.selectedOfficeId = null;
      }
    });
  }

  loadPropertyCodes(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: properties => {
            this.allProperties = properties || [];
            this.refreshPropertyScope();
            this.markViewForCheck();
          },
          error: () => {
            this.allProperties = [];
            this.properties = [];
            this.markViewForCheck();
          }
        });
      }
    });
  }

  loadReservationCodes(): void {
    this.reservationService.ensureReservationCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.reservationService.getAllReservationCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: reservations => {
            this.allReservations = reservations || [];
            this.refreshReservationScope(this.selectedReservationId);
            this.markViewForCheck();
          },
          error: () => {
            this.allReservations = [];
            this.reservations = [];
            this.selectedReservationId = null;
            this.markViewForCheck();
          }
        });
      }
    });
  }

  refreshPropertyScope(): void {
    const scopedByOffice = this.selectedOfficeId == null
      ? this.allProperties
      : this.allProperties.filter(property => Number(property.officeId) === Number(this.selectedOfficeId));
    this.properties = scopedByOffice.slice().sort((a, b) =>
      this.propertySortService.compare(a.propertyCode, b.propertyCode)
    );
    const isSelectedPropertyInScope = !!this.selectedPropertyId
      && this.properties.some(property => property.propertyId === this.selectedPropertyId);
    if (!isSelectedPropertyInScope) {
      this.selectedPropertyId = null;
    }
  }

  refreshReservationScope(
    preferredReservationId: string | null = this.selectedReservationId,
    forcedPropertyId: string | null = null
  ): void {
    const normalizedPreferredReservationId = preferredReservationId == null || String(preferredReservationId).trim() === ''
      ? null
      : String(preferredReservationId).trim();
    const propertyIdForScope = this.utilityService.normalizeIdOrNull(forcedPropertyId ?? this.selectedPropertyId);
    const scopedByOffice = this.selectedOfficeId == null
      ? this.allReservations
      : this.allReservations.filter(reservation => Number(reservation.officeId) === Number(this.selectedOfficeId));
    const scopedByProperty = propertyIdForScope
      ? scopedByOffice.filter(reservation => this.utilityService.normalizeIdOrNull(reservation.propertyId) === propertyIdForScope)
      : scopedByOffice;
    this.reservations = scopedByProperty.slice().sort((a, b) =>
      String(a.reservationCode || '').localeCompare(String(b.reservationCode || ''), undefined, { sensitivity: 'base' })
    );
    this.selectedReservationId = normalizedPreferredReservationId
      && this.reservations.some(reservation => this.utilityService.normalizeId(reservation.reservationId) === this.utilityService.normalizeId(normalizedPreferredReservationId))
      ? this.reservations.find(reservation => this.utilityService.normalizeId(reservation.reservationId) === this.utilityService.normalizeId(normalizedPreferredReservationId))?.reservationId ?? normalizedPreferredReservationId
      : null;

    if (this.isApplyingTicketSelectionContext) {
      this.isApplyingTicketSelectionContext = false;
    }
  }

  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: contacts => {
        this.contacts = contacts || [];
      },
      error: () => {
        this.contacts = [];
      }
    });
  }
  //#endregion

  //#region Utility Methods
  getFilteredPropertiesByOffice(): PropertyCodeResponse[] {
    const scopedOfficeId = this.selectedOfficeId;
    if (scopedOfficeId == null) {
      return this.properties;
    }
    return (this.properties || []).filter(property => Number(property.officeId) === scopedOfficeId);
  }

  get officeOptions(): SearchableSelectOption[] {
    return this.officeFilterOptions.map(office => ({
      value: office.officeId,
      label: office.officeName
    }));
  }

  get showOfficeDropdown(): boolean {
    return this.offices.length > 0;
  }

  get officeFilterOptions(): { officeId: number; officeName: string }[] {
    const baseOptions = this.offices.map(office => ({ officeId: office.officeId, officeName: office.name }));
    const selectedOfficeId = this.selectedOfficeId;
    if (selectedOfficeId == null || baseOptions.some(option => option.officeId === selectedOfficeId)) {
      return baseOptions;
    }
    return [
      ...baseOptions,
      {
        officeId: selectedOfficeId,
        officeName: this.selectedOfficeNameFallback || `Office ${selectedOfficeId}`
      }
    ];
  }

  get propertyFilterOptions(): { propertyId: string; propertyCode: string }[] {
    const baseOptions = this.getFilteredPropertiesByOffice().map(property => ({ propertyId: property.propertyId, propertyCode: property.propertyCode || '' }));
    const selectedPropertyId = this.selectedPropertyId;
    if (!selectedPropertyId || baseOptions.some(option => option.propertyId === selectedPropertyId)) {
      return baseOptions;
    }
    return [
      ...baseOptions,
      {
        propertyId: selectedPropertyId,
        propertyCode: this.selectedPropertyCodeFallback || selectedPropertyId
      }
    ];
  }

  get reservationFilterOptions(): { reservationId: string; reservationCode: string }[] {
    const baseOptions = this.reservations.map(reservation => ({
      reservationId: reservation.reservationId,
      reservationCode: this.utilityService.getReservationDropdownLabel(
        reservation,
        this.contacts.find(contact => contact.contactId === reservation.contactId) ?? null
      )
    }));
    const selectedReservationId = this.selectedReservationId;
    if (!selectedReservationId || baseOptions.some(option => option.reservationId === selectedReservationId)) {
      return baseOptions;
    }
    return [
      ...baseOptions,
      {
        reservationId: selectedReservationId,
        reservationCode: this.selectedReservationCodeFallback || selectedReservationId
      }
    ];
  }

  resolveOfficeScope(officeId: number | null): void {
    const normalizedOfficeId = this.normalizeOfficeId(officeId);
    const selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, normalizedOfficeId);
    this.selectedOfficeId = selectedOffice?.officeId ?? null;
  }

  normalizeOfficeId(value: number | null | undefined): number | null {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      return null;
    }
    return numericValue;
  }

  resetShellFiltersForListReturn(): void {
    this.isApplyingTicketSelectionContext = false;
    this.isOfficeSelectionInvalidOnSave = false;
    this.selectedPropertyId = null;
    this.selectedReservationId = null;
    this.selectedPropertyCodeFallback = null;
    this.selectedReservationCodeFallback = null;
    this.selectedOfficeNameFallback = null;
    this.applyPageOfficeScope(this.globalOfficeId);
    this.resolveOfficeScope(this.selectedOfficeId);
    this.refreshPropertyScope();
    this.refreshReservationScope();
    this.syncFiltersToList();
    this.markViewForCheck();
  }

  syncFiltersToList(): void {
    const sections = [
      this.myTicketListSectionRef,
      this.otherTicketListSectionRef,
      this.closedTicketListSectionRef,
      this.rentAllTicketListSectionRef,
      this.reviewTicketListSectionRef,
      this.completeTicketListSectionRef
    ].filter(Boolean) as TicketListComponent[];
    if (sections.length === 0) {
      return;
    }
    sections.forEach(section => {
      section.applyShellFiltersFromInputs();
    });
  }

  canDeactivate(): boolean {
    return this.ticketSection?.canDeactivate() ?? true;
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
