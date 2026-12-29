import { CommonModule } from "@angular/common";
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, HostListener, Input, NgZone, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { MatMenuTrigger } from '@angular/material/menu';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import {BehaviorSubject, Subject, Subscription, filter, finalize, skip, take, takeUntil} from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { AuthService } from '../../../services/auth.service';
import { EntityType } from '../../contacts/models/contact-enum';
import { ContactService } from '../../contacts/services/contact.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { AddAlertDialogComponent } from '../../shared/modals/add-alert-dialog/add-alert-dialog.component';
import { AddAlertDialogData } from '../../shared/models/dialog.model';
import { PropertyCalendarTesterDialogComponent } from '../../shared/modals/property-calendar-tester-dialog/property-calendar-tester-dialog.component';
import { CalendarUrlResponse, PropertyCalendarUrlDialogData } from '../models/property-calendar';
import { PropertyLeaseType, getPropertyStatuses, getPropertyLeaseType } from '../models/property-enums';
import { PropertySelectionResponse } from '../models/property-selection.model';
import { PropertySortService } from '../services/property-sort.service';
import { PropertyListDisplay, PropertyListDisplayRow, PropertyListResponse, comparePropertyCodes, comparePropertyCodesText } from '../models/property.model';
import { PropertyCalendarUrlDialogComponent } from '../property-calendar-url-dialog/property-calendar-url-dialog.component';
import { PropertySelectionFilterService } from '../services/property-selection-filter.service';
import { PropertyListingShareService } from '../services/property-listing-share.service';
import { PropertyService } from '../services/property.service';
import { PartnerService } from '../../partners/services/partner.service';
import { PropertyListFilterIndex, PropertyListFilterToggleValue, getPropertyListFilterLabel, getPropertyListFilterMaxIndex, isPropertyListAllFilterIndex, isPropertyListPartnersFilterIndex } from '../../reservations/models/property-filter-model';

