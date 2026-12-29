import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, skip, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { MobileRentRollAction, MobileRentRollActionSheetData, RentRollBillMatches, RentRollEditLineDialogResult, RentRollMobileLine, RentRollPropertyAgreement, RentRollSearchDateRange } from '../../accounting/models/rent-roll.model';
import { RentRollBillService, RentRollCreateBillEditorState } from '../../accounting/services/rent-roll-bill.service';
import { RentRollService } from '../../accounting/services/rent-roll.service';
import { RentRollEditLineDialogComponent } from '../../accounting/vendors/rent-roll/rent-roll-edit-line-dialog.component';
import { isReceiptCompanyPropertyId } from '../../maintenance/models/receipt.model';
import { ReceiptService } from '../../maintenance/services/receipt.service';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { PropertyAgreementService } from '../../properties/services/property-agreement.service';
import { PropertyService } from '../../properties/services/property.service';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { MobileListTableComponent } from '../mobile-list-table/mobile-list-table.component';
import { MobileListRow } from '../mobile-list-table/mobile-list.model';
import { MobileRentRollBillHandoffService } from '../mobile-rent-roll-bill-handoff.service';
import { MobileRentRollActionsComponent } from './mobile-rent-roll-actions.component';

@Component({
  standalone: true,
  selector: 'app-mobile-rent-roll',
  imports: [MaterialModule, FormsModule, MobileListTableComponent],
  templateUrl: './mobile-rent-roll.component.html',
  styleUrl: './mobile-rent-roll.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileRentRollComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private authService = inject(AuthService);
  private propertyAgreementService = inject(PropertyAgreementService);
  private propertyService = inject(PropertyService);
  private receiptService = inject(ReceiptService);
  private rentRollService = inject(RentRollService);
  private rentRollBillService = inject(RentRollBillService);
  private billHandoffService = inject(MobileRentRollBillHandoffService);
  private officeService = inject(OfficeService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private globalSelectionService = inject(GlobalSelectionService);
  private bottomSheet = inject(MatBottomSheet);
  private dialog = inject(MatDialog);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  rows: MobileListRow[] = [];
  lines: RentRollMobileLine[] = [];
  offices: OfficeResponse[] = [];
  columns: ColumnSet = {
    property: { displayAs: 'Property', maxWidth: '12ch', wrap: false },
    vendor: { displayAs: 'Vendor', maxWidth: '18ch', wrap: false },
    type: { displayAs: 'Type', maxWidth: '13ch', wrap: false },
    billDate: { displayAs: 'Bill Date', maxWidth: '12ch', wrap: false },
    dueDate: { displayAs: 'Due Date', maxWidth: '12ch', wrap: false },
    monthly: { displayAs: 'Monthly', maxWidth: '14ch', wrap: false },
    total: { displayAs: 'Total', maxWidth: '14ch', wrap: false },
    billed: { displayAs: 'Bill', maxWidth: '8ch', wrap: false }
  };
  selectedOfficeId: number | null = null;
  startDate: Date = this.buildDefaultStartDate();
  endDate: Date = this.buildDefaultEndDate();
  searchDateRange: RentRollSearchDateRange = this.buildSearchDateRange();
  loadSequence = 0;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['rentRoll']));
  destroy$ = new Subject<void>();

  //#region Mobile-Rent-Roll
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadOffices();
    this.globalSelectionService.getSelectedOfficeId$().pipe(take(1)).subscribe(officeId => {
      this.selectedOfficeId = officeId;
      this.loadRentRoll();
    });
    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      this.selectedOfficeId = officeId;
      this.utilityService.addLoadItem(this.itemsToLoad$, 'rentRoll');
      this.loadRentRoll();
    });
  }

  onDateRangeChange(): void {
    if (!this.startDate || !this.endDate || this.startDate > this.endDate) {
      return;
    }
    this.searchDateRange = this.buildSearchDateRange();
    this.utilityService.addLoadItem(this.itemsToLoad$, 'rentRoll');
    this.loadRentRoll();
  }

  /** Row actions, as on desktop: open the existing bill or create one, and edit the agreement line. */
  onRowClick(row: MobileListRow): void {
    const line = this.lines[Number(row.id) - 1];
    if (!line) {
      return;
    }
    const data: MobileRentRollActionSheetData = {
      title: [line.row.propertyCode, line.row.vendorName].filter(value => !!value).join(' - '),
      canOpenBill: !!line.receiptId,
      canCreateBill: !line.receiptId
    };
    this.bottomSheet.open<MobileRentRollActionsComponent, MobileRentRollActionSheetData, MobileRentRollAction>(MobileRentRollActionsComponent, { data }).afterDismissed().pipe(take(1)).subscribe(action => {
      if (action === 'open') {
        this.openBill(line);
      } else if (action === 'create') {
        this.createBill(line);
      } else if (action === 'edit') {
        this.editLine(line);
      }
    });
  }

  openBill(line: RentRollMobileLine): void {
    if (!line.receiptId) {
      return;
    }
    void this.router.navigate(['/mobile', 'maintenance', 'receipts', line.receiptId], { queryParams: { returnTo: 'rent-roll' } });
  }

  /** Same pre-filled bill as desktop: hands it to the mobile receipt screen, which returns here after saving. */
  createBill(line: RentRollMobileLine): void {
    if (!String(line.row.agreementLineId || '').trim()) {
      this.toastr.error('The bill could not be created because the agreement line could not be found. Please refresh the page and try again.', 'Error');
      return;
    }
    const request = this.rentRollService.buildCreateBillRequest(line.row, this.searchDateRange);
    const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    const editor = this.rentRollBillService.buildCreateBillEditorState(request, organizationId, this.selectedOfficeId, this.searchDateRange.endDate, this.offices);
    if (!editor.propertyId || editor.isCompanyProperty || isReceiptCompanyPropertyId(editor.propertyId)) {
      this.openBillEditor(editor);
      return;
    }
    this.propertyService.getPropertyByGuid(editor.propertyId).pipe(take(1)).subscribe({
      next: property => this.openBillEditor({ ...editor, property }),
      error: () => this.openBillEditor(editor)
    });
  }

  openBillEditor(editor: RentRollCreateBillEditorState): void {
    this.billHandoffService.setEditor(editor);
    void this.router.navigate(['/mobile', 'maintenance', 'receipts', 'new'], { queryParams: { returnTo: 'rent-roll' } });
  }

  editLine(line: RentRollMobileLine): void {
    const dialogRef = this.dialog.open(RentRollEditLineDialogComponent, {
      width: '95vw',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'mobile-rent-roll-edit-line-dialog',
      data: this.rentRollService.buildEditLineDialogData(line.row)
    });
    dialogRef.afterClosed().pipe(take(1)).subscribe((result: RentRollEditLineDialogResult | undefined) => {
      if (!result) {
        return;
      }
      this.rentRollService.saveAgreementLine(line.row, this.rentRollService.buildAgreementLineUpdates(line.row, result)).pipe(take(1)).subscribe({
        next: saved => {
          if (saved) {
            this.toastr.success('Agreement line updated.', 'Success');
          }
          this.reloadRentRoll();
        },
        error: () => {
          this.toastr.error('The agreement line could not be updated. Please try again later, or contact your administrator.', 'Error');
        }
      });
    });
  }

  addLine(): void {
    const dialogRef = this.dialog.open(RentRollEditLineDialogComponent, {
      width: '95vw',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'mobile-rent-roll-edit-line-dialog',
      data: this.rentRollService.buildAddLineDialogData(null, this.selectedOfficeId)
    });
    dialogRef.afterClosed().pipe(take(1)).subscribe((result: RentRollEditLineDialogResult | undefined) => {
      if (!result) {
        return;
      }
      this.rentRollService.addAgreementLine(result).pipe(take(1)).subscribe({
        next: () => {
          this.toastr.success('Agreement line added.', 'Success');
          this.reloadRentRoll();
        },
        error: (error: Error) => {
          this.toastr.error(error?.message || 'The agreement line could not be added. Please try again later, or contact your administrator.', 'Error');
        }
      });
    });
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
        });
      }
    });
  }

  loadRentRoll(): void {
    const loadSequence = ++this.loadSequence;
    this.propertyAgreementService.getPropertyAgreementRentRollByOfficeIds().pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: (propertyAgreements: RentRollPropertyAgreement[]) => {
        if (loadSequence !== this.loadSequence) {
          return;
        }
        this.loadExistingBills(loadSequence, this.rentRollService.filterPropertyAgreementsByOffice(propertyAgreements || [], this.selectedOfficeId));
      },
      error: () => {
        if (loadSequence !== this.loadSequence) {
          return;
        }
        this.lines = [];
        this.rows = [];
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'rentRoll');
        this.markViewForCheck();
      }
    });
  }

  loadExistingBills(loadSequence: number, propertyAgreements: RentRollPropertyAgreement[]): void {
    const request = this.rentRollService.buildBillSearchRequest(this.selectedOfficeId, propertyAgreements, this.searchDateRange);
    if (!request) {
      this.applyRentRoll(propertyAgreements, { byMatchKey: new Map(), byAgreementLinePeriodKey: new Map() });
      return;
    }
    this.receiptService.searchReceipts(request).pipe(take(1), takeUntil(this.destroy$), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'rentRoll'))).subscribe({
      next: receipts => {
        if (loadSequence !== this.loadSequence) {
          return;
        }
        this.applyRentRoll(propertyAgreements, this.rentRollService.buildExistingBillMatches(receipts || []));
      },
      error: () => {
        if (loadSequence !== this.loadSequence) {
          return;
        }
        this.applyRentRoll(propertyAgreements, { byMatchKey: new Map(), byAgreementLinePeriodKey: new Map() });
      }
    });
  }

  reloadRentRoll(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'rentRoll');
    this.loadRentRoll();
  }
  //#endregion

  //#region Rent Roll Rows
  applyRentRoll(propertyAgreements: RentRollPropertyAgreement[], matches: RentRollBillMatches): void {
    this.lines = this.mappingService.mapRentRollRowsFromAgreements(propertyAgreements, this.searchDateRange).map(row => {
      const match = this.rentRollService.getExistingBillMatchForRow(row, matches, this.searchDateRange);
      return {
        row,
        billDate: this.rentRollService.getBillDateForRow(row, match, this.searchDateRange),
        dueDate: this.rentRollService.getDueDateForRow(row, match, this.searchDateRange),
        receiptId: match?.receiptId ?? null
      };
    });
    this.rows = this.mappingService.mapMobileRentRollDisplays(this.lines);
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'rentRoll');
    this.markViewForCheck();
  }

  /** Same default as the Maintenance screen: January 1 through the end of the current month. */
  buildDefaultStartDate(): Date {
    return new Date(new Date().getFullYear(), 0, 1);
  }

  buildDefaultEndDate(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0);
  }

  buildSearchDateRange(): RentRollSearchDateRange {
    return {
      startDate: this.utilityService.formatDateOnlyForApi(this.startDate),
      endDate: this.utilityService.formatDateOnlyForApi(this.endDate)
    };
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
