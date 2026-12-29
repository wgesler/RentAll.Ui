import { HttpErrorResponse } from '@angular/common/http';
import { MonoTypeOperatorFunction, map, retry, throwError, timer } from 'rxjs';

const retryDelaysMs = [1000, 3000];
const failedLoadWaitMs = 10000;

/** Tries again after 1 second and after 3 more seconds, but only when the failure can clear up by itself (no connection, server busy or down). */
export function retryTemporaryFailure<T>(canRetry: () => boolean = () => true): MonoTypeOperatorFunction<T> {
  return retry({
    count: retryDelaysMs.length,
    delay: (error, retryCount) => {
      if (!isTemporaryFailure(error)) {
        return throwError(() => error);
      }
      return timer(retryDelaysMs[retryCount - 1]).pipe(map(() => {
        if (!canRetry()) {
          throw error;
        }
        return true;
      }));
    }
  });
}

function isTemporaryFailure(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500);
}

/**
 * Remembers that a shared list failed to load, so an empty list is not kept for the whole session.
 * The next page that needs the list asks again, but not more than once every 10 seconds.
 */
export class FailedLoad {
  private failedAt: number | null = null;

  markFailed(): void {
    this.failedAt = Date.now();
  }

  clear(): void {
    this.failedAt = null;
  }

  isFailed(): boolean {
    return this.failedAt !== null;
  }

  isTimeToTryAgain(): boolean {
    return this.failedAt !== null && Date.now() - this.failedAt >= failedLoadWaitMs;
  }
}
