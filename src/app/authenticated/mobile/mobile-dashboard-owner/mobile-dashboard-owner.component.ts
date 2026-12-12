import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { BehaviorSubject, Subject, catchError, finalize, forkJoin, map, of, switchMap, take, takeUntil, tap } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { JwtUser } from '../../../public/login/models/jwt';
import { AuthService } from '../../../services/auth.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { PropertyAgreementResponse } from '../../properties/models/property-agreement.model';
import { ManagementFeeType, PropertyLeaseType } from '../../properties/models/property-enums';
import { PropertyListResponse } from '../../properties/models/property.model';
import { PropertyAgreementService } from '../../properties/services/property-agreement.service';
import { PropertyService } from '../../properties/services/property.service';
import { getBillingType, ReservationStatus } from '../../reservations/models/reservation-enum';
import { RentHistoryResponse } from '../../reservations/models/rent-history.model';
import { ReservationListDisplay } from '../../reservations/models/reservation-model';
import { ReservationHistoryDisplayService } from '../../reservations/services/reservation-history-display.service';
import { ReservationService } from '../../reservations/services/reservation.service';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { UserResponse } from '../../users/models/user.model';
import { UserService } from '../../users/services/user.service';
import { MobileListRow } from '../mobile-list-table/mobile-list.model';
import { MobileListTableComponent } from '../mobile-list-table/mobile-list-table.component';
import { MobileReservationBoardComponent } from '../mobile-reservation-board/mobile-reservation-board.component';