@Component({
    standalone: true,
    selector: 'app-property-list',
    templateUrl: './property-list.component.html',
    styleUrls: ['./property-list.component.scss'],
    imports: [CommonModule, MaterialModule, FormsModule, DataTableComponent, DataTableFilterActionsDirective],
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class PropertyListComponent implements OnInit, OnDestroy, OnChanges {
  @Input() officeId: number | null = null;
  @Output() officeIdChange = new EventEmitter<number | null>();
  @ViewChild('propertyListContextMenuTrigger') propertyListContextMenuTrigger?: MatMenuTrigger;

  private propertyService = inject(PropertyService);
  private propertySortService = inject(PropertySortService);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  private mappingService = inject(MappingService);
  private authService = inject(AuthService);
  private contactService = inject(ContactService);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private route = inject(ActivatedRoute);
  private utilityService = inject(UtilityService);
  private dialog = inject(MatDialog);
  private ngZone = inject(NgZone);
  private propertySelectionFilterService = inject(PropertySelectionFilterService);
  private propertyListingShareService = inject(PropertyListingShareService);
  private partnerService = inject(PartnerService);
  private cdr = inject(ChangeDetectorRef);
  
  globalOfficeId: number | null = null;
  contacts: ContactResponse[] = [];
  panelOpenState: boolean = true;
  propertyListFilterIndex: PropertyListFilterToggleValue = PropertyListFilterIndex.Active;
  hasPartnerIntegration = false;
  allProperties: PropertyListDisplayRow[] = [];
  propertyListSubscription?: Subscription;
  partnerProperties: PropertyListDisplayRow[] | null = null;
  propertiesDisplay: PropertyListDisplayRow[] = [];

  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  lastNavigationUrl = '';
  officeScopeResolved = false;
  selectedOffice: OfficeResponse | null = null;
  showOfficeDropdown: boolean = false;
  pageOfficeId: number | null = null;
  initialOfficeScopeApplied = false;
  user: any;
  isAdmin = false;
  userId: string = '';
  organizationId: string = '';
  propertiesFiltered = false;
  isCompactView = false;
  canEditIsActiveCheckbox = false;
  selectedPropertyIds = new Set<string>();
  contextMenuPosition = { x: 0, y: 0 };

  compactViewportWidth = 1024;
  propertyStatuses = getPropertyStatuses();
  propertyStatusLabels = this.propertyStatuses.map(status => status.label);
  propertyStatusByLabel = new Map(this.propertyStatuses.map(status => [status.label, status.value]));

  fullPropertiesDisplayedColumns: ColumnSet = {
    'propertyCode': { displayAs: 'Code', maxWidth: '16ch', sortType: 'text', wrap: false },
    'externalRefNo': { displayAs: 'Ref No', maxWidth: '14ch', sortType: 'natural', wrap: false },
    'contactName': { displayAs: 'Owner/Vendor', maxWidth: '25ch', wrap: false },
    'propertyStatusDropdown': { displayAs: 'Status', wrap: false, maxWidth: '15ch', sort: true, options: this.propertyStatusLabels },
    'bedrooms': { displayAs: 'Beds', wrap: false , maxWidth: '10ch', alignment: 'center'},
    'bathrooms': { displayAs: 'Baths', wrap: false , maxWidth: '10ch', alignment: 'center'},
    'accommodates': { displayAs: 'Accom', wrap: false , maxWidth: '10ch', alignment: 'center'},
    'unitLevel': { displayAs: 'Level', wrap: false , maxWidth: '10ch', alignment: 'center'},
    'squareFeet': { displayAs: 'Sq Ft', wrap: false, maxWidth: '15ch', alignment: 'center'},
    'propertyLeaseType': { displayAs: 'Lease', wrap: false, maxWidth: '18ch' },
    'propertyType': { displayAs: 'Type', maxWidth: '13ch', wrap: false },
    'rateDisplay': { displayAs: 'Rate', wrap: false, maxWidth: '15ch', alignment: 'center'},
    'isActive': { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '15ch' }
  };
  compactPropertiesDisplayedColumns: ColumnSet = {
    'propertyCode': { displayAs: '', maxWidth: '16ch', sortType: 'text', wrap: false }
  };
  propertiesDisplayedColumns: ColumnSet = this.fullPropertiesDisplayedColumns;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['properties', 'officeScope']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Property-List
  ngOnInit(): void {
    this.loadContacts();
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.updateDisplayedColumns();
    this.user = this.authService.getUser();
    this.isAdmin = this.authService.isAdmin();
    this.setIsActiveCheckboxEditability();
    this.userId = this.user?.userId || '';
    this.organizationId = this.user?.organizationId?.trim() ?? '';
    this.hasPartnerIntegration = this.authService.hasPartnerIntegrationAccess();
    this.pageOfficeId = this.globalOfficeId;

    const officeIdParam = this.route.snapshot.queryParams['officeId'];
    if (officeIdParam != null && String(officeIdParam).trim() !== '') {
      const parsedOfficeId = parseInt(String(officeIdParam), 10);
      if (!Number.isNaN(parsedOfficeId)) {
        this.pageOfficeId = parsedOfficeId;
      }
    }

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.applyOfficeFromGlobal(officeId);
      this.markViewForCheck();
    });

    this.loadOffices();

    this.propertySelectionFilterService.propertiesFiltered$.pipe(takeUntil(this.destroy$)).subscribe((v) => {
      this.propertiesFiltered = v;
      this.markViewForCheck();
    });

    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd),takeUntil(this.destroy$)).subscribe(e => {
      const path = e.urlAfterRedirects.split('?')[0];
      if (/\/properties$/.test(path) && this.lastNavigationUrl.includes('/selection')) {
        this.getProperties();
      }
      this.lastNavigationUrl = path;
      this.markViewForCheck();
    });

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

  getProperties(): void {
    if (!this.itemsToLoad$.value.has('properties')) return;
    this.propertyListSubscription?.unsubscribe();
    this.isServiceError = false;
    if (!this.userId) {
      this.allProperties = [];
      this.applyFilters();
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties');
      return;
    }

    this.propertyService.ensurePropertySelectionListLoaded(this.userId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'properties'))).subscribe({
      next: () => {
        this.propertyListSubscription = this.propertyService.getAllPropertySelectionList(this.userId).pipe(takeUntil(this.destroy$)).subscribe((properties) => {
          const mappedRows = this.mappingService.mapPropertyListRows(properties || []);
          this.allProperties = this.applyPropertyContactDisplayNames(
            mappedRows.map(row => ({
              ...row,
              propertyLeaseType: this.getPropertyLeaseTypeListLabel(row.propertyLeaseTypeId)
            }))
          );
          const validPropertyIds = new Set(this.allProperties.map(property => property.propertyId));
          this.selectedPropertyIds.forEach(propertyId => {
            if (!validPropertyIds.has(propertyId)) {
              this.selectedPropertyIds.delete(propertyId);
            }
          });
          this.applyFilters();
          this.markViewForCheck();
        });
      },
      error: (_err: HttpErrorResponse) => {
        this.isServiceError = true;
        this.allProperties = [];
        this.propertiesDisplay = [];
        this.markViewForCheck();
      }
    });
  }

  addProperty(): void {
    const url = RouterUrl.replaceTokens(RouterUrl.Property, ['new']);
    const queryParams: Record<string, string | number> = {};
    if (this.selectedOffice) {
      queryParams['officeId'] = this.selectedOffice.officeId;
    }
    this.router.navigate([url], { queryParams });
  }

  openAddAlertDialog(): void {
    const dialogData: AddAlertDialogData = {
      officeId: this.selectedOffice?.officeId ?? null,
      source: 'property'
    };
    this.dialog.open(AddAlertDialogComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '95vh',
      panelClass: 'add-alert-dialog-panel',
      data: dialogData
    });
  }
    
  copyProperty(event: PropertyListDisplay): void {
    const url = RouterUrl.replaceTokens(RouterUrl.Property, ['new']);
    this.router.navigate([url], { queryParams: { copyFrom: event.propertyId } });
  }

  copyPropertyListingLink(event: PropertyListDisplay): void {
    const propertyId = String(event?.propertyId || '').trim();
    if (!propertyId) {
      this.toastr.error('The listing link could not be created. Please try again later, or contact your administrator.', CommonMessage.Error);
      return;
    }

    this.propertyListingShareService.copyPublicListingUrl(this.propertyListingShareService.createPropertyShareLink(propertyId)).then(copied => {
      if (copied) {
        this.toastr.success('Listing link copied to clipboard.', CommonMessage.Success);
        return;
      }
      this.toastr.error('The listing link could not be copied. Please try again.', CommonMessage.Error);
    }, () => {
      this.toastr.error('The listing link could not be created. Please try again later, or contact your administrator.', CommonMessage.Error);
    });
  }

  deleteProperty(property: PropertyListDisplay): void {
    this.propertyService.deleteProperty(property.propertyId).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Property deleted successfully', CommonMessage.Success);
        this.allProperties = this.allProperties.filter(p => p.propertyId !== property.propertyId);
        this.selectedPropertyIds.delete(property.propertyId);
        this.applyFilters();
        this.markViewForCheck();
      },
      error: () => {}
    });
  }
  //#endregion
  
  //#region Form Response Methods
  goToProperty(event: PropertyListDisplay): void {
    this.ngZone.run(() => {
      this.router.navigate(
        [RouterUrl.replaceTokens(RouterUrl.Property, [event.propertyId])],
        { queryParams: { section: 'basic', returnTo: 'property-list' } }
      );
    });
  }

  onPropertyRowClick(payload: { rowItem: PropertyListDisplayRow; mouseEvent: MouseEvent }): void {
    const rowItem = payload?.rowItem;
    const mouseEvent = payload?.mouseEvent;
    if (!rowItem?.propertyId) {
      return;
    }

    if (mouseEvent?.shiftKey) {
      mouseEvent.preventDefault();
      this.togglePropertySelection(rowItem.propertyId);
      return;
    }

    this.goToProperty(rowItem);
  }

  onPropertyRowContextMenu(payload: { rowItem: PropertyListDisplayRow; mouseEvent: MouseEvent }): void {
    if (!payload?.rowItem?.propertyId || this.selectedPropertyIds.size === 0) {
      return;
    }

    const mouseEvent = payload.mouseEvent;
    mouseEvent.preventDefault();
    mouseEvent.stopPropagation();
    this.contextMenuPosition = { x: mouseEvent.clientX, y: mouseEvent.clientY };
    this.propertyListContextMenuTrigger?.closeMenu();
    this.propertyListContextMenuTrigger?.openMenu();
  }

  createQuoteFromSelection(): void {
    const selectedIds = Array.from(this.selectedPropertyIds);
    if (selectedIds.length === 0) {
      return;
    }

    this.router.navigateByUrl(`${RouterUrl.QuoteCreate}?propertyIds=${selectedIds.join(',')}&returnTo=property-list`);
  }

  goToContact(event: PropertyListDisplay): void {
    if (event.owner1Id) {
      this.ngZone.run(() => {
        this.router.navigate(
          [RouterUrl.replaceTokens(RouterUrl.Contact, [event.owner1Id])],
          { queryParams: { returnUrl: this.router.url } }
        );
      });
    }
  }

  goToPropertySelection(): void {
    if (!this.userId) {
      this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, { state: { source: 'property-list' } });
      return;
    }
    this.propertyService.getPropertySelection(this.userId).pipe(take(1)).subscribe({
      next: (selection: PropertySelectionResponse) => {
        this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, { state: { source: 'property-list', selection } });
      },
      error: () => {
        this.router.navigateByUrl(RouterUrl.ReservationBoardSelection, { state: { source: 'property-list' } });
      }
    });
  }

  goToPropertyCalendarTester(): void {
    this.dialog.open(PropertyCalendarTesterDialogComponent, {
      width: '95vw',
      maxWidth: '1200px',
      maxHeight: '95vh',
      autoFocus: true,
      restoreFocus: true
    });
  }

  openPropertyCalendar(property: PropertyListDisplay): void {
    this.propertyService.getPropertyCalendarUrl(property.propertyId).pipe(take(1)).subscribe({
      next: (response: CalendarUrlResponse) => {
        if (!response?.subscriptionUrl) {
          this.toastr.error('The calendar link could not be created. Please try again later, or contact your administrator.', CommonMessage.ServiceError);
          return;
        }

        this.showPropertyCalendarUrlDialog(
          property.propertyCode,
          response.subscriptionUrl,
          response as unknown as Record<string, unknown>
        );
      },
      error: () => {}
    });
  }

