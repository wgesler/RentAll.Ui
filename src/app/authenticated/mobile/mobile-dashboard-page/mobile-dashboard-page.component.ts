import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { hasOwnerRole } from '../../shared/access/role-access';
import { MobileDashboardOwnerComponent } from '../mobile-dashboard-owner/mobile-dashboard-owner.component';
import { MobileDashboardComponent } from '../mobile-dashboard/mobile-dashboard.component';
import { MobilePullToRefreshDirective } from '../mobile-pull-to-refresh.directive';

@Component({
  standalone: true,
  selector: 'app-mobile-dashboard-page',
  imports: [MaterialModule, MobileDashboardComponent, MobileDashboardOwnerComponent, MobilePullToRefreshDirective],
  templateUrl: './mobile-dashboard-page.component.html',
  styleUrl: './mobile-dashboard-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileDashboardPageComponent {
  private authService = inject(AuthService);

  isOwnerDashboard = hasOwnerRole(this.authService.getUser()?.userGroups);
}
