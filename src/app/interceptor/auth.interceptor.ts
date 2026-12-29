import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, EMPTY, Observable, catchError, filter, finalize, switchMap, take, throwError } from 'rxjs';
import { CommonMessage } from '../enums/common-message-enum';
import { AuthResponse } from '../public/login/models/auth-response';
import { AuthService } from '../services/auth.service';
import { LoadingBarService } from '../services/loading-bar.service';
import { SingleErrorToastrService } from '../services/single-error-toastr.service';
import { PurposefulAny } from '../shared/models/amorphous';
import { ErrorResponseDto } from '../shared/models/error-response';
import { retryTemporaryFailure } from '../shared/utils/startup-load.util';
import { STARTUP_REQUEST, SUPPRESS_AUTH_LOGOUT_ON_ERROR, SUPPRESS_GLOBAL_ERROR_TOAST } from './http-context';


const tokenSubject$: BehaviorSubject<PurposefulAny> = new BehaviorSubject<PurposefulAny>(null);
let isRefreshingToken: boolean = false;
let justRefreshed: boolean = false;
const refreshFailedToken = '__refresh_failed__';

// Helper function declarations
function extractApiErrorMessage(error: HttpErrorResponse): string | null {
  const errorData = error?.error;
  if (!errorData) {
    return null;
  }

  if (typeof errorData === 'string') {
    const trimmed = errorData.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof errorData === 'object') {
    const dtoMessage = (errorData as ErrorResponseDto).message;
    const message = typeof dtoMessage === 'string' && dtoMessage.trim() ? dtoMessage.trim() : null;
    if (message) {
      return message;
    }

    const altMessage = (errorData as any).Message;
    if (typeof altMessage === 'string' && altMessage.trim()) {
      return altMessage.trim();
    }

    // The server could not read the data that was sent. Its own title and field list are technical, so they are not shown.
    const errors = (errorData as any).errors;
    if (errors && typeof errors === 'object') {
      return CommonMessage.InvalidData;
    }

    const detail = (errorData as any).detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim();
    }
  }

  return null;
}

function shouldSuppressGlobalErrorToast(req: HttpRequest<PurposefulAny>): boolean {
  return req.context.get(SUPPRESS_GLOBAL_ERROR_TOAST) || req.context.get(STARTUP_REQUEST);
}

// Startup requests are tried again quietly, but not once the user has signed out or another user has signed in.
function sendRequest(req: HttpRequest<PurposefulAny>, next: HttpHandlerFn, authService: AuthService): Observable<HttpEvent<PurposefulAny>> {
  if (!req.context.get(STARTUP_REQUEST)) {
    return next(req);
  }

  const userId = authService.getUser()?.userId;
  return next(req).pipe(retryTemporaryFailure(() => !authService.isLoggingOut() && authService.getUser()?.userId === userId));
}

function shouldSuppressAuthLogoutOnError(req: HttpRequest<PurposefulAny>): boolean {
  return req.context.get(SUPPRESS_AUTH_LOGOUT_ON_ERROR);
}

function suppressOrLogout(req: HttpRequest<PurposefulAny>, authService: AuthService, error: unknown): Observable<HttpEvent<PurposefulAny>> {
  if (shouldSuppressAuthLogoutOnError(req)) {
    return throwError(() => error);
  }

  return logoutAndSuppress(authService);
}

function rejectDeniedRequest(req: HttpRequest<PurposefulAny>, error: HttpErrorResponse, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  if (!shouldSuppressGlobalErrorToast(req)) {
    showErrorToast(error, toastrService, CommonMessage.Error, false);
  }

  return throwError(() => error);
}

