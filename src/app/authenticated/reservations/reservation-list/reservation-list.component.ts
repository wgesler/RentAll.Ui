import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import {BehaviorSubject, Subject, Subscription, filter, finalize, firstValueFrom, map, skip, take, takeUntil} from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { EmailRequest } from '../../email/models/email.model';
import { EmailType } from '../../email/models/email-enum';
import { EmailService } from '../../email/services/email.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { PropertyListResponse } from '../../properties/models/property.model';
import { PropertySelectionResponse } from '../../properties/models/property-selection.model';
import { PropertySelectionFilterService } from '../../properties/services/property-selection-filter.service';
import { PropertyService } from '../../properties/services/property.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { AddAlertDialogComponent } from '../../shared/modals/add-alert-dialog/add-alert-dialog.component';
import { AddAlertDialogData } from '../../shared/models/dialog.model';
import { GenericModalComponent } from '../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../shared/modals/generic/models/generic-modal-data';
import { getBillingMethod, getBillingMethods, ReservationStatus, ReservationType } from '../models/reservation-enum';
import { getUserGroupNumbers } from '../../shared/access/role-access';
import { UserGroups } from '../../users/models/user-enums';
import { ReservationListDisplay, ReservationListResponse, ReservationResponse } from '../models/reservation-model';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { ReservationService } from '../services/reservation.service';

