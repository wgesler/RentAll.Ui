
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { SUPPRESS_GLOBAL_ERROR_TOAST } from '../../interceptor/http-context';
import { AfterViewInit, Component, CUSTOM_ELEMENTS_SCHEMA, HostListener, OnInit, inject } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { finalize, map, of, switchMap, take } from 'rxjs';
import { StorageKey } from '../../enums/storage-keys-enum';
import { MaterialModule } from '../../material.module';
import { GlobalSelectionService } from '../../authenticated/organizations/services/global-selection.service';
import { OrganizationFeatureService } from '../../authenticated/organizations/services/organization-feature.service';
import { emailRegex } from '../../regex/email-regex';
import { AuthService } from '../../services/auth.service';
import { resetViewportScroll, teardownCdkOverlayState, teardownCdkOverlayStateAfterPaint } from '../../shared/utils/cdk-overlay.util';
import { StorageService } from '../../services/storage.service';
import { getMobileStartupUrl } from '../../authenticated/mobile/mobile-nav';
import { isUsingMobileDevice, setUsingMobileDevice } from '../../authenticated/mobile/mobile-preference';
import { CommonService } from '../../services/common.service';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { LoginRequest } from './models/login-request';

@Component({
    standalone: true,
    selector: 'app-login',
    imports: [MaterialModule, ReactiveFormsModule, FormsModule, RouterLink, PublicHeaderComponent],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    templateUrl: './login.component.html',
    styleUrl: './login.component.scss'
})

