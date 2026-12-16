import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Observable, Subject, finalize, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { NewClientFeatureOption } from '../../../public/models/client-request.model';
import { emailRegex } from '../../../regex/email-regex';
import { CommonService } from '../../../services/common.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { ImageOptimizationFailedError, UtilityService } from '../../../services/utility.service';
import { FileDetails } from '../../../shared/models/fileDetails';
import { ClientRequestResponse, ClientRequestUpdateRequest } from '../models/client-request.model';
import { ClientRequestStatus, getClientRequestStatus } from '../models/organization-enum';
import { ClientRequestService } from '../services/client-request.service';

const COUNT_PATTERN = /^\s*[0-9]+\s*$/;

/** Super Admin: one Get Started form request, editable with the same fields as the form. Convert saves, then opens a new Organization filled in from it; Decline closes it. */
@Component({
  standalone: true,
  selector: 'app-client-request',
  templateUrl: './client-request.component.html',
  styleUrl: './client-request.component.scss',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClientRequestComponent implements OnInit, OnDestroy {
  private clientRequestService = inject(ClientRequestService);
  private commonService = inject(CommonService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private toastr = inject(ToastrService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  clientRequestId = '';
  clientRequest: ClientRequestResponse | null = null;
  featureOptions: NewClientFeatureOption[] = [];
  selectedFeatureTypeIds = new Set<number>();
  states: string[] = [];
  logo: FileDetails | null = null;
  isLogoChanged = false;
  isUploadingLogo = false;
  isSubmitting = false;
  form: FormGroup = this.buildForm();

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['clientRequest']));
  destroy$ = new Subject<void>();

  //#region Client-Request
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.featureOptions = this.mappingService.mapNewClientFeatureOptions();
    this.form.get('isInternational')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAddressValidators());
    this.clientRequestId = this.route.snapshot.paramMap.get('id') || '';
    this.loadStates();
    this.loadClientRequest();
  }

  saveClientRequest(): void {
    this.save().subscribe({
      next: response => {
        this.applyClientRequest(response);
        this.toastr.success('Client request saved', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {}
    });
  }

  /** Saves any corrections first, so the new Organization is filled in from them. */
  convertClientRequest(): void {
    this.save().subscribe({
      next: () => this.router.navigate([RouterUrl.replaceTokens(RouterUrl.Organization, ['new'])], { queryParams: { clientRequestId: this.clientRequestId } }),
      error: () => {}
    });
  }

  save(): Observable<ClientRequestResponse> {
    return new Observable<ClientRequestResponse>(subscriber => {
      if (this.isSubmitting) {
        subscriber.complete();
        return;
      }
      if (this.form.invalid) {
        this.form.markAllAsTouched();
        this.markViewForCheck();
        subscriber.complete();
        return;
      }
      this.isSubmitting = true;
      this.markViewForCheck();
      this.clientRequestService.updateClientRequest(this.clientRequestId, this.getClientRequestUpdate()).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.detectChanges(); })).subscribe(subscriber);
    });
  }

  declineClientRequest(): void {
    this.updateStatus(ClientRequestStatus.Declined, 'Client request declined');
  }

  reopenClientRequest(): void {
    this.updateStatus(ClientRequestStatus.New, 'Client request reopened');
  }

  updateStatus(clientRequestStatusId: ClientRequestStatus, message: string): void {
    if (this.isSubmitting) {
      return;
    }
    this.isSubmitting = true;
    this.clientRequestService.updateClientRequestStatus(this.clientRequestId, { clientRequestStatusId }).pipe(take(1), finalize(() => { this.isSubmitting = false; this.cdr.detectChanges(); })).subscribe({
      next: response => {
        this.clientRequest = { ...response, logo: this.clientRequest?.logo };
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {}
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
  //#endregion

  //#region Data Load Methods
  loadClientRequest(): void {
    this.clientRequestService.getClientRequestById(this.clientRequestId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'clientRequest'); })).subscribe({
      next: response => this.applyClientRequest(response),
      error: () => {
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }

  loadStates(): void {
    this.commonService.getStates().pipe(takeUntil(this.destroy$)).subscribe(states => {
      this.states = [...(states || [])];
      this.markViewForCheck();
    });
    if (this.commonService.getStatesValue().length === 0) {
      this.commonService.loadStates();
    }
  }

  applyClientRequest(response: ClientRequestResponse): void {
    this.clientRequest = response;
    this.selectedFeatureTypeIds = new Set<number>(response.featureTypeIds || []);
    this.logo = response.logo?.file ? { ...response.logo, dataUrl: response.logo.dataUrl || `data:${response.logo.contentType || 'image/png'};base64,${response.logo.file}` } : null;
    this.isLogoChanged = false;
    this.form.reset({
      name: response.name,
      displayName: response.displayName || '',
      contactFirstName: response.contactFirstName,
      contactLastName: response.contactLastName,
      contactEmail: response.contactEmail,
      contactPhone: this.formatterService.phoneNumber(response.contactPhone),
      phone: this.formatterService.phoneNumber(response.phone),
      fax: this.formatterService.phoneNumber(response.fax) || '',
      website: response.website,
      isInternational: !!response.isInternational,
      address1: response.address1,
      address2: response.address2 || '',
      suite: response.suite || '',
      city: response.city || '',
      state: response.state || '',
      zip: response.zip || '',
      propertyCount: String(response.propertyCount ?? 0),
      officeCount: String(response.officeCount ?? 1)
    });
    this.applyAddressValidators();
    if (this.isConverted) {
      this.form.disable({ emitEvent: false });
    }
    this.markViewForCheck();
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
      officeCount: ['1', [Validators.required, Validators.pattern(COUNT_PATTERN)]]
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

  getClientRequestUpdate(): ClientRequestUpdateRequest {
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
      logo: this.isLogoChanged ? this.logo : null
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
      this.isLogoChanged = true;
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), 'Client Request');
      }
    } finally {
      this.isUploadingLogo = false;
      (event.target as HTMLInputElement).value = '';
      this.markViewForCheck();
    }
  }
  //#endregion

  //#region Get Methods
  get isNew(): boolean {
    return this.clientRequest?.clientRequestStatusId === ClientRequestStatus.New;
  }

  get isConverted(): boolean {
    return this.clientRequest?.clientRequestStatusId === ClientRequestStatus.Converted;
  }

  get statusLabel(): string {
    return getClientRequestStatus(this.clientRequest?.clientRequestStatusId);
  }

  get createdOnLabel(): string {
    return this.formatterService.formatDateString(this.clientRequest?.createdOn);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }

  back(): void {
    this.router.navigateByUrl(RouterUrl.ClientRequestList);
  }
  //#endregion
}
