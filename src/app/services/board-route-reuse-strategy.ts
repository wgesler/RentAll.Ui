import { ComponentRef, Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy, DetachedRouteHandle } from '@angular/router';
import { RouterToken } from '../app.routes.tokens';
import { AuthService } from './auth.service';

/** Keeps the reservation board alive when leaving it, so leaving and returning skip its teardown and rebuild. All other routes behave as default. */
@Injectable()
export class BoardRouteReuseStrategy extends BaseRouteReuseStrategy {
  private authService = inject(AuthService);

  storedBoardHandle: DetachedRouteHandle | null = null;

  constructor() {
    super();
    this.authService.getIsLoggedIn$().subscribe(isLoggedIn => {
      if (!isLoggedIn) {
        this.destroyStoredBoard();
      }
    });
  }

  override shouldDetach(route: ActivatedRouteSnapshot): boolean {
    return this.isBoardRoute(route);
  }

  override store(route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
    if (!this.isBoardRoute(route)) {
      return;
    }
    if (this.storedBoardHandle && this.storedBoardHandle !== handle) {
      this.destroyStoredBoard();
    }
    this.storedBoardHandle = handle;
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