export class LoginComponent implements OnInit, AfterViewInit {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private storageService = inject(StorageService);
  private authService = inject(AuthService);
  private globalSelectionService = inject(GlobalSelectionService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private commonService = inject(CommonService);

  backdropLogoUrl = '/assets/images/login-backdrop-rentall-exchange.png';

  checked = false;
  disabled = false;
  hide = true;
  isSubmitting = false;
  lastUserPointerAt = 0;
  username: string = '';
  password: string = '';
  rememberMe: boolean = false;
  usingMobileDevice: boolean = false;

  form: FormGroup = new FormGroup({
    title: new FormControl(''),
    description: new FormControl('')
  });

  constructor()
  {
    const username = this.storageService.getItem(StorageKey.Username);
    const password = this.storageService.getItem(StorageKey.Password);
 
    if (username) { this.username = username }
    if (password) { this.password = password }
    this.rememberMe = !!(username || password);
    this.usingMobileDevice = isUsingMobileDevice(this.storageService);

    this.form = this.fb.group({
      username: [this.username, [Validators.required, Validators.pattern(emailRegex)]],
      password: [this.password],
      rememberMe: [this.rememberMe],
      usingMobileDevice: [this.usingMobileDevice]
    });
  }

  //#region Login
  onSubmit() {
    this.syncCredentialsFromPage();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toastr.error('Please enter a valid email and password.', 'Login Failed');
      return;
    }
    
    this.isSubmitting = true;
    this.rememberMe = this.form.value.rememberMe;
    this.usingMobileDevice = !!this.form.value.usingMobileDevice;
    setUsingMobileDevice(this.storageService, this.usingMobileDevice);

    if (this.rememberMe) {
      this.storageService.addItem(StorageKey.Username, this.form.value.username);
      this.storageService.addItem(StorageKey.Password, this.form.value.password);
    } else {
      this.storageService.removeItem(StorageKey.Username);
      this.storageService.removeItem(StorageKey.Password);
    }

    this.authService.login(this.getLoginRequest()).pipe(
      take(1),
      switchMap(() => {
        const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
        if (!organizationId) {
          return of(true);
        }
        return this.organizationFeatureService.refreshFeatures(organizationId, new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true)).pipe(
          take(1),
          map(features => {
            if (!features?.length) {
              // The features didn't load, so use the ones that came with the sign-in.
              this.authService.seedOrganizationFeaturesFromJwt(this.authService.getUser());
            }
            return this.globalSelectionService.verifyMainProgramAccess(features || []);
          })
        );
      }),
      finalize(() => this.isSubmitting = false)
    ).subscribe({
      next: (allowed) => {
        if (!allowed) {
          this.toastr.error('Main Program access is not enabled for this organization. Please contact your administrator.', 'Login Failed');
          this.authService.logout();
          return;
        }
        if (this.authService.getIsLoggedIn()) {
          this.router.navigateByUrl(
            this.usingMobileDevice
              ? getMobileStartupUrl(this.authService, this.commonService.getOrganizationTypeId())
              : this.authService.getStartupPageUrl(this.commonService.getOrganizationTypeId())
          );
        } else {
           this.toastr.error('Your email and password are correct, but this device did not save the sign-in. Please make sure cookies are not blocked.', 'Login Failed');
        }
      },
      error: (err: HttpErrorResponse) => {
        const loginFailed = 'Login Failed';
        if (err.status === 400 || err.status === 401) {
          if (err.error?.message?.includes('invalid_grant')) {
            this.toastr.error('Invalid email or password. Please try again.', loginFailed);
          }
          else if (err.error?.message?.includes('not verified')) {
            this.toastr.error('Please verify your email', loginFailed);
          } 
          else {
            // Show a user-friendly message, fallback to server message if available
            const errorMessage = err.error?.message || 'Invalid email or password. Please try again.';
            this.toastr.error(errorMessage, loginFailed);
          }
        } else if (err.status === 0) {
          this.toastr.error('Unable to connect to RentAll. Please check your internet connection and try again.', loginFailed);
        } else if (err.status) {
          this.toastr.error('RentAll was unable to complete your login. Please try again later, or contact your administrator.', loginFailed);
        } else {
          this.toastr.error('Your email and password are correct, but RentAll could not be opened. Please try again later, or contact your administrator.', loginFailed);
        }
      }
    });
  }

  onCredentialFieldFocus(event: FocusEvent): void {
    if (!event.isTrusted) {
      return;
    }

    const input = event.target as HTMLInputElement | null;
    if (!input) {
      return;
    }

    if (this.isPhone()) {
      // Keeps the keyboard closed while the page opens. After the first tap, the phone's password fill and Next key may move the focus.
      if (this.lastUserPointerAt === 0) {
        setTimeout(() => input.blur(), 0);
      }
      return;
    }

    setTimeout(() => input.select(), 0);
  }

  blurAutofillFocus(): void {
    if (!this.isPhone() || this.lastUserPointerAt !== 0) {
      return;
    }

    const active = document.activeElement;
    if (active instanceof HTMLInputElement && (active.id === 'username' || active.id === 'password')) {
      active.blur();
    }
  }

  isPhone(): boolean {
    return window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(max-width: 959px)').matches;
  }

  /** Takes what the boxes show, because a phone's password fill can skip the form, and drops the space phone keyboards add after an email. */
  syncCredentialsFromPage(): void {
    const username = (document.getElementById('username') as HTMLInputElement | null)?.value ?? this.form.value.username;
    const password = (document.getElementById('password') as HTMLInputElement | null)?.value ?? this.form.value.password;
    this.form.patchValue({ username: (username || '').trim(), password });
  }

  getLoginRequest(): LoginRequest {
    return {username: this.form.value.username, password: this.form.value.password} as LoginRequest;
  }

  ngOnInit(): void {
    teardownCdkOverlayState();
    resetViewportScroll();
  }

  ngAfterViewInit(): void {
    teardownCdkOverlayStateAfterPaint(() => {
      teardownCdkOverlayState();
      resetViewportScroll();
      this.blurAutofillFocus();
    });
    if (this.isPhone()) {
      setTimeout(() => this.blurAutofillFocus(), 400);
    }
  }
  //#endregion

  //#region Helper Methods
  @HostListener('pointerdown')
  noteUserPointer(): void {
    this.lastUserPointerAt = Date.now();
  }
  //#endregion
}
