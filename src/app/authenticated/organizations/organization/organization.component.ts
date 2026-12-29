import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, filter, finalize, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService, ImageOptimizationFailedError } from '../../../services/utility.service';
import { FileDetails } from '../../../shared/models/fileDetails';
import { fileValidator } from '../../../validators/file-validator';
import { UserGroups } from '../../users/models/user-enums';
import { ClientRequestStatus, OrganizationType, getFeatureTypes, getOrganizationTypes } from '../models/organization-enum';
import { FeatureResponse, FeatureToggleCell } from '../models/organization-feature.model';
import { OrganizationRequest, OrganizationResponse } from '../models/organization.model';
import { ClientRequestResponse } from '../models/client-request.model';
import { ClientRequestService } from '../services/client-request.service';
import { OrganizationFeatureService } from '../services/organization-feature.service';
import { OrganizationService } from '../services/organization.service';
import { PartialResultToast } from '../../../services/single-error-toastr.service';

@Component({
    standalone: true,
    selector: 'app-organization',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule],
    templateUrl: './organization.component.html',
    styleUrl: './organization.component.scss'
})

export class OrganizationComponent implements OnInit, OnDestroy {
  @ViewChild('firstInput') firstInputRef: ElementRef<HTMLInputElement>;

  private cdr = inject(ChangeDetectorRef);
  private organizationService = inject(OrganizationService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private commonService = inject(CommonService);
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private authService = inject(AuthService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private clientRequestService = inject(ClientRequestService);

  organizationId: string;
  organization: OrganizationResponse;
  form: FormGroup;
  fileName: string = null;
  fileDetails: FileDetails = null;
  hasNewFileUpload: boolean = false; // Track if fileDetails is from a new upload vs API response
  logoPath: string = null;
  isSubmitting: boolean = false;
  isUploadingLogo: boolean = false;
  isAddMode: boolean = false;
  isSuperAdmin: boolean = false;
  hideAdminPassword: boolean = true;
  featureTypes = getFeatureTypes();
  organizationTypes = getOrganizationTypes();
  featureToggles: FeatureToggleCell[] = [];
  organizationFeaturesSubscribed = false;
  organizationFeaturesLoadItemCleared = false;
  states: string[] = [];
  clientRequestId: string | null = null;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['organization']));
  destroy$ = new Subject<void>();

  //#region Organization
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.isSuperAdmin = this.authService.hasRole(UserGroups.SuperAdmin);
    this.loadStates();
    const routeId = this.route.snapshot.paramMap.get('id');
    this.organizationId = routeId || '';
    this.isAddMode = this.organizationId === 'new';

