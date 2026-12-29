import { DatePipe, DecimalPipe } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, isDevMode } from '@angular/core';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialogConfig } from '@angular/material/dialog';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { RouteReuseStrategy, provideRouter, withRouterConfig } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { Idle } from '@ng-idle/core';
import { Keepalive } from '@ng-idle/keepalive';
import { provideEnvironmentNgxMask } from 'ngx-mask';
import { ToastrService, provideToastr } from 'ngx-toastr';
import { routes } from './app.routes';
import { authInterceptor } from './interceptor/auth.interceptor';
import { BoardRouteReuseStrategy } from './services/board-route-reuse-strategy';
import { SingleErrorToastrService } from './services/single-error-toastr.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withRouterConfig({ onSameUrlNavigation: 'reload' })
    ), 
    { provide: RouteReuseStrategy, useClass: BoardRouteReuseStrategy },
    provideHttpClient(withInterceptors([authInterceptor])),
    provideEnvironmentNgxMask(),
    provideAnimationsAsync(),
    provideToastr({
      preventDuplicates: true
    }),
    { provide: ToastrService, useExisting: SingleErrorToastrService },
    DecimalPipe,
    DatePipe,
    Idle,
    Keepalive,
    {provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useValue: {
        // Handle default data overrides. Lookup 'JS spread syntax' if this still doesn't make sense.
        ...new MatDialogConfig(),  // inherit automatic default options

        width: '35rem'
      }
    },
    { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};