showPropertyCalendarUrlDialog(
    propertyCode: string,
    subscriptionUrl: string,
    calendarLinkResponse: Record<string, unknown>
  ): void {
    const dialogConfig: MatDialogConfig<PropertyCalendarUrlDialogData> = {
      width: '700px',
      autoFocus: true,
      restoreFocus: true,
      disableClose: false,
      hasBackdrop: true,
      data: {
        propertyCode,
        subscriptionUrl,
        calendarLinkResponse
      }
    };

    this.dialog.open(PropertyCalendarUrlDialogComponent, dialogConfig);
  }
    
  onPropertyCheckboxChange(event: PropertyListDisplayRow): void {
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

    this.applyPropertyIsActiveValue(event.propertyId, nextValue);

    void this.propertyService.updateModifiedProperty(event.propertyId, { isActive: nextValue }).then(() => {
      this.toastr.success('Property updated.', CommonMessage.Success);
    }).catch(() => {
      this.applyPropertyIsActiveValue(event.propertyId, previousValue);
      this.toastr.error('The property could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
      this.markViewForCheck();
    }).finally(() => {
      this.applyFilters();
      this.markViewForCheck();
    });
  }
  //#endregion

  //#region Filter Methods
  get propertyListFilterMaxIndex(): PropertyListFilterToggleValue {
    return getPropertyListFilterMaxIndex(this.hasPartnerIntegration);
  }

  get propertyListFilterLabel(): string {
    return getPropertyListFilterLabel(this.propertyListFilterIndex, this.hasPartnerIntegration);
  }

  get isAllFilterSelected(): boolean {
    return isPropertyListAllFilterIndex(this.propertyListFilterIndex, this.hasPartnerIntegration);
  }

  onPropertyListFilterTrackClick(event: MouseEvent): void {
    const track = (event.currentTarget as HTMLElement).querySelector('.five-way-toggle__track');
    if (!(track instanceof HTMLElement)) {
      return;
    }
    this.setPropertyListFilterIndex(this.resolvePropertyListFilterIndexFromTrackClick(track, event.clientX));
  }

  onPropertyListFilterKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.setPropertyListFilterIndex(this.clampPropertyListFilterIndex(this.propertyListFilterIndex - 1));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.setPropertyListFilterIndex(this.clampPropertyListFilterIndex(this.propertyListFilterIndex + 1));
    }
  }

  resolvePropertyListFilterIndexFromTrackClick(track: HTMLElement, clientX: number): PropertyListFilterToggleValue {
    const rect = track.getBoundingClientRect();
    const stepCount = this.propertyListFilterMaxIndex + 1;
    const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const index = Math.min(stepCount - 1, Math.max(0, Math.floor(ratio * stepCount)));
    return this.clampPropertyListFilterIndex(index);
  }

  clampPropertyListFilterIndex(index: number): PropertyListFilterToggleValue {
    return Math.max(0, Math.min(this.propertyListFilterMaxIndex, index)) as PropertyListFilterToggleValue;
  }

  setPropertyListFilterIndex(index: PropertyListFilterToggleValue): void {
    const nextIndex = this.clampPropertyListFilterIndex(index);
    if (nextIndex === this.propertyListFilterIndex) {
      return;
    }
    this.propertyListFilterIndex = nextIndex;
    if (isPropertyListPartnersFilterIndex(nextIndex, this.hasPartnerIntegration) || this.isAllFilterSelected) {
      this.ensurePartnerPropertiesThen(() => this.applyFilters());
      this.markViewForCheck();
      return;
    }
    this.applyFilters();
    this.markViewForCheck();
  }

  ensurePartnerPropertiesThen(onReady: () => void): void {
    if (!this.hasPartnerIntegration) {
      this.partnerProperties = this.partnerProperties ?? [];
      onReady();
      return;
    }
    if (this.partnerProperties !== null) {
      onReady();
      return;
    }
    if (!this.userId) {
      this.partnerProperties = [];
      onReady();
      return;
    }
    this.partnerService.getActivePropertiesBySelectionCriteria(this.userId).pipe(take(1)).subscribe({
      next: (properties) => {
        this.partnerProperties = this.mapListRows(properties || []);
        onReady();
        this.markViewForCheck();
      },
      error: () => {
        this.partnerProperties = [];
        onReady();
        this.markViewForCheck();
      }
    });
  }

  mapListRows(properties: PropertyListResponse[]): PropertyListDisplayRow[] {
    return this.mappingService.mapPropertyListRows(properties || []).map(row => ({
      ...row,
      propertyLeaseType: this.getPropertyLeaseTypeListLabel(row.propertyLeaseTypeId)
    }));
  }

  applyFilters(): void {
    if (!this.officeScopeResolved) {
      return;
    }
    this.applyPropertyCodeSortPreference();

    const officeScoped = (rows: PropertyListDisplayRow[]) => this.selectedOffice
      ? rows.filter(property => property.officeId === this.selectedOffice.officeId)
      : rows;
    const standard = officeScoped(this.allProperties);
    const partners = this.partnerProperties ?? [];
    const isActive = (property: PropertyListDisplayRow) => this.mappingService.toBooleanValue(property.isActive);

    let filtered: PropertyListDisplayRow[];
    if (this.propertyListFilterIndex === PropertyListFilterIndex.Active) {
      filtered = standard.filter(property => isActive(property));
    } else if (this.propertyListFilterIndex === PropertyListFilterIndex.Inactive) {
      filtered = standard.filter(property => !isActive(property));
    } else if (isPropertyListPartnersFilterIndex(this.propertyListFilterIndex, this.hasPartnerIntegration)) {
      filtered = partners.filter(property => isActive(property));
    } else if (this.isAllFilterSelected) {
      const byId = new Map<string, PropertyListDisplayRow>();
      [...standard.filter(property => isActive(property)), ...partners.filter(property => isActive(property))]
        .forEach(property => byId.set(property.propertyId, property));
      filtered = Array.from(byId.values());
    } else {
      filtered = standard.filter(property => isActive(property));
    }

    filtered.forEach(property => {
      (property as PropertyListDisplayRow & { rowActive?: boolean }).rowActive = this.selectedPropertyIds.has(property.propertyId);
    });
    const compareCodes = this.usesCodeSort() ? comparePropertyCodes : comparePropertyCodesText;
    filtered.sort((left, right) => compareCodes(left.propertyCode, right.propertyCode));
    this.propertiesDisplay = [...filtered];
  }
  //#endregion

  //#region Contact Display Methods
  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
          if (this.allProperties.length > 0) {
            this.allProperties = this.applyPropertyContactDisplayNames(this.allProperties);
            this.applyFilters();
            this.markViewForCheck();
          }
        });
      }
    });
  }

  getPropertyLeaseTypeListLabel(propertyLeaseTypeId: number): string {
    if (Number(propertyLeaseTypeId) === PropertyLeaseType.PropertyManagement) {
      return 'Management';
    }

    return getPropertyLeaseType(propertyLeaseTypeId);
  }

  applyPropertyContactDisplayNames(rows: PropertyListDisplayRow[]): PropertyListDisplayRow[] {
    const vendorContactsById = new Map(
      this.contacts
        .filter(contact => contact.entityTypeId === EntityType.Vendor)
        .map(contact => [this.utilityService.normalizeId(contact.contactId), contact])
    );

    return rows.map(row => {
      const leaseTypeId = Number(row.propertyLeaseTypeId);
      const isVendorLeaseType = leaseTypeId === PropertyLeaseType.Direct || leaseTypeId === PropertyLeaseType.ThirdParty;
      if (!isVendorLeaseType) {
        return row;
      }

      const vendor = vendorContactsById.get(this.utilityService.normalizeId(row.vendorId));
      if (!vendor) {
        return row;
      }

      const vendorLabel = this.utilityService.getVendorDropdownLabel(vendor);
      return vendorLabel ? { ...row, contactName: vendorLabel } : row;
    });
  }
  //#endregion

  //#region Office Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1), finalize(() => {
    })).subscribe({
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
          this.getProperties();
          this.markViewForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.availableOffices = [];
        this.applyPageOfficeScope(this.pageOfficeId);
        this.getProperties();
        this.markViewForCheck();
      }
    });
  }

  onOfficeChange(): void {
    this.pageOfficeId = this.selectedOffice?.officeId ?? null;
    if (this.selectedOffice) {
      this.officeIdChange.emit(this.selectedOffice.officeId);
    } else {
      this.officeIdChange.emit(null);
    }

    const queryParams: Record<string, string | null> = {};
    if (this.selectedOffice) {
      queryParams['officeId'] = this.selectedOffice.officeId.toString();
    } else {
      queryParams['officeId'] = null;
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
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

  /** Page-level office filter; does not update global selection. */
  applyPageOfficeScope(officeId: number | null): void {
    this.pageOfficeId = officeId;
    const explicitFromParent = this.officeId;
    const officeIdToUse = explicitFromParent != null && explicitFromParent !== undefined
      ? explicitFromParent
      : officeId;
    this.resolveOfficeScope(officeIdToUse, false);
    this.updateDisplayedColumns();
  }
  //#endregion

  //#region Property Status Methods
  onPropertyStatusChange(event: PropertyListDisplayRow): void {
    const selectedLabel = event.propertyStatusDropdown?.value ?? '';
    const selectedStatusId = this.propertyStatusByLabel.get(selectedLabel);
    const previousStatusId = event.propertyStatusId;
    const previousLabel = event.propertyStatusText;

    if (selectedStatusId === undefined) {
      event.propertyStatusDropdown = this.buildStatusDropdownCell(previousLabel);
      return;
    }

    if (selectedStatusId === previousStatusId) {
      return;
    }

    event.propertyStatusDropdown = this.buildStatusDropdownCell(selectedLabel, false);

    void this.propertyService.updateModifiedProperty(event.propertyId, { propertyStatusId: selectedStatusId }).then(() => {
      this.updatePropertyStatusDisplay(event.propertyId, selectedStatusId, selectedLabel);
      this.toastr.success('Property status updated.', CommonMessage.Success);
      this.markViewForCheck();
    }).catch(() => {
      this.updatePropertyStatusDisplay(event.propertyId, previousStatusId, previousLabel);
      this.toastr.error('The property status could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
      this.markViewForCheck();
    }).finally(() => {
      event.propertyStatusDropdown = this.buildStatusDropdownCell(event.propertyStatusText);
      this.markViewForCheck();
    });
  }

  buildStatusDropdownCell(label: string, isOverridable: boolean = true): PropertyListDisplayRow['propertyStatusDropdown'] {
    return {
      value: label,
      isOverridable,
      toString: () => label
    };
  }

  updatePropertyStatusDisplay(propertyId: string, propertyStatusId: number, propertyStatusText: string): void {
    for (const property of this.allProperties) {
      if (property.propertyId === propertyId) {
        property.propertyStatusId = propertyStatusId;
        property.propertyStatusText = propertyStatusText;
        property.propertyStatusDropdown = this.buildStatusDropdownCell(propertyStatusText);
        break;
      }
    }
    this.applyFilters();
  }

  applyPropertyIsActiveValue(propertyId: string, isActive: boolean): void {
    for (const property of this.allProperties) {
      if (property.propertyId === propertyId) {
        property.isActive = isActive;
        break;
      }
    }
    this.applyFilters();
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updateDisplayedColumns();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (event.shiftKey || this.selectedPropertyIds.size === 0) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target?.closest('.mat-mdc-menu-panel') || target?.closest('.property-list-context-menu-anchor')) {
      return;
    }

    this.selectedPropertyIds.clear();
    this.applyFilters();
  }

  togglePropertySelection(propertyId: string): void {
    if (!propertyId) {
      return;
    }

    if (this.selectedPropertyIds.has(propertyId)) {
      this.selectedPropertyIds.delete(propertyId);
    } else {
      this.selectedPropertyIds.add(propertyId);
    }

    this.applyFilters();
  }

  usesCodeSort(): boolean {
    return this.propertySortService.usesNumericSort(this.selectedOffice ? [this.selectedOffice.officeId] : this.offices.map(office => office.officeId));
  }

  /** Points the Code column's header sort at the same order as the list. */
  applyPropertyCodeSortPreference(): void {
    const sortType: 'code' | 'text' = this.usesCodeSort() ? 'code' : 'text';
    if (this.fullPropertiesDisplayedColumns['propertyCode'].sortType === sortType) {
      return;
    }
    this.fullPropertiesDisplayedColumns = {
      ...this.fullPropertiesDisplayedColumns,
      propertyCode: { ...this.fullPropertiesDisplayedColumns['propertyCode'], sortType }
    };
    this.compactPropertiesDisplayedColumns = {
      ...this.compactPropertiesDisplayedColumns,
      propertyCode: { ...this.compactPropertiesDisplayedColumns['propertyCode'], sortType }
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
    const columns = { ...(this.isCompactView ? this.compactPropertiesDisplayedColumns : this.fullPropertiesDisplayedColumns) };
    if (!this.officeUsesExternalRefNo()) {
      delete columns['externalRefNo'];
    }
    this.propertiesDisplayedColumns = columns;
  }

  setIsActiveCheckboxEditability(): void {
    this.canEditIsActiveCheckbox = this.isAdmin;
    this.fullPropertiesDisplayedColumns['isActive'].checkboxEditable = this.canEditIsActiveCheckbox;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}

