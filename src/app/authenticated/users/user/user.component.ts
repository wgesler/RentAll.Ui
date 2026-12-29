import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject, ChangeDetectorRef } from '@angular/core';
import { AbstractControl, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Observable, Subject, concat, finalize, take, takeUntil, toArray } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService, ImageOptimizationFailedError } from '../../../services/utility.service';
import { FileDetails } from '../../../shared/models/fileDetails';
import { fileValidator } from '../../../validators/file-validator';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OrganizationResponse } from '../../organizations/models/organization.model';
import { AgentResponse, agentDropdownLabel } from '../../organizations/models/agent.model';
import { FeatureType, OrganizationType } from '../../organizations/models/organization-enum';
import { FeatureResponse } from '../../organizations/models/organization-feature.model';
import { AgentService } from '../../organizations/services/agent.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { OrganizationListService } from '../../organizations/services/organization-list.service';
import { OrganizationService } from '../../organizations/services/organization.service';
import { OrganizationFeatureService } from '../../organizations/services/organization-feature.service';
import { PropertyListResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { getAllowedStartupPages, getSidebarFilterOptionsForUser, isDefaultOrgAdminEmail, resolveStartupPageId } from '../../shared/access/role-access';
import { UserGroups, getUserGroupOptions } from '../models/user-enums';
import { UserDialogData, UserRequest, UserResponse } from '../models/user.model';
import { UserService } from '../services/user.service';

@Component({
    standalone: true,
    selector: 'app-user',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule],
    templateUrl: './user.component.html',
    styleUrl: './user.component.scss'
})

export class UserComponent implements OnInit, OnChanges, OnDestroy {
  @Input() id: string = 'new';
  @Input() selectedOrganizationId: string | null = null;
  @Output() closed = new EventEmitter<{ saved?: boolean; userId?: string }>();

  private cdr = inject(ChangeDetectorRef);
  private userService = inject(UserService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private organizationListService = inject(OrganizationListService);
  private organizationService = inject(OrganizationService);
  private organizationFeatureService = inject(OrganizationFeatureService);
  private officeService = inject(OfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private terminologyService = inject(TerminologyService);
  private agentService = inject(AgentService);
  private authService = inject(AuthService);
  private commonService = inject(CommonService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private propertyService = inject(PropertyService);
  globalOfficeId: number | null = null;
  private dialogData? = inject<UserDialogData>(MAT_DIALOG_DATA, { optional: true });
  private dialogRef = inject<MatDialogRef<UserComponent>>(MatDialogRef, { optional: true });

  agentFieldLabel = 'Agent';
  userId: string;
  user: UserResponse;
  form: FormGroup;
  isSubmitting: boolean = false;
  isAddMode: boolean = false;
  isDefaultOrgAdminReadOnly = false;
  isDialog: boolean = false;
  isEmbedded: boolean = true;
  selfEdit: boolean = false;
  hideCurrentPassword: boolean = true;
  hidePassword: boolean = true;
  hideConfirmPassword: boolean = true;
  availableUserGroups: { value: string, label: string }[] = [];
  availableStartupPages: { value: number, label: string }[] = [];
  organizations: OrganizationResponse[] = [];
  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  availableDefaultOffices: { value: number, name: string }[] = [];
  properties: PropertyListResponse[] = [];
  availableProperties: { value: string, label: string }[] = [];
  agents: AgentResponse[] = [];
  availableAgents: { value: string, label: string }[] = [];
  isPopulatingUserForm: boolean = false;
  isPrivilegedOfficeEditor: boolean = false;
  isCurrentUserSuperAdmin: boolean = false;
  hasDocuSignAccess = false;
  organizationId = '';
  allFeatures: FeatureResponse[] = [];
  
  // Profile picture properties
  isUploadingProfilePicture: boolean = false;
  fileName: string = null;
  fileDetails: FileDetails = null;
  hasNewFileUpload: boolean = false;
  profilePath: string = null;
  originalprofilePath: string = null;

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['user']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
    const dialogData = this.dialogData;

    // Check if component is opened in a dialog
    this.isDialog = !!dialogData?.isDialog;
    this.selfEdit = !!dialogData?.selfEdit;
    if (this.isDialog && dialogData?.userId) {
      this.userId = dialogData.userId;
      this.isAddMode = false;
    }
  }

  //#region User
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.isPrivilegedOfficeEditor = this.authService.isAdmin() || this.isChangingOwnAccess;
    this.isCurrentUserSuperAdmin = this.hasRole(UserGroups.SuperAdmin);
    this.initializeUserGroups();
    this.loadOrganizations();
    if (!this.isPrivilegedOfficeEditor) {
      this.loadOffices();
    }
    this.loadProperties();
    this.loadAgents();
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentFieldLabel());
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentFieldLabel());
    this.applyAgentFieldLabel();
    this.organizationFeatureService.getAllFeatures().pipe(takeUntil(this.destroy$)).subscribe(features => {
      this.allFeatures = features ?? [];
      this.initializeUserGroups();
      this.applyUserFeatureAccess(features);
      this.syncStartupPages();
    });
    this.loadUserFeatureAccess();
    
