import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { ReservationListResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { MobileListTableComponent } from '../mobile-list-table/mobile-list-table.component';
import { MobileListRow } from '../mobile-list-table/mobile-list.model';

@Component({
  standalone: true,
  selector: 'app-mobile-property-history',
  imports: [MaterialModule, MobileListTableComponent],
  templateUrl: './mobile-property-history.component.html',
  styleUrl: './mobile-property-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobilePropertyHistoryComponent implements OnInit, OnChanges, OnDestroy {
  @Input() propertyId = '';

  private router = inject(Router);
  private reservationService = inject(ReservationService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  rows: MobileListRow[] = [];
  columns: ColumnSet = {
    reservation: { displayAs: 'Reservation', maxWidth: '14ch', wrap: false },
    occupant: { displayAs: 'Occupant', maxWidth: '16ch', wrap: false },
    company: { displayAs: 'Company', maxWidth: '14ch', wrap: false },
    arrival: { displayAs: 'Arrival', maxWidth: '14ch', wrap: false },
    departure: { displayAs: 'Departure', maxWidth: '14ch', wrap: false },
    rate: { displayAs: 'Rate', maxWidth: '14ch', wrap: false }
  };

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['history']));
  destroy$ = new Subject<void>();

  //#region Mobile-Property-History
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadHistory();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['propertyId'] && !changes['propertyId'].firstChange) {
      this.utilityService.addLoadItem(this.itemsToLoad$, 'history');
      this.loadHistory();
    }
  }

  openReservation(row: MobileListRow): void {
    if (!row.id) {
      return;
    }
    void this.router.navigate(['/mobile', 'reservations', row.id]);
  }
  //#endregion

  //#region Data Load Methods
  loadHistory(): void {
    if (!this.propertyId) {
      this.rows = [];
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'history');
      return;
    }
    this.reservationService.getReservationsByPropertyId(this.propertyId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'history'))).subscribe({
      next: (reservations: ReservationListResponse[]) => {
        this.rows = this.mappingService.mapMobilePropertyHistoryDisplays(reservations || []);
        this.markViewForCheck();
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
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
