import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { Subject, catchError, debounceTime, filter, finalize, of, switchMap, takeUntil } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { MaterialModule } from '../../../../material.module';
import { CommonMessage } from '../../../../enums/common-message-enum';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { BeginReconciliationDialogData, BeginReconciliationDialogResult, ReconcileDraftResponse } from '../../models/reconcile.model';
import { ChartOfAccountsService } from '../../services/chart-of-accounts.service';
import { ReconcileAdjustmentService } from '../../services/reconcile-adjustment.service';
import { ReconcileDraftService } from '../../services/reconcile-draft.service';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { ReconcileService } from '../../services/reconcile.service';

@Component({
  standalone: true,
  selector: 'app-begin-reconciliation-dialog',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './begin-reconciliation-dialog.component.html',
  styleUrl: './begin-reconciliation-dialog.component.scss'
})
export class BeginReconciliationDialogComponent implements OnInit, OnDestroy {
  protected data = inject<BeginReconciliationDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<BeginReconciliationDialogComponent, BeginReconciliationDialogResult | undefined>>(MatDialogRef);
  private fb = inject(FormBuilder);
  private mappingService = inject(MappingService);
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private toastr = inject(ToastrService);
  private reconcileAdjustmentService = inject(ReconcileAdjustmentService);
  private reconcileDraftService = inject(ReconcileDraftService);
  private reconcileService = inject(ReconcileService);
  private generalLedgerService = inject(GeneralLedgerService);
  private chartOfAccountsService = inject(ChartOfAccountsService);

  beginningBalance = 0;
  lastReconciledDate: string | null = null;
  isSaving = false;
  isUndoing = false;
  isApplyingDraft = false;

  form = this.fb.group({
    chartOfAccountId: [this.data.defaultChartOfAccountId as number | null, Validators.required],
    statementDate: [this.data.defaultStatementDate ?? new Date(), Validators.required],
    endingBalance: ['', Validators.required],
    serviceCharge: ['$0.00'],
    serviceChargeDate: [this.data.defaultStatementDate ?? new Date()],
    serviceChargeAccountId: [null as number | null],
    interestEarned: ['$0.00'],
    interestEarnedDate: [this.data.defaultStatementDate ?? new Date()],
    interestEarnedAccountId: [null as number | null]
  });

  destroy$ = new Subject<void>();

  //#region Begin Reconciliation Dialog
  ngOnInit(): void {
    if (this.data.existingSetup) {
      this.applyExistingSetup();
    } else {
      this.applySelectedAccountDefaults();
      this.loadReconcileDraftForSelectedAccount();
    }

    this.form.get('chartOfAccountId')?.valueChanges.pipe(
      switchMap(() => {
        this.applySelectedAccountDefaults();
        return this.fetchReconcileDraftForSelectedAccount();
      }),
      takeUntil(this.destroy$)
    ).subscribe(draft => {
      this.applyReconcileDraft(draft);
    });

    this.form.valueChanges.pipe(
      debounceTime(400),
      filter(() => !this.isApplyingDraft && !this.isSaving && this.canAutoSaveReconcileDraft()),
      switchMap(() => this.reconcileDraftService.saveReconcileDraft(this.buildSaveReconcileDraftRequestFromForm()).pipe(catchError(() => of(null)))),
      takeUntil(this.destroy$)
    ).subscribe();
  }

  get beginningBalanceDisplay(): string {
    return this.formatCurrency(this.beginningBalance);
  }

  get lastReconciledDateDisplay(): string {
    const lastReconciledDate = String(this.lastReconciledDate || '').trim();
    if (!lastReconciledDate) {
      return '';
    }

    return this.formatterService.formatDateString(lastReconciledDate);
  }

  get canUndoLastReconciliation(): boolean {
    return !this.isUndoing && !this.isSaving && String(this.lastReconciledDate || '').trim().length > 0;
  }

