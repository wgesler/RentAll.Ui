import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, Subject, Subscription, finalize, forkJoin, map, of, skip, switchMap, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { ContactService } from '../../contacts/services/contact.service';
import { EntityType } from '../../contacts/models/contact-enum';
import { MaintenanceService } from '../../maintenance/services/maintenance.service';
import { ReceiptDraftService } from '../../maintenance/services/receipt-draft.service';
import { UserReceiptDraftNoticeService } from '../../maintenance/services/user-receipt-draft-notice.service';
import { ReceiptService } from '../../maintenance/services/receipt.service';
import { WorkOrderService } from '../../maintenance/services/work-order.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { buildCardNameLookup, isDraftAssignedToUser, isReceiptAssignedToUser } from '../../maintenance/services/user-receipt-draft-match.util';
import { ReceiptResponse } from '../../maintenance/models/receipt.model';
import { ReceiptDraftResponse } from '../../maintenance/models/receipt-draft.model';
import { PropertyService } from '../../properties/services/property.service';
import { ReservationService } from '../../reservations/services/reservation.service';
import { UserGroups } from '../../users/models/user-enums';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { MobileListTableComponent } from '../mobile-list-table/mobile-list-table.component';
import { MobileListRow } from '../mobile-list-table/mobile-list.model';

