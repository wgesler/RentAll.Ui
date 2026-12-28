import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { take } from 'rxjs';
import { ConfigService } from '../../../../services/config.service';
import { USER_GUIDE_SITE_EXCLUDED_TOPICS, USER_GUIDE_WELCOME_URL } from '../../../organizations/models/user-guide.model';

@Injectable({ providedIn: 'root' })
export class HelpGuideService {
  private router = inject(Router);
  private http = inject(HttpClient);
  private configService = inject(ConfigService);

  // Opens the User Guide signed in with the app's login (the API returns a short-lived sign-in address).
  open(topicUrl?: string): void {
    const resolvedTopicUrl = topicUrl || this.getCurrentTopicUrl();
    const topic = USER_GUIDE_SITE_EXCLUDED_TOPICS.some(excluded => resolvedTopicUrl === excluded || resolvedTopicUrl.startsWith(excluded + '/')) ? USER_GUIDE_WELCOME_URL : resolvedTopicUrl;
    const fallbackUrl = this.configService.config().userGuideSiteUrl + topic + '/';
    // Open the tab now (browsers block tabs opened after a request), then point it at the guide.
    const guideWindow = window.open('', '_blank');
    if (!guideWindow) {
      return;
    }
    guideWindow.opener = null;
    this.http.post<{ url: string }>(this.configService.config().apiUrl + 'auth/docs-session', { topic }).pipe(take(1)).subscribe({
      next: response => { guideWindow.location.href = response?.url || fallbackUrl; },
      error: () => { guideWindow.location.href = fallbackUrl; }
    });
  }

  getCurrentTopicUrl(): string {
    const parts = this.router.url.split('?')[0].split('/').filter(Boolean);
    const authIndex = parts.indexOf('auth');
    const topicUrl = (authIndex >= 0 ? parts[authIndex + 1] : parts[0]) || USER_GUIDE_WELCOME_URL;
    if (topicUrl === 'dashboard-staff' || topicUrl === 'dashboard-owner') {
      return 'dashboard';
    }
    return topicUrl;
  }
}
