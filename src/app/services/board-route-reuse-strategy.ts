import { ComponentRef, Injectable, Injector, inject } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy, DetachedRouteHandle } from '@angular/router';
import { RouterToken } from '../app.routes.tokens';
import { AuthService } from './auth.service';

/** Keeps the reservation board alive when leaving it, so leaving and returning skip its teardown and rebuild. All other routes behave as default. */
@Injectable()
export class BoardRouteReuseStrategy extends BaseRouteReuseStrategy {
  // AuthService is looked up lazily: it depends on Router, which depends on this strategy, so injecting it here is circular.
  private injector = inject(Injector);

  storedBoardHandle: DetachedRouteHandle | null = null;
  isWatchingLogout = false;

  override shouldDetach(route: ActivatedRouteSnapshot): boolean {
    return this.isBoardRoute(route);
  }

  override store(route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
    if (!this.isBoardRoute(route)) {
      return;
    }
    // A null handle means Angular is reattaching the stored board: forget it, never destroy it.
    if (!handle) {
      this.storedBoardHandle = null;
      return;
    }
    if (this.storedBoardHandle && this.storedBoardHandle !== handle) {
      this.destroyStoredBoard();
    }
    this.storedBoardHandle = handle;
    this.watchLogout();
  }

  watchLogout(): void {
    if (this.isWatchingLogout) {
      return;
    }
    this.isWatchingLogout = true;
    this.injector.get(AuthService).getIsLoggedIn$().subscribe(isLoggedIn => {
      if (!isLoggedIn) {
        this.destroyStoredBoard();
      }
    });
  }

  override shouldAttach(route: ActivatedRouteSnapshot): boolean {
    return this.isBoardRoute(route) && this.storedBoardHandle !== null;
  }

  override retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle | null {
    return this.isBoardRoute(route) ? this.storedBoardHandle : null;
  }

  isBoardRoute(route: ActivatedRouteSnapshot): boolean {
    return route.routeConfig?.path === RouterToken.ReservationBoard && route.parent?.routeConfig?.path === RouterToken.Auth;
  }

  destroyStoredBoard(): void {
    const handle = this.storedBoardHandle as { componentRef?: ComponentRef<unknown> } | null;
    handle?.componentRef?.destroy();
    this.storedBoardHandle = null;
  }
}