    // If opened in dialog, use dialog data
    if (this.isDialog && this.userId) {
      this.buildForm();
      this.setupPasswordValidation();
      this.getUser();
    } else {
      const routeId = this.route.snapshot.paramMap.get('id');
      if (routeId !== null) {
        this.isEmbedded = false;
        this.userId = routeId;
      } else {
        this.isEmbedded = true;
        this.userId = this.id ?? 'new';
      }

      this.isAddMode = this.userId === 'new';
      if (this.isAddMode) {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'user');
        this.buildForm();
        this.setupPasswordValidation();
      } else {
        this.buildForm();
        this.setupPasswordValidation();
        this.getUser();
      }
    }
  }

  getUser(): void {
    this.userService.getUserByGuid(this.userId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'user'); })).subscribe({
      next: (response: UserResponse) => {
        this.user = response;
        this.isPrivilegedOfficeEditor = this.authService.isAdmin() || this.isChangingOwnAccess;
        this.initializeUserGroups();
        if (this.isPrivilegedOfficeEditor && response.organizationId) {
          this.loadOfficesForUserOrganization(response.organizationId, response.officeAccess || []);
        }

        if (response.fileDetails && response.fileDetails.file) {
          this.fileDetails = response.fileDetails;
          this.hasNewFileUpload = false; 
        }
        
        if (response.profilePath) {
          this.profilePath = response.profilePath;
          this.originalprofilePath = response.profilePath; 
        }
        const currentUserId = (this.authService.getUser()?.userId || '').trim().toLowerCase();
        const editedUserId = (response.userId || '').trim().toLowerCase();
        const isEditingSelf = !!currentUserId && currentUserId === editedUserId;
        this.isDefaultOrgAdminReadOnly = this.isDefaultOrgAdminUser(response) && !this.isCurrentUserSuperAdmin && !isEditingSelf;
        this.buildForm();
        this.setupPasswordValidation();
        this.loadUserFeatureAccess();
        // Use setTimeout to defer form population to avoid ExpressionChangedAfterItHasBeenCheckedError
        setTimeout(() => {
          this.populateForm();
          if (this.isDefaultOrgAdminReadOnly) {
            this.form.disable();
          }
        }, 0);
      },
      error: () => {
        this.isServiceError = true;
      }
    });
  }

  saveUser(): void {
    if (this.isDefaultOrgAdminReadOnly) {
      return;
    }
    // Get changePassword toggle value first
    const changePassword = this.form.get('changePassword')?.value || false;
    
    // If password toggle is off, ensure password fields have no validators and no errors
    if (!changePassword) {
      const passwordControl = this.form.get('password');
      const confirmPasswordControl = this.form.get('confirmPassword');
      const currentPasswordControl = this.form.get('currentPassword');
      
      // Clear any errors on password fields
      passwordControl?.setErrors(null);
      confirmPasswordControl?.setErrors(null);
      if (currentPasswordControl) {
        currentPasswordControl.setErrors(null);
      }
      
      // Clear form-level password mismatch error if it exists
      const formErrors = this.form.errors;
      if (formErrors && formErrors['passwordMismatch']) {
        const newFormErrors = { ...formErrors };
        delete newFormErrors['passwordMismatch'];
        this.form.setErrors(Object.keys(newFormErrors).length > 0 ? newFormErrors : null);
      }
      
      // Update validity
      passwordControl?.updateValueAndValidity({ emitEvent: false });
      confirmPasswordControl?.updateValueAndValidity({ emitEvent: false });
      if (currentPasswordControl) {
        currentPasswordControl.updateValueAndValidity({ emitEvent: false });
      }
      this.form.updateValueAndValidity({ emitEvent: false });
    } else {
      // When changePassword is ON, ensure form validation is up to date
      // This helps clear any stale form-level errors when passwords match
      this.form.updateValueAndValidity({ emitEvent: false });
    }
    
    // Check form validity
    if (!this.form.valid) {
      this.form.markAllAsTouched();
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }

    this.isSubmitting = true;
    // Use getRawValue() to include disabled form controls
    const formValue = this.form.getRawValue();
    
    // Check if password change is being made in selfEdit mode - ONLY if toggle is enabled
    let passwordChangeRequest: Observable<any> | null = null;
    if (this.selfEdit && changePassword === true) {
      const currentPassword = formValue.currentPassword?.trim() || '';
      const newPassword = formValue.password?.trim() || '';
      const confirmPassword = formValue.confirmPassword?.trim() || '';
      const passwordControl = this.form.get('password');
      const confirmPasswordControl = this.form.get('confirmPassword');
      
      // Only send password change if all fields are provided and valid
      if (currentPassword !== '' && newPassword !== '' && confirmPassword !== '' &&
          passwordControl?.valid && confirmPasswordControl?.valid && 
          newPassword === confirmPassword) {
        passwordChangeRequest = this.authService.updatePassword(currentPassword, newPassword);
      }
    }

    const passwordValue = changePassword && formValue.password?.trim() ? formValue.password.trim() : null;
    
    // Ensure startupPageId is a number
    const startupPageIdValue = formValue.startupPageId !== undefined && formValue.startupPageId !== null
      ? (typeof formValue.startupPageId === 'number' ? formValue.startupPageId : parseInt(String(formValue.startupPageId), 10))
      : 0;
    const defaultPageSizeValue = formValue.defaultPageSize !== undefined && formValue.defaultPageSize !== null
      ? Math.max(1, Math.trunc(Number(formValue.defaultPageSize)))
      : 10;
    const defaultOfficeIdValue = formValue.defaultOffice !== undefined && formValue.defaultOffice !== null && String(formValue.defaultOffice).trim() !== ''
      ? (typeof formValue.defaultOffice === 'number' ? formValue.defaultOffice : parseInt(String(formValue.defaultOffice), 10))
      : null;
    const commissionRateValue = formValue.commissionRate !== undefined && formValue.commissionRate !== null && String(formValue.commissionRate).trim() !== ''
      ? parseFloat(String(formValue.commissionRate).replace(/[^0-9.]/g, ''))
      : null;
    
    const userRequest: UserRequest = {
      organizationId: this.canSelectOrganization
        ? formValue.organizationId
        : (this.organizationId || formValue.organizationId),
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      email: formValue.email,
      phone: formValue.phone ? this.formatterService.stripPhoneFormatting(formValue.phone) : '',
      password: (changePassword && passwordValue) ? passwordValue : null, // null if not changing password
      userGroups: formValue.userGroups || [],
      officeAccess: formValue.officeAccess || [],
      properties: formValue.properties || [],
      fileDetails: (this.hasNewFileUpload || (this.fileDetails && this.fileDetails.file)) ? this.fileDetails : undefined,
      profilePath: (this.hasNewFileUpload || (this.fileDetails && this.fileDetails.file)) ? undefined : this.profilePath,
      startupPageId: startupPageIdValue,
      defaultPageSize: defaultPageSizeValue,
      defaultOfficeId: defaultOfficeIdValue,
      agentId: formValue.agentId || null,
      commissionRate: commissionRateValue !== null && !isNaN(commissionRateValue) ? commissionRateValue : null,
      docuSignUserId: this.showDocuSignUserIdField
        ? this.parseOptionalGuid(formValue.docuSignUserId)
        : (this.user?.docuSignUserId ?? null),
      isActive: formValue.isActive,
      ableToChangeRoles: this.showAbleToChangeRoles && formValue.ableToChangeRoles === true
    };

    if (!this.isCurrentUserSuperAdmin && this.isSuperAdminAssignmentAttempt(userRequest.userGroups)) {
      this.toastr.error('You are not authorized to assign the Super Admin role. Please contact your administrator.', CommonMessage.Error);
      this.isSubmitting = false;
      return;
    }

    if (!this.isAddMode && this.user != null && this.user.contactId !== undefined) {
      userRequest.contactId = this.user.contactId;
    }

    // Non-admin editors should not modify privileged fields in edit mode.
    if (!this.isPrivilegedOfficeEditor && !this.isAddMode && this.user) {
      userRequest.organizationId = this.user.organizationId;
      userRequest.userGroups = this.user.userGroups || [];
      userRequest.officeAccess = this.user.officeAccess || [];
      userRequest.properties = this.user.properties || [];
      userRequest.defaultPageSize = this.user.defaultPageSize ?? userRequest.defaultPageSize;
      userRequest.defaultOfficeId = this.user.defaultOfficeId ?? userRequest.defaultOfficeId;
      userRequest.agentId = this.user.agentId || null;
      userRequest.commissionRate = this.user.commissionRate ?? null;
      userRequest.docuSignUserId = this.user.docuSignUserId ?? null;
      userRequest.isActive = this.user.isActive;
    }
    
    // For add mode, password is required if changePassword is enabled
    if (this.isAddMode && changePassword && !passwordValue) {
      this.form.get('password')?.markAsTouched();
      this.form.get('confirmPassword')?.markAsTouched();
      this.isSubmitting = false;
      return;
    }
    
    // For selfEdit mode, don't send password in user update (password change is handled separately)
    if (this.selfEdit && !this.isAddMode) {
      userRequest.password = null;
    }

    if (this.isAddMode) {
      this.userService.createUser(userRequest).pipe(take(1), finalize(() => this.isSubmitting = false)).subscribe({
        next: (response: UserResponse) => {
          this.toastr.success('User created successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
          this.handleCloseAfterSave(response.userId);
        },
        error: () => {}
      });
    } else {
      userRequest.userId = this.userId;
      
      // Check if there are any user updates (compare with original user data)
      // Also check for profile picture changes
      const hasProfilePictureChange = this.hasNewFileUpload || 
        (userRequest.fileDetails && this.user?.fileDetails?.file !== userRequest.fileDetails?.file) ||
        (userRequest.profilePath !== this.user?.profilePath);
      
      const hasUserUpdates = this.user ? (
        userRequest.firstName !== this.user.firstName ||
        userRequest.lastName !== this.user.lastName ||
        userRequest.email !== this.user.email ||
        userRequest.phone !== this.user.phone ||
        JSON.stringify(userRequest.userGroups) !== JSON.stringify(this.user.userGroups) ||
        JSON.stringify(userRequest.officeAccess) !== JSON.stringify(this.user.officeAccess) ||
        JSON.stringify(userRequest.properties) !== JSON.stringify(this.user.properties || []) ||
        userRequest.defaultPageSize !== (this.user.defaultPageSize ?? 10) ||
        userRequest.defaultOfficeId !== (this.user.defaultOfficeId ?? null) ||
        userRequest.isActive !== this.user.isActive ||
        userRequest.ableToChangeRoles !== this.user.ableToChangeRoles ||
        userRequest.organizationId !== this.user.organizationId ||
        userRequest.commissionRate !== (this.user.commissionRate ?? null) ||
        userRequest.docuSignUserId !== (this.user.docuSignUserId ?? null) ||
        hasProfilePictureChange
      ) : true; // If user data not loaded, assume there are updates to save

      // Handle password change and user update
      if (this.selfEdit) {
        const requests: Observable<any>[] = [];
        const shouldForceUserUpdate = this.isDialog;
        
        if (hasUserUpdates || shouldForceUserUpdate) {
          requests.push(this.userService.updateUser(userRequest));
        }

        // Password last: the user update saves the password it read, so running both at once could put the old password back.
        if (changePassword === true && passwordChangeRequest) {
          requests.push(passwordChangeRequest);
        }

        if (requests.length === 0) {
          // No changes to save
          this.isSubmitting = false;
          return;
        }

        // One after the other, in order (user update, then password).
        concat(...requests).pipe(toArray(), take(1), finalize(() => this.isSubmitting = false)).subscribe({
          next: () => {
            this.syncCurrentUserPagePreferences(undefined, userRequest);
            const messages = [];
            // Only show password updated message if toggle was enabled and request was made
            if (changePassword === true && passwordChangeRequest) messages.push('Password updated');
            if (hasUserUpdates || shouldForceUserUpdate) messages.push('User updated');
            this.toastr.success((messages.length > 0 ? messages.join(' and ') + ' successfully' : 'User updated successfully'), CommonMessage.Success, { timeOut: CommonTimeouts.Success });
            this.handleCloseAfterSave(this.userId);
          },
          error: () => {}
        });
      } else {
        // Regular admin update - always save if form is valid (hasUserUpdates check is for selfEdit only)
        // For admin, we save regardless to ensure profile picture and other changes are saved
        this.userService.updateUser(userRequest).pipe(take(1), finalize(() => this.isSubmitting = false)).subscribe({
          next: (response: UserResponse) => {
            this.syncCurrentUserPagePreferences(response, userRequest);
            this.toastr.success('User updated successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
            this.handleCloseAfterSave(response.userId || this.userId);
          },
          error: () => {}
        });
      }
    }
  }

syncCurrentUserPagePreferences(response: UserResponse | null | undefined, userRequest: UserRequest): void {
    const currentUser = this.authService.getUser();
    const currentUserId = (currentUser?.userId || '').trim().toLowerCase();
    const targetUserId = (response?.userId || this.userId || '').trim().toLowerCase();
    if (!currentUserId || !targetUserId || currentUserId !== targetUserId) {
      return;
    }

    const startupPageId = response?.startupPageId ?? userRequest.startupPageId ?? currentUser.startupPageId;
    const defaultPageSize = response?.defaultPageSize ?? userRequest.defaultPageSize ?? currentUser.defaultPageSize;
    const defaultOfficeId = response?.defaultOfficeId ?? userRequest.defaultOfficeId ?? currentUser.defaultOfficeId;

    this.authService.updateCurrentUserProfile({
      startupPage: startupPageId,
      startupPageId,
      defaultPageSize,
      defaultOfficeId
    });

    // Users who can switch their own roles and offices: reload so every menu and screen follows the new ones.
    const rolesChanged = JSON.stringify(userRequest.userGroups || []) !== JSON.stringify(this.user?.userGroups || []);
    const sortedOfficeIds = (officeIds: Array<number | string> | null | undefined) => (officeIds || []).map(Number).sort((a, b) => a - b).join(',');
    const officesChanged = sortedOfficeIds(userRequest.officeAccess) !== sortedOfficeIds(this.user?.officeAccess);
    const reloadForAccess = () => {
      if ((rolesChanged || officesChanged) && this.isChangingOwnAccess) {
        window.location.assign(`/${this.authService.getStartupPageUrl(this.commonService.getOrganizationTypeId()).replace(/^\/+/, '')}`);
      }
    };

    // Force-refresh auth payload so updated user preferences apply immediately across all views.
    this.authService.refresh().pipe(take(1)).subscribe({
      next: () => reloadForAccess(),
      error: () => reloadForAccess()
    });
  }
  //#endregion

  //#region Data Load Methods
  loadOrganizations(): void {
    if (this.isCurrentUserSuperAdmin) {
      this.organizationService.getOrganizations().pipe(take(1)).subscribe({
        next: (organizations) => {
          this.organizations = organizations || [];
          this.applyOrganizationFieldMode();
          this.initializeUserGroups();
          this.syncStartupPages();
          this.markViewForCheck();
        },
        error: () => {
          this.organizations = [];
        }
      });
      return;
    }

    this.organizationListService.getOrganizations().pipe(takeUntil(this.destroy$)).subscribe({
      next: (organizations) => {
        this.organizations = organizations || [];
        this.applyOrganizationFieldMode();
        this.initializeUserGroups();
        this.syncStartupPages();
        this.markViewForCheck();
      },
      error: () => {}
    });
  }

  get canSelectOrganization(): boolean {
    return this.isCurrentUserSuperAdmin;
  }

  get organizationDisplayName(): string {
    const organizationId = (
      this.form?.get('organizationId')?.value ||
      this.user?.organizationId ||
      this.organizationId ||
      ''
    ).trim();
    if (!organizationId) {
      return '';
    }

    const fromList = this.organizations.find(org => org.organizationId === organizationId);
    if (fromList?.name) {
      return fromList.name;
    }

    const cachedOrganization = this.commonService.getOrganizationValue();
    if (cachedOrganization?.organizationId === organizationId && cachedOrganization.name) {
      return cachedOrganization.name;
    }

    return '';
  }

  applySelectedOrganizationDefault(): void {
    if (!this.isAddMode || !this.form || this.selfEdit || !this.canSelectOrganization) {
      return;
    }
    const organizationId = (this.selectedOrganizationId || '').trim();
    if (!organizationId) {
      return;
    }
    const currentValue = (this.form.get('organizationId')?.value || '').trim();
    if (currentValue === organizationId) {
      return;
    }
    this.form.get('organizationId')?.setValue(organizationId);
  }

  applyOrganizationFieldMode(): void {
    if (!this.form) {
      return;
    }

    const organizationControl = this.form.get('organizationId');
    if (!organizationControl) {
      return;
    }

    if (this.canSelectOrganization) {
      organizationControl.enable({ emitEvent: false });
      if (this.isAddMode) {
        this.applySelectedOrganizationDefault();
      }
      return;
    }

    if (!this.isPrivilegedOfficeEditor && !this.isAddMode) {
      return;
    }

    const organizationId = (this.user?.organizationId || this.organizationId || '').trim();
    if (!organizationId) {
      return;
    }

    organizationControl.setValue(organizationId, { emitEvent: false });
    organizationControl.disable({ emitEvent: false });
    if (this.isPrivilegedOfficeEditor) {
      this.loadOfficesForUserOrganization(organizationId, this.form.get('officeAccess')?.value || []);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedOrganizationId'] && !changes['selectedOrganizationId'].firstChange && this.isAddMode) {
      this.applyOrganizationFieldMode();
    }
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe(() => {
      this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
        if (this.isPrivilegedOfficeEditor) {
          return;
        }
        this.offices = offices || [];
        this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
        this.filterOfficesByOrganization();
        this.initializeUserGroups();
      });
    });
  }

  loadOfficesForUserOrganization(organizationId: string, officeAccess: Array<number | string>): void {
    if (!this.isPrivilegedOfficeEditor) {
       return;
    }

    const selectedOfficeIds = new Set<number>(
      (officeAccess || [])
        .map(id => typeof id === 'string' ? parseInt(id, 10) : id)
        .filter(id => !isNaN(id))
    );

    const offices$ = this.isChangingOwnAccess ? this.officeService.getOfficesForOwnAccess(organizationId) : this.officeService.getOfficesByOrganization(organizationId);
    offices$.pipe(take(1)).subscribe({
      next: (offices: OfficeResponse[]) => {
        const scopedOffices = (offices || []).filter(office =>
          office.isActive || selectedOfficeIds.has(office.officeId)
        );

        this.offices = scopedOffices;
        this.availableOffices = this.mappingService.mapOfficesToDropdown(scopedOffices);
        this.initializeUserGroups();

        // Ensure selected user's office access remains checked after the office options refresh.
        if (this.form) {
          this.form.get('officeAccess')?.setValue([...selectedOfficeIds], { emitEvent: false });
          this.form.get('defaultOffice')?.setValue(this.user?.defaultOfficeId ?? null, { emitEvent: false });
          this.syncDefaultOfficeOptions();
        }
      },
      error: () => {
        this.availableOffices = [];
        this.availableDefaultOffices = [];
      }
    });
  }

  applyAgentFieldLabel(): void {
    this.agentFieldLabel = this.terminologyService.labelFor('Agent', this.globalOfficeId);
    this.applyAgentGroupLabel();
  }

  applyAgentGroupLabel(): void {
    const agentValue = UserGroups[UserGroups.Agent];
    this.availableUserGroups = this.availableUserGroups.map(group =>
      group.value === agentValue ? { ...group, label: this.agentFieldLabel } : group
    );
    this.markViewForCheck();
  }

  loadAgents(): void {
    this.agentService.getAgents().pipe(take(1)).subscribe({
      next: (agents: AgentResponse[]) => {
        this.agents = (agents || []).filter(agent => agent.isActive);
        this.availableAgents = this.agents
          .map(agent => ({
            value: agent.agentId,
            label: agentDropdownLabel(agent)
          }))
          .sort((a, b) => a.label.localeCompare(b.label));
      },
      error: () => {
        this.agents = [];
        this.availableAgents = [];
      }
    });
  }

  loadProperties(): void {
    this.propertyService.ensureActivePropertyListLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllActivePropertyList().pipe(takeUntil(this.destroy$)).subscribe((properties: PropertyListResponse[]) => {
          this.properties = properties || [];
          this.availableProperties = this.properties
            .map(property => ({
              value: property.propertyId,
              label: property.propertyCode
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
        });
      },
      error: () => {
        this.properties = [];
        this.availableProperties = [];
      }
    });
  }
  //#endregion

  //#region Form Methods
  buildForm(): void {
    const jwtDefaultOffice = this.authService.getUser()?.defaultOfficeId ?? null;
    const defaultOfficeAccess = this.isAddMode && jwtDefaultOffice !== null ? [jwtDefaultOffice] : [];
    const initialDefaultOffice = this.user?.defaultOfficeId ?? jwtDefaultOffice;
    // Password fields are optional by default - validators will be set conditionally based on changePassword toggle
    const formControls: any = {
      organizationId: new FormControl({ value: '', disabled: this.selfEdit }, [Validators.required]),
      firstName: new FormControl('', [Validators.required]),
      lastName: new FormControl('', [Validators.required]),
      email: new FormControl('', [Validators.required, Validators.email]),
      phone: new FormControl('', [Validators.required]),
      password: new FormControl('', [this.passwordStrengthValidator]),
      confirmPassword: new FormControl('', [this.passwordStrengthValidator, this.passwordMatchValidator.bind(this)]),
      userGroups: new FormControl([], [Validators.required, this.userGroupsRequiredValidator]),
      officeAccess: new FormControl({ value: defaultOfficeAccess, disabled: this.selfEdit && !this.isChangingOwnAccess }, [Validators.required]),
      properties: new FormControl([]),
      defaultOffice: new FormControl(initialDefaultOffice),
      changePassword: new FormControl(this.isAddMode ? true : false), // Toggle to enable/require password fields - default to true in add mode
      fileUpload: new FormControl(null, { validators: [], asyncValidators: [fileValidator(['png', 'jpg', 'jpeg', 'jfif', 'gif', 'svg', 'heic', 'heif', 'pdf'], ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/heic', 'image/heif', 'application/pdf'], 2000000, true)] }),
      startupPageId: new FormControl(0, [Validators.required]),
      defaultPageSize: new FormControl(10, [Validators.required, Validators.min(1)]),
      agentId: new FormControl(null),
      commissionRate: new FormControl('0.00'),
      docuSignUserId: new FormControl<string>('', [Validators.pattern(/^$|^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/)]),
      ableToChangeRoles: new FormControl({ value: false, disabled: !this.isCurrentUserSuperAdmin }),
      isActive: new FormControl(true)
    };

    // Add currentPassword field for selfEdit mode
    if (this.selfEdit) {
      formControls.currentPassword = new FormControl('', []);
    }

    // Create form without form-level password validator initially - we'll add it conditionally
    this.form = this.fb.group(formControls);

    if (!this.isPrivilegedOfficeEditor && !this.isAddMode) {
      this.form.get('organizationId')?.disable({ emitEvent: false });
      this.form.get('userGroups')?.disable({ emitEvent: false });
      this.form.get('officeAccess')?.disable({ emitEvent: false });
      this.form.get('properties')?.disable({ emitEvent: false });
      this.form.get('defaultOffice')?.disable({ emitEvent: false });
      this.form.get('agentId')?.disable({ emitEvent: false });
      this.form.get('commissionRate')?.disable({ emitEvent: false });
      this.form.get('isActive')?.disable({ emitEvent: false });
    }

    // Staying active, and for the default admin login keeping its email, is what lets these users back in to change their roles.
    if (this.isChangingOwnAccess) {
      this.form.get('isActive')?.disable({ emitEvent: false });
      if (isDefaultOrgAdminEmail(this.authService.getUser()?.email)) {
        this.form.get('email')?.disable({ emitEvent: false });
      }
    }

    this.applyCommissionRateState();
    
    // Setup changePassword toggle behavior
    this.form.get('changePassword')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((changePassword: boolean) => {
      const passwordControl = this.form.get('password');
      const confirmPasswordControl = this.form.get('confirmPassword');
      const currentPasswordControl = this.form.get('currentPassword');
      
      if (changePassword) {
        passwordControl?.enable();
        confirmPasswordControl?.enable();
        if (currentPasswordControl) {
          currentPasswordControl.enable();
        }

        passwordControl?.setValidators([Validators.required, this.passwordStrengthValidator]);
        confirmPasswordControl?.setValidators([Validators.required, this.passwordStrengthValidator, this.passwordMatchValidator.bind(this)]);
        if (this.selfEdit && currentPasswordControl) {
          currentPasswordControl.setValidators([Validators.required]);
        }
        
        // Add form-level password match validator when toggle is ON
        this.form.setValidators(this.passwordMatchValidator);
      } else {
        passwordControl?.disable();
        confirmPasswordControl?.disable();
        if (currentPasswordControl) {
          currentPasswordControl.disable();
        }
        
        passwordControl?.setValue('');
        confirmPasswordControl?.setValue('');
        if (currentPasswordControl) {
          currentPasswordControl.setValue('');
        }
        
        // Remove all validators when fields are disabled to prevent form validation errors
        passwordControl?.clearValidators();
        confirmPasswordControl?.clearValidators();
        if (currentPasswordControl) {
          currentPasswordControl.clearValidators();
        }
        
        this.form.clearValidators();
      }
      
      passwordControl?.updateValueAndValidity({ emitEvent: false });
      confirmPasswordControl?.updateValueAndValidity({ emitEvent: false });
      if (currentPasswordControl) {
        currentPasswordControl.updateValueAndValidity({ emitEvent: false });
      }
      this.form.updateValueAndValidity({ emitEvent: false });
    });
    
    // Initialize password fields based on changePassword toggle value
    // In add mode, changePassword defaults to true, so fields should be enabled
    const changePasswordValue = this.form.get('changePassword')?.value || false;
    if (!changePasswordValue) {
      const pwdControl = this.form.get('password');
      const confirmPwdControl = this.form.get('confirmPassword');
      const currentPwdControl = this.form.get('currentPassword');
      
      // Clear validators before disabling
      pwdControl?.clearValidators();
      confirmPwdControl?.clearValidators();
      if (currentPwdControl) {
        currentPwdControl.clearValidators();
      }
      
      // Remove form-level validator since toggle is OFF
      this.form.clearValidators();
      
      // Disable fields
      pwdControl?.disable();
      confirmPwdControl?.disable();
      if (currentPwdControl) {
        currentPwdControl.disable();
      }
      
      // Update validity after clearing validators and disabling
      pwdControl?.updateValueAndValidity({ emitEvent: false });
      confirmPwdControl?.updateValueAndValidity({ emitEvent: false });
      if (currentPwdControl) {
        currentPwdControl.updateValueAndValidity({ emitEvent: false });
      }
      
      // Update form-level validity
      this.form.updateValueAndValidity({ emitEvent: false });
    } else if (this.isAddMode) {
      // In add mode with changePassword true, ensure password fields are enabled and have validators
      const pwdControl = this.form.get('password');
      const confirmPwdControl = this.form.get('confirmPassword');
      
      pwdControl?.enable();
      confirmPwdControl?.enable();
      
      // Set required validators for add mode
      pwdControl?.setValidators([Validators.required, this.passwordStrengthValidator]);
      confirmPwdControl?.setValidators([Validators.required, this.passwordStrengthValidator, this.passwordMatchValidator.bind(this)]);
      
      // Add form-level password match validator
      this.form.setValidators(this.passwordMatchValidator);
      
      // Update validity
      pwdControl?.updateValueAndValidity({ emitEvent: false });
      confirmPwdControl?.updateValueAndValidity({ emitEvent: false });
      this.form.updateValueAndValidity({ emitEvent: false });
    }
    
    // Add conditional validation for selfEdit mode: if currentPassword is provided, password and confirmPassword are required
    // This is now handled by the changePassword toggle, but keeping for backward compatibility
    if (this.selfEdit) {
      this.form.get('currentPassword')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
        // Only apply if changePassword is enabled
        if (this.form.get('changePassword')?.value) {
          const currentPassword = this.form.get('currentPassword')?.value;
          const passwordControl = this.form.get('password');
          const confirmPasswordControl = this.form.get('confirmPassword');
          if (currentPassword && currentPassword.trim() !== '') {
            passwordControl?.setValidators([Validators.required, this.passwordStrengthValidator]);
            confirmPasswordControl?.setValidators([Validators.required, this.passwordStrengthValidator, this.passwordMatchValidator.bind(this)]);
          } else {
            passwordControl?.setValidators([this.passwordStrengthValidator]);
            confirmPasswordControl?.setValidators([this.passwordStrengthValidator, this.passwordMatchValidator.bind(this)]);
          }
          passwordControl?.updateValueAndValidity({ emitEvent: false });
          confirmPasswordControl?.updateValueAndValidity({ emitEvent: false });
        }
      });
    }
    
    // Reload offices when organization changes
    this.form.get('organizationId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((organizationId: string) => {
      if (this.isPrivilegedOfficeEditor && organizationId) {
        this.loadOfficesForUserOrganization(organizationId, this.form.get('officeAccess')?.value || []);
      } else {
        this.filterOfficesByOrganization();
      }
      this.loadUserFeatureAccess();
      this.initializeUserGroups();
      this.syncStartupPages();
      // Clear office access only for user-initiated organization changes.
      // Do not clear during initial populate from the loaded user record.
      if (!this.isPopulatingUserForm) {
        this.form.get('officeAccess')?.setValue([]);
        this.form.get('defaultOffice')?.setValue(null, { emitEvent: false });
      }
      this.syncDefaultOfficeOptions();
    });

    this.form.get('officeAccess')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.syncDefaultOfficeOptions();
    });

    this.form.get('userGroups')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((groups: string[]) => {
      if (!Array.isArray(groups) || !groups.some(group => ['Inspector', 'Housekeeping', 'Facilities'].includes(group))) {
        this.form.get('properties')?.setValue([], { emitEvent: false });
      }
      this.syncStartupPages();
    });

    this.form.get('agentId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.applyCommissionRateState();
    });

    this.applyOrganizationFieldMode();
    this.syncStartupPages();
  }

  populateForm(): void {
    if (this.user && this.form) {
      this.isPopulatingUserForm = true;
      this.form.get('organizationId')?.setValue(this.user.organizationId, { emitEvent: false });
      this.initializeUserGroups();
      // Normalize userGroups - convert numeric values or enum names to match our dropdown values
      const normalizeGroup = (group: string | number): string | null => {
        const groupStr = String(group).trim();
        const groupNum = typeof group === 'number' ? group : parseInt(groupStr, 10);
        
        // Check if it's a numeric value and convert to enum name
        if (!isNaN(groupNum) && groupNum > 0) {
          const enumKey = UserGroups[groupNum];
          if (enumKey && enumKey !== 'Unknown') {
            return enumKey;
          }
        }
        
        // Check if it matches an enum name directly (case-sensitive first)
        if (this.availableUserGroups.some(available => available.value === groupStr)) {
          return groupStr;
        }
        
        // Try case-insensitive match
        const matched = this.availableUserGroups.find(available => 
          available.value.toLowerCase() === groupStr.toLowerCase()
        );
        if (matched) {
          return matched.value;
        }
        
        return null;
      };
      
      const validUserGroups = (this.user.userGroups || [])
        .map(normalizeGroup)
        .filter((group): group is string => group !== null)
        .filter(group => this.isUserGroupSelectable(group));
      
      // Use setValue for the userGroups array to ensure it's properly set
      this.form.patchValue({
        organizationId: this.user.organizationId,
        firstName: this.user.firstName,
        lastName: this.user.lastName,
        email: this.user.email,
        phone: this.user.phone ? this.formatterService.phoneNumber(this.user.phone) : '',
        password: '', // Don't populate password in edit mode
        confirmPassword: '', // Don't populate confirm password in edit mode
        startupPageId: this.user.startupPageId ?? 0,
        defaultPageSize: this.user.defaultPageSize ?? 10,
        properties: this.user.properties || [],
        defaultOffice: this.user.defaultOfficeId ?? null,
        agentId: this.user.agentId ?? null,
        commissionRate: this.user.commissionRate !== null && this.user.commissionRate !== undefined
          ? Number(this.user.commissionRate).toFixed(2)
          : '0.00',
        docuSignUserId: this.user.docuSignUserId || '',
        isActive: this.user.isActive,
        ableToChangeRoles: this.user.ableToChangeRoles
      }, { emitEvent: false });
      
      // Set userGroups separately to ensure the array is properly set
      this.form.get('userGroups')?.setValue(validUserGroups);
      
      // Set officeAccess - normalize to array of numbers
      const officeAccess = this.user.officeAccess || [];
      const officeAccessNumbers = Array.isArray(officeAccess) 
        ? officeAccess.map(id => typeof id === 'string' ? parseInt(id, 10) : id).filter(id => !isNaN(id))
        : [];
      this.form.get('officeAccess')?.setValue(officeAccessNumbers);
      this.filterOfficesByOrganization();
      this.syncDefaultOfficeOptions();
      this.applyCommissionRateState();
      this.applyOrganizationFieldMode();
      this.syncStartupPages();
      this.isPopulatingUserForm = false;
     }
  }
  //#endregion
  
  //#region Filter & Formatting
  filterOfficesByOrganization(): void {
    // Get organization from form if available, otherwise from logged-in user
    const organizationId = this.form?.get('organizationId')?.value || this.authService.getUser()?.organizationId;
    const selectedOfficeIds = new Set<number>(
      ((this.form?.get('officeAccess')?.value as Array<number | string>) || this.user?.officeAccess || [])
        .map(id => typeof id === 'string' ? parseInt(id, 10) : id)
        .filter(id => !isNaN(id))
    );
    
    if (organizationId) {
      const filteredOffices = this.offices.filter(office => 
        office.organizationId === organizationId && (office.isActive || selectedOfficeIds.has(office.officeId))
      );
      this.availableOffices = this.mappingService.mapOfficesToDropdown(filteredOffices);
    } else {
      // If no organization selected, show all active offices (fallback)
      this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices.filter(office => office.isActive));
    }
    this.syncDefaultOfficeOptions();
  }

  syncDefaultOfficeOptions(): void {
    if (!this.form) {
      return;
    }

    const selectedOfficeIds = new Set<number>(
      (((this.form.get('officeAccess')?.value as Array<number | string>) || [])
        .map(id => typeof id === 'string' ? parseInt(id, 10) : id)
        .filter(id => !isNaN(id)))
    );

    this.availableDefaultOffices = this.availableOffices.filter(office => selectedOfficeIds.has(office.value));

    const currentDefaultOffice = this.form.get('defaultOffice')?.value;
    const hasCurrentDefaultOffice = this.availableDefaultOffices.some(office => office.value === currentDefaultOffice);
    if (!hasCurrentDefaultOffice) {
      this.form.get('defaultOffice')?.setValue(null, { emitEvent: false });
    }
  }

  isDefaultOrgAdminUser(user?: UserResponse): boolean {
    return !!user?.email && user.email.trim().toLowerCase().startsWith('admin@');
  }

  /** AbleToChangeRoles is offered for Admins, and stays visible while it is on because its user may have switched to another role. The default admin login always has it. */
  get showAbleToChangeRoles(): boolean {
    const userGroups = (this.form?.get('userGroups')?.value as string[] | undefined) || [];
    return !this.isDefaultOrgAdminUser(this.user) && (userGroups.includes(UserGroups[UserGroups.Admin]) || this.user?.ableToChangeRoles === true);
  }

  /** The default admin login and users marked AbleToChangeRoles may always change their own roles and offices, so switching to another role never locks them out. */
  get isChangingOwnAccess(): boolean {
    const currentUser = this.authService.getUser();
    const currentUserId = (currentUser?.userId || '').trim().toLowerCase();
    return !!currentUserId && currentUserId === String(this.userId || '').trim().toLowerCase() && (isDefaultOrgAdminEmail(currentUser.email) || (this.user?.ableToChangeRoles ?? currentUser.ableToChangeRoles));
  }

  hasRole(role: UserGroups): boolean {
    const groups = this.authService.getUser()?.userGroups || [];
    return groups.some(group => {
      if (typeof group === 'string') {
        if (group === UserGroups[role]) {
          return true;
        }
        const parsed = Number(group);
        return !isNaN(parsed) && parsed === role;
      }
      return typeof group === 'number' && group === role;
    });
  }

  initializeUserGroups(): void {
    const options = getUserGroupOptions();
    // Users who can change their own access see every role in their own record; Super Admin stays with RentAll.
    if (this.isChangingOwnAccess) {
      this.availableUserGroups = options.filter(group => this.isCurrentUserSuperAdmin || group.value !== UserGroups[UserGroups.SuperAdmin]);
      this.retainAllowedUserGroups();
      this.applyAgentGroupLabel();
      return;
    }

    if (this.usesPartnerUserGroups()) {
      const partnerRoles = new Set<string>([UserGroups[UserGroups.Admin], UserGroups[UserGroups.PartnerAdmin]]);
      this.availableUserGroups = options.filter(group => partnerRoles.has(group.value));
      this.retainAllowedUserGroups();
      this.applyAgentGroupLabel();
      return;
    }

    const hiddenRoles = new Set<string>();
    if (!this.isCurrentUserSuperAdmin) {
      hiddenRoles.add(UserGroups[UserGroups.SuperAdmin]);
    }
    if (this.isSelectedOrganizationType(OrganizationType.PropertyManagement)) {
      hiddenRoles.add(UserGroups[UserGroups.PartnerAdmin]);
    }
    if (this.isManagementFeatureDisabled()) {
      hiddenRoles.add(UserGroups[UserGroups.Facilities]);
      hiddenRoles.add(UserGroups[UserGroups.Housekeeping]);
      hiddenRoles.add(UserGroups[UserGroups.Inspector]);
      hiddenRoles.add(UserGroups[UserGroups.PropertyManagerAdmin]);
      hiddenRoles.add(UserGroups[UserGroups.AgentAdmin]);
      hiddenRoles.add(UserGroups[UserGroups.Realtor]);
      hiddenRoles.add(UserGroups[UserGroups.Tenant]);
      hiddenRoles.add(UserGroups[UserGroups.Vendor]);
      hiddenRoles.add(UserGroups[UserGroups.Company]);
    }
    if (this.isOwnersFeatureDisabled()) {
      hiddenRoles.add(UserGroups[UserGroups.Owner]);
      hiddenRoles.add(UserGroups[UserGroups.OwnerAdmin]);
    }
    if (this.isSingleOfficeOrganization()) {
      hiddenRoles.add(UserGroups[UserGroups.OfficeAdmin]);
    }

    this.availableUserGroups = options.filter(group => !hiddenRoles.has(group.value));
    this.retainAllowedUserGroups();
    this.applyAgentGroupLabel();
  }

  usesPartnerUserGroups(): boolean {
    return this.isSelectedOrganizationType(OrganizationType.Partner)
      || this.isSelectedOrganizationType(OrganizationType.PropertyProvider);
  }

  isSelectedOrganizationType(organizationType: OrganizationType): boolean {
    const organizationId = this.resolveUserOrganizationId();
    if (!organizationId) {
      return false;
    }

    const organizationTypeId = this.resolveOrganizationTypeId(organizationId);
    if (organizationTypeId === organizationType) {
      return true;
    }
    if (organizationTypeId !== null) {
      return false;
    }

    const cachedOrganization = this.commonService.getOrganizationValue();
    return cachedOrganization?.organizationId === organizationId
      && Number(cachedOrganization.organizationTypeId) === organizationType;
  }

  isManagementFeatureDisabled(): boolean {
    return this.isOrganizationFeatureDisabled(FeatureType.Management);
  }

  isOwnersFeatureDisabled(): boolean {
    return this.isOrganizationFeatureDisabled(FeatureType.Owners);
  }

  isOrganizationFeatureDisabled(featureType: FeatureType): boolean {
    const organizationId = this.resolveUserOrganizationId();
    if (!organizationId || !this.organizationFeatureService.isFeaturesLoadedForOrganization(organizationId)) {
      return false;
    }

    return !this.organizationFeatureService.hasFeatureAccess(organizationId, featureType, this.allFeatures);
  }

  isSingleOfficeOrganization(): boolean {
    const organizationId = this.resolveUserOrganizationId();
    if (!organizationId) {
      return false;
    }

    const activeOfficeCount = this.offices.filter(office => office.organizationId === organizationId && office.isActive).length;
    return activeOfficeCount === 1;
  }

  isUserGroupSelectable(group: string): boolean {
    if (this.availableUserGroups.some(option => option.value === group)) {
      return true;
    }

    return !this.usesPartnerUserGroups()
      && !this.isCurrentUserSuperAdmin
      && group === UserGroups[UserGroups.SuperAdmin];
  }

  retainAllowedUserGroups(): void {
    const userGroupsControl = this.form?.get('userGroups');
    const selectedGroups = userGroupsControl?.value as string[] | undefined;
    if (!userGroupsControl || !Array.isArray(selectedGroups)) {
      return;
    }

    const nextGroups = selectedGroups.filter(group => this.isUserGroupSelectable(group));
    if (nextGroups.length !== selectedGroups.length) {
      userGroupsControl.setValue(nextGroups, { emitEvent: false });
    }
  }

  isSuperAdminAssignmentAttempt(userGroups: Array<string | number> | null | undefined): boolean {
    return (userGroups || []).some(group => {
      if (typeof group === 'number') {
        return group === UserGroups.SuperAdmin;
      }
      const normalized = String(group).trim();
      if (normalized === UserGroups[UserGroups.SuperAdmin]) {
        return true;
      }
      const parsed = Number(normalized);
      return !isNaN(parsed) && parsed === UserGroups.SuperAdmin;
    });
  }

  syncStartupPages(): void {
    if (!this.form) {
      return;
    }

    const userGroups = this.form.get('userGroups')?.value as string[] | undefined;
    const options = this.buildStartupPageFilterOptions(userGroups);
    this.availableStartupPages = getAllowedStartupPages(userGroups, options);

    const currentStartupPageId = this.form.get('startupPageId')?.value;
    const resolvedStartupPageId = resolveStartupPageId(currentStartupPageId, userGroups, options);
    if (currentStartupPageId !== resolvedStartupPageId) {
      this.form.get('startupPageId')?.setValue(resolvedStartupPageId, { emitEvent: false });
    }
    this.markViewForCheck();
  }

  buildStartupPageFilterOptions(userGroups: Array<string | number> | undefined) {
    const organizationId = this.resolveUserOrganizationId();
    const organizationTypeId = this.resolveOrganizationTypeId(organizationId);
    const features = this.allFeatures;

    return getSidebarFilterOptionsForUser(userGroups, organizationTypeId, {
      hasAccessToLeads: organizationId
        ? this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.Leads, features)
        : false,
      hasAccessToOwners: organizationId
        ? this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.Owners, features)
        : false,
      hasTicketingAccess: organizationId
        ? this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.Ticketing, features)
        : false,
      hasAccessToManagement: organizationId
        ? this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.Management, features)
        : false,
      hasAccountingAccess: organizationId
        ? this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.Accounting, features)
        : false
    });
  }

  resolveOrganizationTypeId(organizationId: string): number | null {
    if (!organizationId) {
      return null;
    }
    const organization = this.organizations.find(item => item.organizationId === organizationId);
    return organization?.organizationTypeId ?? null;
  }
  //#endregion

  //#region User Group Helpers
  userGroupsRequiredValidator(control: AbstractControl): ValidationErrors | null {
    const value = control.value;
    if (!value || !Array.isArray(value) || value.length === 0) {
      return { userGroupsRequired: true };
    }
    return null;
  }

  get userGroups(): string[] {
    return this.form.get('userGroups')?.value || [];
  }

  get showInspectorPropertiesField(): boolean {
    const selectedGroups = this.form?.get('userGroups')?.value || [];
    return Array.isArray(selectedGroups) && selectedGroups.some(group => ['Inspector', 'Housekeeping', 'Facilities'].includes(group));
  }

  get showAgentCommissionFields(): boolean {
    const selectedGroups = this.form?.get('userGroups')?.value || [];
    return Array.isArray(selectedGroups) && selectedGroups.some(group => ['Agent', 'AgentAdmin'].includes(group));
  }

  get showDocuSignUserIdField(): boolean {
    if (!this.hasDocuSignAccess) {
      return false;
    }

    const selectedGroups = this.form?.get('userGroups')?.value || [];
    if (!Array.isArray(selectedGroups)) {
      return false;
    }

    const eligibleGroups = ['Agent', 'AgentAdmin', 'Admin', 'OfficeAdmin'];
    return selectedGroups.some(group => eligibleGroups.includes(group));
  }
  //#endregion

  //#region Feature Access
  loadUserFeatureAccess(): void {
    const organizationId = this.resolveUserOrganizationId();
    if (!organizationId) {
      this.hasDocuSignAccess = false;
      this.markViewForCheck();
      return;
    }

    this.organizationFeatureService.ensureFeaturesLoaded(organizationId).pipe(take(1)).subscribe();
  }

  applyUserFeatureAccess(features: FeatureResponse[]): void {
    const organizationId = this.resolveUserOrganizationId();
    if (!organizationId) {
      this.hasDocuSignAccess = false;
      this.markViewForCheck();
      return;
    }

    this.hasDocuSignAccess = this.organizationFeatureService.hasFeatureAccess(organizationId, FeatureType.DocuSign, features);
    this.markViewForCheck();
  }

  resolveUserOrganizationId(): string {
    const formOrganizationId = (this.form?.get('organizationId')?.value || '').trim();
    if (formOrganizationId) {
      return formOrganizationId;
    }

    const userOrganizationId = (this.user?.organizationId || '').trim();
    if (userOrganizationId) {
      return userOrganizationId;
    }

    return (this.selectedOrganizationId || this.organizationId || '').trim();
  }

  parseOptionalGuid(value: unknown): string | null {
    const raw = (value ?? '').toString().trim();
    return raw || null;
  }
  //#endregion

  //#region Phone Helpers
  formatPhone(): void {
    this.formatterService.formatPhoneControl(this.form.get('phone'));
  }

  onPhoneInput(event: Event): void {
    this.formatterService.formatPhoneInput(event, this.form.get('phone'));
  }
  //#endregion

  //#region Password Helpers
  setupPasswordValidation(): void {
    // Re-validate confirmPassword when password changes (real-time validation)
    this.form.get('password')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      const confirmPasswordControl = this.form.get('confirmPassword');
      if (confirmPasswordControl && confirmPasswordControl.value) {
        // Mark as touched so error shows immediately
        confirmPasswordControl.markAsTouched();
        confirmPasswordControl.updateValueAndValidity({ emitEvent: false });
        // Also trigger form-level validation
        this.form.updateValueAndValidity({ emitEvent: false });
      }
    });
    
    // Re-validate confirmPassword when confirmPassword changes (real-time validation as user types)
    this.form.get('confirmPassword')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      const confirmPasswordControl = this.form.get('confirmPassword');
      if (confirmPasswordControl && confirmPasswordControl.value) {
        // Mark as touched so error shows immediately while typing
        confirmPasswordControl.markAsTouched();
        confirmPasswordControl.updateValueAndValidity({ emitEvent: false });
        // Also trigger form-level validation
        this.form.updateValueAndValidity({ emitEvent: false });
      }
    });
  }

  passwordStrengthValidator(control: AbstractControl): ValidationErrors | null {
    // Skip validation if control is disabled
    if (control.disabled) {
      return null;
    }
    
    if (!control.value) {
      return null; // Let required validator handle empty values
    }

    const password = control.value;
    const errors: ValidationErrors = {};

    // Check minimum length
    if (password.length < 8) {
      errors['passwordMinLength'] = true;
    }

    // Check for at least one number
    if (!/\d/.test(password)) {
      errors['passwordRequiresNumber'] = true;
    }

    // Check for at least one special character
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors['passwordRequiresSpecial'] = true;
    }

    return Object.keys(errors).length > 0 ? errors : null;
  }
  
  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    // If this is called as a field validator (confirmPassword field)
    if (control.parent) {
      const password = control.parent.get('password');
      const confirmPassword = control;
      const changePassword = control.parent.get('changePassword');
      
      if (!password) {
        return null;
      }
      
      // Skip validation if changePassword toggle is off - this is the primary check
      if (!changePassword || !changePassword.value) {
        return null;
      }
      
      // Skip validation if fields are disabled or empty
      if (password.disabled || confirmPassword.disabled) {
        return null;
      }
      if (!password.value && !confirmPassword.value) {
        return null; // Both empty, no validation needed
      }
      
      // Real-time validation: check character by character as user types
      // If confirmPassword has any value, compare it with password
      if (confirmPassword.value !== null && confirmPassword.value !== undefined && confirmPassword.value !== '') {
        if (password.value !== confirmPassword.value) {
          return { passwordMismatch: true };
        }
      }
      
      return null;
    }
    
    // If this is called as a form-level validator
    const password = control.get('password');
    const confirmPassword = control.get('confirmPassword');
    const changePassword = control.get('changePassword');
    
    if (!password || !confirmPassword) {
      return null;
    }
    
    // Skip validation if changePassword toggle is off - this is the primary check
    if (!changePassword || !changePassword.value) {
      return null;
    }
    
    // Skip validation if fields are disabled or empty
    if (password.disabled || confirmPassword.disabled) {
      return null;
    }
    if (!password.value && !confirmPassword.value) {
      return null; // Both empty, no validation needed
    }
    
    // Real-time validation: check character by character as user types
    // If either field has a value, they must match
    if (confirmPassword.value !== null && confirmPassword.value !== undefined && confirmPassword.value !== '') {
      if (password.value !== confirmPassword.value) {
        return { passwordMismatch: true };
      }
    }
    
    return null;
  }

  toggleCurrentPasswordVisibility(): void {
    this.hideCurrentPassword = !this.hideCurrentPassword;
  }

  togglePasswordVisibility(): void {
    this.hidePassword = !this.hidePassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.hideConfirmPassword = !this.hideConfirmPassword;
  }

  onConfirmPasswordBlur(): void {
    const confirmPasswordControl = this.form.get('confirmPassword');
    if (confirmPasswordControl) {
      confirmPasswordControl.markAsTouched();
      confirmPasswordControl.updateValueAndValidity();
      // Also trigger form-level validation
      this.form.updateValueAndValidity();
    }
  }

  //#endregion

  //#region Profile Picture Methods
  async uploadProfilePicture(event: Event): Promise<void> {
    if (!this.form) return;
    this.isUploadingProfilePicture = true;
    const file = this.utilityService.getFirstSelectedFile(event);
    if (!file) {
      this.isUploadingProfilePicture = false;
      return;
    }

    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      this.fileName = payload.fileDetails.fileName;
      this.form.patchValue({ fileUpload: payload.uploadFile });
      this.form.get('fileUpload')?.updateValueAndValidity();
      this.profilePath = null;
      this.hasNewFileUpload = true;
      this.fileDetails = payload.fileDetails;
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      }
    } finally {
      this.isUploadingProfilePicture = false;
    }
  }
  
  removeProfilePicture(): void {
    if (!this.form) return;
    this.profilePath = null;
    this.fileName = null;
    this.fileDetails = null;
    this.hasNewFileUpload = false; // Reset flag when profile picture is removed
    this.form.patchValue({ fileUpload: null });
    this.form.get('fileUpload')?.updateValueAndValidity();
  }
  //#endregion

  //#region Commission Methods
  onCommissionRateInput(event: Event): void {
    this.formatterService.formatDecimalInput(event, this.form.get('commissionRate'));
  }

  onCommissionRateFocus(event: FocusEvent): void {
    this.formatterService.clearDefaultDecimalOnFocus(event, this.form.get('commissionRate'));
  }

  onCommissionRateEnter(event: KeyboardEvent): void {
    this.formatterService.formatDecimalOnEnter(event, this.form.get('commissionRate'));
  }

  formatCommissionRate(): void {
    this.formatterService.formatDecimalOnBlur(this.form.get('commissionRate'));
  }

  applyCommissionRateState(): void {
    const agentId = this.form?.get('agentId')?.value;
    const commissionRateControl = this.form?.get('commissionRate');
    if (!commissionRateControl) {
      return;
    }

    if (!agentId) {
      commissionRateControl.disable({ emitEvent: false });
    } else {
      commissionRateControl.enable({ emitEvent: false });
    }
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  back(): void {
    if (this.isDialog && this.dialogRef) {
      this.dialogRef.close();
    } else if (this.isEmbedded) {
      this.closed.emit({});
    } else {
      const tab = this.route.snapshot.queryParamMap.get('tab');
      if (tab) {
        this.router.navigate([RouterUrl.UserList], { queryParams: { tab } });
      } else {
        this.router.navigateByUrl(RouterUrl.UserList);
      }
    }
  }

  handleCloseAfterSave(userId?: string): void {
    if (this.isDialog && this.dialogRef) {
      this.dialogRef.close(true);
      return;
    }
    if (this.isEmbedded) {
      this.closed.emit({ saved: true, userId: userId || this.userId });
      return;
    }
    const tab = this.route.snapshot.queryParamMap.get('tab');
    if (tab) {
      this.router.navigate([RouterUrl.UserList], { queryParams: { tab } });
      return;
    }
    this.router.navigateByUrl(RouterUrl.UserList);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }


  //#endregion
}

