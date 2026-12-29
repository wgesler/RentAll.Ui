import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { CommonMessage } from '../../../../enums/common-message-enum';
import { RouterUrl } from '../../../../app.routes';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { UserGroups } from '../../../users/models/user-enums';
import { UnreturnedSecurityDepositDisplay } from '../../../reservations/models/reservation-model';
import { SecurityDepositService } from '../../services/security-deposit.service';
import { DataTableComponent } from '../../../shared/data-table/data-table.component';
import { DataTableFilterActionsDirective } from '../../../shared/data-table/data-table-filter-actions.directive';
import { DataTableFooterDirective } from '../../../shared/data-table/data-table-footer.directive';
import { ColumnSet } from '../../../shared/data-table/models/column-data';
import { SecurityDepositReturnPaymentDialogComponent } from './security-deposit-return-payment-dialog.component';
import { SecurityDepositReturnPaymentSubmit } from './security-deposit-return-payment-dialog.model';
import { FormatterService } from '../../../../services/formatter-service';
import { InvoiceSelection } from '../../models/invoice.model';
import { SecurityDepositJournalSelection, SecurityDepositReportSelection } from '../../models/security-deposit-report.model';
import { SecurityDepositUndoDocument, SecurityDepositUndoPreviewResponse } from '../../models/security-deposit-undo.model';
import { GenericModalComponent } from '../../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../../shared/modals/generic/models/generic-modal-data';

