import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { Subject, finalize, take, takeUntil } from 'rxjs';
import { FeatureType } from '../../authenticated/organizations/models/organization-enum';
import { MaterialModule } from '../../material.module';
import { emailRegex } from '../../regex/email-regex';
import { FormatterService } from '../../services/formatter-service';
import { MappingService } from '../../services/mapping.service';
import { ImageOptimizationFailedError, UtilityService } from '../../services/utility.service';
import { FileDetails } from '../../shared/models/fileDetails';
import { ClientRequestCreateRequest, NewClientFeatureOption } from '../models/client-request.model';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { NewClientService } from '../services/new-client.service';

const COUNT_PATTERN = /^\s*[0-9]+\s*$/;

/** The public Get Started form: a prospective client's organization details, logo, features and size, saved for Super Admin review. */
@Component({
  standalone: true,
  selector: 'app-new-client',
  imports: [MaterialModule, ReactiveFormsModule, PublicHeaderComponent],
  templateUrl: './new-client.component.html',
  styleUrl: './new-client.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NewClientComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  private mappingService = inject(MappingService);
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private newClientService = inject(NewClientService);

  featureOptions: NewClientFeatureOption[] = [];
  states: string[] = [];
  selectedFeatureTypeIds = new Set<number>([FeatureType.Accounting]);
  logo: FileDetails | null = null;
  isUploadingLogo = false;
  isSubmitting = false;
  isSent = false;
  form: FormGroup = this.buildForm();

  destroy$ = new Subject<void>();

  //#region New-Client
  ngOnInit(): void {
    this.featureOptions = this.mappingService.mapNewClientFeatureOptions();
    this.form.get('isInternational')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAddressValidators());
    this.loadStates();
  }

  loadStates(): void {
    this.newClientService.getStates().pipe(take(1)).subscribe({
      next: (states) => {
        this.states = (states || []).map(state => state.code).filter(code => !!code);
        this.markViewForCheck();
      },
      error: () => {}
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.markViewForCheck();
    this.newClientService.submitClientRequest(this.getClientRequest()).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.detectChanges(); })).subscribe({
      next: () => {
        this.isSent = true;
        this.resetForm();
      },
      error: (err) => {
        this.isSubmitting = false;
        this.cdr.detectChanges();
        this.toastr.error(err?.error?.message || (typeof err?.error === 'string' ? err.error : '') || 'Your form could not be sent. Please call or email us instead.', 'Get Started');
      }
    });
  }

  toggleFeature(featureTypeId: number, isChecked: boolean): void {
    if (isChecked) {
      this.selectedFeatureTypeIds.add(featureTypeId);
    } else {
      this.selectedFeatureTypeIds.delete(featureTypeId);
    }
  }

  isFeatureSelected(option: NewClientFeatureOption): boolean {
    return option.isIncluded || this.selectedFeatureTypeIds.has(option.featureTypeId);
  }

  sendAnother(): void {
    this.isSent = false;
  }
  //#endregion

  //#region Build Form
  buildForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(250)]],
      displayName: ['', [Validators.maxLength(25)]],
      contactFirstName: ['', [Validators.required, Validators.maxLength(100)]],
      contactLastName: ['', [Validators.required, Validators.maxLength(100)]],
      contactEmail: ['', [Validators.required, Validators.pattern(emailRegex), Validators.maxLength(250)]],
      contactPhone: ['', [Validators.required, Validators.maxLength(25)]],
      phone: ['', [Validators.required, Validators.maxLength(25)]],
      fax: ['', [Validators.maxLength(25)]],
      website: ['', [Validators.required, Validators.maxLength(250)]],
      isInternational: [false],
      address1: ['', [Validators.required, Validators.maxLength(100)]],
      address2: ['', [Validators.maxLength(100)]],
      suite: ['', [Validators.maxLength(10)]],
      city: ['', [Validators.required, Validators.maxLength(100)]],
      state: ['', [Validators.required, Validators.maxLength(20)]],
      zip: ['', [Validators.required, Validators.maxLength(10)]],
      propertyCount: ['0', [Validators.required, Validators.pattern(COUNT_PATTERN)]],
      officeCount: ['1', [Validators.required, Validators.pattern(COUNT_PATTERN)]],
      homePage: ['']
    });
  }

  /** International addresses use Address 1 and 2 only, like the Organization form. */
  applyAddressValidators(): void {
    const isInternational = !!this.form.get('isInternational')?.value;
    [['city', 100], ['state', 20], ['zip', 10]].forEach(([field, maxLength]) => {
      const control = this.form.get(field as string);
      control?.setValidators(isInternational ? [] : [Validators.required, Validators.maxLength(maxLength as number)]);
      control?.updateValueAndValidity({ emitEvent: false });
    });
    this.markViewForCheck();
  }

  resetForm(): void {
    this.form.reset({ isInternational: false, propertyCount: '0', officeCount: '1', homePage: '' });
    this.applyAddressValidators();
    this.selectedFeatureTypeIds = new Set<number>([FeatureType.Accounting]);
    this.logo = null;
  }

  getClientRequest(): ClientRequestCreateRequest {
    const value = this.form.getRawValue();
    const isInternational = !!value.isInternational;
    return {
      name: (value.name || '').trim(),
      displayName: (value.displayName || '').trim() || undefined,
      address1: (value.address1 || '').trim(),
      address2: (value.address2 || '').trim() || undefined,
      suite: isInternational ? undefined : (value.suite || '').trim() || undefined,
      city: isInternational ? undefined : (value.city || '').trim() || undefined,
      state: isInternational ? undefined : (value.state || '').trim() || undefined,
      zip: isInternational ? undefined : (value.zip || '').trim() || undefined,
      isInternational,
      phone: this.formatterService.stripPhoneFormatting(value.phone),
      fax: this.formatterService.stripPhoneFormatting(value.fax) || undefined,
      contactFirstName: (value.contactFirstName || '').trim(),
      contactLastName: (value.contactLastName || '').trim(),
      contactEmail: (value.contactEmail || '').trim(),
      contactPhone: this.formatterService.stripPhoneFormatting(value.contactPhone),
      website: (value.website || '').trim(),
      propertyCount: Number(String(value.propertyCount).trim()) || 0,
      officeCount: Number(String(value.officeCount).trim()) || 1,
      featureTypeIds: [...this.selectedFeatureTypeIds],
      logo: this.logo,
      homePage: value.homePage || ''
    };
  }
  //#endregion

  //#region Phone Methods
  formatPhone(controlName: string): void {
    this.formatterService.formatPhoneControl(this.form.get(controlName));
  }

  onPhoneInput(event: Event, controlName: string): void {
    this.formatterService.formatPhoneInput(event, this.form.get(controlName));
  }
  //#endregion

  //#region Logo Methods
  async uploadLogo(event: Event): Promise<void> {
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file) {
      return;
    }

    this.isUploadingLogo = true;
    this.markViewForCheck();
    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      this.logo = payload.fileDetails;
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), 'Get Started');
      }
    } finally {
      this.isUploadingLogo = false;
      (event.target as HTMLInputElement).value = '';
      this.markViewForCheck();
    }
  }

  removeLogo(): void {
    this.logo = null;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
