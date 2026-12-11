import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { finalize, take } from 'rxjs';
import { MaterialModule } from '../../material.module';
import { emailRegex } from '../../regex/email-regex';
import { ContactUsRequest } from '../models/contact-us.model';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { ContactUsService } from '../services/contact-us.service';

@Component({
  standalone: true,
  selector: 'app-contact-us',
  imports: [MaterialModule, ReactiveFormsModule, PublicHeaderComponent],
  templateUrl: './contact-us.component.html',
  styleUrl: './contact-us.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ContactUsComponent {
  private fb = inject(FormBuilder);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  private contactUsService = inject(ContactUsService);

  isSubmitting = false;
  isSent = false;
  form: FormGroup = this.buildForm();

  //#region Contact-Us
  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.contactUsService.sendContactUs(this.getContactUsRequest()).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.markForCheck(); })).subscribe({
      next: () => {
        this.isSent = true;
        this.form.reset({ name: '', email: '', comments: '', website: '' });
      },
      error: (err) => {
        this.toastr.error(err?.error?.message || 'Your message could not be sent. Please call or email us instead.', 'Contact Us');
      }
    });
  }

  sendAnother(): void {
    this.isSent = false;
  }
  //#endregion

  //#region Build Form
  buildForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.pattern(emailRegex), Validators.maxLength(254)]],
      comments: ['', [Validators.required, Validators.maxLength(4000)]],
      website: ['']
    });
  }

  getContactUsRequest(): ContactUsRequest {
    const value = this.form.getRawValue();
    return { name: value.name.trim(), email: value.email.trim(), comments: value.comments.trim(), website: value.website } as ContactUsRequest;
  }
  //#endregion
}
