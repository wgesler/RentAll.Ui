import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { finalize, take } from 'rxjs';
import { MaterialModule } from '../../material.module';
import { emailRegex } from '../../regex/email-regex';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { PasswordResetService } from '../services/password-reset.service';

@Component({
  standalone: true,
  selector: 'app-forgot-password',
  imports: [MaterialModule, ReactiveFormsModule, RouterLink, PublicHeaderComponent],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ForgotPasswordComponent {
  private fb = inject(FormBuilder);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  private passwordResetService = inject(PasswordResetService);

  isSubmitting = false;
  sentMessage = '';
  form: FormGroup = this.buildForm();

  //#region Forgot-Password
  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.passwordResetService.forgotPassword({ email: this.form.getRawValue().email.trim() }).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.markForCheck(); })).subscribe({
      next: (response) => {
        this.sentMessage = response?.message || 'If an account exists for that email, we\'ve sent a link to reset your password.';
      },
      error: (err) => {
        this.toastr.error(err?.error?.message || 'The reset link could not be sent. Please try again later, or contact your administrator.', 'Forgot Password');
      }
    });
  }
  //#endregion

  //#region Build Form
  buildForm(): FormGroup {
    return this.fb.group({
      email: ['', [Validators.required, Validators.pattern(emailRegex), Validators.maxLength(250)]]
    });
  }
  //#endregion
}
