import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, take, takeUntil } from 'rxjs';
import { PayResponseMessage, PayResponseMessageType, PayResponseResponse } from '../models/pay-request.model';
import { PayRequestService } from '../services/pay-request.service';
import { UtilityService } from '../../services/utility.service';

/**
 * Where Number sends the payer after the form is submitted (payments/pay-response/{token}?TXID=..&CID=..).
 * Public. It has the API confirm and save the result, then:
 *  - inside the pay-request page's iFrame (the normal case), posts the result to that page;
 *  - opened on its own, shows the result with a link to the company's website.
 */
@Component({
  standalone: true,
  selector: 'app-pay-response',
  imports: [CommonModule, MatIconModule],
  templateUrl: './pay-response.component.html',
  styleUrl: './pay-response.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayResponseComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private payRequestService = inject(PayRequestService);
  private cdr = inject(ChangeDetectorRef);
  private utilityService = inject(UtilityService);

  errorMessage = '';
  result: PayResponseResponse | null = null;
  readonly inFrame = window.parent !== window;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['payResponse']));
  destroy$ = new Subject<void>();

  //#region Pay Response
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    const token = (this.route.snapshot.paramMap.get('token') || '').trim();
    const query = this.route.snapshot.queryParamMap;
    const consentId = query.get('CID');

    if (!token) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payResponse');
      this.errorMessage = 'This payment link is not complete. Please use the link from your email.';
      return;
    }

    const allQuery: Record<string, string> = {};
    for (const key of query.keys) {
      allQuery[key] = query.get(key) ?? '';
    }
    // Everything after the path, in case Number returns something that isn't a normal query value.
    const raw = window.location.search + window.location.hash;
    this.payRequestService.sendPayResponse(token, allQuery, raw).pipe(take(1)).subscribe({
      next: (result) => {
        this.result = result;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payResponse');
        this.notifyParent(result);
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'payResponse');
        // The API answers with text (400) or an ErrorResponseDto { message } (500).
        const apiMessage = typeof err?.error === 'string' ? err.error : (err?.error as { message?: string } | null)?.message;
        this.errorMessage = apiMessage?.trim() || 'Your card could not be confirmed. Please contact us.';
        this.notifyParent({ saved: false, consentId: Number(consentId) || 0, message: this.errorMessage });
        this.cdr.markForCheck();
      }
    });
  }
  //#endregion

  //#region Helper Methods
  /** Tell the pay-request page (the page holding this frame) what happened. */
  notifyParent(result: PayResponseResponse): void {
    if (!this.inFrame) {
      return;
    }
    const message: PayResponseMessage = { type: PayResponseMessageType, result };
    // "*": after Number redirects the frame here, the browser may give this frame an opaque origin, and a message
    // addressed to our own origin is then silently dropped. The pay-request page only accepts it from its own frame.
    window.parent.postMessage(message, "*");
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
