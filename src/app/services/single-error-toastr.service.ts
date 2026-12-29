import { Injectable } from '@angular/core';
import { ActiveToast, IndividualConfig, ToastrService } from 'ngx-toastr';

/** Pass as the pop-up's options when part of the work was saved ("Property created, but ..."): that message replaces the server's error. */
export const PartialResultToast: Partial<IndividualConfig<unknown>> = { payload: 'partialResult' };

/**
 * One pop-up per failure. When the interceptor has shown a server error, the screen's own error or warning for that same failure is skipped,
 * except a PartialResultToast, which takes the server error's place.
 * Provided in place of ToastrService (app.config.ts), so screens keep injecting ToastrService.
 */
@Injectable({
  providedIn: 'root'
})
export class SingleErrorToastrService extends ToastrService {
  serverErrorToastId: number | null = null;

  //#region Single Error Toastr
  showServerError(message: string, title: string): void {
    this.serverErrorToastId = super.error(message, title).toastId;
    // The failed request reaches the screen's error handler before this timer runs, so only that failure's pop-ups are skipped.
    setTimeout(() => { this.serverErrorToastId = null; }, 0);
  }

  override error<ConfigPayload = unknown>(message?: string, title?: string, override?: Partial<IndividualConfig<ConfigPayload>>): ActiveToast<unknown> {
    return this.isSkipped(override) ? null : super.error(message, title, override);
  }

  override warning<ConfigPayload = unknown>(message?: string, title?: string, override?: Partial<IndividualConfig<ConfigPayload>>): ActiveToast<unknown> {
    return this.isSkipped(override) ? null : super.warning(message, title, override);
  }
  //#endregion

  //#region Helper Methods
  isSkipped(override?: Partial<IndividualConfig<unknown>>): boolean {
    if (this.serverErrorToastId === null) {
      return false;
    }
    if (override?.payload !== PartialResultToast.payload) {
      return true;
    }
    this.clear(this.serverErrorToastId);
    return false;
  }
  //#endregion
}
