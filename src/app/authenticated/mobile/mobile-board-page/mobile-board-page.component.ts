import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subject, filter, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../material.module';
import { MobilePullToRefreshDirective } from '../mobile-pull-to-refresh.directive';
import { MobileReservationBoardComponent } from '../mobile-reservation-board/mobile-reservation-board.component';
import { resolveMobileBoardReturnUrl } from '../mobile-nav';

@Component({
  standalone: true,
  selector: 'app-mobile-board-page',
  imports: [MaterialModule, MobileReservationBoardComponent, MobilePullToRefreshDirective],
  templateUrl: './mobile-board-page.component.html',
  styleUrl: './mobile-board-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileBoardPageComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  boardReturnUrl: string | null = null;

  destroy$ = new Subject<void>();

  //#region Mobile Board Page
  ngOnInit(): void {
    this.syncFromUrl();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntil(this.destroy$)).subscribe(() => {
      this.syncFromUrl();
    });
  }
  //#endregion

  //#region Helper Methods
  backToReturnUrl(): void {
    if (!this.boardReturnUrl) {
      return;
    }
    void this.router.navigateByUrl(this.boardReturnUrl);
  }

  syncFromUrl(): void {
    this.boardReturnUrl = resolveMobileBoardReturnUrl(this.router.url);
    this.cdr.markForCheck();
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

}