function showErrorToast(error: HttpErrorResponse, toastrService: SingleErrorToastrService, title: string = CommonMessage.Error, appendTryAgain: boolean = false): void {
  const apiMessage = extractApiErrorMessage(error);
  if (apiMessage && apiMessage !== CommonMessage.RequestFailed) {
    const message = appendTryAgain ? apiMessage + CommonMessage.TryAgain : apiMessage;
    toastrService.showServerError(message, title);
    return;
  }

  if (!apiMessage && (error.status === 401 || error.status === 403)) {
    toastrService.showServerError(CommonMessage.NoAccess, CommonMessage.Error);
    return;
  }

  // The API sends RequestFailed for a database failure, whatever the status. Otherwise the server gave no reason. Never show status codes.
  toastrService.showServerError(CommonMessage.RequestFailed + CommonMessage.TryAgain, apiMessage ? CommonMessage.ServiceError : title);
}

function addToken(req: HttpRequest<PurposefulAny>, authService: AuthService): HttpRequest<PurposefulAny> {
  const authData = authService.getAuthData();
  const authReq = (authData) ? req.clone({setHeaders: {Authorization: 'Bearer ' + authData.accessToken}}) : req;
  return authReq;
}

function logoutUser(authService: AuthService): Observable<PurposefulAny> {
  return authService.logout();
}

function isConnectionError(error: HttpErrorResponse): boolean {
  const payload = error?.error as PurposefulAny;
  return error.status === 0
    || payload instanceof ProgressEvent
    || (typeof payload === 'object' && payload !== null && payload.isTrusted === true);
}

// No answer from the server (weak signal, blocked or dropped request). The session is still good, so the user stays signed in.
function rejectConnectionError(req: HttpRequest<PurposefulAny>, error: HttpErrorResponse, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  if (!shouldSuppressGlobalErrorToast(req) && !shouldSuppressAuthLogoutOnError(req)) {
    toastrService.showServerError('Unable to connect to RentAll. Please check your internet connection and try again.', CommonMessage.Error);
  }

  return throwError(() => error);
}

function logoutAndSuppress(authService: AuthService): Observable<HttpEvent<PurposefulAny>> {
  return logoutUser(authService).pipe(
    switchMap(() => EMPTY)
  );
}

// 400 BadRequest: show API message globally when available
function handle400Error(req: HttpRequest<PurposefulAny>, error: HttpErrorResponse, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  if (!shouldSuppressGlobalErrorToast(req)) {
    showErrorToast(error, toastrService, CommonMessage.Error, false);
  }
  return throwError(() => error);
}

// 401 Unauthorized
function handle401Error(req: HttpRequest<PurposefulAny>, err: HttpErrorResponse, next: HttpHandlerFn, loadingBarService: LoadingBarService, authService: AuthService, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  // If user is logging out, do not attempt refresh/retry.
  if (authService.isLoggingOut()) {
    return EMPTY;
  }

  // A 401 after a successful refresh is a denied action, not an expired session.
  if (justRefreshed) {
    justRefreshed = false;
    return rejectDeniedRequest(req, err, toastrService);
  }
  
  if (!isRefreshingToken) {
    loadingBarService.show();
    isRefreshingToken = true;
    tokenSubject$.next(null);
    
    return authService.refresh().pipe(
      // Only a failed refresh ends the session. A refused action after a good refresh must never reach this.
      catchError(error => {
        // Release waiting requests when refresh fails.
        tokenSubject$.next(refreshFailedToken);
        if (error instanceof HttpErrorResponse && isConnectionError(error)) {
          return rejectConnectionError(req, error, toastrService) as Observable<never>;
        }
        return suppressOrLogout(req, authService, error) as Observable<never>;
      }),
      switchMap((authResponse: AuthResponse) => {
        if (authResponse && authResponse.accessToken) {
          tokenSubject$.next(authResponse.accessToken);
          justRefreshed = true;
          return next(addToken(req, authService)).pipe(
            catchError(retryError => {
              // Refresh succeeded, so this 401 is a denied action. Do not sign the user out.
              if (retryError instanceof HttpErrorResponse && retryError.status === 401) {
                justRefreshed = false;
                return rejectDeniedRequest(req, retryError, toastrService);
              }
              return throwError(() => retryError);
            })
          );
        }
        // If refresh response is invalid, release waiting requests and logout.
        tokenSubject$.next(refreshFailedToken);
        if (shouldSuppressAuthLogoutOnError(req)) {
          return throwError(() => err);
        }
        return logoutUser(authService);
      }),
      finalize(() => {
        isRefreshingToken = false;
        justRefreshed = false;
      })
    );
  } else {
    // Wait for token refresh - if it fails, logout will navigate away and cancel this
    return tokenSubject$.pipe(
      filter(token => token !== null), 
      take(1),
      switchMap(token => token === refreshFailedToken ? EMPTY : next(addToken(req, authService)))
    );
  }
}