@Component({
    standalone: true,
    selector: 'app-reservation-list',
    templateUrl: './reservation-list.component.html',
    styleUrls: ['./reservation-list.component.scss'],
    imports: [CommonModule, MaterialModule, FormsModule, DataTableComponent, DataTableFilterActionsDirective],
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class ReservationListComponent implements OnInit, OnDestroy, OnChanges {

  @Input() officeId: number | null = null;
  @Output() officeIdChange = new EventEmitter<number | null>();

  private reservationService = inject(ReservationService);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private mappingService = inject(MappingService);
  private formatterService = inject(FormatterService);
  private propertyService = inject(PropertyService);
  private terminologyService = inject(TerminologyService);
  private emailService = inject(EmailService);
  private utilityService = inject(UtilityService);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private authService = inject(AuthService);
  private dialog = inject(MatDialog);
  private propertySelectionFilterService = inject(PropertySelectionFilterService);
  private invoiceService = inject(InvoiceService);
  private cdr = inject(ChangeDetectorRef);
  
  globalOfficeId: number | null = null;
  panelOpenState: boolean = true;
  showInactive: boolean = false;
  searchStartDate: Date = this.reservationService.getDefaultReservationListDateRange().startDate;
  searchEndDate: Date = this.reservationService.getDefaultReservationListDateRange().endDate;
  reservationListSubscription?: Subscription;
  propertyListSubscription?: Subscription;
  allReservations: ReservationListDisplay[] = [];
  reservationsDisplay: ReservationListDisplay[] = [];
  allowedPropertyIds: Set<string> | null = null;
  startDate: Date | null = null;
  endDate: Date | null = null;

  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  lastNavigationUrl = '';

  selectedOffice: OfficeResponse | null = null;
  showOfficeDropdown: boolean = false;
  user: any;
  isAdmin = false;
  
  userId: string = '';
  organizationId: string = '';
  propertiesFiltered = false;
  officeScopeResolved = false;
  isCompactView = false;
  canEditIsActiveCheckbox = false;
  canEditBillingMethod = false;
  readonly billingMethodOptions = getBillingMethods();

  /** Page-level office filter: seeded from global; does not write global. */
  pageOfficeId: number | null = null;
  initialOfficeScopeApplied = false;
  compactViewportWidth = 1024;

  fullReservationsDisplayedColumns: ColumnSet = {
    'reservationCode': { displayAs: 'Reservation', maxWidth: '16ch', sortType: 'natural' },
    'externalRefNo': { displayAs: 'Ref No', maxWidth: '14ch', sortType: 'natural' },
    'propertyCode': { displayAs: 'Property', maxWidth: '16ch', sortType: 'natural' },
    'agentCode': { displayAs: 'Agent', maxWidth: '10ch' },
    'tenantName': { displayAs: 'Occupant', maxWidth: '20ch' },
    'contactName': { displayAs: 'Contact', maxWidth: '20ch' },
    'companyName': { displayAs: 'Company', maxWidth: '15ch' },
    'arrivalDate': { displayAs: 'Arrival', maxWidth: '16ch', alignment: 'center'},
    'departureDate': { displayAs: 'Departure', maxWidth: '16ch', alignment: 'center'},
    'billingMethod': { displayAs: 'Billing Method', maxWidth: '18ch', wrap: false },
    'currency': { displayAs: 'Currency', maxWidth: '10ch', wrap: false, alignment: 'center' },
    'isActive': { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '20ch' }
  };
  compactReservationsDisplayedColumns: ColumnSet = {
    'reservationCode': { displayAs: 'Code', maxWidth: '16ch', sortType: 'natural' }
  };
  reservationsDisplayedColumns: ColumnSet = this.fullReservationsDisplayedColumns;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['reservations', 'properties', 'officeScope']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Reservation List
  ngOnInit(): void {
    this.user = this.authService.getUser();
    this.isAdmin = this.authService.isAdmin();
    this.userId = this.user?.userId || '';
    this.organizationId = this.user?.organizationId?.trim() ?? '';
    this.setIsActiveCheckboxEditability();
    this.canEditBillingMethod = getUserGroupNumbers(this.user?.userGroups as Array<string | number> | undefined)
      .some(group => [UserGroups.SuperAdmin, UserGroups.Admin, UserGroups.Accounting, UserGroups.AccountingAdmin].includes(group));
    this.updateDisplayedColumns();
    this.pageOfficeId = this.globalOfficeId;

    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    const officeIdParam = this.route.snapshot.queryParams['officeId'];
    if (officeIdParam != null && String(officeIdParam).trim() !== '') {
      const parsedOfficeId = parseInt(String(officeIdParam), 10);
      if (!Number.isNaN(parsedOfficeId)) {
        this.pageOfficeId = parsedOfficeId;
      }
    }
    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.applyOfficeFromGlobal(officeId);
      this.applyAgentColumnLabel();
      this.markViewForCheck();
    });
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.applyAgentColumnLabel();
      this.markViewForCheck();
    });
    this.applyAgentColumnLabel();
    this.loadOffices();

    this.propertySelectionFilterService.propertiesFiltered$.pipe(takeUntil(this.destroy$)).subscribe(v => {
      this.propertiesFiltered = v;
      this.reloadAllowedPropertyIds();
      this.markViewForCheck();
    });

    this.propertySelectionFilterService.dateRange$.pipe(takeUntil(this.destroy$)).subscribe((range) => {
      this.startDate = range.startDate;
      this.endDate = range.endDate;
      this.applyFilters();
      this.markViewForCheck();
    });
    
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd),takeUntil(this.destroy$)).subscribe(e => {
      const url = e.urlAfterRedirects.split('?')[0];
      const isReservationList = url.endsWith('/reservations');
      const fromPropertySelection = this.lastNavigationUrl.includes('/selection');
      if (isReservationList && fromPropertySelection) {
        this.reloadAllowedPropertyIds();
      }
      this.lastNavigationUrl = url;
      this.markViewForCheck();
    });

    this.getReservations();
    this.loadProperties();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['officeId']) {
      const newOfficeId = changes['officeId'].currentValue;
      const previousOfficeId = changes['officeId'].previousValue;

      if (previousOfficeId === undefined || newOfficeId !== previousOfficeId) {
        this.pageOfficeId = newOfficeId;
        if (this.offices.length > 0) {
          this.applyPageOfficeScope(newOfficeId);
          this.markViewForCheck();
        }
      }
    }
  }

  addReservation(): void {
    const url = RouterUrl.replaceTokens(RouterUrl.Reservation, ['new']);
    const listReturnPath = this.router.url.split('?')[0];
    const queryParams: Record<string, string | number> = {
      returnTo: 'reservation-list',
      listReturnPath
    };

    if (this.selectedOffice) {
      queryParams['officeId'] = this.selectedOffice.officeId;
    }

    this.router.navigate(['/' + url], { queryParams });
  }

  openAddAlertDialog(): void {
    const dialogData: AddAlertDialogData = {
      officeId: this.selectedOffice?.officeId ?? null,
      source: 'reservation'
    };
    this.dialog.open(AddAlertDialogComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '95vh',
      panelClass: 'add-alert-dialog-panel',
      data: dialogData
    });
  }

  getReservations(): void {
    if (!this.itemsToLoad$.value.has('reservations')) return;

    const startDate = this.searchStartDate;
    const endDate = this.searchEndDate;
    this.reservationListSubscription?.unsubscribe();
    this.reservationService.ensureReservationListLoaded(startDate, endDate).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservations'); })).subscribe({
      next: () => {
        this.reservationListSubscription = this.reservationService.getAllReservationList(startDate, endDate).pipe(takeUntil(this.destroy$)).subscribe((reservations: ReservationListResponse[]) => {
          this.isServiceError = false;
          this.allReservations = this.mappingService.mapReservationList(
            this.mappingService.normalizeReservationListResponses(reservations || [])
          ).map(reservation => this.withBillingMethodCell(reservation));
          this.applyFilters();
          this.markViewForCheck();
        });
      },
      error: () => {
        this.isServiceError = true;
        this.allReservations = [];
        this.reservationsDisplay = [];
        this.markViewForCheck();
      }
    });
  }

  copyReservation(row: ReservationListDisplay): void {
    this.reservationService.getReservationByGuid(row.reservationId).pipe(take(1)).subscribe({
      next: (reservation: ReservationResponse) => {
        const url = RouterUrl.replaceTokens(RouterUrl.Reservation, ['new']);
        const listReturnPath = this.router.url.split('?')[0];
        const queryParams: Record<string, string | number> = {
          returnTo: 'reservation-list',
          listReturnPath
        };
        if (this.selectedOffice) {
          queryParams['officeId'] = this.selectedOffice.officeId;
        }
        this.router.navigate(['/' + url], {
          queryParams,
          state: { copyFromReservation: reservation }
        });
      },
      error: () => {
        this.toastr.error('The reservation could not be copied. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  deleteReservation(reservation: ReservationListDisplay): void {
    const isPreBooking = Number(reservation?.reservationStatusId) === ReservationStatus.PreBooking;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const arrivalDate = this.utilityService.parseCalendarDateInput(reservation.arrivalDate);
    if (!isPreBooking && arrivalDate && !isNaN(arrivalDate.getTime())) {
      arrivalDate.setHours(0, 0, 0, 0);
      if (now >= arrivalDate) {
        const dialogData: GenericModalData = {
          title: 'Cancel Reservation',
          message: 'A reservation that has already started cannot be canceled.',
          icon: 'warning' as any,
          iconColor: 'warn',
          no: '',
          yes: 'OK',
          callback: (dialogRef) => dialogRef.close(),
          useHTML: false
        };

        this.dialog.open(GenericModalComponent, {
          data: dialogData,
          width: '35rem'
        });
        return;
      }
    }

    const officeIds = this.resolveOfficeIdsForInvoiceCheck();
    this.invoiceService.getInvoicesByReservationId(reservation.reservationId, officeIds).pipe(take(1)).subscribe({
      next: invoices => {
        if ((invoices?.length ?? 0) > 0) {
          this.toastr.error(
            'This reservation has invoices and cannot be deleted.',
            CommonMessage.Error
          );
          return;
        }

        this.openDeleteReservationConfirmDialog(reservation);
      },
      error: () => {
        this.toastr.error('The invoices for this reservation could not be checked. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  openDeleteReservationConfirmDialog(reservation: ReservationListDisplay): void {
    const dialogData: GenericModalData = {
      title: 'Delete Reservation',
      message: 'Are you sure you want to delete this reservation?',
      icon: 'warning' as any,
      iconColor: 'warn',
      no: 'Cancel',
      yes: 'Delete',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false,
      hideClose: true
    };

    const dialogRef = this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (result !== true) {
        return;
      }

      this.executeReservationDelete(reservation);
    });
  }

  executeReservationDelete(reservation: ReservationListDisplay): void {
    const deletedReservation = { ...reservation, isDeleted: true };
    this.reservationService.deleteReservation(reservation.reservationId).pipe(
      take(1),
      map(() => deletedReservation)
    ).subscribe({
      next: (deletedReservationResult) => {
        this.sendReservationDeletedNotification(deletedReservationResult);
        this.toastr.success('Reservation deleted successfully', CommonMessage.Success);
        this.allReservations = this.allReservations.filter(r => r.reservationId !== reservation.reservationId);
        this.reservationService.notifyReservationCodesChanged();
        this.applyFilters();
        this.markViewForCheck();
      },
      error: (err: HttpErrorResponse) => {
        const message = typeof err?.error === 'string'
          ? err.error
          : err?.error?.message ?? 'The reservation could not be deleted. Please try again later, or contact your administrator.';
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

resolveOfficeIdsForInvoiceCheck(): number[] {
    if (this.selectedOffice?.officeId) {
      return [this.selectedOffice.officeId];
    }

    if (this.pageOfficeId && this.pageOfficeId > 0) {
      return [this.pageOfficeId];
    }

    return this.offices.map(office => office.officeId).filter(id => id > 0);
  }
  //#endregion

  //#region Routing Methods
  goToReservation(event: ReservationListDisplay): void {
    const url = RouterUrl.replaceTokens(RouterUrl.Reservation, [event.reservationId]);
    const listReturnPath = this.router.url.split('?')[0];
    const queryParams: Record<string, string | number> = {
      returnTo: 'reservation-list',
      listReturnPath
    };

    if (this.selectedOffice) {
      queryParams['officeId'] = this.selectedOffice.officeId;
    }

    if (event.propertyId) {
      queryParams['propertyId'] = event.propertyId;
    }

    this.router.navigate(['/' + url], { queryParams });
  }

  goToInvoice(event: ReservationListDisplay): void {
    if (this.isInvoiceActionDisabled(event)) {
      return;
    }

    const url = RouterUrl.replaceTokens(RouterUrl.Reservation, [event.reservationId]);
    const listReturnPath = this.router.url.split('?')[0];
    const queryParams: Record<string, string | number> = {
      returnTo: 'reservation-list',
      listReturnPath,
      tab: 'invoices'
    };

    if (this.selectedOffice) {
      queryParams['officeId'] = this.selectedOffice.officeId;
    }

    if (event.propertyId) {
      queryParams['propertyId'] = event.propertyId;
    }

    this.router.navigate(['/' + url], { queryParams });
  }

  goToPropertySelection(): void {
    const listReturnPath = this.router.url.split('?')[0];
    if (!this.userId) {
      this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, {
        state: { source: 'reservation-list', listReturnPath }
      });
      return;
    }
    this.propertyService.getPropertySelection(this.userId).pipe(take(1)).subscribe({
      next: (selection: PropertySelectionResponse) => {
        this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, {
          state: { source: 'reservation-list', selection, listReturnPath }
        });
      },
      error: () => {
        this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, {
          state: { source: 'reservation-list', listReturnPath }
        });
      }
    });
  }
  
  goToContact(event: ReservationListDisplay): void {
    if (event.contactId) {
      this.router.navigate(
        [RouterUrl.replaceTokens(RouterUrl.Contact, [event.contactId])],
        { queryParams: { returnUrl: this.router.url } }
      );
    }
  }

  goToProperty(event: ReservationListDisplay): void {
    if (event.propertyId) {
      this.router.navigateByUrl(RouterUrl.replaceTokens(RouterUrl.Property, [event.propertyId]));
    }
  }
  //#endregion

  //#region Data Load Methods
  loadProperties(): void {
    this.propertyListSubscription?.unsubscribe();
    if (!this.userId) {
      this.allowedPropertyIds = null;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties');
      this.applyFilters();
      return;
    }

    if (!this.propertiesFiltered) {
      this.allowedPropertyIds = null;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties');
      this.applyFilters();
      return;
    }

    this.propertyService.ensurePropertySelectionListLoaded(this.userId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties'))).subscribe({
      next: () => {
        this.propertyListSubscription = this.propertyService.getAllPropertySelectionList(this.userId).pipe(takeUntil(this.destroy$)).subscribe((props: PropertyListResponse[]) => {
          const properties = props || [];
          this.allowedPropertyIds = this.propertiesFiltered ? new Set(properties.map(p => p.propertyId)) : null;
          this.applyFilters();
          this.markViewForCheck();
        });
      },
      error: () => {
        this.toastr.warning('Your property selection could not be loaded, so all reservations are shown.', CommonMessage.ServiceError);
        this.allowedPropertyIds = null;
        this.applyFilters();
        this.markViewForCheck();
      }
    });
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
          this.showOfficeDropdown = this.offices.length > 1;
          if (!this.initialOfficeScopeApplied) {
            this.initialOfficeScopeApplied = true;
            this.applyOfficeFromGlobal(this.pageOfficeId);
          } else if (this.pageOfficeId != null || this.selectedOffice) {
            this.applyPageOfficeScope(this.selectedOffice?.officeId ?? this.pageOfficeId);
          }
          this.markViewForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.availableOffices = [];
        this.applyPageOfficeScope(this.pageOfficeId);
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Filtering Methods
  onDateRangeChange(): void {
    if (!this.searchStartDate || !this.searchEndDate || this.searchStartDate > this.searchEndDate) {
      return;
    }
    this.utilityService.addLoadItem(this.itemsToLoad$, 'reservations');
    this.getReservations();
  }

  toggleInactive(): void {
    this.showInactive = !this.showInactive;
    this.applyFilters();
  }

  applyFilters(): void {
    if (!this.officeScopeResolved) {
      return;
    }

    let filtered = this.allReservations;

    // Filter by active/inactive
    filtered = this.showInactive
      ? filtered.filter(reservation => this.mappingService.toBooleanValue(reservation.isActive) === false)
      : filtered.filter(reservation => this.mappingService.toBooleanValue(reservation.isActive) === true);

    // Filter by office
    if (this.selectedOffice) {
      filtered = filtered.filter(reservation => reservation.officeId === this.selectedOffice.officeId);
    }

    // Property Selection star only (furnished + unfurnished); not the board furnished toggle
    if (this.allowedPropertyIds !== null) {
      if (this.allowedPropertyIds.size === 0) {
        filtered = [];
      } else {
        filtered = filtered.filter(r => this.allowedPropertyIds!.has(r.propertyId));
      }
    }

    // Filter by date range - show reservations where EITHER arrival OR departure falls within the range
    if (this.startDate || this.endDate) {
      filtered = filtered.filter(reservation => {
        // Normalize filter dates to midnight for accurate comparison
        const start = this.startDate ? this.utilityService.parseCalendarDateInput(this.startDate) : null;
        const end = this.endDate ? this.utilityService.parseCalendarDateInput(this.endDate) : null;
        
        if (start) {
          start.setHours(0, 0, 0, 0);
        }
        if (end) {
          end.setHours(0, 0, 0, 0);
        }

        // Check if arrival date falls within range (inclusive)
        if (reservation.arrivalDate) {
          const arrivalDate = this.utilityService.parseCalendarDateInput(reservation.arrivalDate);
          if (!arrivalDate) {
            return false;
          }
          arrivalDate.setHours(0, 0, 0, 0);
          
          const arrivalMatches = (!start || arrivalDate.getTime() >= start.getTime()) && 
                                 (!end || arrivalDate.getTime() <= end.getTime());
          if (arrivalMatches) {
            return true;
          }
        }

        // Check if departure date falls within range (inclusive)
        if (reservation.departureDate) {
          const departureDate = this.utilityService.parseCalendarDateInput(reservation.departureDate);
          if (!departureDate) {
            return false;
          }
          departureDate.setHours(0, 0, 0, 0);
          
          const departureMatches = (!start || departureDate.getTime() >= start.getTime()) && 
                                   (!end || departureDate.getTime() <= end.getTime());
          if (departureMatches) {
            return true;
          }
        }

        // Neither date falls within range
        return false;
      });
    }

    this.reservationsDisplay = filtered.map(reservation => ({
      ...reservation,
      invoiceDisabled: this.isInvoiceActionDisabled(reservation)
    }));
  }

  isInvoiceActionDisabled(reservation: ReservationListDisplay | null | undefined): boolean {
    if (!reservation) {
      return true;
    }
    return reservation.reservationTypeId === ReservationType.Owner
      || reservation.reservationStatusId === ReservationStatus.PreBooking;
  }

  onOfficeChange(): void {
    this.pageOfficeId = this.selectedOffice?.officeId ?? null;
    if (this.selectedOffice) {
      this.officeIdChange.emit(this.selectedOffice.officeId);
    } else {
      this.officeIdChange.emit(null);
    }
    
    const queryParams: any = {};
    if (this.selectedOffice) {
      queryParams.officeId = this.selectedOffice.officeId.toString();
    } else {
      queryParams.officeId = null;
    }
    
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: queryParams,
      queryParamsHandling: 'merge'
    });
    
    this.applyFilters();
    this.updateDisplayedColumns();
  }

  resolveOfficeScope(officeId: number | null, emitChange: boolean): void {
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, officeId);
    this.officeScopeResolved = true;
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'officeScope');
    if (emitChange) {
      this.officeIdChange.emit(this.selectedOffice?.officeId ?? null);
    }
    this.applyFilters();
  }

  applyOfficeFromGlobal(officeId: number | null): void {
    this.pageOfficeId = officeId;
    if (this.offices.length === 0) {
      return;
    }
    if (this.offices.length === 1) {
      this.applyPageOfficeScope(this.offices[0].officeId);
      return;
    }
    const resolved = officeId != null && this.offices.some(o => o.officeId === officeId) ? officeId : null;
    this.applyPageOfficeScope(resolved);
  }

  applyPageOfficeScope(officeId: number | null): void {
    this.pageOfficeId = officeId;
    const explicitFromParent = this.officeId;
    const officeIdToUse = explicitFromParent != null && explicitFromParent !== undefined
      ? explicitFromParent
      : officeId;
    this.resolveOfficeScope(officeIdToUse, false);
    this.updateDisplayedColumns();
  }

  reloadAllowedPropertyIds(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'properties');
    this.loadProperties();
  }  
  //#endregion

  //#region Email Methods
  sendReservationDeletedNotification(reservation: ReservationListDisplay): void {
    if ((reservation as any)?.isDeleted !== true) {
      return;
    }

    const office = this.offices.find(item => item.officeId === reservation.officeId) || null;
    const emailList = String(office?.emailListForReservations || '').trim();
    const toRecipients = this.parseSemicolonEmailRecipients(emailList);
    if (!toRecipients.length) {
      return;
    }

    const user = this.authService.getUser();
    const fromEmail = String(user?.email || '').trim();
    if (!fromEmail) {
      return;
    }

    const fromName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'RentAll User';
    const reservationLabel = this.getReservationDeletedLabel(reservation);
    const propertyCode = String(reservation.propertyCode || '').trim();
    const arrivalDate = this.getReservationDateText(reservation.arrivalDate);
    const departureDate = this.getReservationDateText(reservation.departureDate);
    const request: EmailRequest = {
      organizationId: String(user?.organizationId || '').trim(),
      officeId: reservation.officeId,
      propertyId: reservation.propertyId || null,
      reservationId: reservation.reservationId || null,
      fromRecipient: {
        email: fromEmail,
        name: fromName
      },
      toRecipients,
      ccRecipients: [],
      bccRecipients: [],
      subject: `Reservation Update: ${reservationLabel}`,
      plainTextContent: `A reservation was cancelled.\n\nPropertyCode: ${propertyCode}\nReservation: ${reservationLabel}\nArrival Date: ${arrivalDate}\nDeparture Date: ${departureDate}`,
      htmlContent: `<p>A reservation was cancelled.</p><p><strong>PropertyCode:</strong> ${propertyCode}<br><strong>Reservation:</strong> ${reservationLabel}<br><strong>Arrival Date:</strong> ${arrivalDate}<br><strong>Departure Date:</strong> ${departureDate}</p>`,
      emailTypeId: EmailType.Reservation
    };

    this.emailService.sendEmail(request).pipe(take(1)).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  parseSemicolonEmailRecipients(value: string): { email: string; name: string | null }[] {
    return (value || '')
      .split(';')
      .map(email => email.trim())
      .filter(email => email.length > 0)
      .map(email => ({ email, name: null }));
  }

  getReservationDeletedLabel(reservation: ReservationListDisplay): string {
    const contactLabel = String(reservation.contactName || reservation.tenantName || reservation.companyName || '').trim();
    const code = String(reservation.reservationCode || reservation.reservationId).trim();
    return contactLabel ? `${code}: ${contactLabel}` : code;
  }

  getReservationDateText(value: string | Date | null | undefined): string {
    const dateOnly = this.utilityService.toDateOnlyJsonString(value);
    if (!dateOnly) {
      return '';
    }
    return this.formatterService.formatDateString(dateOnly) || '';
  }
  //#endregion

  //#region Is Active Support Methods
  setIsActiveCheckboxEditability(): void {
    this.canEditIsActiveCheckbox = this.isAdmin;
    this.fullReservationsDisplayedColumns['isActive'].checkboxEditable = this.canEditIsActiveCheckbox;
  }

  onReservationCheckboxChange(event: ReservationListDisplay): void {
    if (!this.canEditIsActiveCheckbox) {
      return;
    }

    const changedCheckboxColumn = (event as any)?.__changedCheckboxColumn;
    if (changedCheckboxColumn !== 'isActive') {
      return;
    }

    const previousValue = (event as any)?.__previousCheckboxValue === true;
    const nextValue = (event as any)?.__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }

    if (!nextValue) {
      void this.attemptReservationDeactivation(event.reservationId, previousValue, event.reservationTypeId, event.officeId);
      return;
    }

    this.updateReservationIsActive(event.reservationId, previousValue, nextValue);
  }

  async attemptReservationDeactivation(
    reservationId: string,
    previousValue: boolean,
    reservationTypeId?: number | null,
    officeId?: number | null
  ): Promise<void> {
    try {
      const validation = await firstValueFrom(
        this.reservationService.validateReservationDeactivationAllowed(
          reservationId,
          officeId && officeId > 0 ? [officeId] : this.resolveOfficeIdsForInvoiceCheck(),
          reservationTypeId
        )
      );
      if (!validation.allowed) {
        this.applyReservationIsActiveValue(reservationId, true);
        this.toastr.error(validation.message ?? 'The reservation could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.applyFilters();
        this.markViewForCheck();
        return;
      }

      this.updateReservationIsActive(reservationId, previousValue, false);
    } catch {
      this.applyReservationIsActiveValue(reservationId, previousValue);
      this.toastr.error('The reservation could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
      this.applyFilters();
      this.markViewForCheck();
    }
  }

  updateReservationIsActive(reservationId: string, previousValue: boolean, nextValue: boolean): void {
    this.applyReservationIsActiveValue(reservationId, nextValue);

    const activeState$ = nextValue
      ? this.reservationService.activateReservation(reservationId)
      : this.reservationService.deactivateReservation(reservationId);
    void firstValueFrom(activeState$).then(result => {
      this.toastr.success('Reservation updated.', CommonMessage.Success);
      this.reservationService.notifyReservationCodesChanged();
      const invoicesAffected = result?.invoicesAffected ?? 0;
      if (this.invoiceService.shouldShowAssociatedInvoicesActiveChangeMessage(nextValue, invoicesAffected)) {
        const invoiceMessage = this.invoiceService.formatAssociatedInvoicesActiveChangeMessage(nextValue, invoicesAffected);
        this.toastr.success(invoiceMessage, CommonMessage.Success);
      }
    }).catch(() => {
      this.applyReservationIsActiveValue(reservationId, previousValue);
      this.toastr.error('The reservation could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
      this.markViewForCheck();
    }).finally(() => {
      this.applyFilters();
      this.markViewForCheck();
    });
  }

  /** Billing Method column: a dropdown for Admin / Accounting / Accounting Admin, plain text for everyone else. */
  withBillingMethodCell(reservation: ReservationListDisplay): ReservationListDisplay {
    const label = getBillingMethod(reservation.billingMethodId);
    return {
      ...reservation,
      billingMethod: this.canEditBillingMethod
        ? { value: label, isOverridable: true, options: this.billingMethodOptions.map(option => option.label), toString: () => label }
        : label
    };
  }

  onReservationDropdownChange(event: ReservationListDisplay & { __changedDropdownColumn?: string }): void {
    if (!this.canEditBillingMethod || event?.__changedDropdownColumn !== 'billingMethod') {
      return;
    }
    const cell = event.billingMethod;
    const selectedLabel = String(typeof cell === 'object' ? cell?.value : cell || '').trim();
    const selected = this.billingMethodOptions.find(option => option.label === selectedLabel);
    const previousBillingMethodId = Number(this.allReservations.find(r => r.reservationId === event.reservationId)?.billingMethodId ?? 0);
    if (!selected || selected.value === previousBillingMethodId) {
      return;
    }
    this.applyReservationBillingMethodValue(event.reservationId, selected.value);
    // Reads the whole reservation, changes only the billing method, and saves it back.
    void this.reservationService.updateModifiedReservation(event.reservationId, { billingMethodId: selected.value }).then(() => {
      this.toastr.success('Reservation updated.', CommonMessage.Success);
      this.reservationService.notifyReservationCodesChanged();
    }).catch(() => {
      this.applyReservationBillingMethodValue(event.reservationId, previousBillingMethodId);
      this.toastr.error('The reservation could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
    }).finally(() => {
      this.applyFilters();
      this.markViewForCheck();
    });
  }

  applyReservationBillingMethodValue(reservationId: string, billingMethodId: number): void {
    const update = (reservation: ReservationListDisplay) => reservation.reservationId === reservationId
      ? this.withBillingMethodCell({ ...reservation, billingMethodId })
      : reservation;
    this.allReservations = this.allReservations.map(update);
    this.reservationsDisplay = this.reservationsDisplay.map(update);
  }

  applyReservationIsActiveValue(reservationId: string, isActive: boolean): void {
    const nextValue = !!isActive;
    this.allReservations = this.allReservations.map(reservation =>
      reservation.reservationId === reservationId
        ? { ...reservation, isActive: nextValue }
        : reservation
    );
    this.reservationsDisplay = this.reservationsDisplay.map(reservation =>
      reservation.reservationId === reservationId
        ? { ...reservation, isActive: nextValue }
        : reservation
    );
  }

  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  applyAgentColumnLabel(): void {
    const label = this.terminologyService.labelFor('Agent', this.pageOfficeId);
    this.fullReservationsDisplayedColumns['agentCode'] = {
      ...this.fullReservationsDisplayedColumns['agentCode'],
      displayAs: label
    };
    this.updateDisplayedColumns();
  }

  officeUsesExternalRefNo(): boolean {
    if (this.pageOfficeId != null && this.pageOfficeId > 0) {
      return !!this.offices.find(office => office.officeId === this.pageOfficeId)?.useExternalRefNo;
    }
    return this.offices.some(office => !!office.useExternalRefNo);
  }

  updateDisplayedColumns(): void {
    this.isCompactView = window.innerWidth <= this.compactViewportWidth;
    const columns = { ...(this.isCompactView ? this.compactReservationsDisplayedColumns : this.fullReservationsDisplayedColumns) };
    if (!this.officeUsesExternalRefNo()) {
      delete columns['externalRefNo'];
    }
    this.reservationsDisplayedColumns = columns;
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updateDisplayedColumns();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}

