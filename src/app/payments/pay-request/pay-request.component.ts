import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, take, takeUntil } from 'rxjs';
import { BankAccountType, getBankAccountTypes } from '../../authenticated/organizations/models/organization-enum';
import { MaterialModule } from '../../material.module';
import { UtilityService } from '../../services/utility.service';
import { PayMethodChoice, PayRequestAchRequest, PayRequestAchResponse, PayRequestResponse, PayResponseMessage, PayResponseMessageType, PayResponseResponse } from '../models/pay-request.model';
import { PayRequestService } from '../services/pay-request.service';

/**
 * The page the payment email links to (payments/pay-request?token=..). Public: the payer has no login.
 * The payer picks card, ACH Debit or both. Card: Number's own form in an iFrame (card numbers never touch RentAll);
 * when it's submitted, Number sends the iFrame to our pay-response page, which saves the result and posts it back here.
 * ACH Debit: our own form; the API passes the bank numbers straight to Number (ACH/Combo, no debit) and keeps only
 * the consent ID and last four digits.
 */
@Component({
  standalone: true,
  selector: 'app-pay-request',
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './pay-request.component.html',
  styleUrl: './pay-request.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayRequestComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private payRequestService = inject(PayRequestService);
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef);
  private utilityService = inject(UtilityService);

  token = '';
  errorMessage = '';
  request: PayRequestResponse | null = null;

  method: PayMethodChoice = 'card';
  cardFormUrl: SafeResourceUrl | null = null;
  isLoadingCardForm = false;
  cardFormError = '';
  cardResult: PayResponseResponse | null = null;
  cardAuthorized = false;
  @ViewChild('cardFrame') cardFrame?: ElementRef<HTMLIFrameElement>;

  // ACH Debit form. The numbers are sent once to the API (then Number) and never stored on this page.
  ach: PayRequestAchRequest = { routingNumber: '', accountNumber: '', confirmAccountNumber: '', accountType: BankAccountType.PersonalChecking, nameOnAccount: '', bankName: '', authorized: false };
  readonly achAccountTypes = getBankAccountTypes();
  isSavingAch = false;
  achResult: PayRequestAchResponse | null = null;
  achError = '';
  achSubmitted = false;
  accountNumberVisible = false;
  confirmAccountNumberVisible = false;

  readonly onMessage = (event: MessageEvent): void => this.handleMessage(event);
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['payRequest']));
  destroy$ = new Subject<void>();

  //#region ACH Debit
  digits(value: string): string {
    return (value || '').replace(/\D/g, '');
  }

  get routingValid(): boolean {
    return this.utilityService.isValidRoutingNumber(this.ach.routingNumber);
  }

  get routingError(): string {
    const d = this.digits(this.ach.routingNumber);
    if (!d) {
      return 'Please enter the 9-digit routing number.';
    }
    return d.length !== 9 ? 'Routing number must be 9 digits.' : this.routingValid ? '' : 'This routing number is not valid. Please check it.';
  }

  get accountError(): string {
    const raw = (this.ach.accountNumber || '').trim();
    const d = this.digits(raw);
    if (!d) {
      return 'Please enter the account number.';
    }
    return d.length !== raw.length || d.length < 4 || d.length > 17 ? 'Account number must be 4 to 17 digits.' : '';
  }

  get confirmError(): string {
    return this.digits(this.ach.confirmAccountNumber) !== this.digits(this.ach.accountNumber) ? 'Account numbers do not match.' : '';
  }

  get nameError(): string {
    return (this.ach.nameOnAccount || '').trim().length < 2 ? 'Please enter the name on the account.' : '';
  }

  get bankNameError(): string {
    return (this.ach.bankName || '').trim().length < 2 ? 'Please enter the bank name.' : '';
  }

  get achValid(): boolean {
    return !this.routingError && !this.accountError && !this.confirmError && !this.nameError && !this.bankNameError && this.ach.authorized;
  }

  onDigitsOnlyInput(event: Event, field: 'routingNumber' | 'accountNumber' | 'confirmAccountNumber'): void {
    const input = event.target as HTMLInputElement;
    const v = input.value.replace(/\D/g, '');
    if (input.value !== v) {
      input.value = v;
    }
    this.ach[field] = v;
  }

  toggleAccountNumberVisibility(): void {
    this.accountNumberVisible = !this.accountNumberVisible;
  }

  toggleConfirmAccountNumberVisibility(): void {
    this.confirmAccountNumberVisible = !this.confirmAccountNumberVisible;
  }

  saveAch(): void {
    this.achSubmitted = true;
    this.achError = '';
    if (!this.achValid || this.isSavingAch) {
      if (!this.ach.authorized && !this.routingError && !this.accountError && !this.confirmError && !this.nameError && !this.bankNameError) {
        this.achError = 'Please accept the ACH authorization.';
      }
      this.cdr.markForCheck();
      return;
    }
    this.isSavingAch = true;
    this.payRequestService.saveAch(this.token, { ...this.ach }).pipe(take(1)).subscribe({
      next: (result) => {
        this.isSavingAch = false;
        this.achResult = result;
        if (result.saved) {
          // Don't keep the numbers on the page once they're saved.
          this.ach = { ...this.ach, routingNumber: '', accountNumber: '', confirmAccountNumber: '' };
        } else {
          this.achError = result.message;
        }
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.isSavingAch = false;
        this.achError = this.errorText(err, 'Your bank account could not be saved. Please try again later, or contact us.');
        this.cdr.markForCheck();
      }
    });
  }

  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    // Reserve the scrollbar's space so the page doesn't shift sideways when its height changes.
    document.documentElement.style.scrollbarGutter = 'stable';
    this.token = (this.route.snapshot.queryParamMap.get('token') || '').trim();
    if (!this.token) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payRequest');
      this.errorMessage = 'This payment link is not complete. Please use the link from your email.';
      return;
    }

    window.addEventListener('message', this.onMessage);
    this.payRequestService.getPayRequest(this.token).pipe(take(1)).subscribe({
      next: (request) => {
        this.request = request;
        this.ach.nameOnAccount = request.tenantName || '';
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payRequest');
        this.loadCardFormIfNeeded();
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payRequest');
        // The API answers with text (expired link) or an ErrorResponseDto { message } (link not valid, server failure).
        const apiMessage = typeof err?.error === 'string' ? err.error : (err?.error as { message?: string } | null)?.message;
        this.errorMessage = apiMessage?.trim() || 'This payment request could not be loaded. Please try again later, or contact us.';
        this.cdr.markForCheck();
      }
    });
  }
  //#endregion

  //#region Get Methods
  /** The office's card surcharges for the disclosure; empty when the office doesn't surcharge. */
  get cardSurcharges(): { label: string; percent: number }[] {
    const request = this.request;
    if (!request) {
      return [];
    }
    return [
      { label: 'Visa', percent: Number(request.visaSurchargePercent) || 0 },
      { label: 'MC', percent: Number(request.masterCardSurchargePercent) || 0 },
      { label: 'Amex', percent: Number(request.amexSurchargePercent) || 0 },
      { label: 'Discover', percent: Number(request.discoverSurchargePercent) || 0 }
    ].filter(surcharge => surcharge.percent > 0);
  }

  /** Each card with its own rate, always in the order Visa, MC, Amex, Discover: "Visa 3.5%, MC 3.5%, Amex 4%, Discover 4%". */
  get cardSurchargeText(): string {
    return this.cardSurcharges
      .map(surcharge => `${surcharge.label} ${Number(surcharge.percent.toFixed(2))}%`)
      .join(', ');
  }

  /** The card form unlocks once the tenant checks the authorization (which includes the surcharge disclosure). */
  get isCardFormUnlocked(): boolean {
    return this.cardAuthorized;
  }

  get showCardStep(): boolean {
    return this.method === 'card' || this.method === 'both';
  }

  get cardSaved(): boolean {
    return !!this.cardResult?.saved;
  }

  get achSaved(): boolean {
    return !!this.achResult?.saved;
  }

  /** Everything the payer chose is saved: show the thank-you view in place of the forms. */
  get allSaved(): boolean {
    return (!this.showCardStep || this.cardSaved) && (!this.showBankStep || this.achSaved) && (this.cardSaved || this.achSaved);
  }

  get showBankStep(): boolean {
    return this.method === 'bank' || this.method === 'both';
  }
  //#endregion

  //#region Form Response Methods
  onMethodChange(): void {
    this.loadCardFormIfNeeded();
  }
  //#endregion

  //#region Data Load Methods
  /** Asks the API for a fresh Number card form; each open gets a new one, so old emails keep working. */
  loadCardFormIfNeeded(): void {
    if (!this.showCardStep || this.cardFormUrl || this.isLoadingCardForm || this.cardResult?.saved) {
      return;
    }
    this.isLoadingCardForm = true;
    this.cardFormError = '';
    this.payRequestService.createCardForm(this.token).pipe(take(1)).subscribe({
      next: (form) => {
        this.cardFormUrl = this.sanitizer.bypassSecurityTrustResourceUrl(form.formUrl);
        this.isLoadingCardForm = false;
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.payRequestService.clearCardForm(this.token);
        this.isLoadingCardForm = false;
        this.cardFormError = this.errorText(err, 'The card form could not be loaded. Please try again later, or contact us.');
        this.cdr.markForCheck();
      }
    });
  }
  //#endregion

  //#region Helper Methods
  retryCardForm(): void {
    this.payRequestService.clearCardForm(this.token);
    this.cardFormUrl = null;
    this.cardResult = null;
    this.loadCardFormIfNeeded();
  }

  /** The pay-response page in the Number frame reports the saved result here. Only messages from that frame count. */
  handleMessage(event: MessageEvent): void {
    const fromOurFrame = !!this.cardFrame && event.source === this.cardFrame.nativeElement.contentWindow;
    if (!fromOurFrame && event.origin !== window.location.origin) {
      return;
    }
    const message = event.data as PayResponseMessage;
    if (message?.type !== PayResponseMessageType || !message.result) {
      return;
    }
    this.cardResult = message.result;
    if (message.result.saved) {
      this.cardFormUrl = null;
    }
    this.cdr.markForCheck();
  }

  errorText(err: HttpErrorResponse, fallback: string): string {
    return typeof err?.error === 'string' && err.error.trim() ? err.error : fallback;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    document.documentElement.style.scrollbarGutter = '';
    window.removeEventListener('message', this.onMessage);
  
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
