
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterModule } from '@angular/router';
import { DEFAULT_INTERRUPTSOURCES, Idle } from '@ng-idle/core';
import { Keepalive, NgIdleKeepaliveModule } from '@ng-idle/keepalive';
import { Subject, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../../app.routes';
import { teardownCdkOverlayState, teardownCdkOverlayStateAfterPaint } from '../../../../shared/utils/cdk-overlay.util';
import { AuthService } from '../../../../services/auth.service';
import { UserReceiptDraftNoticeService } from '../../../maintenance/services/user-receipt-draft-notice.service';
import { GenericModalComponent } from '../../modals/generic/generic-modal.component';
import { PendingReceiptDraftsPromptComponent } from '../../pending-receipt-drafts-prompt/pending-receipt-drafts-prompt.component';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

@Component({
    standalone: true,
    selector: 'app-layout',
    imports: [RouterModule, HeaderComponent, SidebarComponent, MatButtonModule, MatIconModule, NgIdleKeepaliveModule, PendingReceiptDraftsPromptComponent],
    templateUrl: './layout.component.html',
    styleUrl: './layout.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class LayoutComponent implements OnInit, OnDestroy {
  private idle = inject(Idle);
  private keepalive = inject(Keepalive);
  private cd = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private userReceiptDraftNoticeService = inject(UserReceiptDraftNoticeService);

  timeoutData = { data: { title: 'Session Expiring', message: 'Your session is about to end due to inactivity. Would you like to continue?', no: 'Leave', yes: 'Stay' } };
  static isIdleModalOn = false;

  isLoading = true;
  idleMonitor: boolean = false;
  dialogRef: MatDialogRef<GenericModalComponent>;
  showPendingReceiptDraftsPrompt = false;

  destroy$ = new Subject<void>();

  constructor() {
    const idle = this.idle;
 

    // How long the user can be inactive before considered idle, in seconds
    idle.setIdle(3600); // 1 hour
    // How long the user can be idle before considered timed out, in seconds
    idle.setTimeout(120); // (120) 2 minutes
    // Sets the default interrupts, in this case, things like clicks, scrolls, touches to the document
    idle.setInterrupts(DEFAULT_INTERRUPTSOURCES);

    idle.onIdleEnd.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.userIsActive();
      this.cd.markForCheck();
    })

    idle.onTimeout.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.userIsTimedOut();
    })

    idle.onIdleStart.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.userIsIdle();
    })
  }

  //#region Layout
  ngOnInit(): void {
    this.idleMonitor = true;
    this.idle.watch();

    this.userReceiptDraftNoticeService.resetLoginPrompt();
    this.userReceiptDraftNoticeService.hasPendingUserReceiptDrafts$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.syncPendingReceiptDraftsPrompt());

    this.authService.getIsLoggedIn$().pipe(takeUntil(this.destroy$)).subscribe(isLoggedIn => {
      if (!isLoggedIn) {
        this.userReceiptDraftNoticeService.clearPendingNotice();
        this.showPendingReceiptDraftsPrompt = false;
        this.cd.markForCheck();
        return;
      }
    });

    this.authService.jwtChanged$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.authService.getIsLoggedIn() || this.authService.isLoggingOut()) {
        return;
      }
      this.stopIdleMonitoring();
    });

    this.syncPendingReceiptDraftsPrompt();
  }
  //#endregion

  //#region Form Response Methods
  onPendingReceiptDraftsPromptYes(): void {
    this.userReceiptDraftNoticeService.markLoginPromptHandled();
    this.userReceiptDraftNoticeService.requestOpenReceiptsDrafts();
    this.showPendingReceiptDraftsPrompt = false;
    this.cd.markForCheck();
    void this.router.navigateByUrl(`${RouterUrl.MaintenanceList}?tab=2`);
  }

  onPendingReceiptDraftsPromptNo(): void {
    this.userReceiptDraftNoticeService.markLoginPromptHandled();
    this.showPendingReceiptDraftsPrompt = false;
    this.cd.markForCheck();
  }
  //#endregion

  //#region Helper Methods
  syncPendingReceiptDraftsPrompt(): void {
    this.showPendingReceiptDraftsPrompt = this.userReceiptDraftNoticeService.shouldShowLoginPrompt();
    this.cd.markForCheck();
  }

  // Step one: Idle detected, launch logout dialog
  userIsIdle(): void {
    if (LayoutComponent.isIdleModalOn)
      return;

    LayoutComponent.isIdleModalOn = true;
    this.dialogRef = this.dialog.open(GenericModalComponent, this.timeoutData);
    this.dialogRef.afterClosed().pipe(take(1)).subscribe({
      next: result => {
        LayoutComponent.isIdleModalOn = false;
        if (!result) {
          this.endIdle();
        }
      }
    });
  }

  // Step two: Only gets called between isIdle and isTimedOut as fail-safe
  userIsActive(): void {
    if (LayoutComponent.isIdleModalOn)
      return;

    this.dialogRef?.close();
    this.endIdle();
  }

  // Step three: No more chances, logout — close dialog first; afterClosed drives endIdle().
  userIsTimedOut(): void {
    if (LayoutComponent.isIdleModalOn) {
      this.dialogRef?.close(false);
      return;
    }

    this.endIdle();
  }

  endIdle(): void {
    if (!this.idleMonitor) {
      return;
    }

    this.stopIdleMonitoring();
    teardownCdkOverlayStateAfterPaint(() => this.authService.logout());
  }

  /** Stops ng-idle and closes the timeout dialog without logging out (used when auth already cleared). */
stopIdleMonitoring(): void {
    if (!this.idleMonitor) {
      return;
    }

    this.destroy$.next();
    this.idle.stop();
    this.keepalive.stop();
    this.dialog.closeAll();
    teardownCdkOverlayState();
    this.idleMonitor = false;
    LayoutComponent.isIdleModalOn = false;
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion

}