@Component({
  standalone: true,
  selector: 'app-mobile-dashboard-owner',
  imports: [MaterialModule, MobileListTableComponent, MobileReservationBoardComponent],
  templateUrl: './mobile-dashboard-owner.component.html',
  styleUrl: './mobile-dashboard-owner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileDashboardOwnerComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private reservationService = inject(ReservationService);
  private reservationHistoryDisplayService = inject(ReservationHistoryDisplayService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private propertyService = inject(PropertyService);
  private propertyAgreementService = inject(PropertyAgreementService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  user: JwtUser | null = null;
  ownerContactId: string | null = null;

  allProperties: PropertyListResponse[] = [];
  allReservations: ReservationListDisplay[] = [];
  ownerPropertiesListRows: MobileListRow[] = [];
  ownerCurrentReservationsListRows: MobileListRow[] = [];
  ownerHistoricalReservationsListRows: MobileListRow[] = [];
  rentHistoriesByReservationId = new Map<string, RentHistoryResponse[]>();
  agreementsByPropertyId = new Map<string, PropertyAgreementResponse>();
  rentedCount = 0;
  vacantCount = 0;
  currentReservationCount = 0;
  upcomingReservationCount = 0;
  todayDate = '';

  ownerPropertiesDisplayedColumns: ColumnSet = {
    office: { displayAs: 'Office', maxWidth: '10ch' },
    property: { displayAs: 'Property', maxWidth: '10ch' },
    address: { displayAs: 'Address', maxWidth: '16ch' },
    beds: { displayAs: 'Beds', maxWidth: '6ch' },
    baths: { displayAs: 'Baths', maxWidth: '6ch' },
    accom: { displayAs: 'Accom', maxWidth: '6ch' },
    monthlyRate: { displayAs: 'Monthly Target', maxWidth: '11ch' },
    dailyRate: { displayAs: 'Daily Target', maxWidth: '11ch' }
  };
  ownerReservationsDisplayedColumns: ColumnSet = {
    office: { displayAs: 'Office', maxWidth: '10ch' },
    reservation: { displayAs: 'Reservation', maxWidth: '12ch' },
    property: { displayAs: 'Property', maxWidth: '10ch' },
    arrival: { displayAs: 'Arrival', maxWidth: '10ch' },
    departure: { displayAs: 'Departure', maxWidth: '10ch' },
    billingType: { displayAs: 'Billing Type', maxWidth: '10ch' },
    billingRate: { displayAs: 'Billing Rate', maxWidth: '11ch' },
    ownerRate: { displayAs: 'Owner Rate', maxWidth: '11ch' }
  };
  ownerHistoricalReservationsDisplayedColumns: ColumnSet = {
    office: { displayAs: 'Office', maxWidth: '10ch' },
    reservation: { displayAs: 'Reservation', maxWidth: '12ch' },
    property: { displayAs: 'Property', maxWidth: '10ch' },
    arrival: { displayAs: 'Arrival', maxWidth: '10ch' },
    departure: { displayAs: 'Departure', maxWidth: '10ch' },
    rateStart: { displayAs: 'Rate Start', maxWidth: '10ch' },
    rateEnd: { displayAs: 'Rate End', maxWidth: '10ch' },
    rate: { displayAs: 'Rate', maxWidth: '10ch' }
  };
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['currentUser', 'properties', 'agreements', 'reservations']));
  destroy$ = new Subject<void>();

  //#region Mobile-Dashboard-Owner
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.user = this.authService.getUser();
    this.setTodayDate();
    this.loadCurrentUser(this.user.userId);
  }
  //#endregion

  //#region Data Loading Methods
  loadCurrentUser(userId: string): void {
    this.userService.getUserByGuid(userId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'currentUser'))).subscribe({
      next: (userResponse: UserResponse) => {
        this.ownerContactId = userResponse.contactId ? String(userResponse.contactId).trim() : null;
        if (!this.ownerContactId) {
          this.resetOwnerDashboardData();
          this.clearOwnerLoadItems();
        } else {
          this.loadProperties();
          this.loadReservations();
        }
        this.markViewForCheck();
      },
      error: () => {
        this.ownerContactId = null;
        this.resetOwnerDashboardData();
        this.clearOwnerLoadItems();
        this.markViewForCheck();
      }
    });
  }

  loadProperties(): void {
    this.propertyService.getPropertiesByOwner(this.ownerContactId!).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties'))).subscribe({
      next: (properties) => {
        this.allProperties = (properties || []).filter(p => p.isActive);
        this.ownerPropertiesListRows = this.allProperties.map(property => this.mappingService.mapMobileOwnerPropertyListDisplay(property));
        this.loadPropertyAgreements();
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      },
      error: () => {
        this.allProperties = [];
        this.ownerPropertiesListRows = [];
        this.agreementsByPropertyId.clear();
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'agreements');
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      }
    });
  }

  loadPropertyAgreements(): void {
    const propertyIds = this.allProperties.map(property => property.propertyId).filter(propertyId => !!propertyId);
    if (propertyIds.length === 0) {
      this.agreementsByPropertyId.clear();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'agreements');
      this.refreshOwnerReservationData();
      return;
    }

    forkJoin(
      propertyIds.map(propertyId =>
        this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(
          map(agreement => ({ propertyId, agreement })),
          catchError(() => of({ propertyId, agreement: null as PropertyAgreementResponse | null }))
        )
      )
    ).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'agreements'))).subscribe({
      next: (results) => {
        this.agreementsByPropertyId = new Map(
          results
            .filter((result): result is { propertyId: string; agreement: PropertyAgreementResponse } => !!result.agreement)
            .map(result => [result.propertyId, result.agreement])
        );
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      },
      error: () => {
        this.agreementsByPropertyId.clear();
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      }
    });
  }

  loadReservations(): void {
    this.reservationService.getReservationsByOwner(this.ownerContactId!).pipe(
      take(1),
      switchMap(reservations => {
        this.allReservations = this.mappingService.mapReservationList(reservations || []);
        const reservationIds = this.allReservations.map(reservation => reservation.reservationId).filter(id => !!id);
        if (reservationIds.length === 0) {
          this.rentHistoriesByReservationId.clear();
          return of(void 0);
        }

        return forkJoin(
          reservationIds.map(reservationId =>
            this.reservationService.getRentHistories(reservationId).pipe(
              catchError(() => of([] as RentHistoryResponse[]))
            )
          )
        ).pipe(
          tap(rentHistoryArrays => {
            this.rentHistoriesByReservationId.clear();
            reservationIds.forEach((reservationId, index) => {
              this.rentHistoriesByReservationId.set(reservationId, rentHistoryArrays[index] || []);
            });
          }),
          map(() => void 0)
        );
      }),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservations'))
    ).subscribe({
      next: () => {
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      },
      error: () => {
        this.allReservations = [];
        this.rentHistoriesByReservationId.clear();
        this.refreshOwnerReservationData();
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Form Response Methods
  clearOwnerLoadItems(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties');
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'agreements');
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservations');
  }

  resetOwnerDashboardData(): void {
    this.allProperties = [];
    this.allReservations = [];
    this.ownerPropertiesListRows = [];
    this.ownerCurrentReservationsListRows = [];
    this.ownerHistoricalReservationsListRows = [];
    this.rentHistoriesByReservationId.clear();
    this.agreementsByPropertyId.clear();
    this.rentedCount = 0;
    this.vacantCount = 0;
    this.currentReservationCount = 0;
    this.upcomingReservationCount = 0;
  }

  refreshOwnerReservationData(): void {
    const ownerPropertyReservations = this.allReservations.map(reservation => ({
      ...reservation,
      billingType: getBillingType(reservation.billingTypeId ?? undefined)
    }));

    this.ownerCurrentReservationsListRows = ownerPropertyReservations
      .filter(reservation => !this.isHistoricalReservation(reservation.departureDate))
      .map(reservation => {
        const isMasked = this.shouldMaskBillingFields(reservation.reservationStatusId);
        const billingType = isMasked ? '--' : getBillingType(reservation.billingTypeId ?? undefined);
        const billingRate = isMasked ? '--' : this.formatCurrencyValue(reservation.billingRate);
        return this.mappingService.mapMobileOwnerReservationListDisplay(reservation, billingType, billingRate, this.formatOwnerRate(reservation));
      });

    const historicalReservations = ownerPropertyReservations.filter(reservation => this.isHistoricalReservation(reservation.departureDate));
    this.ownerHistoricalReservationsListRows = this.reservationHistoryDisplayService
      .buildRateHistoryRows(historicalReservations, this.rentHistoriesByReservationId)
      .map(row => this.mappingService.mapMobileOwnerReservationHistoryDisplay(row, this.shouldMaskBillingFields(row.reservationStatusId) ? '--' : row.rate));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const rentedPropertyIds = new Set<string>();
    let currentReservations = 0;
    let upcomingReservations = 0;

    ownerPropertyReservations.forEach(reservation => {
      if (!reservation.isActive || !reservation.arrivalDate || !reservation.departureDate) {
        return;
      }
      const arrivalDate = this.utilityService.parseCalendarDateInput(reservation.arrivalDate);
      const departureDate = this.utilityService.parseCalendarDateInput(reservation.departureDate);
      if (!arrivalDate || !departureDate) {
        return;
      }
      arrivalDate.setHours(0, 0, 0, 0);
      departureDate.setHours(0, 0, 0, 0);

      if (today.getTime() >= arrivalDate.getTime() && today.getTime() <= departureDate.getTime()) {
        rentedPropertyIds.add(reservation.propertyId);
        currentReservations++;
      } else if (arrivalDate.getTime() > today.getTime()) {
        upcomingReservations++;
      }
    });

    this.rentedCount = rentedPropertyIds.size;
    this.vacantCount = Math.max(this.allProperties.length - this.rentedCount, 0);
    this.currentReservationCount = currentReservations;
    this.upcomingReservationCount = upcomingReservations;
  }

  setTodayDate(): void {
    this.todayDate = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }

  formatCurrencyValue(value: number | null | undefined): string {
    return this.formatterService.currencyUsd(Number(value) || 0);
  }

  formatOwnerRate(reservation: ReservationListDisplay): string {
    const property = this.allProperties.find(item => item.propertyId === reservation.propertyId);
    const agreement = this.agreementsByPropertyId.get(reservation.propertyId);
    if (!property || property.propertyLeaseTypeId !== PropertyLeaseType.PropertyManagement || !agreement) {
      return '';
    }

    const useReservation = !!reservation.overrideOwnerPayout && reservation.managementFeeTypeId != null;
    const feeType = useReservation ? reservation.managementFeeTypeId : agreement.managementFeeTypeId;
    if (feeType == null) {
      return '';
    }
    const flatRate = useReservation ? Number(reservation.flatRateAmount ?? 0) : Number(agreement.flatRateAmount ?? 0);
    const ownerSplit = useReservation ? Number(reservation.revenueSplitOwner ?? 0) : Number(agreement.revenueSplitOwner ?? 0);
    if (Number(feeType) === ManagementFeeType.Percentage) {
      return this.formatterService.formatPercentageValue(ownerSplit, 0);
    }
    if (Number(feeType) === ManagementFeeType.Minimum) {
      return `${this.formatterService.formatPercentageValue(ownerSplit, 0)} / ${this.formatCurrencyValue(flatRate)}`;
    }
    if (Number(feeType) !== ManagementFeeType.FlatRate) {
      return '';
    }
    return this.formatCurrencyValue(flatRate);
  }

  shouldMaskBillingFields(reservationStatusId: number | null | undefined): boolean {
    return Number(reservationStatusId) > ReservationStatus.FirstRightOfRefusal;
  }

  isHistoricalReservation(departureDateValue: unknown): boolean {
    if (!departureDateValue) {
      return false;
    }
    const departureDate = this.utilityService.parseCalendarDateInput(departureDateValue as string);
    if (!departureDate) {
      return false;
    }
    departureDate.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return departureDate.getTime() < today.getTime();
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