  formatCurrency(value: number): string {
    return this.formatterService.currencyUsd(value);
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onUndoLastReconciliation(): void {
    if (!this.canUndoLastReconciliation) {
      return;
    }

    const officeId = this.data.officeId;
    const accountId = Number(this.form.get('chartOfAccountId')?.value);
    if (!officeId || officeId <= 0 || !accountId) {
      this.toastr.error('Please select an account and office before undoing the reconciliation.', CommonMessage.Error);
      return;
    }

    this.isUndoing = true;
    this.reconcileService.removeLastReconcile(officeId, accountId).pipe(
      finalize(() => {
        this.isUndoing = false;
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: latestReconcile => {
        this.refreshDialogAfterUndo(accountId, latestReconcile?.endingBalance ?? null, latestReconcile?.statementDate ?? null);
        this.toastr.success('Last reconciliation undone.', 'Success');
      },
      error: (error: HttpErrorResponse | Error) => {
        const message = error instanceof HttpErrorResponse
          ? (error.error?.message || error.message || 'The last reconciliation could not be undone. Please try again later, or contact your administrator.')
          : (error.message || 'The last reconciliation could not be undone. Please try again later, or contact your administrator.');
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  refreshDialogAfterUndo(accountId: number, endingBalance: number | null, statementDate: string | null): void {
    // Tip data is returned from remove-last; re-seed defaults and reload like a fresh open.
    this.updateAccountReconcileDefault(accountId, endingBalance, statementDate);
    this.data.existingSetup = null;
    this.applySelectedAccountDefaults();
    this.loadReconcileDraftForSelectedAccount();
    this.chartOfAccountsService.notifyChartOfAccountsChanged();
  }

  onContinue(): void {
    if (this.isSaving) {
      return;
    }

    const chartOfAccountId = Number(this.form.get('chartOfAccountId')?.value);
    const statementDate = this.utilityService.toDateOnlyJsonString(this.form.get('statementDate')?.value);
    const endingBalanceInput = String(this.form.get('endingBalance')?.value || '').trim();
    const endingBalance = this.parseCurrencyField('endingBalance');
    const serviceCharge = this.parseCurrencyField('serviceCharge');
    const serviceChargeDate = this.utilityService.toDateOnlyJsonString(this.form.get('serviceChargeDate')?.value);
    const serviceChargeAccountId = this.toNullableNumber(this.form.get('serviceChargeAccountId')?.value);
    const interestEarned = this.parseCurrencyField('interestEarned');
    const interestEarnedDate = this.utilityService.toDateOnlyJsonString(this.form.get('interestEarnedDate')?.value);
    const interestEarnedAccountId = this.toNullableNumber(this.form.get('interestEarnedAccountId')?.value);
    let isValid = true;

    if (!chartOfAccountId) {
      this.form.get('chartOfAccountId')?.markAsTouched();
      isValid = false;
    }

    if (!statementDate) {
      this.form.get('statementDate')?.markAsTouched();
      isValid = false;
    }

    if (!endingBalanceInput || !Number.isFinite(endingBalance)) {
      this.form.get('endingBalance')?.markAsTouched();
      isValid = false;
    }

    if (this.isNonZeroAmount(serviceCharge)) {
      if (!serviceChargeDate) {
        this.form.get('serviceChargeDate')?.markAsTouched();
        isValid = false;
      }

      if (!serviceChargeAccountId) {
        this.form.get('serviceChargeAccountId')?.markAsTouched();
        isValid = false;
      }
    }

    if (this.isNonZeroAmount(interestEarned)) {
      if (!interestEarnedDate) {
        this.form.get('interestEarnedDate')?.markAsTouched();
        isValid = false;
      }

      if (!interestEarnedAccountId) {
        this.form.get('interestEarnedAccountId')?.markAsTouched();
        isValid = false;
      }
    }

    if (!isValid) {
      this.toastr.error('Please correct the highlighted fields before reconciling.', CommonMessage.Error);
      return;
    }

    const officeId = this.data.officeId;
    const organizationId = this.data.organizationId?.trim();
    if (!officeId || officeId <= 0 || !organizationId) {
      this.toastr.error('The reconciliation could not be started. Please close it and start again.', CommonMessage.Error);
      return;
    }

    this.isSaving = true;
    this.generalLedgerService.getReconcileBeginningBalance(officeId, chartOfAccountId, statementDate).pipe(
      catchError(() => of(this.beginningBalance)),
      switchMap(beginningBalance => {
        this.beginningBalance = this.utilityService.roundCurrency(beginningBalance);
        const setup: BeginReconciliationDialogResult = {
          chartOfAccountId,
          statementDate,
          beginningBalance: this.beginningBalance,
          endingBalance,
          serviceCharge,
          serviceChargeDate,
          serviceChargeAccountId,
          serviceChargeClassId: null,
          interestEarned,
          interestEarnedDate,
          interestEarnedAccountId,
          interestEarnedClassId: null,
          serviceChargeJournalEntryId: this.data.existingSetup?.serviceChargeJournalEntryId ?? null,
          interestEarnedJournalEntryId: this.data.existingSetup?.interestEarnedJournalEntryId ?? null
        };

        return this.reconcileDraftService.saveReconcileDraft(this.buildSaveReconcileDraftRequestFromForm()).pipe(
          switchMap(() => this.reconcileAdjustmentService.syncReconcileAdjustments(organizationId, officeId, setup, this.data.existingSetup))
        );
      }),
      finalize(() => {
        this.isSaving = false;
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: result => {
        this.dialogRef.close(result);
      },
      error: (error: HttpErrorResponse | Error) => {
        const message = error instanceof HttpErrorResponse
          ? (error.error?.message || error.message || 'The reconciliation could not be saved. Please try again later, or contact your administrator.')
          : (error.message || 'The reconciliation could not be saved. Please try again later, or contact your administrator.');
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  onCurrencyFocus(event: FocusEvent, controlName: 'endingBalance' | 'serviceCharge' | 'interestEarned'): void {
    this.formatterService.clearCurrencyOnFocus(event, this.form.get(controlName));
    setTimeout(() => (event.target as HTMLInputElement)?.select(), 0);
  }

  onCurrencyBlur(controlName: 'endingBalance' | 'serviceCharge' | 'interestEarned'): void {
    const defaultWhenEmpty = controlName === 'endingBalance' ? null : '$0.00';
    this.formatterService.formatCurrencyControl(this.form.get(controlName), defaultWhenEmpty);
  }
  //#endregion

  //#region Utility Methods
applySelectedAccountDefaults(): void {
    const accountDefault = this.resolveSelectedAccountDefault();
    this.lastReconciledDate = accountDefault?.statementDate ?? null;
    this.beginningBalance = accountDefault?.endingBalance ?? 0;
  }

loadReconcileDraftForSelectedAccount(): void {
    this.fetchReconcileDraftForSelectedAccount().pipe(
      takeUntil(this.destroy$)
    ).subscribe(draft => {
      this.applyReconcileDraft(draft);
    });
  }

fetchReconcileDraftForSelectedAccount() {
    const officeId = this.data.officeId;
    const chartOfAccountId = Number(this.form.get('chartOfAccountId')?.value);
    if (!officeId || officeId <= 0 || !chartOfAccountId) {
      return of(null);
    }

    return this.reconcileDraftService.getReconcileDraftByAccountId(officeId, chartOfAccountId);
  }

applyReconcileDraft(draft: ReconcileDraftResponse | null): void {
    this.isApplyingDraft = true;
    const accountDefault = this.resolveSelectedAccountDefault();
    const fallbackStatementDate = this.utilityService.parseCalendarDateInput(accountDefault?.statementDate ?? null)
      ?? this.data.defaultStatementDate
      ?? new Date();
    const defaultStatementDate = draft
      ? (this.utilityService.parseCalendarDateInput(draft.statementDate) ?? fallbackStatementDate)
      : fallbackStatementDate;
    const serviceChargeDate = draft
      ? (this.utilityService.parseCalendarDateInput(draft.serviceChargeDate) ?? defaultStatementDate)
      : defaultStatementDate;
    const interestEarnedDate = draft
      ? (this.utilityService.parseCalendarDateInput(draft.interestDate) ?? defaultStatementDate)
      : defaultStatementDate;

    this.form.patchValue({
      statementDate: defaultStatementDate,
      endingBalance: draft?.endingBalance == null ? '$0.00' : this.formatCurrencyFieldValue(draft.endingBalance, '$0.00'),
      serviceCharge: draft?.serviceChargeAmount == null ? '$0.00' : this.formatCurrencyFieldValue(draft.serviceChargeAmount, '$0.00'),
      serviceChargeDate,
      serviceChargeAccountId: draft?.serviceChargeAccountId ?? null,
      interestEarned: draft?.interestAmount == null ? '$0.00' : this.formatCurrencyFieldValue(draft.interestAmount, '$0.00'),
      interestEarnedDate,
      interestEarnedAccountId: draft?.interestAccountId ?? null
    }, { emitEvent: false });
    this.isApplyingDraft = false;
  }

buildSaveReconcileDraftRequestFromForm() {
    const chartOfAccountId = Number(this.form.get('chartOfAccountId')?.value);
    return this.buildSaveReconcileDraftRequest(
      chartOfAccountId,
      this.utilityService.toDateOnlyJsonString(this.form.get('statementDate')?.value),
      this.parseCurrencyField('endingBalance'),
      this.parseCurrencyField('serviceCharge'),
      this.utilityService.toDateOnlyJsonString(this.form.get('serviceChargeDate')?.value),
      this.toNullableNumber(this.form.get('serviceChargeAccountId')?.value),
      this.parseCurrencyField('interestEarned'),
      this.utilityService.toDateOnlyJsonString(this.form.get('interestEarnedDate')?.value),
      this.toNullableNumber(this.form.get('interestEarnedAccountId')?.value)
    );
  }

canAutoSaveReconcileDraft(): boolean {
    const officeId = this.data.officeId;
    const chartOfAccountId = Number(this.form.get('chartOfAccountId')?.value);
    const statementDate = this.utilityService.toDateOnlyJsonString(this.form.get('statementDate')?.value);
    const endingBalanceInput = String(this.form.get('endingBalance')?.value || '').trim();
    const endingBalance = this.parseCurrencyField('endingBalance');

    return !!officeId
      && officeId > 0
      && !!chartOfAccountId
      && !!statementDate
      && !!endingBalanceInput
      && Number.isFinite(endingBalance);
  }

buildSaveReconcileDraftRequest(chartOfAccountId: number, statementDate: string | null, endingBalance: number, serviceCharge: number, serviceChargeDate: string | null, serviceChargeAccountId: number | null, interestEarned: number, interestEarnedDate: string | null, interestEarnedAccountId: number | null) {
    return {
      officeId: this.data.officeId!,
      accountId: chartOfAccountId,
      statementDate,
      endingBalance,
      serviceChargeAmount: serviceCharge,
      serviceChargeDate,
      serviceChargeAccountId,
      interestAmount: interestEarned,
      interestDate: interestEarnedDate,
      interestAccountId: interestEarnedAccountId
    };
  }

resolveSelectedAccountDefault() {
    const chartOfAccountId = Number(this.form.get('chartOfAccountId')?.value);
    if (!chartOfAccountId) {
      return null;
    }

    return this.data.accountReconcileDefaults.find(account => account.chartOfAccountId === chartOfAccountId) ?? null;
  }

updateAccountReconcileDefault(chartOfAccountId: number, endingBalance: number | null, statementDate: string | null): void {
    const existing = this.data.accountReconcileDefaults.find(account => account.chartOfAccountId === chartOfAccountId);
    if (existing) {
      existing.endingBalance = endingBalance;
      existing.statementDate = statementDate;
      return;
    }

    this.data.accountReconcileDefaults.push({ chartOfAccountId, endingBalance, statementDate });
  }

applyExistingSetup(): void {
    const setup = this.data.existingSetup;
    if (!setup) {
      return;
    }

    this.isApplyingDraft = true;
    const statementDate = this.utilityService.parseCalendarDateInput(setup.statementDate);
    const defaultStatementDate = statementDate ?? this.data.defaultStatementDate ?? new Date();
    this.form.patchValue({
      chartOfAccountId: setup.chartOfAccountId,
      statementDate: defaultStatementDate,
      endingBalance: this.formatCurrencyFieldValue(setup.endingBalance, ''),
      serviceCharge: this.formatCurrencyFieldValue(setup.serviceCharge, '$0.00'),
      serviceChargeDate: this.parseOptionalDate(setup.serviceChargeDate) ?? defaultStatementDate,
      serviceChargeAccountId: setup.serviceChargeAccountId,
      interestEarned: this.formatCurrencyFieldValue(setup.interestEarned, '$0.00'),
      interestEarnedDate: this.parseOptionalDate(setup.interestEarnedDate) ?? defaultStatementDate,
      interestEarnedAccountId: setup.interestEarnedAccountId
    }, { emitEvent: false });
    this.isApplyingDraft = false;

    // Last reconciled / Undo come from the account tip (prior completed reconcile), not the in-progress setup.
    this.applySelectedAccountDefaults();
    this.beginningBalance = this.utilityService.roundCurrency(setup.beginningBalance);
  }

formatCurrencyFieldValue(value: number, defaultWhenZero: string): string {
    if (value === 0) {
      return defaultWhenZero;
    }

    return this.formatterService.currencyUsd(value);
  }

parseOptionalDate(value: string | null): Date | null {
    if (!value) {
      return null;
    }

    return this.utilityService.parseCalendarDateInput(value);
  }

parseCurrencyField(controlName: 'endingBalance' | 'serviceCharge' | 'interestEarned'): number {
    return this.mappingService.parseCurrencyValue(String(this.form.get(controlName)?.value || ''));
  }

toNullableNumber(value: unknown): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

isNonZeroAmount(amount: number): boolean {
    return Math.abs(amount) >= 0.005;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