function isAccountingPeriodClosedConflict(error: HttpErrorResponse): boolean {
  if (error.status !== 409) {
    return false;
  }

  const payload = error.error;
  if (!payload || typeof payload !== 'object') {
    return false;
  }

  const closedStatus = Number((payload as Record<string, unknown>)['closedStatus']
    ?? (payload as Record<string, unknown>)['ClosedStatus']);
  return closedStatus === 2 || closedStatus === 3;
}

// 409 Conflict: show API message globally when available
function handle409Error(req: HttpRequest<PurposefulAny>, error: HttpErrorResponse, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  if (!isAccountingPeriodClosedConflict(error) && !shouldSuppressGlobalErrorToast(req)) {
    showErrorToast(error, toastrService, CommonMessage.Error, false);
  }
  return throwError(() => error);
}

// 404 NotFound: rethrow so callers can treat missing resources (e.g. optional GETs) without a global toast
function handle404Error(error: HttpErrorResponse): Observable<HttpEvent<PurposefulAny>> {
  return throwError(() => error);
}

// 500+ and other errors: show API message globally when available
function handleDefaultError(req: HttpRequest<PurposefulAny>, error: HttpErrorResponse, toastrService: SingleErrorToastrService): Observable<HttpEvent<PurposefulAny>> {
  if (!shouldSuppressGlobalErrorToast(req)) {
    showErrorToast(error, toastrService, CommonMessage.ServiceError, true);
  }
  return throwError(() => error);
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Skip interceptor for anonymous endpoints
  if (req.url.endsWith('/auth/refresh') ||
      req.url.endsWith('/login') ||
      req.url.endsWith('/logout') ||
      req.url.startsWith('assets/') ||
      req.url.includes('/assets/') ||
      req.url.includes('/common/daily-quote') ||
      req.url.includes('/common/state') ||
      req.url.includes('/common/property-listing') ||
      req.url.includes('/common/owner-form')) {
    return next(req);
  }

  // Inject services at the top level (injection context)
  const loadingBarService = inject(LoadingBarService);
  const authService = inject(AuthService);
  const toastrService = inject(SingleErrorToastrService);

  // During explicit logout, silently ignore protected API requests.
  if (authService.isLoggingOut()) {
    return EMPTY;
  }

  // If there's no access token for a protected endpoint, avoid sending a request that will 401.
  const authData = authService.getAuthData();
  if (!authData?.accessToken) {
    return EMPTY;
  }

  loadingBarService.show();
  req = addToken(req, authService);

  return sendRequest(req, next, authService).pipe(
    catchError(error => {
      if (error instanceof HttpErrorResponse) {
        if (isConnectionError(error)) {
          return rejectConnectionError(req, error, toastrService);
        }
        if (req.url.includes('/organization/branding')) {
          return throwError(() => error);
        }
        switch ((error as HttpErrorResponse).status) {
          case 400:
            return handle400Error(req, error, toastrService);
          case 401:
            return handle401Error(req, error, next, loadingBarService, authService, toastrService);
          case 404:
            return handle404Error(error);
          case 409:
            return handle409Error(req, error, toastrService);
          default:
            return handleDefaultError(req, error, toastrService);
        }
      } else {
        loadingBarService.hide();
        return throwError(() => error);
      }
    }),
    finalize(() => {
      loadingBarService.hide();
    })
  );
};