@Component({
  selector: 'app-security-deposits-list',
  standalone: true,
  imports: [CommonModule, MaterialModule, DataTableComponent, DataTableFilterActionsDirective, DataTableFooterDirective, SecurityDepositReturnPaymentDialogComponent],
  templateUrl: './security-deposits-list.component.html',
  styleUrl: './security-deposits-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SecurityDepositsListComponent implements OnInit, OnChanges, OnDestroy, AfterViewInit {

  @Input() officeId: number | null = null;
  @Input() refreshTrigger = 0;
  @Output() invoiceSelectEvent = new EventEmitter<InvoiceSelection>();
  @Output() securityDepositReportEvent = new EventEmitter<SecurityDepositReportSelection>();
  @Output() transferJournalEntryEvent = new EventEmitter<SecurityDepositJournalSelection>();

  @ViewChild('tableWrap') tableWrapRef?: ElementRef<HTMLElement>;
  @ViewChild('summaryFooter') summaryFooterRef?: ElementRef<HTMLElement>;

  private securityDepositService = inject(SecurityDepositService);
  private authService = inject(AuthService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  protected readonly formatter = inject(FormatterService);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);

  rowsDisplay: UnreturnedSecurityDepositDisplay[] = [];
  escrowBalance = 0;
  escrowAccountLabel = '';
  showCompleted = false;
  noDataMessage = 'No security deposits for the selected office access.';
  loadId = 0;

  showPaymentForm = false;
  paymentDialogMode: 'return' | 'transfer' = 'return';
  isSubmittingPayment = false;
  isUndoing = false;
  paymentOfficeId: number | null = null;
  paymentTargetReservationId: string | null = null;
  paymentTargetReservationCode: string | null = null;
  paymentInitialAmount = 0;
  paymentInitialDescription = '';

  summaryPanelWidthPx = 0;
  summaryPanelMarginLeftPx = 0;
  summaryResizeObserver?: ResizeObserver;
  summaryAlignFrameId: number | null = null;

  displayedColumns: ColumnSet = {
    securityDepositAttentionDot: { displayAs: ' ', maxWidth: '4ch', alignment: 'center', wrap: false },
    reservationCode: { displayAs: 'Reservation', wrap: false, maxWidth: '16ch', sortType: 'natural' },
    propertyCode: { displayAs: 'Property', wrap: false, maxWidth: '16ch', sortType: 'natural' },
    invoiceCode: { displayAs: 'Invoice', wrap: false, maxWidth: '20ch', sortType: 'natural' },
    arrivalDate: { displayAs: 'Arrival', wrap: false, maxWidth: '14ch', alignment: 'center', headerAlignment: 'center' },
    departureDate: { displayAs: 'Departure', wrap: false, maxWidth: '14ch', alignment: 'center', headerAlignment: 'center' },
    securityDepositReturnDate: { displayAs: 'Return By', wrap: false, maxWidth: '14ch', alignment: 'center', headerAlignment: 'center' },
    depositDisplay: { displayAs: 'Deposit', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    collectedDisplay: { displayAs: 'Collected', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    owedDisplay: { displayAs: 'Owed', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    returnedDisplay: { displayAs: 'TBR', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    tbtDisplay: { displayAs: 'TBT', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    paidDisplay: { displayAs: 'Paid', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    transferredDisplay: { displayAs: 'Trans', wrap: false, maxWidth: '14ch', alignment: 'right', headerAlignment: 'right' },
    depositReturned: { displayAs: 'Returned', isCheckbox: true, checkboxEditable: false, suppressRowClick: true, wrap: false, alignment: 'center', headerAlignment: 'center', maxWidth: '14ch' },
    paymentProcessed: { displayAs: 'Complete', isCheckbox: true, checkboxEditable: false, checkboxDisabledField: 'paymentProcessedDisabled', suppressRowClick: true, wrap: false, alignment: 'center', headerAlignment: 'center', maxWidth: '12ch' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['securityDeposits']));
  destroy$ = new Subject<void>();

  //#region Security Deposits List
  ngOnInit(): void {
    this.displayedColumns['paymentProcessed'].checkboxEditable = this.authService.isAdmin()
      || this.authService.hasRole(UserGroups.Accounting)
      || this.authService.hasRole(UserGroups.AccountingAdmin);
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadRows();
  }

  ngAfterViewInit(): void {
    this.scheduleSummaryAlignmentRetries();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['refreshTrigger'] && !changes['refreshTrigger'].firstChange) {
      this.loadRows();
      return;
    }

    if (changes['officeId'] && !changes['officeId'].firstChange) {
      this.loadRows();
      return;
    }
  }
  //#endregion

  //#region Data Load Methods
  loadRows(): void {
    const loadId = ++this.loadId;
    this.isServiceError = false;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'securityDeposits');

    this.securityDepositService.getUnreturnedSecurityDeposits(this.officeId, this.showCompleted).pipe(
      take(1),
      finalize(() => {
        // Only clear the gate for the latest in-flight load (avoids empty flash on overlapping refreshes).
        if (loadId === this.loadId) {
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'securityDeposits');
        }
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: response => {
        if (loadId !== this.loadId) {
          return;
        }

        const mappedResponse = this.mappingService.mapUnreturnedSecurityDepositsResponse(response);
        const attentionReservationIds = new Set(
          (mappedResponse.rows || [])
            .filter(row => this.securityDepositService.isSecurityDepositNeedingAttention(row))
            .map(row => this.utilityService.normalizeId(row.reservationId))
        );
        this.rowsDisplay = this.mappingService.mapUnreturnedSecurityDeposits(mappedResponse).map(row => ({
          ...row,
          securityDepositAttentionDot: attentionReservationIds.has(row.reservationId) ? '●' : ''
        }));
        this.escrowBalance = Number(mappedResponse.escrowBalance ?? 0);
        this.escrowAccountLabel = String(mappedResponse.escrowAccountLabel ?? '').trim();
        this.securityDepositService.updateSecurityDepositsOutstandingBadge(mappedResponse.rows);
        this.markViewForCheck();
        this.scheduleSummaryAlignmentRetries();
      },
      error: (_error: HttpErrorResponse) => {
        if (loadId !== this.loadId) {
          return;
        }

        this.isServiceError = true;
        this.rowsDisplay = [];
        this.escrowBalance = 0;
        this.escrowAccountLabel = '';
        this.securityDepositService.setSecurityDepositsOutstanding(false);
        this.toastr.error('The security deposits could not be loaded. Please try again later, or contact your administrator.', 'Security Deposits');
        this.markViewForCheck();
      }
    });
  }

  onShowCompletedToggleChange(checked: boolean): void {
    this.showCompleted = checked;
    this.loadRows();
  }

  isCompletedRow(row: UnreturnedSecurityDepositDisplay): boolean {
    return !!row.depositReturned && !!row.paymentProcessed;
  }
  //#endregion

  //#region Summary Methods
  get hasSummaryFooter(): boolean {
    return this.isPageReady && !this.isServiceError;
  }

  get hasSummaryColumnAlignment(): boolean {
    return this.summaryPanelWidthPx > 0;
  }

  scheduleSummaryAlignmentRetries(): void {
    this.ensureSummaryObservers();
    for (const delay of [0, 50, 150, 350]) {
      setTimeout(() => this.scheduleSummaryAlignment(), delay);
    }
  }

  scheduleSummaryAlignment(): void {
    if (this.summaryAlignFrameId != null) {
      cancelAnimationFrame(this.summaryAlignFrameId);
    }

    this.summaryAlignFrameId = requestAnimationFrame(() => {
      this.summaryAlignFrameId = requestAnimationFrame(() => {
        this.summaryAlignFrameId = null;
        this.updateSummaryAlignment();
      });
    });
  }

  ensureSummaryObservers(): void {
    const wrap = this.tableWrapRef?.nativeElement;
    if (!wrap) {
      return;
    }

    if (typeof ResizeObserver !== 'undefined' && !this.summaryResizeObserver) {
      this.summaryResizeObserver = new ResizeObserver(() => this.scheduleSummaryAlignment());
      this.summaryResizeObserver.observe(wrap);
    }

    this.scheduleSummaryAlignment();
  }

  updateSummaryAlignment(): void {
    const wrap = this.tableWrapRef?.nativeElement;
    if (!wrap) {
      return;
    }

    const table = wrap.querySelector<HTMLElement>('table.data-table, table.mat-table, table.mat-mdc-table');
    const summaryEl = this.summaryFooterRef?.nativeElement ?? wrap.querySelector<HTMLElement>('.security-deposits-summary');
    if (!table || !summaryEl) {
      return;
    }

    const actionButtons = wrap.querySelectorAll<HTMLElement>(
      'td.mat-column-actions button, td.mat-mdc-cell.mat-column-actions button'
    );
    const actionsCell = wrap.querySelector<HTMLElement>(
      'td.mat-column-actions, td.mat-mdc-cell.mat-column-actions, th.mat-column-actions, th.mat-mdc-header-cell.mat-column-actions'
    );
    const rightAnchor = actionButtons.length > 0
      ? actionButtons[actionButtons.length - 1]
      : actionsCell;
    if (!rightAnchor) {
      return;
    }

    const summaryRect = summaryEl.getBoundingClientRect();
    const anchorRect = rightAnchor.getBoundingClientRect();
    const tableWidth = Math.max(0, Math.round(table.offsetWidth));
    const anchorRightOffset = Math.max(0, Math.round(anchorRect.right - summaryRect.left));
    const nextPanelWidth = Math.max(0, Math.round(tableWidth / 4));
    const nextPanelMarginLeft = Math.max(0, anchorRightOffset - nextPanelWidth);

    if (
      nextPanelWidth === this.summaryPanelWidthPx
      && nextPanelMarginLeft === this.summaryPanelMarginLeftPx
    ) {
      return;
    }

    this.summaryPanelWidthPx = nextPanelWidth;
    this.summaryPanelMarginLeftPx = nextPanelMarginLeft;
    this.markViewForCheck();
  }
  //#endregion

  //#region Form Response Methods
  onPaymentProcessedChange(row: UnreturnedSecurityDepositDisplay & { __changedCheckboxColumn?: string; __previousCheckboxValue?: boolean; __checkboxValue?: boolean }): void {
    if (row.__changedCheckboxColumn !== 'paymentProcessed') {
      return;
    }

    const previousValue = row.__previousCheckboxValue === true;
    const nextValue = row.__checkboxValue === true;
    if (previousValue === nextValue) {
      return;
    }

    const reservationId = String(row.reservationId || '').trim();
    if (!reservationId) {
      row.paymentProcessed = previousValue;
      this.markViewForCheck();
      return;
    }

    this.securityDepositService.setPaymentProcessed(reservationId, nextValue).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: () => this.markViewForCheck(),
      error: () => {
        row.paymentProcessed = previousValue;
        this.toastr.error('Payment Processed could not be saved. Please try again later, or contact your administrator.', 'Security Deposits');
        this.markViewForCheck();
      }
    });
  }

  onPayable(row: UnreturnedSecurityDepositDisplay): void {
    this.openApplyPaymentDialog(row, 'return');
  }

  onTransfer(row: UnreturnedSecurityDepositDisplay): void {
    if (!row?.depositReturned) {
      this.toastr.warning('Please refund the security deposit before transferring funds.', 'Security Deposits');
      return;
    }

    const reservationId = String(row.reservationId || '').trim();
    if (!reservationId) {
      this.toastr.warning('There are no journal entries for this security deposit.', 'Security Deposits');
      return;
    }

    this.transferJournalEntryEvent.emit({
      reservationId,
      reservationCode: String(row.reservationCode || '').trim(),
      officeId: Number(row.officeId || 0)
    });
  }

  onUndo(row: UnreturnedSecurityDepositDisplay): void {
    if (row.undoDisabled || this.isUndoing) {
      return;
    }

    const reservationId = String(row.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    this.isUndoing = true;
    this.securityDepositService.getSecurityDepositUndoPreview(reservationId).pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: preview => this.confirmUndo(reservationId, String(row.reservationCode || '').trim(), preview),
      error: (error: HttpErrorResponse) => {
        this.isUndoing = false;
        const apiMessage = typeof error.error === 'string' ? error.error : error.error?.title || error.error?.message || error.message;
        this.toastr.error(apiMessage || 'The undo details could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  confirmUndo(reservationId: string, reservationCode: string, preview: SecurityDepositUndoPreviewResponse): void {
    const dialogData: GenericModalData = {
      title: 'Undo Security Deposit',
      message: this.buildUndoPreviewMessage(reservationCode || preview?.reservationCode || '', preview),
      icon: 'warning',
      iconColor: 'warn',
      no: 'Cancel',
      yes: 'Continue',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: true,
      hideClose: true
    };

    this.dialog.open(GenericModalComponent, { data: dialogData, width: '35rem' }).afterClosed().pipe(take(1), takeUntil(this.destroy$)).subscribe(result => {
      if (result !== true) {
        this.isUndoing = false;
        this.markViewForCheck();
        return;
      }
      this.executeUndo(reservationId);
    });
  }

  buildUndoPreviewMessage(reservationCode: string, preview: SecurityDepositUndoPreviewResponse): string {
    const sections: Array<{ label: string; items: SecurityDepositUndoDocument[] }> = [
      { label: 'Transfers', items: preview?.transfers || [] },
      { label: 'Deposits', items: preview?.deposits || [] },
      { label: 'Payments', items: preview?.payments || [] },
      { label: 'Invoices', items: preview?.invoices || [] }
    ];
    const listed = sections.filter(section => section.items.length > 0);
    const hasShared = listed.some(section => section.items.some(item => item.includesOtherReservations));

    let html = `<div>Undo will delete the following for <b>${this.escapeHtml(reservationCode)}</b>, along with each one's journal entry:</div>`;
    if (listed.length === 0) {
      html += '<div style="margin-top:0.5rem">No transfers, deposits, or refund payments were found. Only the returned flag and security deposit journal entries will be cleared.</div>';
    }
    for (const section of listed) {
      html += `<div style="margin-top:0.75rem"><b>${section.label}</b></div><ul style="margin:0.25rem 0 0 1.25rem;list-style:disc">`;
      for (const item of section.items) {
        const parts = [
          this.escapeHtml(item.code || ''),
          this.escapeHtml(this.formatter.formatDateString(item.date || '') || ''),
          this.escapeHtml(this.formatter.currencyUsd(Number(item.amount) || 0))
        ].filter(part => part.length > 0);
        const warning = item.includesOtherReservations
          ? ' <span style="color:var(--color-danger)">(includes other reservations)</span>'
          : '';
        html += `<li>${parts.join(' · ')}${warning}</li>`;
      }
      html += '</ul>';
    }
    if (hasShared) {
      html += '<div style="margin-top:0.75rem;color:var(--color-danger)">Items marked "includes other reservations" will be deleted in full. That money goes back to Undeposited Funds or Untransferred Funds and must be deposited or transferred again.</div>';
    }
    return html;
  }

  escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  executeUndo(reservationId: string): void {
    this.securityDepositService.undoSecurityDeposit(reservationId).pipe(take(1), finalize(() => { this.isUndoing = false; this.markViewForCheck(); }), takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastr.success('Security deposit actions undone.', CommonMessage.Success);
        this.loadRows();
        this.securityDepositService.refreshSecurityDepositsOutstanding();
      },
      error: (error: HttpErrorResponse) => {
        const apiMessage = typeof error.error === 'string' ? error.error : error.error?.title || error.error?.message || error.message;
        this.toastr.error(apiMessage || 'The security deposit could not be undone. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  openApplyPaymentDialog(row: UnreturnedSecurityDepositDisplay, mode: 'return' | 'transfer'): void {
    const reservationId = String(row?.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    if (mode === 'return') {
      if (row?.payableDisabled || Number(row?.collectedAmount ?? 0) <= 0) {
        this.toastr.warning('No security deposit has been collected for this reservation.', 'Security Deposits');
        return;
      }

      if (row?.depositReturned) {
        this.toastr.warning('The security deposit has already been returned.', 'Security Deposits');
        return;
      }
    } else {
      if (row?.transferDisabled) {
        this.toastr.warning('No security deposit amount is available to transfer to the business bank.', 'Security Deposits');
        return;
      }
    }

    const rowOfficeId = Number(row?.officeId ?? 0);
    this.paymentOfficeId = this.officeId ?? (Number.isFinite(rowOfficeId) && rowOfficeId > 0 ? rowOfficeId : null);
    if (!this.paymentOfficeId) {
      this.toastr.warning('The office for this security deposit could not be found. Please refresh the page and try again.', 'Security Deposits');
      return;
    }

    this.paymentDialogMode = mode;
    this.paymentTargetReservationId = reservationId;
    this.paymentTargetReservationCode = String(row?.reservationCode || '').trim() || null;
    if (mode === 'transfer') {
      this.paymentInitialDescription = `${row.reservationCode} Security Deposit Transfer`.trim();
      const owedAmount = this.roundCurrencyValue(Number(row.owedAmount ?? 0));
      const transferredAmount = this.roundCurrencyValue(Number(row.transferredAmount ?? 0));
      this.paymentInitialAmount = this.roundCurrencyValue(Math.max(0, owedAmount - transferredAmount));
    } else {
      this.paymentInitialDescription = `${row.reservationCode} Security Deposit Return`.trim();
      this.paymentInitialAmount = this.roundCurrencyValue(Math.max(0, Number(row.returnedBalanceAmount ?? 0)));
    }
    this.showPaymentForm = true;
    this.markViewForCheck();
  }

  cancelPaymentForm(): void {
    this.showPaymentForm = false;
    this.clearPaymentContext();
    this.markViewForCheck();
  }

  onPaymentSubmit(payment: SecurityDepositReturnPaymentSubmit): void {
    console.log('[SdRefundSubmitTrace] parent onPaymentSubmit', { at: new Date().toISOString(), isSubmittingPayment: this.isSubmittingPayment, payment });
    if (this.isSubmittingPayment) {
      return;
    }

    const chartOfAccountId = payment.chartOfAccountId;
    if (!chartOfAccountId) {
      this.toastr.warning('Please select a bank account or credit card.', 'Security Deposits');
      return;
    }

    if (!payment.paymentDate) {
      this.toastr.warning('Please select a payment date.', 'Security Deposits');
      return;
    }

    if (payment.amount === 0 && this.paymentDialogMode !== 'return') {
      this.toastr.warning('Please enter an amount.', 'Security Deposits');
      return;
    }

    const reservationId = String(this.paymentTargetReservationId || '').trim();
    if (!reservationId) {
      this.toastr.warning('The reservation for this security deposit could not be found. Please refresh the page and try again.', 'Security Deposits');
      return;
    }

    this.isSubmittingPayment = true;
    const submit$ = this.paymentDialogMode === 'transfer'
      ? this.securityDepositService.applySecurityDepositTransfer({ ...payment, reservationId })
      : this.securityDepositService.applySecurityDepositReturn({ ...payment, reservationId });

    submit$.pipe(
      take(1),
      finalize(() => {
        this.isSubmittingPayment = false;
        this.markViewForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.toastr.success(
          this.paymentDialogMode === 'transfer'
            ? 'Security deposit transfer recorded.'
            : 'Security deposit return recorded.',
          CommonMessage.Success
        );
        this.showPaymentForm = false;
        this.clearPaymentContext();
        this.loadRows();
        this.securityDepositService.refreshSecurityDepositsOutstanding();
      },
      error: (error: HttpErrorResponse) => {
        const apiMessage = typeof error.error === 'string'
          ? error.error
          : error.error?.title || error.error?.message || error.message;
        const fallback = this.paymentDialogMode === 'transfer'
          ? 'The security deposit could not be transferred. Please try again later, or contact your administrator.'
          : 'The security deposit could not be returned. Please try again later, or contact your administrator.';
        this.toastr.error(apiMessage || fallback, CommonMessage.Error);
      }
    });
  }

  openSecurityDepositReport(row: UnreturnedSecurityDepositDisplay): void {
    const reservationId = String(row?.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    const rowOfficeId = Number(row?.officeId ?? 0);
    this.securityDepositReportEvent.emit({
      reservationId,
      reservationCode: String(row?.reservationCode || '').trim() || null,
      officeId: this.officeId ?? (Number.isFinite(rowOfficeId) && rowOfficeId > 0 ? rowOfficeId : null),
      securityDepositReturnDate: String(row?.securityDepositReturnDate || '').trim() || null
    });
  }

  openReservation(row: UnreturnedSecurityDepositDisplay): void {
    const reservationId = String(row?.reservationId || '').trim();
    if (!reservationId) {
      return;
    }

    const returnParams = new URLSearchParams();
    returnParams.set('tab', '2');
    returnParams.set('bankActivity', 'securityDeposits');
    if (this.officeId != null) {
      returnParams.set('officeId', String(this.officeId));
    }
    const listReturnPath = `/${RouterUrl.AccountingList}?${returnParams.toString()}`;
    const queryParams: Record<string, string | number> = {
      returnTo: 'security-deposits',
      listReturnPath,
      ...(this.officeId != null ? { officeId: this.officeId } : {})
    };

    void this.router.navigate(
      ['/' + RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId])],
      { queryParams }
    );
  }

  openInvoice(row: UnreturnedSecurityDepositDisplay): void {
    const invoiceId = String(row?.invoiceId || '').trim();
    if (!invoiceId) {
      return;
    }

    const rowOfficeId = Number(row?.officeId ?? 0);
    this.invoiceSelectEvent.emit({
      invoiceId,
      officeId: this.officeId ?? (Number.isFinite(rowOfficeId) && rowOfficeId > 0 ? rowOfficeId : null),
      reservationId: String(row?.reservationId || '').trim() || null
    });
  }

  clearPaymentContext(): void {
    this.paymentTargetReservationId = null;
    this.paymentTargetReservationCode = null;
    this.paymentOfficeId = null;
    this.paymentInitialAmount = 0;
    this.paymentInitialDescription = '';
    this.paymentDialogMode = 'return';
  }

  roundCurrencyValue(amount: number): number {
    if (!isFinite(amount)) {
      return 0;
    }
    return Math.round(amount * 100) / 100;
  }

  /** Completed deposits have left escrow, so they stay out of the escrow comparison. */
  get totalCollected(): number {
    return this.roundCurrencyValue(
      this.rowsDisplay
        .filter(row => !this.isCompletedRow(row))
        .reduce((sum, row) => sum + Number(row.collectedAmount ?? 0), 0)
    );
  }

  /** Escrow SD account balance shown as an absolute (liability) amount. */
  get escrowBalanceDisplay(): number {
    return this.roundCurrencyValue(Math.abs(this.escrowBalance));
  }

  /** Total collected minus escrow balance (absolute). */
  get summaryDiscrepancy(): number {
    return this.roundCurrencyValue(this.totalCollected - this.escrowBalanceDisplay);
  }

  get totalsRow(): { [key: string]: string } | undefined {
    if (this.rowsDisplay.length === 0) {
      return undefined;
    }

    return {
      reservationCode: 'Total',
      depositDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('deposit')),
      collectedDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('collectedAmount')),
      owedDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('owedAmount')),
      tbtDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('toBeTransferredAmount')),
      returnedDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('returnedBalanceAmount')),
      transferredDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('transferredAmount')),
      paidDisplay: this.formatter.currencyUsd(this.sumSecurityDepositColumn('paidAmount'))
    };
  }

  sumSecurityDepositColumn(
    column: 'deposit' | 'collectedAmount' | 'owedAmount' | 'toBeTransferredAmount' | 'returnedBalanceAmount' | 'transferredAmount' | 'paidAmount'
  ): number {
    return this.roundCurrencyValue(
      this.rowsDisplay.reduce((sum, row) => sum + Number(row[column] ?? 0), 0)
    );
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    if (this.summaryAlignFrameId != null) {
      cancelAnimationFrame(this.summaryAlignFrameId);
    }
    this.summaryResizeObserver?.disconnect();
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'securityDeposits');
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
