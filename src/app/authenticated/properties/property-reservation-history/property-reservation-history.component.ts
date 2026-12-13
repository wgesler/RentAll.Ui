import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, catchError, finalize, forkJoin, map, of, switchMap, take, takeUntil, tap } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { MixedMappingService } from '../../../services/mixed-mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { InvoiceResponse } from '../../accounting/models/invoice.model';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { RentHistoryResponse } from '../../reservations/models/rent-history.model';
import { ReservationHistoryRateRow } from '../../reservations/models/reservation-history-rate-row.model';
import { ReservationListDisplay, ReservationListResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { ReservationHistoryDisplayService } from '../../reservations/services/reservation-history-display.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { InvoiceHistoryDisplayRow, ReservationHistoryDisplayRow } from '../models/property-reservation-history.model';

@Component({
  standalone: true,
  selector: 'app-property-reservation-history',
  imports: [MaterialModule, DataTableComponent],
  templateUrl: './property-reservation-history.component.html',
  styleUrl: './property-reservation-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PropertyReservationHistoryComponent implements OnInit, OnChanges, OnDestroy {
  @Input() propertyId: string | null = null;

  private mappingService = inject(MappingService);
  private mixedMappingService = inject(MixedMappingService);
  private utilityService = inject(UtilityService);
  private formatterService = inject(FormatterService);
  private invoiceService = inject(InvoiceService);
  private reservationService = inject(ReservationService);
  private reservationHistoryDisplayService = inject(ReservationHistoryDisplayService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private terminologyService = inject(TerminologyService);
  private globalSelectionService = inject(GlobalSelectionService);

  globalOfficeId: number | null = null;
  reservations: ReservationListResponse[] = [];
  tableData: ReservationHistoryDisplayRow[] = [];
  expandedReservations = new Set<string>();
  isAllExpanded = false;
  invoicesByReservationId = new Map<string, InvoiceHistoryDisplayRow[]>();
  rentHistoriesByReservationId = new Map<string, RentHistoryResponse[]>();
  loadingInvoiceReservationIds = new Set<string>();

  invoiceColumns: ColumnSet = {
    invoiceNumber: { displayAs: 'Invoice', maxWidth: '20ch' },
    period: { displayAs: 'Period', maxWidth: '12ch', alignment: 'center' },
    invoiceDate: { displayAs: 'Invoice Date', maxWidth: '15ch', alignment: 'center' },
    dueDate: { displayAs: 'Due Date', maxWidth: '15ch', alignment: 'center' },
    totalAmount: { displayAs: 'Total', maxWidth: '12ch', alignment: 'right' },
    paidAmount: { displayAs: 'Paid', maxWidth: '12ch', alignment: 'right' },
    dueAmount: { displayAs: 'Due', maxWidth: '12ch', alignment: 'right' }
  };

  displayedColumns: ColumnSet = {
    expand: { displayAs: ' ', maxWidth: '5ch', sort: false },
    reservationCode: { displayAs: 'Reservation', maxWidth: '16ch', sortType: 'natural' },
    agentCode: { displayAs: 'Agent', maxWidth: '15ch' },
    tenantName: { displayAs: 'Occupant', maxWidth: '28ch' },
    contactName: { displayAs: 'Contact', maxWidth: '28ch' },
    companyName: { displayAs: 'Company', maxWidth: '24ch' },
    arrivalDate: { displayAs: 'Arrival', maxWidth: '20ch', alignment: 'center' },
    departureDate: { displayAs: 'Departure', maxWidth: '20ch', alignment: 'center' },
    rateStart: { displayAs: 'Rate Start', maxWidth: '20ch', alignment: 'center' },
    rateEnd: { displayAs: 'Rate End', maxWidth: '20ch', alignment: 'center' },
    rate: { displayAs: 'Rate', maxWidth: '12ch', alignment: 'right' }
  };

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['reservations']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Property Reservation History
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.loadReservations();
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentColumnLabel());
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentColumnLabel());
    this.applyAgentColumnLabel();
  }

  applyAgentColumnLabel(): void {
    const label = this.terminologyService.labelFor('Agent', this.globalOfficeId);
    this.displayedColumns = {
      ...this.displayedColumns,
      agentCode: { ...this.displayedColumns['agentCode'], displayAs: label }
    };
    this.cdr.markForCheck();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['propertyId'] && !changes['propertyId'].firstChange) {
      this.loadReservations();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion

  //#region Data Load Methods
  loadReservations(): void {
    const propertyId = String(this.propertyId || '').trim();
    this.utilityService.addLoadItem(this.itemsToLoad$, 'reservations');
    this.expandedReservations.clear();
    this.invoicesByReservationId.clear();
    this.rentHistoriesByReservationId.clear();
    this.loadingInvoiceReservationIds.clear();
    this.isAllExpanded = false;

    if (!propertyId) {
      this.reservations = [];
      this.refreshTable();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservations');
      return;
    }

    this.reservationService.getReservationsByPropertyId(propertyId).pipe(
      take(1),
      switchMap(reservations => {
        this.reservations = reservations || [];
        const reservationIds = this.reservations
          .map(reservation => String(reservation.reservationId || '').trim())
          .filter(id => !!id);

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
      next: () => this.refreshTable(),
      error: () => {
        this.reservations = [];
        this.rentHistoriesByReservationId.clear();
        this.refreshTable();
      }
    });
  }
  //#endregion

  //#region Table Methods
  refreshTable(): void {
    const propertyId = String(this.propertyId || '').trim();
    const mapped = this.mappingService.mapReservationList(this.reservations || []);
    const currentReservationId = propertyId
      ? this.mixedMappingService.getReservationData(this.reservations || []).get(propertyId)?.reservationId ?? null
      : null;

    const filtered = mapped
      .filter(reservation => {
        if (this.isHistoricalReservation(reservation.departureDate)) {
          return true;
        }
        if (!currentReservationId) {
          return false;
        }
        return String(reservation.reservationId || '').trim() === currentReservationId;
      })
      .sort((a, b) => this.reservationHistoryDisplayService.compareDepartureDateDesc(a.departureDate, b.departureDate));

    this.tableData = filtered.flatMap(reservation => this.toDisplayRows(reservation));
    this.updateIsAllExpanded();
    this.markViewForCheck();
  }

  toDisplayRows(reservation: ReservationListDisplay): ReservationHistoryDisplayRow[] {
    const reservationId = String(reservation.reservationId || '').trim();
    return this.reservationHistoryDisplayService
      .buildRateHistoryRowsForReservation(reservation, this.rentHistoriesByReservationId)
      .map(row => this.toDisplayRow(reservationId, row));
  }

  toDisplayRow(reservationId: string, row: ReservationHistoryRateRow): ReservationHistoryDisplayRow {
    return {
      ...row,
      expand: reservationId,
      expanded: this.expandedReservations.has(reservationId),
      invoices: this.invoicesByReservationId.get(reservationId) ?? [],
      invoicesLoading: this.loadingInvoiceReservationIds.has(reservationId),
      expandClick: (event, item) => this.toggleExpand(event, item)
    };
  }
  //#endregion

  //#region Expand Methods
  toggleExpand(event: Event, row: ReservationHistoryDisplayRow): void {
    event.stopPropagation();
    const reservationId = String(row.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    if (this.expandedReservations.has(reservationId)) {
      this.expandedReservations.delete(reservationId);
      this.refreshTable();
      return;
    }

    this.expandedReservations.add(reservationId);
    this.refreshTable();
    this.ensureInvoicesLoaded(row);
  }

  toggleExpandAll(expanded: boolean): void {
    this.isAllExpanded = expanded;
    if (!expanded) {
      this.expandedReservations.clear();
      this.refreshTable();
      return;
    }

    this.tableData.forEach(row => {
      const reservationId = String(row.reservationId || '').trim();
      if (!reservationId) {
        return;
      }
      this.expandedReservations.add(reservationId);
      this.ensureInvoicesLoaded(row);
    });
    this.refreshTable();
  }

  updateIsAllExpanded(): void {
    const ids = [...new Set(
      this.tableData
        .map(row => String(row.reservationId || '').trim())
        .filter(id => !!id)
    )];
    this.isAllExpanded = ids.length > 0 && ids.every(id => this.expandedReservations.has(id));
  }
  //#endregion

  //#region Invoice Methods
  ensureInvoicesLoaded(row: ReservationHistoryDisplayRow): void {
    const reservationId = String(row.reservationId || '').trim();
    if (!reservationId || this.invoicesByReservationId.has(reservationId) || this.loadingInvoiceReservationIds.has(reservationId)) {
      return;
    }

    const officeId = Number(row.officeId);
    const officeIds = Number.isFinite(officeId) && officeId > 0 ? [officeId] : [];
    this.loadingInvoiceReservationIds.add(reservationId);
    this.refreshTable();

    this.invoiceService.getInvoicesByReservationId(reservationId, officeIds).pipe(take(1)).subscribe({
      next: invoices => {
        this.invoicesByReservationId.set(reservationId, (invoices || []).map(invoice => this.toInvoiceDisplayRow(invoice)));
        this.loadingInvoiceReservationIds.delete(reservationId);
        this.refreshTable();
      },
      error: () => {
        this.invoicesByReservationId.set(reservationId, []);
        this.loadingInvoiceReservationIds.delete(reservationId);
        this.refreshTable();
      }
    });
  }

  toInvoiceDisplayRow(invoice: InvoiceResponse): InvoiceHistoryDisplayRow {
    const totalAmount = Number(invoice.totalAmount || 0);
    const paidAmount = Number(invoice.paidAmount || 0);
    const dueAmount = totalAmount - paidAmount;
    return {
      invoiceId: invoice.invoiceId,
      invoiceNumber: invoice.invoiceCode || '',
      period: this.formatterService.formatInvoiceListAccountingPeriod(invoice.accountingPeriod),
      invoiceDate: this.formatterService.formatDateString(invoice.invoiceDate),
      dueDate: this.formatterService.formatDateString(invoice.dueDate),
      totalAmount: '$' + this.formatterService.currency(totalAmount),
      paidAmount: '$' + this.formatterService.currency(paidAmount),
      dueAmount: '$' + this.formatterService.currency(dueAmount),
      source: invoice
    };
  }

  getInvoiceColumnNames(): string[] {
    return Object.keys(this.invoiceColumns);
  }
  //#endregion

  //#region Navigation Methods
  goToReservation(row: ReservationListDisplay): void {
    const reservationId = String(row?.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    const queryParams: Record<string, string> = {
      returnTo: 'property-reservation-history'
    };
    const propertyId = String(row.propertyId || this.propertyId || '').trim();
    if (propertyId) {
      queryParams['propertyId'] = propertyId;
    }

    this.router.navigate(['/' + RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId])], {
      queryParams
    });
  }

  goToInvoice(event: Event, invoice: InvoiceHistoryDisplayRow, reservation: ReservationHistoryDisplayRow): void {
    event.stopPropagation();
    const reservationId = String(reservation.reservationId || '').trim();
    const invoiceId = String(invoice.invoiceId || '').trim();
    if (!reservationId || !invoiceId) {
      return;
    }

    const params = [
      'tab=invoices',
      `invoiceId=${encodeURIComponent(invoiceId)}`,
      `reservationId=${encodeURIComponent(reservationId)}`,
      'returnTo=property-reservation-history'
    ];
    const propertyId = String(reservation.propertyId || this.propertyId || '').trim();
    if (propertyId) {
      params.push(`propertyId=${encodeURIComponent(propertyId)}`);
    }
    const officeId = Number(reservation.officeId);
    if (Number.isFinite(officeId) && officeId > 0) {
      params.push(`officeId=${officeId}`);
    }

    const reservationUrl = RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId]);
    this.router.navigateByUrl(`/${reservationUrl}?${params.join('&')}`, {
      state: { prefetchedInvoice: invoice.source }
    });
  }
  //#endregion

  //#region Utility Methods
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

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  //#endregion
}