import { OfficeResponse } from '../../organizations/models/office.model';
@Component({
  standalone: true,
  selector: 'app-mobile-section-list',
  imports: [MaterialModule, MobileListTableComponent],
  templateUrl: './mobile-section-list.component.html',
  styleUrl: './mobile-section-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileSectionListComponent implements OnInit, OnChanges, OnDestroy {
  @Input() sectionPath = '';
  @Input() tabPath = '';

  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  private reservationService = inject(ReservationService);
  private contactService = inject(ContactService);
  private maintenanceService = inject(MaintenanceService);
  private receiptService = inject(ReceiptService);
  private receiptDraftService = inject(ReceiptDraftService);
  private workOrderService = inject(WorkOrderService);
  private globalSelectionService = inject(GlobalSelectionService);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private userReceiptDraftNoticeService = inject(UserReceiptDraftNoticeService);
  private cdr = inject(ChangeDetectorRef);

  rows: MobileListRow[] = [];
  columns: ColumnSet = {};
  showFilter = false;
  selectedOfficeId: number | null = null;
  isSuperAdminUser = false;
  showDrafts = false;
  offices: OfficeResponse[] = [];
  reservationListSubscription?: Subscription;
  propertyListSubscription?: Subscription;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['list']));
  destroy$ = new Subject<void>();

  //#region Mobile-Section-List
  ngOnInit(): void {
    this.isSuperAdminUser = this.authService.hasRole(UserGroups.SuperAdmin);
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.selectedOfficeId = officeId;
      this.markViewForCheck();
    });
    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(() => {
      if (this.authService.isLoggingOut() || !this.authService.getIsLoggedIn()) {
        return;
      }
      this.reloadList();
    });
    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const nextShowDrafts = this.isDraftQueryTrue(params.get('draft'));
      if (nextShowDrafts !== this.showDrafts) {
        this.showDrafts = nextShowDrafts;
        if (this.tabPath === 'receipts') {
          this.reloadList();
        } else {
          this.markViewForCheck();
        }
        return;
      }
      this.showDrafts = nextShowDrafts;
    });
    this.syncDraftModeFromQuery();
    this.loadOffices();
    this.loadList();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['sectionPath'] || changes['tabPath']) && !changes['sectionPath']?.firstChange && !changes['tabPath']?.firstChange) {
      this.reloadList();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  reloadList(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'list');
    this.loadList();
  }

  loadList(): void {
    this.reservationListSubscription?.unsubscribe();
    this.propertyListSubscription?.unsubscribe();
    this.columns = this.getColumns();
    this.showFilter = this.sectionPath === 'properties' || this.sectionPath === 'reservations' || this.sectionPath === 'contacts';
    if (this.sectionPath === 'properties' || this.tabPath === 'inspection' || this.tabPath === 'maintenance') {
      this.loadProperties();
      return;
    }
    if (this.sectionPath === 'reservations') {
      this.loadReservations();
      return;
    }
    if (this.sectionPath === 'contacts') {
      this.loadContacts();
      return;
    }
    if (this.tabPath === 'receipts') {
      this.loadReceipts();
      return;
    }
    if (this.tabPath === 'work-orders') {
      this.loadWorkOrders();
      return;
    }
    this.rows = [];
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list');
    this.markViewForCheck();
  }

  getColumns(): ColumnSet {
    if (this.sectionPath === 'reservations') {
      return {
        property: { displayAs: 'Property', maxWidth: '12ch', wrap: false },
        occupant: { displayAs: 'Occupant', maxWidth: '16ch', wrap: false },
        company: { displayAs: 'Company', maxWidth: '14ch', wrap: false },
        billing: { displayAs: 'Billing', maxWidth: '12ch', wrap: false },
        arrival: { displayAs: 'Arrival', maxWidth: '14ch', wrap: false },
        departure: { displayAs: 'Departure', maxWidth: '14ch', wrap: false }
      };
    }
    if (this.sectionPath === 'contacts') {
      if (this.tabPath === 'owners') {
        return {
          property: { displayAs: 'Property', maxWidth: '12ch', wrap: false },
          contact: { displayAs: 'Contact', maxWidth: '40ch', wrap: false }
        };
      }
      if (this.tabPath === 'companies' || this.tabPath === 'vendors') {
        return {
          contact: { displayAs: 'Contact', maxWidth: '24ch', wrap: false },
          company: { displayAs: 'Company', maxWidth: '24ch', wrap: false }
        };
      }
      return {
        contact: { displayAs: 'Contact', maxWidth: '40ch', wrap: false }
      };
    }
    if (this.tabPath === 'receipts') {
      return {
        amount: { displayAs: 'Amount', maxWidth: '12ch', wrap: false },
        description: { displayAs: 'Description', maxWidth: '40ch', wrap: false }
      };
    }
    if (this.tabPath === 'work-orders') {
      return {
        property: { displayAs: 'Property', maxWidth: '12ch', wrap: false },
        title: { displayAs: 'Title', maxWidth: '40ch', wrap: false }
      };
    }
    if (this.sectionPath === 'properties') {
      const propertyColumns: ColumnSet = {
        property: { displayAs: 'Property', maxWidth: '12ch', wrap: false },
        externalRefNo: { displayAs: 'Ref No', maxWidth: '14ch', wrap: false },
        contact: { displayAs: 'Owner/Vendor', maxWidth: '25ch', wrap: false },
        status: { displayAs: 'Status', maxWidth: '15ch', wrap: false },
        beds: { displayAs: 'Beds', maxWidth: '10ch', wrap: false },
        baths: { displayAs: 'Baths', maxWidth: '10ch', wrap: false },
        accom: { displayAs: 'Accom', maxWidth: '10ch', wrap: false },
        level: { displayAs: 'Level', maxWidth: '10ch', wrap: false },
        sqft: { displayAs: 'Sq Ft', maxWidth: '15ch', wrap: false },
        lease: { displayAs: 'Lease', maxWidth: '18ch', wrap: false },
        type: { displayAs: 'Type', maxWidth: '13ch', wrap: false },
        rate: { displayAs: 'Rate', maxWidth: '15ch', wrap: false }
      };
      if (!this.officeUsesExternalRefNo()) {
        delete propertyColumns['externalRefNo'];
      }
      return propertyColumns;
    }
    return {
      property: { displayAs: 'Property', maxWidth: '12ch', wrap: false }
    };
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  get showReceiptAttentionColumn(): boolean {
    return this.tabPath === 'receipts';
  }

  get rowsClickable(): boolean {
    if (this.sectionPath === 'maintenance' && (this.tabPath === 'receipts' || this.tabPath === 'work-orders')) {
      return true;
    }
    return this.sectionPath === 'contacts'
      || this.sectionPath === 'reservations'
      || this.sectionPath === 'properties'
      || this.sectionPath === 'maintenance';
  }

  addReceipt(): void {
    void this.router.navigate(
      ['/mobile', 'maintenance', 'receipts', 'new'],
      { queryParams: this.showDrafts ? { draft: 'true' } : undefined }
    );
  }

  onShowDraftsToggle(checked: boolean): void {
    if (checked === this.showDrafts) {
      return;
    }
    void this.router.navigate(['/mobile', 'maintenance', 'receipts'], {
      queryParams: checked ? { draft: 'true' } : { draft: null },
      replaceUrl: true
    });
  }

  addWorkOrder(): void {
    void this.router.navigate(['/mobile', 'maintenance', 'work-orders', 'new']);
  }

  onRowClick(row: MobileListRow): void {
    if (!row.id) {
      return;
    }
    if (this.sectionPath === 'maintenance' && this.tabPath === 'receipts') {
      if (this.showDrafts) {
        void this.router.navigate(['/mobile', this.sectionPath, this.tabPath, 'new'], {
          queryParams: { receiptDraftId: row.id, draft: 'true' }
        });
        return;
      }
      void this.router.navigate(['/mobile', this.sectionPath, this.tabPath, row.id]);
      return;
    }
    if (this.sectionPath === 'maintenance' && this.tabPath === 'work-orders') {
      void this.router.navigate(['/mobile', this.sectionPath, this.tabPath, row.id]);
      return;
    }
    if (this.sectionPath !== 'contacts' && this.sectionPath !== 'reservations' && this.sectionPath !== 'properties' && this.sectionPath !== 'maintenance') {
      return;
    }
    if (this.sectionPath === 'maintenance' && this.tabPath !== 'inspection' && this.tabPath !== 'maintenance') {
      return;
    }
    if (this.sectionPath === 'properties') {
      this.router.navigate(['/mobile', 'properties', row.id, 'property']);
      return;
    }
    if (this.tabPath) {
      this.router.navigate(['/mobile', this.sectionPath, this.tabPath, row.id]);
      return;
    }
    this.router.navigate(['/mobile', this.sectionPath, row.id]);
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    if (!organizationId) {
      return;
    }
    this.officeService.ensureOfficesLoaded(organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          if (this.sectionPath === 'properties') {
            this.columns = this.getColumns();
            this.markViewForCheck();
          }
        });
      }
    });
  }

  /** Same rule as the desktop property list: the selected office's setting, or any office when all offices are shown. */
  officeUsesExternalRefNo(): boolean {
    if (this.selectedOfficeId != null && this.selectedOfficeId > 0) {
      return !!this.offices.find(office => office.officeId === this.selectedOfficeId)?.useExternalRefNo;
    }
    return this.offices.some(office => !!office.useExternalRefNo);
  }

  loadProperties(): void {
    const userId = this.authService.getUser()?.userId?.trim() ?? '';
    if (!userId) {
      this.rows = [];
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list');
      this.markViewForCheck();
      return;
    }
    if (this.sectionPath === 'maintenance' && (this.tabPath === 'inspection' || this.tabPath === 'maintenance')) {
      this.maintenanceService.getMaintenanceList().pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))).subscribe({
        next: rows => {
          this.rows = (rows || []).filter(row => this.mappingService.matchesMobileOfficeScope(row.officeId, this.selectedOfficeId)).map(row => this.mappingService.mapMobileMaintenanceListDisplay(row));
          this.markViewForCheck();
        },
        error: () => {
          this.rows = [];
          this.markViewForCheck();
        }
      });
      return;
    }
    this.propertyService.ensurePropertySelectionListLoaded(userId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))).subscribe({
      next: () => {
        this.propertyListSubscription = this.propertyService.getAllPropertySelectionList(userId).pipe(takeUntil(this.destroy$)).subscribe(properties => {
          this.rows = this.mappingService.mapPropertyListRows(properties || []).filter(property => property.isActive !== false && this.mappingService.matchesMobileOfficeScope(property.officeId, this.selectedOfficeId)).map(property => this.mappingService.mapMobilePropertyListRowDisplay(property));
          this.markViewForCheck();
        });
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
    });
  }

  loadReservations(): void {
    const range = this.reservationService.getDefaultReservationListDateRange();
    this.reservationService.ensureReservationListLoaded(range.startDate, range.endDate).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))).subscribe({
      next: () => {
        this.reservationListSubscription = this.reservationService.getAllReservationList(range.startDate, range.endDate).pipe(takeUntil(this.destroy$)).subscribe(reservations => {
          this.rows = this.mappingService.mapReservationList(reservations || []).filter(reservation => reservation.isActive !== false && this.mappingService.matchesMobileOfficeScope(reservation.officeId, this.selectedOfficeId)).map(reservation => this.mappingService.mapMobileReservationListDisplay(reservation));
          this.markViewForCheck();
        });
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
    });
  }

  loadContacts(): void {
    const entityTypeId = this.getContactEntityType();
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.rows = this.mappingService.mapContacts(contacts || []).filter(contact => contact.isActive !== false && contact.entityTypeId === entityTypeId && this.mappingService.matchesMobileContactOfficeScope(contact, this.selectedOfficeId, this.isSuperAdminUser)).map(contact => this.mappingService.mapMobileContactListDisplay(contact));
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list');
          this.markViewForCheck();
        });
      },
      error: () => {
        this.rows = [];
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list');
        this.markViewForCheck();
      }
    });
  }

  loadReceipts(): void {
    if (this.showDrafts) {
      this.loadReceiptDrafts();
      return;
    }

    forkJoin({
      receipts: this.receiptService.getReceipts().pipe(take(1)),
      accountingOffices: this.loadAccountingOffices()
    }).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))).subscribe({
      next: ({ receipts, accountingOffices }) => {
        const cardNameByBankCardId = buildCardNameLookup(accountingOffices);
        const user = this.authService.getUser();
        this.rows = (receipts || [])
          .filter(receipt => receipt.isActive !== false && this.mappingService.matchesMobileOfficeScope(receipt.officeId, this.selectedOfficeId))
          .map(receipt => this.mapMobileReceiptRow(receipt, user, cardNameByBankCardId));
        this.markViewForCheck();
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
    });
  }

  loadReceiptDrafts(): void {
    this.resolveReceiptDraftOfficeIds().pipe(
      take(1),
      switchMap(officeIds => {
        if (officeIds.length === 0) {
          return of({ drafts: [] as ReceiptDraftResponse[], accountingOffices: [] });
        }

        return forkJoin({
          drafts: this.receiptDraftService.searchReceiptDrafts({
            officeIds,
            includePromoted: false
          }).pipe(take(1)),
          accountingOffices: this.loadAccountingOffices()
        });
      }),
      take(1),
      finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))
    ).subscribe({
      next: ({ drafts, accountingOffices }) => {
        const cardNameByBankCardId = buildCardNameLookup(accountingOffices);
        const user = this.authService.getUser();
        this.rows = (drafts || [])
          .filter(draft => draft.isActive !== false)
          .map(draft => this.mapMobileReceiptDraftRow(draft, user, cardNameByBankCardId));
        this.markViewForCheck();
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
    });
  }

  loadAccountingOffices() {
    return this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1));
  }

  mapMobileReceiptRow(
    receipt: ReceiptResponse,
    user: { userId?: string | null; firstName?: string | null; lastName?: string | null } | null | undefined,
    cardNameByBankCardId: Map<number, string>
  ): MobileListRow {
    const row = this.mappingService.mapMobileReceiptListDisplay(receipt);
    if (user && isReceiptAssignedToUser(receipt, user, cardNameByBankCardId)) {
      row['attentionDot'] = '1';
    }
    return row;
  }

  mapMobileReceiptDraftRow(
    draft: ReceiptDraftResponse,
    user: { userId?: string | null; firstName?: string | null; lastName?: string | null } | null | undefined,
    cardNameByBankCardId: Map<number, string>
  ): MobileListRow {
    const row = this.mappingService.mapMobileReceiptDraftListDisplay(draft);
    if (user && isDraftAssignedToUser(draft, user, cardNameByBankCardId)) {
      row['attentionDot'] = '1';
    }
    return row;
  }

  resolveReceiptDraftOfficeIds() {
    if (this.selectedOfficeId && this.selectedOfficeId > 0) {
      return of([this.selectedOfficeId]);
    }

    const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    if (!organizationId) {
      return of<number[]>([]);
    }

    return this.officeService.ensureOfficesLoaded(organizationId).pipe(
      map(offices => (offices || []).map(office => office.officeId).filter(id => id > 0))
    );
  }

  syncDraftModeFromQuery(): void {
    this.showDrafts = this.userReceiptDraftNoticeService.consumeOpenReceiptsDrafts()
      || this.isDraftQueryTrue(this.route.snapshot.queryParamMap.get('drafts') || this.route.snapshot.queryParamMap.get('draft'));
  }

  isDraftQueryTrue(value: string | null | undefined): boolean {
    const normalized = (value || '').trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }

  loadWorkOrders(): void {
    this.workOrderService.getWorkOrders(null, null).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'list'))).subscribe({
      next: workOrders => {
        this.rows = (workOrders || []).filter(workOrder => workOrder.isActive !== false && this.mappingService.matchesMobileOfficeScope(workOrder.officeId, this.selectedOfficeId)).map(workOrder => this.mappingService.mapMobileWorkOrderListDisplay(workOrder));
        this.markViewForCheck();
      },
      error: () => {
        this.rows = [];
        this.markViewForCheck();
      }
    });
  }

  getContactEntityType(): number {
    if (this.tabPath === 'companies') {
      return EntityType.Company;
    }
    if (this.tabPath === 'owners') {
      return EntityType.Owner;
    }
    if (this.tabPath === 'vendors') {
      return EntityType.Vendor;
    }
    return EntityType.Tenant;
  }
  //#endregion
}