    if (this.isAddMode) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organization');
      this.buildForm();
      this.clientRequestId = this.route.snapshot.queryParamMap.get('clientRequestId');
      if (this.clientRequestId) {
        this.loadClientRequest();
      }
      this.scheduleFocusFirstField();
    } else {
      this.buildForm();
      this.getOrganization();
    }
  }

  getOrganization(): void {
    this.organizationService.getOrganizationByGuid(this.organizationId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organization'); })).subscribe({
      next: (response: OrganizationResponse) => {
        this.organization = response;
        // Load logo from fileDetails if present (contains base64 image data)
        if (response.fileDetails && response.fileDetails.file) {
          this.fileDetails = response.fileDetails;
          // Construct dataUrl from base64 file if not already set
          if (!this.fileDetails.dataUrl && this.fileDetails.contentType && this.fileDetails.file) {
            this.fileDetails.dataUrl = `data:${this.fileDetails.contentType};base64,${this.fileDetails.file}`;
          }
          this.hasNewFileUpload = false; // FileDetails from API, not a new upload
        }
        
        // Always preserve logoPath from response if it exists (even if fileDetails also exists)
        if (response.logoPath) {
          this.logoPath = response.logoPath;
        }
        this.populateForm();
        if (this.isSuperAdmin) {
          this.loadOrganizationFeatures();
        }
      },
      error: (err: HttpErrorResponse) => {
        this.isServiceError = true;
        if (err.status === 404) {
          // Handle not found error if business logic requires
        }
      }
    });
  }

  saveOrganization(): void {
    if (!this.form.valid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;

    // Bulk map: form → request, normalizing optional strings to empty string
    const formValue = this.form.getRawValue();
    const phoneDigits = this.formatterService.stripPhoneFormatting(formValue.phone);
    const faxDigits = this.formatterService.stripPhoneFormatting(formValue.fax);

    const isInternational = formValue.isInternational || false;
    const organizationRequest: OrganizationRequest = {
      ...formValue,
      address1: (formValue.address1 || '').trim(),
      address2: formValue.address2 || undefined,
      suite: formValue.suite || undefined,
      city: isInternational ? undefined : (formValue.city || '').trim() || undefined,
      state: isInternational ? undefined : (formValue.state || '').trim() || undefined,
      zip: isInternational ? undefined : (formValue.zip || '').trim() || undefined,
      website: formValue.website || undefined,
      contactName: formValue.contactName || undefined,
      contactEmail: formValue.contactEmail || undefined,
      sendGridName: (formValue.sendGridName || '').trim() || undefined,
      displayName: (formValue.displayName || '').trim() || undefined,
      suffixKeyName: (formValue.suffixKeyName || '').trim() || undefined,
      domain: (formValue.domain || '').trim(),
      adminPassword: this.isAddMode ? (formValue.adminPassword || '').trim() : undefined,
      phone: phoneDigits,
      fax: faxDigits || undefined,
      currentInvoiceNo: this.isAddMode ? 0 : (this.organization?.currentInvoiceNo ?? 0),
      isInternational: isInternational,
      // Send fileDetails if a new file was uploaded OR if fileDetails exists from API (preserve existing logo)
      // Otherwise: send logoPath (existing path, or null if logo was removed)
      fileDetails: (this.hasNewFileUpload || (this.fileDetails && this.fileDetails.file)) ? this.fileDetails : undefined,
      logoPath: (this.hasNewFileUpload || (this.fileDetails && this.fileDetails.file)) ? undefined : this.logoPath
    };

    // Defensive guard: required fields must remain non-empty
    // For international addresses, city, state, and zip are not required
    if (!organizationRequest.address1 || !organizationRequest.phone || !organizationRequest.domain ||
        (!isInternational && (!organizationRequest.city || !organizationRequest.state || !organizationRequest.zip))) {
      this.isSubmitting = false;
      this.form.markAllAsTouched();
      return;
    }

    if (!this.isAddMode) {
      organizationRequest.organizationId = this.organizationId;
      organizationRequest.organizationCode = this.organization?.organizationCode;
    }

    const save$ = this.isAddMode
      ? this.organizationService.createOrganization(organizationRequest)
      : this.organizationService.updateOrganization(organizationRequest);

    save$.pipe(take(1),finalize(() => this.isSubmitting = false)).subscribe({
      next: (savedOrganization: OrganizationResponse) => {
        const message = this.isAddMode ? 'Organization created successfully' : 'Organization updated successfully';
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        if (this.isAddMode && this.clientRequestId && savedOrganization?.organizationId) {
          this.markClientRequestConverted(savedOrganization.organizationId);
          return;
        }
        this.router.navigateByUrl(RouterUrl.OrganizationList);
      },
      error: (err: HttpErrorResponse) => {
        console.error('Organization Component - Error saving organization:', err);
      }
    });
  }
  //#endregion

  //#region Form Methods
  buildForm(): void {
    this.form = this.fb.group({
      organizationCode: new FormControl({ value: '', disabled: true }),
      organizationTypeId: new FormControl(OrganizationType.PropertyManagement, [Validators.required]),
      name: new FormControl('', [Validators.required]),
      displayName: new FormControl('', [Validators.maxLength(25)]),
      address1: new FormControl('', [Validators.required]),
      address2: new FormControl(''),
      suite: new FormControl(''),
      city: new FormControl('', [Validators.required]),
      state: new FormControl('', [Validators.required]),
      zip: new FormControl('', [Validators.required]),
      phone: new FormControl('', [Validators.required]),
      fax: new FormControl(''),
      contactName: new FormControl(''),
      contactEmail: new FormControl(''),
      sendGridName: new FormControl(''),
      suffixKeyName: new FormControl(''),
      website: new FormControl(''),
      domain: new FormControl('', [Validators.required]),
      adminPassword: new FormControl('', this.isAddMode ? [Validators.required, Validators.pattern(/^(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])\S{8,}$/)] : []),
      fileUpload: new FormControl('', { validators: [], asyncValidators: [fileValidator(['png', 'jpg', 'jpeg', 'jfif', 'gif', 'svg', 'heic', 'heif', 'pdf'], ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/heic', 'image/heif', 'application/pdf'], 2000000, true)] }),
      isInternational: new FormControl(false),
      isActive: new FormControl(true),
      isDemo: new FormControl(false),
      singleOffice: new FormControl(false)
    });

    // Setup conditional validation for international addresses
    this.setupConditionalFields();
  }

  setupConditionalFields(): void {
    this.form.get('isInternational')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(isInternational => {
      const cityControl = this.form.get('city');
      const stateControl = this.form.get('state');
      const zipControl = this.form.get('zip');

      if (isInternational) {
        cityControl?.clearValidators();
        stateControl?.clearValidators();
        zipControl?.clearValidators();
      } else {
        cityControl?.setValidators([Validators.required]);
        stateControl?.setValidators([Validators.required]);
        zipControl?.setValidators([Validators.required]);
      }

      cityControl?.updateValueAndValidity({ emitEvent: false });
      stateControl?.updateValueAndValidity({ emitEvent: false });
      zipControl?.updateValueAndValidity({ emitEvent: false });
    });
  }

  populateForm(): void {
    if (this.organization && this.form) {
      this.form.patchValue({
        organizationCode: this.organization.organizationCode || '',
        organizationTypeId: this.organization.organizationTypeId || OrganizationType.PropertyManagement,
        name: this.organization.name,
        displayName: this.organization.displayName || '',
        address1: this.organization.address1,
        address2: this.organization.address2 || '',
        suite: this.organization.suite || '',
        city: this.organization.city,
        state: this.organization.state,
        zip: this.organization.zip,
        phone: this.formatterService.phoneNumber(this.organization.phone),
        fax: this.formatterService.phoneNumber(this.organization.fax) || '',
        contactName: this.organization.contactName || '',
        contactEmail: this.organization.contactEmail || '',
        sendGridName: this.organization.sendGridName || '',
        suffixKeyName: this.organization.suffixKeyName || '',
        website: this.organization.website || '',
        domain: this.organization.domain || '',
        isInternational: this.organization.isInternational || false,
        isActive: this.organization.isActive,
        isDemo: this.organization.isDemo,
        singleOffice: this.organization.singleOffice
      });
    }
  }
  //#endregion

  //#region Data Load Methods
  loadStates(): void {
    const cachedStates = this.commonService.getStatesValue();
    if (cachedStates && cachedStates.length > 0) {
      this.states = [...cachedStates];
      return;
    }
    
    this.commonService.getStates().pipe(filter(states => states && states.length > 0), take(1)).subscribe({
      next: (states) => {
        this.states = [...states];
      },
      error: (err) => {
        console.error('Organization Component - Error loading states:', err);
      }
    });
  }

  loadOrganizationFeatures(): void {
    if (!this.isSuperAdmin || this.isAddMode || this.organizationFeaturesSubscribed) {
      return;
    }
    this.organizationFeaturesSubscribed = true;

    this.utilityService.addLoadItem(this.itemsToLoad$, 'organizationFeatures');
    this.organizationFeaturesLoadItemCleared = false;

    this.organizationFeatureService.ensureFeaturesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: (features) => {
        const organizationFeatures = this.filterFeaturesForOrganization(features || [], this.organizationId);
        this.featureToggles = this.buildFeatureToggles(organizationFeatures);
        this.clearOrganizationFeaturesLoadItemOnce();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Organization Component - Error loading features:', err);
        this.featureToggles = [];
        this.clearOrganizationFeaturesLoadItemOnce();
      }
    });
  }
  //#endregion

  //#region Feature Toggle Methods
  clearOrganizationFeaturesLoadItemOnce(): void {
    if (this.organizationFeaturesLoadItemCleared) {
      return;
    }
    this.organizationFeaturesLoadItemCleared = true;
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organizationFeatures');
  }

  filterFeaturesForOrganization(features: FeatureResponse[], organizationId: string): FeatureResponse[] {
    const normalizedOrganizationId = organizationId.trim().toLowerCase();
    return features.filter(feature => String(feature.organizationId ?? '').trim().toLowerCase() === normalizedOrganizationId);
  }

  buildFeatureToggles(features: FeatureResponse[]): FeatureToggleCell[] {
    return this.featureTypes.map(featureType => {
      const match = features.find(feature => feature.featureTypeId === featureType.value);
      return {
        featureTypeId: featureType.value,
        featureTypeLabel: featureType.label,
        featureId: match?.featureId,
        hasAccess: match?.hasAccess ?? false,
        isSaving: false
      };
    });
  }

  onFeatureToggle(toggleIndex: number, event: MatSlideToggleChange): void {
    const toggle = this.featureToggles[toggleIndex];
    if (!toggle || toggle.isSaving) {
      return;
    }

    const hasAccess = event.checked;
    const previousHasAccess = toggle.hasAccess;
    const previousFeatureId = toggle.featureId;

    toggle.hasAccess = hasAccess;
    toggle.isSaving = true;

    if (toggle.featureId) {
      this.organizationFeatureService.updateFeature({
        featureId: toggle.featureId,
        organizationId: this.organizationId,
        featureTypeId: toggle.featureTypeId,
        hasAccess
      }).pipe(take(1), finalize(() => { toggle.isSaving = false; })).subscribe({
        next: (response) => {
          toggle.hasAccess = response.hasAccess;
          toggle.featureId = response.featureId;
        },
        error: (err: HttpErrorResponse) => {
          toggle.hasAccess = previousHasAccess;
          toggle.featureId = previousFeatureId;
          event.source.checked = previousHasAccess;
          console.error('Organization Component - Error updating feature:', err);
          this.toastr.error('The feature access could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error, { timeOut: CommonTimeouts.Error });
        }
      });
      return;
    }

    if (!hasAccess) {
      toggle.hasAccess = previousHasAccess;
      toggle.isSaving = false;
      event.source.checked = previousHasAccess;
      return;
    }

    this.organizationFeatureService.createFeature({
      organizationId: this.organizationId,
      featureTypeId: toggle.featureTypeId,
      hasAccess: true
    }).pipe(take(1), finalize(() => { toggle.isSaving = false; })).subscribe({
      next: (response) => {
        toggle.hasAccess = response.hasAccess;
        toggle.featureId = response.featureId;
      },
      error: (err: HttpErrorResponse) => {
        toggle.hasAccess = previousHasAccess;
        toggle.featureId = previousFeatureId;
        event.source.checked = previousHasAccess;
        console.error('Organization Component - Error creating feature:', err);
        this.toastr.error('The feature access could not be updated. Please try again later, or contact your administrator.', CommonMessage.Error, { timeOut: CommonTimeouts.Error });
      }
    });
  }
  //#endregion

  //#region Client Request Methods
  /** Convert from Client Requests: the new Organization starts with the request's details and logo. */
  loadClientRequest(): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'clientRequest');
    this.clientRequestService.getClientRequestById(this.clientRequestId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'clientRequest'); })).subscribe({
      next: (clientRequest: ClientRequestResponse) => this.populateFormFromClientRequest(clientRequest),
      error: () => {
        this.clientRequestId = null;
      }
    });
  }

  populateFormFromClientRequest(clientRequest: ClientRequestResponse): void {
    this.form.patchValue({
      organizationTypeId: clientRequest.organizationTypeId || OrganizationType.PropertyManagement,
      name: clientRequest.name,
      displayName: clientRequest.displayName || '',
      address1: clientRequest.address1,
      address2: clientRequest.address2 || '',
      suite: clientRequest.suite || '',
      city: clientRequest.city || '',
      state: clientRequest.state || '',
      zip: clientRequest.zip || '',
      phone: this.formatterService.phoneNumber(clientRequest.phone),
      fax: this.formatterService.phoneNumber(clientRequest.fax) || '',
      contactName: `${clientRequest.contactFirstName || ''} ${clientRequest.contactLastName || ''}`.trim(),
      contactEmail: clientRequest.contactEmail || '',
      website: clientRequest.website || '',
      isInternational: clientRequest.isInternational || false
    });

    if (clientRequest.logo?.file) {
      const contentType = clientRequest.logo.contentType || 'image/png';
      this.fileDetails = { ...clientRequest.logo, dataUrl: clientRequest.logo.dataUrl || `data:${contentType};base64,${clientRequest.logo.file}` };
      this.fileName = clientRequest.logo.fileName;
      this.hasNewFileUpload = true;
      this.logoPath = null;
    }
    this.markViewForCheck();
  }

  /** After the Organization is created, the request is marked Converted with the new Organization. */
  markClientRequestConverted(organizationId: string): void {
    this.clientRequestService.updateClientRequestStatus(this.clientRequestId, { clientRequestStatusId: ClientRequestStatus.Converted, organizationId }).pipe(take(1)).subscribe({
      next: () => this.router.navigateByUrl(RouterUrl.OrganizationList),
      error: () => {
        this.toastr.error('The organization was created, but the client request could not be marked Converted. Please mark it Converted on the client request.', CommonMessage.Error, PartialResultToast);
        this.router.navigateByUrl(RouterUrl.OrganizationList);
      }
    });
  }
  //#endregion

  //#region Logo Methods
  async upload(event: Event): Promise<void> {
    this.isUploadingLogo = true;
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file) {
      this.isUploadingLogo = false;
      return;
    }

    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      this.fileName = payload.fileDetails.fileName;
      this.form.patchValue({ fileUpload: payload.uploadFile });
      this.form.get('fileUpload')?.updateValueAndValidity();
      this.logoPath = null;
      this.hasNewFileUpload = true;
      this.fileDetails = payload.fileDetails;
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      }
    } finally {
      this.isUploadingLogo = false;
    }
  }

  removeLogo(): void {
    this.logoPath = null;
    this.fileName = null;
    this.fileDetails = null;
    this.hasNewFileUpload = false; // Reset flag when logo is removed
    this.form.patchValue({ fileUpload: null });
    this.form.get('fileUpload').updateValueAndValidity();
  }
  //#endregion

  //#region Phone Helpers
  formatPhone(): void {
    this.formatterService.formatPhoneControl(this.form.get('phone'));
  }

  onPhoneInput(event: Event): void {
    this.formatterService.formatPhoneInput(event, this.form.get('phone'));
  }

  formatFax(): void {
    this.formatterService.formatPhoneControl(this.form.get('fax'));
  }

  onFaxInput(event: Event): void {
    this.formatterService.formatPhoneInput(event, this.form.get('fax'));
  }

  //#endregion

  //#region Form Response Methods
  focusFirstField(): void {
    const el = this.firstInputRef?.nativeElement;
    if (el?.focus) {
      el.focus();
    }
  }

  scheduleFocusFirstField(): void {
    if (!this.isAddMode) return;
    this.itemsToLoad$.pipe(filter(items => items.size === 0), take(1)).subscribe(() => {
      setTimeout(() => this.focusFirstField(), 100);
    });
  }

  onEnterKey(event: Event): void {
    const target = (event as KeyboardEvent).target as HTMLElement;
    if (target?.closest?.('.mat-mdc-select-panel') || target?.closest?.('.cdk-overlay-pane')) {
      return;
    }
    (event as KeyboardEvent).preventDefault();
    if (this.form?.valid && !this.isSubmitting) {
      this.saveOrganization();
    }
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  back(): void {
    this.router.navigateByUrl(RouterUrl.OrganizationList);
  }
  
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}

