import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, input, NgZone, OnChanges, OnDestroy, OnInit, output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OfficeService } from '../../organizations/services/office.service';
import { DocumentGetRequest } from '../../documents/models/document.model';
import { DocumentService } from '../../documents/services/document.service';
import { PropertyService } from '../../properties/services/property.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../shared/data-table/data-table-filter-actions.directive';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { LeadRentalListDisplay, RentalEditSelection, RentalQuotePropertyOption } from '../models/lead-rental.model';
import { formatLeadStateLabel, LEAD_STATE_SELECT_OPTIONS, LeadStateDropdownCell, LeadStateType } from '../models/lead-enums';
import { RentalQuotePropertySelectDialogComponent } from './rental-quote-property-select-dialog.component';
import { LeadsService } from '../services/leads.service';
import { PropertySortService } from '../../properties/services/property-sort.service';

@Component({
  standalone: true,
  selector: 'app-rental-list',
  templateUrl: './rental-list.component.html',
  styleUrls: ['./rental-list.component.scss'],
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RentalListComponent implements OnInit, OnChanges, OnDestroy {
  officeId = input<number | null>(null);
  requestNewRental = output<void>();
  requestEditRental = output<RentalEditSelection>();

  private router = inject(Router);

  private propertySortService = inject(PropertySortService);
  private ngZone = inject(NgZone);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private mappingService = inject(MappingService);
  private leadsService = inject(LeadsService);
  private utilityService = inject(UtilityService);
  private officeService = inject(OfficeService);
  private authService = inject(AuthService);
  private documentService = inject(DocumentService);
  private propertyService = inject(PropertyService);
  private cdr = inject(ChangeDetectorRef);

  showInactive = false;
  allRentals: LeadRentalListDisplay[] = [];
  rentalsDisplay: LeadRentalListDisplay[] = [];

  organizationId = '';
  offices: OfficeResponse[] = [];
  selectedOffice: OfficeResponse | null = null;

  rentalsDisplayedColumns: ColumnSet = {
    leadAttentionDot: { displayAs: ' ', maxWidth: '4ch', alignment: 'center', wrap: false },
    fullName: { displayAs: 'Name', maxWidth: '25ch', wrap: false },
    email: { displayAs: 'Email', maxWidth: '30ch', wrap: false },
    phone: { displayAs: 'Phone', maxWidth: '20ch', wrap: false },
    modifiedOn: { displayAs: 'Modified On', maxWidth: '22ch', wrap: false, alignment: 'center' },
    quotePath: { displayAs: 'Quote', maxWidth: '12ch', alignment: 'center', wrap: false },
    leadStateDropdown: { displayAs: 'Status', wrap: false, maxWidth: '20ch', options: LEAD_STATE_SELECT_OPTIONS.map(o => o.label) },
    iNeedAsap: { displayAs: 'ASAP', isCheckbox: true, checkboxEditable: false, wrap: false, alignment: 'center', maxWidth: '10ch' },
    isActive: { displayAs: 'IsActive', isCheckbox: true, checkboxEditable: true, wrap: false, alignment: 'center', maxWidth: '12ch' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['rental-leads']));
  destroy$ = new Subject<void>();

  //#region Rental-List
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.loadOffices();
    this.getRentalLeads();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['officeId']) {
      this.resolveOfficeScope(this.officeId());
    }
  }

  addRentalLead(): void {
    this.requestNewRental.emit();
  }

  getRentalLeads(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'rental-leads');
    this.isServiceError = false;
    this.leadsService.getRentalLeads().pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'rental-leads'))).subscribe({
      next: rows => {
        this.allRentals = (rows || []).map(row => this.mappingService.mapLeadRentalListRow(row));
        this.applyRentalFilters();
        this.leadsService.notifyLeadStateChanged();
        this.markViewForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.allRentals = [];
        this.rentalsDisplay = [];
        this.markViewForCheck();
      }
    });
  }

  goToRentalLead(event: LeadRentalListDisplay): void {
    if (!event?.rentalId) {
      return;
    }
    this.requestEditRental.emit({
      rentalId: event.rentalId,
      officeId: event.officeId ?? null
    });
  }

  deleteRental(event: LeadRentalListDisplay): void {
    if (!event?.rentalId) {
      return;
    }
    this.leadsService.deleteRentalLead(event.rentalId).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Rental lead deleted.', CommonMessage.Success);
        this.getRentalLeads();
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The rental lead could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Quote Method
  generateQuote(event: LeadRentalListDisplay): void {
    const preparedForName = String(event.fullName || '').trim();
    const quoteEmail = String(event.email || '').trim();
    const preparedBy = this.getCurrentUserFullName();
    const quoteValidFor = this.getQuoteValidForDateOneWeekFromToday();
    const propertyCode = String(event.propertyRefId || '').trim().toLowerCase();
    const userId = String(this.authService.getUser()?.userId || '').trim();
    if (!userId) {
      this.toastr.warning('The quote could not be created. Please log in again.', CommonMessage.Error);
      return;
    }

    this.propertyService.ensureActivePropertySelectionListLoaded(userId).pipe(take(1)).subscribe({
      next: properties => {
        const options: RentalQuotePropertyOption[] = (properties || [])
          .map(property => ({
            propertyId: String(property.propertyId || '').trim(),
            propertyCode: String(property.propertyCode || '').trim()
          }))
          .filter(property => property.propertyId !== '' && property.propertyCode !== '')
          .sort((a, b) => this.propertySortService.compare(a.propertyCode, b.propertyCode));
        if (options.length === 0) {
          this.toastr.warning('There are no active properties available for a quote.', 'Warning');
          this.markViewForCheck();
          return;
        }

        const preselectedPropertyIds = propertyCode
          ? options
            .filter(property => property.propertyCode.toLowerCase() === propertyCode)
            .map(property => property.propertyId)
          : [];
        this.dialog.open(RentalQuotePropertySelectDialogComponent, {
          width: '28rem',
          data: {
            options,
            selectedPropertyIds: preselectedPropertyIds
          }
        }).afterClosed().pipe(take(1)).subscribe(selectedPropertyIds => {
          const selectedPropertyIdValues = Array.isArray(selectedPropertyIds) ? selectedPropertyIds : [];
          const normalizedPropertyIds: string[] = Array.from(
            new Set(
              selectedPropertyIdValues
                .map(propertyId => String(propertyId || '').trim())
                .filter(propertyId => propertyId !== '')
            )
          );
          if (normalizedPropertyIds.length === 0) {
            return;
          }
          const quotePath = this.buildQuoteCreatePath(
            normalizedPropertyIds,
            preparedForName,
            quoteEmail,
            preparedBy,
            quoteValidFor,
            event.rentalId
          );
          this.navigateToQuoteCreate(quotePath);
        });
      },
      error: () => {
        this.toastr.error('The properties could not be loaded for the quote. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  buildQuoteCreatePath(
    propertyIds: string[],
    preparedForName: string,
    quoteEmail: string,
    preparedBy: string,
    quoteValidFor: string,
    rentalId?: number
  ): string {
    const queryParams: string[] = ['returnTo=property-list'];
    if (propertyIds.length > 0) {
      queryParams.push(`propertyIds=${propertyIds.join(',')}`);
    }
    if (preparedForName) {
      queryParams.push(`qpfn=${encodeURIComponent(preparedForName)}`);
    }
    if (quoteEmail) {
      queryParams.push(`qem=${encodeURIComponent(quoteEmail)}`);
    }
    if (preparedBy) {
      queryParams.push(`qag=${encodeURIComponent(preparedBy)}`);
    }
    if (quoteValidFor) {
      queryParams.push(`qvf=${encodeURIComponent(quoteValidFor)}`);
    }
    if (rentalId && rentalId > 0) {
      queryParams.push(`lrid=${rentalId}`);
    }
    return `${RouterUrl.QuoteCreate}?${queryParams.join('&')}`;
  }

  navigateToQuoteCreate(quotePath: string): void {
    this.ngZone.run(() => {
      this.router.navigateByUrl(quotePath);
    });
  }

  getCurrentUserFullName(): string {
    const currentUser = this.authService.getUser();
    return `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
  }

  getQuoteValidForDateOneWeekFromToday(): string {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return date.toLocaleDateString('en-US');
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
  onRentalLeadStateDropdownChange(event: LeadRentalListDisplay & { __changedDropdownColumn?: string }): void {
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
    this.applyRentalLeadStateId(event.rentalId, nextLeadStateId);
    const row = this.allRentals.find(r => r.rentalId === event.rentalId);
    if (!row) {
      return;
    }
    this.leadsService.updateRentalLead(this.mappingService.mapLeadRentalListRowToUpdateRequest(row, row.isActive)).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Rental lead updated.', CommonMessage.Success);
        this.leadsService.notifyLeadStateChanged();
        this.markViewForCheck();
      },
      error: () => {
        this.applyRentalLeadStateId(event.rentalId, previousLeadStateId);
        this.toastr.error('The rental lead could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  onRentalCheckboxChange(event: LeadRentalListDisplay & { __changedCheckboxColumn?: string; __previousCheckboxValue?: boolean; __checkboxValue?: boolean }): void {
    if ((event as { __changedCheckboxColumn?: string }).__changedCheckboxColumn !== 'isActive') {
      return;
    }
    const previousValue = (event as { __previousCheckboxValue?: boolean }).__previousCheckboxValue === true;
    const nextValue = (event as { __checkboxValue?: boolean }).__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }
    this.applyRentalIsActiveValue(event.rentalId, nextValue);
    const body = this.mappingService.mapLeadRentalListRowToUpdateRequest(event, nextValue);
    this.leadsService.updateRentalLead(body).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Rental lead updated.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: () => {
        this.applyRentalIsActiveValue(event.rentalId, previousValue);
        this.toastr.error('The rental lead could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  applyRentalLeadStateId(rentalId: number, leadStateId: number): void {
    const patch = (rows: LeadRentalListDisplay[]) => {
      const r = rows.find(x => x.rentalId === rentalId);
      if (r) {
        r.leadStateId = leadStateId;
        r.leadStateDropdown = this.buildLeadStateDropdownCell(leadStateId);
      }
    };
    patch(this.allRentals);
    patch(this.rentalsDisplay);
  }

  applyRentalIsActiveValue(rentalId: number, isActive: boolean): void {
    const patch = (rows: LeadRentalListDisplay[]) => {
      const row = rows.find(r => r.rentalId === rentalId);
      if (row) {
        row.isActive = isActive;
      }
    };
    patch(this.allRentals);
    patch(this.rentalsDisplay);
  }

  openGeneratedQuote(event: LeadRentalListDisplay): void {
    const quotePath = String(event?.quotePath || '').trim();
    if (!quotePath) {
      return;
    }
    this.documentService.getDocumentByGuid(quotePath).pipe(take(1)).subscribe({
      next: document => {
        this.navigateToQuoteDocument(document.documentId);
      },
      error: () => {
        const documentRequest: DocumentGetRequest = { officeIds: this.resolveDocumentOfficeIds() };
        this.documentService.getDocuments(documentRequest).pipe(take(1)).subscribe({
          next: documents => {
            const matchedDocument = (documents || []).find(document => String(document.documentPath || '').trim() === quotePath);
            if (!matchedDocument?.documentId) {
              this.toastr.warning('The quote document could not be found.', 'Warning');
              this.markViewForCheck();
              return;
            }
            this.navigateToQuoteDocument(matchedDocument.documentId);
          },
          error: () => {
            this.toastr.error('The quote document could not be opened. Please try again later, or contact your administrator.', CommonMessage.Error);
            this.markViewForCheck();
          }
        });
      }
    });
  }

  navigateToQuoteDocument(documentId: string): void {
    const normalizedDocumentId = String(documentId || '').trim();
    if (!normalizedDocumentId) {
      this.toastr.warning('The quote document could not be found.', 'Warning');
      return;
    }
    this.ngZone.run(() => {
      this.router.navigate(
        [RouterUrl.replaceTokens(RouterUrl.DocumentView, [normalizedDocumentId])],
        {
          queryParams: {
            returnTo: 'leads'
          }
        }
      );
    });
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
  //#endregion

  //#region Filter Methods
  scopeOfficeIdForListFilter(): number | null {
    const id = this.officeId();
    return id != null && id > 0 ? id : null;
  }

  toggleInactive(): void {
    this.showInactive = !this.showInactive;
    this.applyRentalFilters();
  }

  applyRentalFilters(): void {
    let rows = [...this.allRentals];
    const scopeOfficeId = this.scopeOfficeIdForListFilter();
    if (scopeOfficeId != null) {
      rows = rows.filter(r => this.rentalPassesOfficeFilter(r, scopeOfficeId));
    }
    rows = this.showInactive
      ? rows.filter(r => r.isActive === false)
      : rows.filter(r => r.isActive !== false);
    this.rentalsDisplay = rows.map(row => ({
      ...row,
      leadAttentionDot: this.getLeadAttentionDotValue(row.leadStateId)
    }));
  }

  rentalPassesOfficeFilter(row: LeadRentalListDisplay, scopeOfficeId: number): boolean {
    const rowOffice = Number(row.officeId);
    return !Number.isNaN(rowOffice) && rowOffice === Number(scopeOfficeId);
  }

  resolveOfficeScope(officeId: number | null): void {
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, officeId);
    this.applyRentalFilters();
  }

  getLeadAttentionDotValue(leadStateId: number): string {
    return leadStateId === LeadStateType.New ? '●' : '';
  }

resolveDocumentOfficeIds(): number[] {
    const scopeOfficeId = this.scopeOfficeIdForListFilter();
    if (scopeOfficeId != null) {
      return [scopeOfficeId];
    }

    return this.offices.map(office => office.officeId).filter(id => id > 0);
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
