import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { finalize, take } from 'rxjs';
import { MaterialModule } from '../../material.module';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { PasswordResetService } from '../services/password-reset.service';

@Component({
  standalone: true,
  selector: 'app-reset-password',
  imports: [MaterialModule, ReactiveFormsModule, RouterLink, PublicHeaderComponent],
  templateUrl: './reset-password.component.html',
  styleUrl: '../forgot-password/forgot-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ResetPasswordComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  private passwordResetService = inject(PasswordResetService);

  readonly minimumPasswordLength = 8;
  token = '';
  hidePassword = true;
  isSubmitting = false;
  errorMessage = '';
  form: FormGroup = this.buildForm();

  //#region Reset-Password
  ngOnInit(): void {
    this.token = (this.route.snapshot.queryParamMap.get('token') || '').trim();
    if (!this.token) {
      this.errorMessage = 'This reset link is invalid or has expired.';
    }
  }

  onSubmit(): void {
    if (this.form.invalid || !this.token) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.passwordResetService.resetPassword({ token: this.token, newPassword: this.form.getRawValue().newPassword }).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.markForCheck(); })).subscribe({
      next: () => {
        this.toastr.success('Log in with your new password.', 'Password Updated');
        this.router.navigateByUrl('/login');
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Your password could not be reset. Please try again later, or contact your administrator.';
      }
    });
  }
  //#endregion

  //#region Build Form
  buildForm(): FormGroup {
    return this.fb.group({
      newPassword: ['', [Validators.required, Validators.minLength(this.minimumPasswordLength), Validators.maxLength(128)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: [this.passwordsMatch] });
  }

  passwordsMatch(group: AbstractControl): ValidationErrors | null {
    const newPassword = group.get('newPassword')?.value ?? '';
    const confirmPassword = group.get('confirmPassword')?.value ?? '';
    return confirmPassword && newPassword !== confirmPassword ? { passwordsDoNotMatch: true } : null;
  }
  //#endregion
}
