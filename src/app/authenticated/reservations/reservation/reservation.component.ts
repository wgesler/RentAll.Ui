import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, QueryList, SimpleChanges, ViewChild, ViewChildren, inject, ChangeDetectorRef } from '@angular/core';
import { AbstractControl, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ChargeCardDialogComponent, ChargeCardDialogData, ChargeCardDialogResult } from '../charge-card-dialog/charge-card-dialog.component';
import { ChargeCardResultDialogComponent, ChargeCardResultDialogData } from '../charge-card-result-dialog/charge-card-result-dialog.component';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY, Subject, catchError, concatMap, filter, finalize, firstValueFrom, forkJoin, from, map, of, pairwise, skip, startWith, switchMap, take, takeUntil, tap, toArray } from 'rxjs';
import { InvoiceService } from '../../accounting/services/invoice.service';
import { RouterUrl } from '../../../app.routes';
import { CanComponentDeactivate } from '../../../guards/can-deactivate-guard';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { MixedMappingService } from '../../../services/mixed-mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { DashboardNavigationService } from '../../dashboards/services/dashboard-navigation.service';
import { TransactionType } from '../../accounting/models/accounting-enum';
import { CostCodesResponse } from '../../accounting/models/cost-codes.model';
import { CostCodesService } from '../../accounting/services/cost-codes.service';
import { EntityType } from '../../contacts/models/contact-enum';
import { ContactResponse } from '../../contacts/models/contact.model';
import { NewContactDialogService } from '../../shared/contacts/new-contact-dialog.service';
import { ContactService } from '../../contacts/services/contact.service';
import { DocumentType } from '../../documents/models/document-enum';
import { EmailRequest } from '../../email/models/email.model';
import { EmailType } from '../../email/models/email-enum';
import { EmailHtmlService } from '../../email/services/email-html.service';
import { EmailCreateDraftService } from '../../email/services/email-create-draft.service';
import { EmailService } from '../../email/services/email.service';
import { DocumentConfig, EmailConfig } from '../../shared/models/base-document.model';
import { AgentResponse, agentDropdownLabel, filterAgentsByOffice } from '../../organizations/models/agent.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { OrganizationResponse } from '../../organizations/models/organization.model';
import { ColorService } from '../../organizations/services/color.service';
import { AgentService } from '../../organizations/services/agent.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { CheckinTimes, CheckoutTimes, ManagementFeeType, PropertyLeaseType, getCheckInTimes, getCheckOutTimes, normalizeCheckInTimeId, normalizeCheckOutTimeId, normalizeManagementFeeTypeId } from '../../properties/models/property-enums';
import { PropertyCodeResponse, PropertyResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { SearchableSelectComponent } from '../../shared/searchable-select/searchable-select.component';
import { SearchableSelectOption } from '../../shared/models/searchable-select.model';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { GenericModalComponent } from '../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../shared/modals/generic/models/generic-modal-data';
import { PasswordCheckDialogService } from '../../shared/modals/password-check-dialog/password-check-dialog.service';
import { AddAlertDialogComponent } from '../../shared/modals/add-alert-dialog/add-alert-dialog.component';
import { AddAlertDialogData } from '../../shared/models/dialog.model';
import { UnsavedChangesDialogService } from '../../shared/modals/unsaved-changes/unsaved-changes-dialog.service';
import { BillingMethod, BillingType, DepositType, Frequency, ProrateType, ReferralMethodType, ReservationNotice, ReservationStatus, ReservationType, enabledStatusIdsFromColors, filterEnabledReservationStatuses, getBillingMethods, getBillingTypes, getDepositTypes, getFrequencies, getProrateTypes, getReferralMethodTypes, getReservationNotices, getReservationStatus, getReservationStatuses, getReservationTypes, isClientPaymentBillingMethod, resolveBillingArrivalDate, resolveBillingDepartureDate } from '../models/reservation-enum';
import { Currency, InvoiceMethod, PaymentIntegrationType, getCurrencies, getInvoiceMethods, normalizeInvoiceMethodId } from '../../accounting/models/accounting-enum';
import { AdditionalContactRow, ExtraFeeLineDisplay, ExtraFeeLineRequest, ReservationListResponse, ReservationLoadedContext, ReservationNotificationContext, ReservationNotificationFormValue, ReservationRequest, ReservationResponse, ValidationProblemDetails } from '../models/reservation-model';
import { LeaseReloadService } from '../services/lease-reload.service';
import { ReservationService } from '../services/reservation.service';
import { PaymentGatewayService } from '../../shared/services/payment-gateway.service';
import { PaymentMethodsOnFileResponse } from '../../shared/models/payment-gateway.model';
import { RentHistoryDisplay, RentHistoryResponse } from '../models/rent-history.model';
import { UserGroups } from '../../users/models/user-enums';
import { UserResponse } from '../../users/models/user.model';
import { UserService } from '../../users/services/user.service';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { LeaseAgreementComponent } from '../lease-agreement/lease-agreement.component';
import { TenantIncidentalsComponent } from '../tenant-incidentals/tenant-incidentals.component';

@Component({
    standalone: true,
    selector: 'app-reservation',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule, SearchableSelectComponent, TitleBarSelectComponent, LeaseAgreementComponent, TenantIncidentalsComponent],
    templateUrl: './reservation.component.html',
    styleUrl: './reservation.component.scss'
})

export class ReservationComponent implements OnInit, OnChanges, OnDestroy, CanComponentDeactivate {
  @Input() shellMode: boolean = false;
  @Input() shellOfficeOptions: SearchableSelectOption[] | null = null;
  @Input() reservationIdInput: string | null = null;
  @Output() addModeScopeResolved = new EventEmitter<{ officeId: number | null; propertyId: string | null }>();
  @Output() reservationLoaded = new EventEmitter<ReservationLoadedContext>();
  @ViewChildren('extraFeeDescriptionInput') extraFeeDescriptionInputs?: QueryList<ElementRef<HTMLInputElement>>;
  /** Tenant Incidentals has its own Save: leaving the page checks and saves it along with the reservation. */
  @ViewChild(TenantIncidentalsComponent) tenantIncidentalsSection?: TenantIncidentalsComponent;

  private cdr = inject(ChangeDetectorRef);
  private reservationService = inject(ReservationService);
  private paymentGatewayService = inject(PaymentGatewayService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private contactService = inject(ContactService);
  private propertyService = inject(PropertyService);
  private agentService = inject(AgentService);
  private colorService = inject(ColorService);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private emailService = inject(EmailService);
  private emailHtmlService = inject(EmailHtmlService);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private commonService = inject(CommonService);
  private authService = inject(AuthService);
  private formatterService = inject(FormatterService);
  private dialog = inject(MatDialog);
  private newContactDialogService = inject(NewContactDialogService);
  private leaseReloadService = inject(LeaseReloadService);
  private mappingService = inject(MappingService);
  private mixedMappingService = inject(MixedMappingService);
  private utilityService = inject(UtilityService);
  private costCodesService = inject(CostCodesService);
  private globalSelectionService = inject(GlobalSelectionService);
  private unsavedChangesDialogService = inject(UnsavedChangesDialogService);
  private passwordCheckDialogService = inject(PasswordCheckDialogService);
  private userService = inject(UserService);
  private dashboardNavigation = inject(DashboardNavigationService);
  private invoiceService = inject(InvoiceService);
  private terminologyService = inject(TerminologyService);

  globalOfficeId: number | null = null;
  ManagementFeeType = ManagementFeeType;
  form: FormGroup;
  isSubmitting: boolean = false;
  isAddMode: boolean = false;
  propertyPanelOpen: boolean = true;
  billingPanelOpen: boolean = true;
  rentHistoryPanelOpen: boolean = false;
  leaseAgreementPanelOpen: boolean = false;
  tenantIncidentalsPanelOpen: boolean = false;
  /** The reservation has Tenant Incidentals: show the Tenant Pays checkboxes (pets, maid service, extra fee lines). */
  hasTenantIncidentals = false;

  get showTenantPays(): boolean {
    return this.hasTenantIncidentals && this.form?.get('reservationTypeId')?.value === ReservationType.Corporate;
  }

  onTenantIncidentalsExistsChange(exists: boolean): void {
    this.hasTenantIncidentals = exists;
    this.cdr.markForCheck();
  }

  /** Tenant Incidentals removed: the API turned Tenant Pays off; match it here so a later save sends the same. */
  onTenantIncidentalsRemoved(): void {
    this.form?.patchValue({ tenantPaysPets: false, tenantPaysMaid: false }, { emitEvent: false });
    this.extraFeeLines.forEach(line => line.tenantPays = false);
    if (this.savedFormState) {
      this.savedFormState = { ...this.savedFormState, tenantPaysPets: false, tenantPaysMaid: false };
    }
    this.cdr.markForCheck();
  }

  /** Extra fee Start Date (yyyy-MM-dd from the date input; empty clears it). */
  updateExtraFeeLineStartDate(index: number, value: Date | null): void {
    const line = this.extraFeeLines[index];
    if (line) {
      line.startDate = value;
      this.form?.markAsDirty();
    }
  }

  /** Lease Agreement section: a rental agreement was uploaded; tell the office's reservation email list. */
  onLeaseAgreementUploaded(): void {
    this.sendReservationChangeNotification(this.reservation, {
      shouldNotify: true,
      isNewReservation: false,
      isCancellation: false,
      arrivalDateChanged: false,
      departureDateChanged: false,
      leaseAgreementUploaded: true
    });
  }

  /** Tenant Incidentals: Send Payment Email to the tenant, for this reservation. */
  onTenantSendPaymentEmail(tenantContactId: string): void {
    const reservationId = String(this.reservation?.reservationId || this.reservationId || '').trim();
    if (!reservationId || reservationId === 'new' || !tenantContactId) {
      return;
    }
    this.paymentGatewayService.sendPaymentRequestEmail(reservationId, tenantContactId).pipe(take(1)).subscribe({
      next: () => this.toastr.success('Payment request email sent to the tenant.', CommonMessage.Success, { timeOut: CommonTimeouts.Success }),
      error: (err: HttpErrorResponse) => {
        const body = err?.error as { message?: string; Message?: string } | string | null;
        const message = typeof body === 'string' ? body : String(body?.message || body?.Message || 'Payment request email could not be sent.');
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  /** Tenant Incidentals: charge the tenant's card (or debit their bank account) for the tenant's invoices. */
  onTenantChargeOnFile(event: { contactId: string; isAch: boolean }): void {
    const reservationId = String(this.reservation?.reservationId || this.reservationId || '').trim();
    if (!reservationId || reservationId === 'new' || this.isChargingCard || !event.contactId) {
      return;
    }
    this.openChargeCardDialog(reservationId, 0, event.isAch, event.contactId);
  }

  toggleExtraFeeLineTenantPays(index: number, checked: boolean): void {
    const line = this.extraFeeLines[index];
    if (line) {
      line.tenantPays = checked;
      this.form?.markAsDirty();
    }
  }
  ReservationType = ReservationType;
  ReferralMethodType = ReferralMethodType;
  EntityType = EntityType;
  departureDateStartAt: Date | null = null;
  propertyReservationDateRanges: { startMs: number; endMs: number }[] = [];
  checkInTimes: { value: number, label: string }[] = [];
  checkOutTimes: { value: number, label: string }[] = [];
  availableClientTypes: { value: number, label: string }[] = [];
  availableBillingTypes: { value: number, label: string }[] = [];
  availableInvoiceMethods: { value: number, label: string }[] = [];
  availableBillingMethods: { value: number, label: string }[] = [];
  availableCurrencies: { value: number, label: string }[] = [];
  accountingOffices: AccountingOfficeResponse[] = [];
  availableProrateTypes: { value: number, label: string }[] = [];
  availableFrequencies: { value: number, label: string }[] = [];
  availableReferralMethodTypes: { value: number, label: string }[] = [];
  availableReservationNotices: { value: number, label: string }[] = [];
  availableDepositTypes: { value: number, label: string }[] = [];
  allReservationStatuses: { value: number, label: string }[] = [];
  availableReservationStatuses: { value: number, label: string }[] = [];
  enabledReservationStatusIds: Set<number> | null = null;
  reservationId: string;
  reservation: ReservationResponse;
  organization: OrganizationResponse | null = null;
  agents: AgentResponse[] = [];
  housekeepingUsers: UserResponse[] = [];
  housekeepingById = new Map<string, string>();
  housekeepingUserOptions: string[] = [];
  contacts: ContactResponse[] = [];
  companyContacts: ContactResponse[] = [];
  filteredContacts: ContactResponse[] = [];
  selectedContact: ContactResponse | null = null;
  additionalContactRows: AdditionalContactRow[] = [];
  propertyCodes: PropertyCodeResponse[] = [];
  availablePropertyCodes: PropertyCodeResponse[] = [];
  selectedProperty: PropertyResponse | null = null;
  selectedHeaderReservationId: string | null | undefined = undefined;
  organizationId: string = '';
  offices: OfficeResponse[] = [];
  availableOffices: { value: number, name: string }[] = [];
  selectedOffice: OfficeResponse | null = null;
  agentFieldLabel = 'Agent';
  selectAgentLabel = 'Select Agent';
  agentRequiredText = 'Agent is required';
  handlersSetup: boolean = false;
  extraFeeLines: ExtraFeeLineDisplay[] = [];
  rentHistories: RentHistoryDisplay[] = [];
  paymentMethodsOnFile: PaymentMethodsOnFileResponse | null = null;
  rentHistoryBaselines = new Map<number, { amount: number; startDate: string; endDate: string }>();
  savedBillingRate: number | null = null;
  isLoadingRentHistories = false;
  isSavingRentHistoryAction = false;
  chargeCostCodes: CostCodesResponse[] = [];
  availableChargeCostCodes: { value: number, label: string }[] = [];
  noneAgentOptionValue = '__none_agent__';
  noneAssignedMaidOptionValue = '__none_assigned_maid__';
  codePaletteTargetControl: string | null = null;
  savedFormState: Record<string, unknown> | null = null;
  savedExtraFeeLinesState: ExtraFeeLineDisplay[] = [];
  syncingStayDayFields = false;
  syncingReferralAmountFields = false;
  arrivalChangeOverrideConfirmed = false;
  billingStartAfterArrivalOverrideConfirmed = false;
  dateOverrideDialogOpen = false;

  agentSelectionRequiredValidator: ValidatorFn = (control: AbstractControl) => {
    const value = control.value;
    if (value === null || value === undefined || value === '') {
      return { required: true };
    }
    return null;
  };

  referralMethodRequiredValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    if (!this.form?.get('referralFee')?.value) {
      return null;
    }
    const value = control.value;
    if (value === null || value === undefined || value === ReferralMethodType.None) {
      return { referralMethodRequired: true };
    }
    return null;
  };

  referralPercentageAmountValidator: ValidatorFn = (): ValidationErrors | null => {
    return this.getReferralAmountValidationErrors();
  };

  departureAfterArrivalValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const arrivalRaw = group.get('arrivalDate')?.value;
    const departureRaw = control.value;
    if (!arrivalRaw || !departureRaw) {
      return null;
    }
    const arrival = this.parseDateOnly(arrivalRaw);
    const departure = this.parseDateOnly(departureRaw);
    if (!arrival || !departure) {
      return null;
    }
    return departure.getTime() > arrival.getTime() ? null : { departureAfterArrival: true };
  };

  arrivalBeforeDepartureValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const arrivalRaw = control.value;
    const departureRaw = group.get('departureDate')?.value;
    if (!arrivalRaw || !departureRaw) {
      return null;
    }
    const arrival = this.parseDateOnly(arrivalRaw);
    const departure = this.parseDateOnly(departureRaw);
    if (!arrival || !departure) {
      return null;
    }
    return departure.getTime() > arrival.getTime() ? null : { arrivalBeforeDeparture: true };
  };

  arrivalNotChangedAfterStartValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    if (this.canEditArrivalDate || this.arrivalChangeOverrideConfirmed) {
      return null;
    }
    return this.isSameDateOnly(this.reservation?.arrivalDate, control.value) ? null : { arrivalNotChangedAfterStart: true };
  };

  billingStartBeforeArrivalValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const billingStartRaw = control.value;
    const arrivalRaw = group.get('arrivalDate')?.value;
    if (!billingStartRaw || !arrivalRaw) {
      return null;
    }
    const billingStart = this.parseDateOnly(billingStartRaw);
    const arrival = this.parseDateOnly(arrivalRaw);
    if (!billingStart || !arrival) {
      return null;
    }
    if (this.billingStartAfterArrivalOverrideConfirmed || this.isPersistedBillingStartAfterArrivalPair(billingStart, arrival)) {
      return null;
    }
    return billingStart.getTime() <= arrival.getTime() ? null : { billingStartBeforeArrival: true };
  };

  billingEndAfterDepartureValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const billingEndRaw = control.value;
    const departureRaw = group.get('departureDate')?.value;
    if (!billingEndRaw || !departureRaw) {
      return null;
    }
    const billingEnd = this.parseDateOnly(billingEndRaw);
    const departure = this.parseDateOnly(departureRaw);
    if (!billingEnd || !departure) {
      return null;
    }
    return billingEnd.getTime() >= departure.getTime() ? null : { billingEndAfterDeparture: true };
  };

  billingStartBeforeBillingEndValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const billingStartRaw = control.value;
    const billingEndRaw = group.get('billingEndDate')?.value;
    if (!billingStartRaw || !billingEndRaw) {
      return null;
    }
    const billingStart = this.parseDateOnly(billingStartRaw);
    const billingEnd = this.parseDateOnly(billingEndRaw);
    if (!billingStart || !billingEnd) {
      return null;
    }
    return billingEnd.getTime() > billingStart.getTime() ? null : { billingStartBeforeBillingEnd: true };
  };

  billingEndAfterBillingStartValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const group = control.parent;
    if (!group) {
      return null;
    }
    const billingEndRaw = control.value;
    const billingStartRaw = group.get('billingStartDate')?.value;
    if (!billingStartRaw || !billingEndRaw) {
      return null;
    }
    const billingStart = this.parseDateOnly(billingStartRaw);
    const billingEnd = this.parseDateOnly(billingEndRaw);
    if (!billingStart || !billingEnd) {
      return null;
    }
    return billingEnd.getTime() > billingStart.getTime() ? null : { billingEndAfterBillingStart: true };
  };

  arrivalDateCalendarFilter = (date: Date | null): boolean => {
    const day = this.parseDateOnly(date);
    if (!day) {
      return false;
    }
    if (this.isPersistedReservationCalendarDate(day)) {
      return true;
    }
    return !this.isDateHeldByPropertyReservation(day);
  };

  departureDateCalendarFilter = (date: Date | null): boolean => {
    const day = this.parseDateOnly(date);
    if (!day) {
      return false;
    }
    if (this.isPersistedReservationCalendarDate(day)) {
      return true;
    }
    const min = this.getMinDepartureDate();
    if (min && day.getTime() < min.getTime()) {
      return false;
    }
    return !this.isDateHeldByPropertyReservation(day);
  };

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['reservation']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Reservation
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.loadContacts();  
    this.loadOrganization();
    this.loadPropertyCodes();
    this.loadOffices();
    this.loadAccountingOffices();

    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentFieldLabel());
    this.applyAgentFieldLabel();

    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      if (this.shellMode || this.offices.length === 0 || !this.isAddMode) {
        return;
      }
      this.resolveOfficeScope(officeId);
      if (this.selectedOffice) {
        this.loadCostCodes();
      }
      this.filterPropertiesByOffice();
    });


    this.buildForm();
    this.applyReservationIdFromContext();
    this.setupFormHandlers();
    this.loadReservation();
    this.loadAgents();
    this.loadHousekeepingUsers();

    this.officeService.areOfficesLoaded().pipe(filter(loaded => loaded === true), take(1)).subscribe(() => {
      this.route.queryParams.pipe(take(1)).subscribe(queryParams => {
        if (!this.shellMode && queryParams['officeId'] && this.isAddMode && this.offices.length > 0) {
          const officeId = parseInt(queryParams['officeId'], 10);
          if (!isNaN(officeId)) {
            this.resolveOfficeScope(officeId);
            if (this.selectedOffice) {
              this.loadCostCodes();
              this.filterPropertiesByOffice();
            }
          }
        } else if (!this.shellMode && this.isAddMode && this.offices.length > 0) {
          const globalOfficeId = this.globalOfficeId;
          if (globalOfficeId != null) {
            this.resolveOfficeScope(globalOfficeId);
            if (this.selectedOffice) {
              this.loadCostCodes();
              this.filterPropertiesByOffice();
            }
          }
        }
      });
    });
    
    this.itemsToLoad$.pipe(filter(items => items.size === 0), take(1)).subscribe(() => {
      if (this.isAddMode) {
        this.applyAddModePrefillFromQueryParams();
        const copyFrom = (history.state?.copyFromReservation) as ReservationResponse | undefined;
        if (copyFrom) {
          this.applyCopyFromReservation(copyFrom);
        }
        this.captureSavedStateSignature();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reservationIdInput'] && this.shellMode && !changes['reservationIdInput'].firstChange) {
      this.applyReservationIdFromContext();
      if (!this.isAddMode && this.isPageReady) {
        this.loadReservation();
      }
    }
  }

  applyReservationIdFromContext(): void {
    if (this.shellMode) {
      const inputId = (this.reservationIdInput || '').trim();
      if (inputId) {
        this.reservationId = inputId;
        this.isAddMode = inputId === 'new';
        this.applyAddModeScopeValidators();
        if (this.isAddMode) {
          this.prepareAddModeDefaults();
        }
        return;
      }
    }

    const routeId = this.route.snapshot.paramMap.get('id');
    if (!routeId) {
      return;
    }

    this.reservationId = routeId;
    this.isAddMode = routeId === 'new';
    this.applyAddModeScopeValidators();
    if (this.isAddMode) {
      this.prepareAddModeDefaults();
    }
  }

  prepareAddModeDefaults(): void {
    this.propertyPanelOpen = true;
    this.billingPanelOpen = true;
    this.updatePetFields();
    this.updateMaidServiceFields();
    this.updateReferralFeeFields();
    this.extraFeeLines = [];
  }

  loadReservation(): void {
    if (this.isAddMode || !this.reservationId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation');
      return;
    }

    this.reservationService.getReservationByGuid(this.reservationId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation'); })).subscribe({
      next: (response: ReservationResponse) => {
        this.reservationId = response.reservationId;
        this.reservation = response;
        this.selectedContact = this.contacts.find(c => c.contactId === this.getPrimaryReservationContactId(response)) || null;
        this.populateForm();
        this.loadRentHistories();
        this.loadPaymentMethodsOnFile();
        if (this.shellMode) {
          this.reservationLoaded.emit({
            officeId: response.officeId ?? null,
            propertyId: response.propertyId ?? null,
            reservationId: response.reservationId,
            reservationStatusId: response.reservationStatusId
          });
        }
      },
      error: () => {
        if (!this.reservation) {
          this.isServiceError = true;
        }
      }
    });
  }

  saveReservation(): void {
    this.syncOfficeIdToForm();
    this.touchAllFormControls(this.form);
    this.form.markAsTouched();
    this.form.markAsDirty();
    this.validateNumberOfPeopleAgainstContacts();
    this.form.updateValueAndValidity({ emitEvent: false });

    if (this.needsDateRuleOverride()) {
      this.confirmDateChangeOverride();
      return;
    }

    if (!this.form.valid) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }

    if (!this.validateExtraFeeLines()) {
      return;
    }

    this.validateDates('save');
  }

  performSave(): void {
    void this.performSaveAsync();
  }

  async performSaveAsync(): Promise<void> {
    const formValue = this.form.getRawValue();
    const formIsActive = (formValue['isActive'] as boolean | null | undefined) ?? true;
    if (!formIsActive && !this.isAddMode && this.reservationId && this.reservationId !== 'new') {
      const officeIdForValidation = Number(
        formValue.officeId ?? this.selectedOffice?.officeId ?? this.selectedProperty?.officeId ?? 0
      );
      try {
        const validation = await firstValueFrom(
          this.reservationService.validateReservationDeactivationAllowed(
            this.reservationId,
            officeIdForValidation > 0 ? [officeIdForValidation] : [],
            Number(this.form.get('reservationTypeId')?.value ?? this.reservation?.reservationTypeId)
          )
        );
        if (!validation.allowed) {
          this.form.get('isActive')?.setValue(true, { emitEvent: false });
          this.toastr.error(validation.message ?? 'Unable to update reservation.', CommonMessage.Error);
          return;
        }
      } catch {
        this.form.get('isActive')?.setValue(true, { emitEvent: false });
        this.toastr.error('Unable to verify reservation deactivation rules.', CommonMessage.Error);
        return;
      }
    }

    this.isSubmitting = true;

    const user = this.authService.getUser();
    const officeId = formValue.officeId ?? this.selectedOffice?.officeId ?? this.selectedProperty?.officeId;
    if (!officeId) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      this.isSubmitting = false;
      return;
    }

    const reservationTypeId = formValue.reservationTypeId !== null && formValue.reservationTypeId !== undefined
      ? Number(formValue.reservationTypeId)
      : ReservationType.Individual;
    const isOwnerReservationType = reservationTypeId === ReservationType.Owner;

    const agentIdRaw = formValue.agentId;
    const agentId = agentIdRaw === this.noneAgentOptionValue ? null : agentIdRaw;
    if (!isOwnerReservationType && (agentIdRaw == null || String(agentIdRaw).trim() === '')) {
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      this.isSubmitting = false;
      return;
    }

    const companyIdRaw = formValue.companyContact;
    const companyNameRaw = formValue.companyName;
    const companyId = companyIdRaw == null || String(companyIdRaw).trim() === '' ? null : String(companyIdRaw).trim();
    const companyName = companyNameRaw == null || String(companyNameRaw).trim() === '' ? null : String(companyNameRaw).trim();
    const selectedContactIds = this.getSelectedContactIdsFromForm();

    const maidUserIdRaw = formValue.maidUserId == null ? '' : String(formValue.maidUserId).trim();
    const maidUserId = !maidUserIdRaw || maidUserIdRaw === this.noneAssignedMaidOptionValue ? null : maidUserIdRaw;

    const overrides = this.buildReservationRequestOverridesFromForm(
      formValue,
      user?.organizationId || '',
      officeId,
      reservationTypeId,
      isOwnerReservationType,
      agentId,
      companyId,
      companyName,
      selectedContactIds,
      maidUserId
    );

    let reservationRequest: ReservationRequest;
    if (this.isAddMode) {
      reservationRequest = {
        ...overrides,
        invoiceMethodId: normalizeInvoiceMethodId(overrides.invoiceMethodId),
        currentInvoiceNo: 0,
        aCleanerUserId: null,
        aCleaningDate: null,
        aCarpetUserId: null,
        aCarpetDate: null,
        aInspectorUserId: null,
        aInspectingDate: null,
        dCleanerUserId: null,
        dCleaningDate: null,
        dCarpetUserId: null,
        dCarpetDate: null,
        dInspectorUserId: null,
        dInspectingDate: null
      } as ReservationRequest;
    } else {
      if (!this.reservation) {
        this.toastr.error('Reservation not loaded.', CommonMessage.Error);
        this.isSubmitting = false;
        return;
      }
      reservationRequest = this.mixedMappingService.mapReservationResponseToRequest(this.reservation, {
        ...overrides,
        reservationId: this.reservationId,
        reservationCode: this.reservation.reservationCode || formValue.reservationCode || '',
        organizationId: this.reservation.organizationId || user?.organizationId || ''
      });
    }

    const reservationNotificationContext = this.getReservationNotificationContext(formValue);

    const previousBillingRate = Number(this.reservation?.billingRate ?? this.savedBillingRate ?? 0);
    const nextBillingRate = formValue['billingRate'] ? parseFloat(String(formValue['billingRate'])) : 0;

    if (!this.isAddMode && !isOwnerReservationType && nextBillingRate !== previousBillingRate) {
      const effectiveDate = this.getRentChangeEffectiveDateForSave();
      if (!effectiveDate) {
        this.toastr.error('Reservation billing dates are required to apply a rent change.', CommonMessage.Error);
        this.isSubmitting = false;
        this.rentHistoryPanelOpen = true;
        return;
      }
      try {
        const effectiveDateApi = this.utilityService.formatDateOnlyForApi(effectiveDate);
        if (!effectiveDateApi) {
          throw new Error('Invalid effective date');
        }
        await firstValueFrom(this.reservationService.applyReservationRentChange({
          reservationId: this.reservationId,
          newAmount: nextBillingRate,
          effectiveDate: effectiveDateApi
        }));
        await firstValueFrom(this.loadRentHistories$());
      } catch (err: unknown) {
        const message = err instanceof HttpErrorResponse
          ? (typeof err.error === 'string' ? err.error : err.error?.message || err.error?.title || 'Unable to apply rent change.')
          : 'Unable to apply rent change.';
        this.toastr.error(String(message), CommonMessage.Error);
        this.isSubmitting = false;
        return;
      }
    }

    const previousIsActive = typeof this.reservation?.isActive === 'number'
      ? this.reservation.isActive === 1
      : Boolean(this.reservation?.isActive ?? true);
    const nextIsActive = reservationRequest.isActive ?? true;
    const isActiveChanging = !this.isAddMode && previousIsActive !== nextIsActive;
    reservationRequest = {
      ...reservationRequest,
      ...this.resolveReferralRequestFieldsFromForm(formValue)
    };
    if (isActiveChanging) {
      reservationRequest = { ...reservationRequest, isActive: previousIsActive };
    }

    const save$ = this.isAddMode
      ? this.reservationService.createReservation(reservationRequest)
      : this.reservationService.updateReservation(reservationRequest);

    save$.pipe(
      take(1),
      switchMap((response: ReservationResponse) => {
        const reservationId = String(response?.reservationId || reservationRequest.reservationId || '').trim();
        if (!isActiveChanging || !reservationId) {
          return of(response);
        }
        const activeState$ = nextIsActive
          ? this.reservationService.activateReservation(reservationId)
          : this.reservationService.deactivateReservation(reservationId);
        return activeState$.pipe(
          switchMap(activeStateResult =>
            this.reservationService.getReservationByGuid(reservationId).pipe(
              map(reloaded => ({
                response: { ...reloaded, isActive: nextIsActive },
                activeStateResult
              }))
            )
          )
        );
      }),
      finalize(() => this.isSubmitting = false)
    ).subscribe({
      next: (saveResult: ReservationResponse | { response: ReservationResponse; activeStateResult: { invoicesAffected?: number } }) => {
        const response = 'response' in saveResult ? saveResult.response : saveResult;
        const activeStateResult = 'activeStateResult' in saveResult ? saveResult.activeStateResult : null;
        if (response?.reservationId) {
          this.reservationService.notifyReservationSaved(response.reservationId);
        }
        const message = this.isAddMode ? 'Reservation created successfully' : 'Reservation updated successfully';
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        if (activeStateResult) {
          const invoicesAffected = activeStateResult.invoicesAffected ?? 0;
          if (this.invoiceService.shouldShowAssociatedInvoicesActiveChangeMessage(nextIsActive, invoicesAffected)) {
            const invoiceMessage = this.invoiceService.formatAssociatedInvoicesActiveChangeMessage(nextIsActive, invoicesAffected);
            this.toastr.success(invoiceMessage, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
          }
        }
        this.sendReservationChangeNotification(response, reservationNotificationContext);
        
        if (this.isAddMode && response) {
          this.captureSavedStateSignature();
          this.navigateToReservationEntryOrigin();
        } else if (!this.isAddMode && response) {
          // Update the reservation data with the response
          this.reservation = response;
          this.populateForm();
          this.loadRentHistories();
          this.loadPaymentMethodsOnFile();
          this.captureSavedStateSignature();
        }
        
        // Trigger lease reload event
        this.leaseReloadService.triggerReload();
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 400) {
          const errorData = err?.error;
          if (errorData && typeof errorData === 'object') {
            const problemDetails = errorData as ValidationProblemDetails;
            let message = problemDetails.title || problemDetails.message || problemDetails.Message || 'Validation failed.';
            if (problemDetails.errors && typeof problemDetails.errors === 'object') {
              const fieldErrors: string[] = [];
              Object.keys(problemDetails.errors).forEach(key => {
                const errors = problemDetails.errors[key];
                if (Array.isArray(errors) && errors.length > 0) {
                  fieldErrors.push(`${key}: ${errors.join(', ')}`);
                }
              });
              if (fieldErrors.length > 0) {
                message += '\n' + fieldErrors.join('\n');
              }
            }
            this.toastr.error(message, CommonMessage.Error, { timeOut: 10000 });
          } else {
            this.toastr.error('Validation failed. Please check your input.', CommonMessage.Error);
          }
        }
      }
    });
  }

  deleteReservation(): void {
    if (this.isAddMode) {
      return;
    }

    const reservationStatusId = Number(
      this.reservation?.reservationStatusId
      ?? this.form.get('reservationStatusId')?.value
      ?? 0
    );
    const isPreBooking = reservationStatusId === ReservationStatus.PreBooking;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const arrivalDate = this.parseDateOnly(this.reservation?.arrivalDate ?? this.form.get('arrivalDate')?.value);
    if (!isPreBooking && arrivalDate && now >= arrivalDate) {
      const dialogData: GenericModalData = {
        title: 'Cancel Reservation',
        message: 'It is not possible to cancel a reservation that has already begun.',
        icon: 'warning',
        iconColor: 'warn',
        no: '',
        yes: 'OK',
        callback: (dialogRef) => dialogRef.close(),
        useHTML: false
      };

      this.dialog.open(GenericModalComponent, {
        data: dialogData,
        width: '35rem'
      });
      return;
    }

    const officeId = Number(this.reservation?.officeId ?? this.form.get('officeId')?.value ?? 0);
    if (officeId <= 0) {
      this.toastr.error('Unable to verify invoices for this reservation.', CommonMessage.Error);
      return;
    }

    this.invoiceService.getInvoicesByReservationId(this.reservationId, [officeId]).pipe(take(1)).subscribe({
      next: invoices => {
        if ((invoices?.length ?? 0) > 0) {
          this.toastr.error(
            'This reservation has invoices billed to it. It may not be deleted.',
            CommonMessage.Error
          );
          return;
        }

        this.openDeleteReservationConfirmDialog();
      },
      error: () => {
        this.toastr.error('Unable to verify invoices for this reservation.', CommonMessage.Error);
      }
    });
  }

  openDeleteReservationConfirmDialog(): void {
    const dialogData: GenericModalData = {
      title: 'Delete Reservation',
      message: 'Are you sure you want to delete this reservation?',
      icon: 'warning',
      iconColor: 'warn',
      no: 'No',
      yes: 'Yes',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false,
      hideClose: true
    };

    const dialogRef = this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (result !== true) {
        return;
      }

      const deletedReservation = this.reservation ? { ...this.reservation, isDeleted: true } : null;
      this.isSubmitting = true;
      this.reservationService.deleteReservation(this.reservationId).pipe(take(1),finalize(() => this.isSubmitting = false)).subscribe({
        next: () => {
          this.sendReservationChangeNotification(deletedReservation, {
            shouldNotify: true,
            isNewReservation: false,
            isCancellation: true,
            arrivalDateChanged: false,
            departureDateChanged: false,
            leaseAgreementUploaded: false
          });
          this.reservationService.notifyReservationCodesChanged();
          this.toastr.success('Reservation deleted successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
          this.navigateToReservationEntryOrigin();
        },
        error: (err: HttpErrorResponse) => {
          const message = typeof err?.error === 'string'
            ? err.error
            : err?.error?.message ?? 'Failed to delete reservation';
          this.toastr.error(message, CommonMessage.Error);
        }
      });
    });
  }
  //#endregion

  //#region Data Load Methods
  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.contacts = contacts || [];
          this.updateContactsByReservationType();
          if (this.additionalContactRows.length > 0) {
            this.buildAdditionalContactRows(this.getSelectedContactIdsFromForm());
          }
        });
      },
      error: () => {
        this.contacts = [];
        this.companyContacts = [];
        this.additionalContactRows = [];
      }
    });
  }

  loadOrganization(): void {
    this.commonService.getOrganization().pipe(filter(org => org !== null), take(1)).subscribe({
      next: (organization: OrganizationResponse) => {
        this.organization = organization;
      },
      error: () => {}
    });
  }

  loadAgents(): void {
    this.agentService.getAgents().pipe(take(1)).subscribe({
      next: (agents: AgentResponse[]) => {
        this.agents = agents;
        this.syncAgentSelectionWithOfficeScope();
      },
      error: () => {
        this.agents = [];
      }
    });
  }

  loadHousekeepingUsers(): void {
    this.userService.getUsersByType(UserGroups[UserGroups.Housekeeping]).pipe(take(1)).subscribe({
      next: (users: UserResponse[]) => {
        this.housekeepingUsers = users || [];
        this.housekeepingById = new Map(this.housekeepingUsers.map(user => [user.userId, `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()]));
        const names = this.housekeepingUsers.map(user => `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()).filter(name => name !== '');
        names.unshift('Clear Selection');
        this.housekeepingUserOptions.splice(0, this.housekeepingUserOptions.length, ...names);
      },
      error: () => {
        this.housekeepingUsers = [];
        this.housekeepingById = new Map<string, string>();
        this.housekeepingUserOptions.splice(0, this.housekeepingUserOptions.length, 'Clear Selection');
      }
    });
  }

  loadPropertyCodes(): void {
    this.propertyService.ensurePropertyCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: (codes: PropertyCodeResponse[]) => {
            this.propertyCodes = codes || [];
            this.filterPropertiesByOffice();
            if (this.form) {
              this.updateReferralFeeFields(false);
            }
          },
          error: () => {
            this.propertyCodes = [];
            this.availablePropertyCodes = [];
          }
        });
      }
    });
  }

  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(accountingOffices => {
          this.accountingOffices = accountingOffices;
          this.markViewForCheck();
        });
      },
      error: () => {
        this.accountingOffices = [];
        this.markViewForCheck();
      }
    });
  }

  showSendPaymentEmail(): boolean {
    const billingMethodId = this.form?.get('billingMethodId')?.value as number | null;
    if (!isClientPaymentBillingMethod(billingMethodId)) {
      return false;
    }
    return this.isPaymentGatewayOffice();
  }

  /** The reservation's office takes card / bank payments through Number. */
  isPaymentGatewayOffice(): boolean {
    const officeId = this.selectedOffice?.officeId ?? this.form?.get('officeId')?.value;
    if (!officeId) {
      return false;
    }
    const accountingOffice = this.accountingOffices.find(office => office.officeId === officeId);
    return accountingOffice?.paymentIntegrationTypeId === PaymentIntegrationType.Number;
  }

  sendPaymentEmail(): void {
    const reservationId = String(this.reservation?.reservationId || this.reservationId || '').trim();
    if (!reservationId || reservationId === 'new') {
      this.toastr.warning('Save the reservation before sending the payment email.', CommonMessage.Error);
      return;
    }
    const toEmail = String(this.form?.get('contactEmail')?.value || this.selectedContact?.email || '').trim();
    if (!toEmail) {
      this.toastr.warning('The tenant does not have an email address.', CommonMessage.Error);
      return;
    }

    this.paymentGatewayService.sendPaymentRequestEmail(reservationId).pipe(take(1)).subscribe({
      next: () => this.toastr.success('Payment request email sent.', CommonMessage.Success),
      error: (err: HttpErrorResponse) => {
        const body = err?.error as { message?: string; Message?: string } | string | null;
        const message = typeof body === 'string' ? body : String(body?.message || body?.Message || 'Payment request email could not be sent.');
        this.toastr.error(message, CommonMessage.Error);
      }
    });
  }

  isChargingCard = false;

  /** Number office, billed by card, and the reservation's contact has a card saved with Number. */
  showChargeCardOnFile(): boolean {
    return this.showSendPaymentEmail() && !this.isAchBilling() && !!this.paymentMethodsOnFile?.hasCardOnFile;
  }

  /** Number office, billed by ACH Debit, and the tenant has a bank account saved with Number. */
  showChargeBankOnFile(): boolean {
    return this.showSendPaymentEmail() && this.isAchBilling() && !!this.paymentMethodsOnFile?.hasBankOnFile;
  }

  isAchBilling(): boolean {
    return Number(this.form?.get('billingMethodId')?.value) === BillingMethod.AchDebit;
  }

  /** Charges the saved card, or debits the saved bank account (ACH Debit), for an amount staff confirm. */
  chargeCardOnFile(isAch = false): void {
    const reservationId = String(this.reservation?.reservationId || this.reservationId || '').trim();
    if (!reservationId || reservationId === 'new' || this.isChargingCard) {
      return;
    }

    // Start the amount at what's still owed on the reservation's active invoices (same as the API's unpaid total).
    const officeId = Number(this.reservation?.officeId ?? this.form.get('officeId')?.value ?? 0);
    if (officeId <= 0) {
      this.openChargeCardDialog(reservationId, 0, isAch);
      return;
    }
    this.invoiceService.getInvoicesByReservationId(reservationId, [officeId]).pipe(take(1)).subscribe({
      next: invoices => {
        const outstanding = (invoices || [])
          .filter(invoice => invoice.isActive)
          .reduce((sum, invoice) => sum + Math.max(0, Number(invoice.totalAmount || 0) - Number(invoice.paidAmount || 0)), 0);
        this.openChargeCardDialog(reservationId, Math.round(outstanding * 100) / 100, isAch);
      },
      error: () => this.openChargeCardDialog(reservationId, 0, isAch)
    });
  }

  /** contactId: a Tenant Incidentals tenant paying their own invoices (their card / bank account, their invoices). */
  openChargeCardDialog(reservationId: string, suggestedAmount: number, isAch = false, contactId: string | null = null): void {
    const dialogRef = this.dialog.open<ChargeCardDialogComponent, ChargeCardDialogData, ChargeCardDialogResult | undefined>(ChargeCardDialogComponent, {
      data: { reservationId, reservationCode: this.reservation?.reservationCode || '', suggestedAmount, isAch, contactId },
      autoFocus: 'first-tabbable'
    });

    dialogRef.afterClosed().pipe(take(1)).subscribe(result => {
      if (!result || !(result.amount > 0)) {
        return;
      }
      this.isChargingCard = true;
      this.markViewForCheck();
      const charge$ = isAch
        ? this.paymentGatewayService.chargeBankOnFile(reservationId, result.amount, contactId, result.invoiceIds)
        : this.paymentGatewayService.chargeCardOnFile(reservationId, result.amount, result.contactCardId, contactId, result.invoiceIds);
      charge$.pipe(take(1), finalize(() => {
        this.isChargingCard = false;
        this.markViewForCheck();
      })).subscribe({
        next: (response) => this.openChargeCardResultDialog({ reservationCode: this.reservation?.reservationCode || '', response, isAch }),
        error: (err: HttpErrorResponse) => this.openChargeCardResultDialog(ChargeCardResultDialogComponent.fromHttpError(this.reservation?.reservationCode || '', err, isAch))
      });
    });
  }

  /** Shows Number's answer (approved, partial, declined or error) in a dialog staff can read, instead of a toast. */
  openChargeCardResultDialog(data: ChargeCardResultDialogData): void {
    this.dialog.open<ChargeCardResultDialogComponent, ChargeCardResultDialogData>(ChargeCardResultDialogComponent, {
      data,
      autoFocus: 'first-tabbable'
    });
  }

  paymentEmailLogoDataUrl(office: { officeId?: number; fileDetails?: { dataUrl?: string; file?: string; contentType?: string } | null } | null): string {
    const accountingOffice = this.accountingOffices.find(item => item.officeId === office?.officeId);
    return this.logoDataUrl(office?.fileDetails)
      || this.logoDataUrl(accountingOffice?.fileDetails)
      || this.logoDataUrl(this.organization?.fileDetails)
      || '';
  }

  logoDataUrl(fileDetails?: { dataUrl?: string; file?: string; contentType?: string } | null): string {
    const dataUrl = String(fileDetails?.dataUrl || '').trim();
    if (dataUrl) {
      return dataUrl;
    }
    const file = String(fileDetails?.file || '').trim();
    if (!file) {
      return '';
    }
    if (file.startsWith('data:')) {
      return file;
    }
    return `data:${fileDetails?.contentType || 'image/png'};base64,${file}`;
  }

  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.availableOffices = this.mappingService.mapOfficesToDropdown(this.offices);
          this.selectedOffice = this.offices.find(o => o.officeId === this.selectedProperty?.officeId) || null;
          if (this.selectedOffice) {
            this.loadCostCodes();
          }
          this.filterPropertiesByOffice();
          if (!this.shellMode && this.isAddMode && this.offices.length === 1 && !this.selectedOffice) {
            this.resolveOfficeScope(this.offices[0].officeId);
            this.loadCostCodes();
          } else {
            this.syncOfficeIdToForm();
          }
        });
      },
      error: () => {
        this.offices = [];
        this.availableOffices = [];
      }
    });
  }

  loadCostCodes(): void {
    if (!this.selectedOffice) {
      this.chargeCostCodes = [];
      this.availableChargeCostCodes = [];
      return;
    }

    this.costCodesService.ensureCostCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.costCodesService.getAllCostCodes().pipe(takeUntil(this.destroy$)).subscribe(() => {
          // The cache can update (or be cleared) after the office was cleared: no office, no cost codes.
          const officeId = this.selectedOffice?.officeId;
          if (!officeId) {
            this.chargeCostCodes = [];
            this.availableChargeCostCodes = [];
            return;
          }
          const costCodes = this.costCodesService.getCostCodesForOffice(officeId);
          this.chargeCostCodes = costCodes.filter(c => c.isActive && c.transactionTypeId !== TransactionType.Payment);
          this.availableChargeCostCodes = this.chargeCostCodes.map(c => ({
            value: c.costCodeId,
            label: `${c.costCode}: ${c.description}`
          }));
        });
      },
      error: () => {
        this.chargeCostCodes = [];
        this.availableChargeCostCodes = [];
      }
    });
  }

  loadSelectedProperty(propertyId: string | null | undefined, afterLoad?: () => void): void {
    const id = propertyId?.trim();
    if (!id) {
      this.selectedProperty = null;
      this.loadPropertyReservationDateRanges(null);
      afterLoad?.();
      return;
    }

    this.propertyService.getPropertyByGuid(id).pipe(take(1)).subscribe({
      next: (property: PropertyResponse) => {
        this.selectedProperty = property;
        const propertyCode = this.propertyCodes.find(p => p.propertyId === id)?.propertyCode ?? property.propertyCode ?? '';
        this.form.patchValue({
          propertyId: id,
          propertyCode,
          propertyAddress: this.getPropertyShortAddress(property)
        }, { emitEvent: false });

        if (property.officeId) {
          const propertyOffice = this.offices.find(o => o.officeId === property.officeId) || null;
          if (propertyOffice && this.selectedOffice?.officeId !== propertyOffice.officeId) {
            this.selectedOffice = propertyOffice;
            this.loadCostCodes();
            this.filterPropertiesByOffice();
          }
        }
        this.syncOfficeIdToForm();
        this.updateContactsByReservationType();
        this.syncAgentSelectionWithOfficeScope();
        if (this.shellMode && this.isAddMode) {
          this.addModeScopeResolved.emit({
            officeId: property.officeId ?? null,
            propertyId: id
          });
        }
        this.updatePetFields(false);
        this.updateMaidServiceFields(false);
        this.updateReferralFeeFields(false);
        this.updateContactFields();
        this.loadPropertyReservationDateRanges(id);
        afterLoad?.();
      },
      error: () => {
        this.selectedProperty = null;
        this.loadPropertyReservationDateRanges(null);
        afterLoad?.();
      }
    });
  }

  loadExtraFeeLines(): void {
    if (!this.reservation || !this.reservation.extraFeeLines) {
      this.extraFeeLines = [];
      return;
    }
    
    this.extraFeeLines = this.reservation.extraFeeLines.map(line => ({
      extraFeeLineId: line.extraFeeLineId,
      feeDescription: line.feeDescription,
      feeAmount: line.feeAmount,
      feeFrequencyId: line.feeFrequencyId !== null && line.feeFrequencyId !== undefined ? Number(line.feeFrequencyId) : undefined,
      costCodeId: line.costCodeId !== null && line.costCodeId !== undefined ? Number(line.costCodeId) : undefined,
      tenantPays: line.tenantPays === true,
      startDate: this.parseDateOnly(line.startDate),
      isNew: false
    }));
  }

  /** Whether the reservation's contact has a card / bank account saved with the payment gateway (shows Charge Card / Charge Bank). */
  loadPaymentMethodsOnFile(): void {
    if (!this.reservationId) {
      this.paymentMethodsOnFile = null;
      return;
    }
    this.paymentGatewayService.getPaymentMethodsOnFile(this.reservationId).pipe(take(1)).subscribe({
      next: response => {
        this.paymentMethodsOnFile = response;
        this.cdr.markForCheck();
      },
      error: () => {
        this.paymentMethodsOnFile = null;
        this.cdr.markForCheck();
      }
    });
  }

  //#endregion

  //#region Build Form methods
  buildForm(): void {
    this.form = this.fb.group({
      isActive: new FormControl(true),
      allowExtensions: new FormControl(true),
      billedToEmployer: new FormControl(false),
      reservationCode: new FormControl({ value: '', disabled: true }), // Read-only, only shown in Edit Mode
      propertyCode: new FormControl({ value: '', disabled: true }), // Read-only
      officeId: new FormControl<number | null>(null),
      propertyId: new FormControl('', [Validators.required]),
      propertyAddress: new FormControl({ value: '', disabled: true }), // No validators for disabled fields
      agentId: new FormControl(null, [this.agentSelectionRequiredValidator]),
      tenantName: new FormControl('', [Validators.required]), // Always enabled
      referenceNo: new FormControl(''),
      contactId: new FormControl('', [Validators.required]), // Always enabled
      companyName: new FormControl({ value: '', disabled: true }),
      companyContact: new FormControl(''),
      contactPhone: new FormControl({ value: '', disabled: true }),
      contactEmail: new FormControl({ value: '', disabled: true }),
      reservationTypeId: new FormControl(null, [Validators.required]),
      reservationStatusId: new FormControl(null, [Validators.required]),
      reservationNoticeId: new FormControl(ReservationNotice.ThirtyDays, [Validators.required]),
      arrivalDate: new FormControl(null, [Validators.required, this.arrivalBeforeDepartureValidator, this.arrivalNotChangedAfterStartValidator]),
      departureDate: new FormControl(null, [Validators.required, this.departureAfterArrivalValidator]),
      billingStartDate: new FormControl<Date | null>(null, [this.billingStartBeforeArrivalValidator, this.billingStartBeforeBillingEndValidator]),
      billingEndDate: new FormControl<Date | null>(null, [this.billingEndAfterDepartureValidator, this.billingEndAfterBillingStartValidator]),
      numberOfStayDays: new FormControl<string | null>(null),
      checkInTimeId: new FormControl<number>(CheckinTimes.FourPM, [Validators.required]),
      checkOutTimeId: new FormControl<number>(CheckoutTimes.ElevenAM, [Validators.required]),
      lockBoxCode: new FormControl(''),
      unitTenantCode: new FormControl(''),
      garageCode: new FormControl(''),
      billingTypeId: new FormControl(BillingType.Monthly, [Validators.required]),
      billingMethodId: new FormControl(BillingMethod.Invoice, [Validators.required]),
      prorateTypeId: new FormControl<number | null>(ProrateType.FirstMonth),
      billingRate: new FormControl<string>('0.00', [Validators.required]),
      numberOfPeople: new FormControl(1, [Validators.required]),
      pets: new FormControl(false, [Validators.required]),
      petFee: new FormControl<string>('0.00'),
      petSecurityDeposit: new FormControl<string>('0.00'),
      numberOfPets: new FormControl(0),
      petDescription: new FormControl(''),
      maidService: new FormControl(false, [Validators.required]),
      maidStartDate: new FormControl<Date | null>(null),
      maidUserId: new FormControl<string>(this.noneAssignedMaidOptionValue),
      phone: new FormControl({ value: '', disabled: true }),
      email: new FormControl({ value: '', disabled: true }),
      depositType: new FormControl(DepositType.Deposit, [Validators.required]),
      propertyProtectionFee: new FormControl<string>('0.00'),
      deposit: new FormControl<string>('0.00'),
      departureFee: new FormControl<string>('0.00', [Validators.required]),
      administrativeFee: new FormControl<string>('0.00'),
      applicationFee: new FormControl<string>('0.00'),
      monthlyUtilityAllowance: new FormControl<string>('0.00'),
      maidServiceFee: new FormControl<string>('0.00'),
      tenantPaysPets: new FormControl<boolean>(false),
      tenantPaysMaid: new FormControl<boolean>(false),
      overrideOwnerPayout: new FormControl(false, [Validators.required]),
      managementFeeMode: new FormControl<ManagementFeeType>({ value: ManagementFeeType.FlatRate, disabled: true }),
      managementFlatRateAmount: new FormControl<string>({ value: '$0.00', disabled: true }),
      revenueSplitOwner: new FormControl<string>({ value: '0%', disabled: true }),
      revenueSplitOffice: new FormControl<string>({ value: '0%', disabled: true }),
      frequencyId: new FormControl(Frequency.NA),
      referralFee: new FormControl(false, [Validators.required]),
      referralMethodId: new FormControl(ReferralMethodType.None),
      referralPercentage: new FormControl<string>('0%'),
      referralFlatRate: new FormControl<string>('0.00'),
      taxes: new FormControl(null),
      collapseCharges: new FormControl(false),
      invoiceMethodId: new FormControl(InvoiceMethod.Create, [Validators.required]),
      currencyId: new FormControl(Currency.Usd, [Validators.required]),
      notes: new FormControl(''),
      currentInvoiceNo: new FormControl(0)
    });

    // Initialize field states
    this.initializeEnums();
  }

  buildReservationRequestOverridesFromForm(
    formValue: Record<string, unknown>,
    organizationId: string,
    officeId: number,
    reservationTypeId: number,
    isOwnerReservationType: boolean,
    agentId: string | null,
    companyId: string | null,
    companyName: string | null,
    selectedContactIds: string[],
    maidUserId: string | null
  ): Partial<ReservationRequest> {
    return {
      organizationId,
      officeId,
      propertyId: String(formValue['propertyId'] ?? ''),
      agentId: isOwnerReservationType ? null : (agentId == null || String(agentId).trim() === '' ? null : String(agentId)),
      contactIds: selectedContactIds,
      companyId,
      companyName,
      reservationTypeId,
      reservationStatusId: (formValue['reservationStatusId'] as number | null | undefined) ?? ReservationStatus.PreBooking,
      reservationNoticeId: formValue['reservationNoticeId'] !== null && formValue['reservationNoticeId'] !== undefined
        ? Number(formValue['reservationNoticeId'])
        : ReservationNotice.ThirtyDays,
      numberOfPeople: formValue['numberOfPeople'] ? Number(formValue['numberOfPeople']) : 1,
      hasPets: (formValue['pets'] as boolean | null | undefined) ?? false,
      tenantName: String(formValue['tenantName'] ?? ''),
      referenceNo: String(formValue['referenceNo'] ?? ''),
      arrivalDate:
        this.utilityService.formatDateOnlyForApi(formValue['arrivalDate'] as Date | null | undefined) ??
        this.utilityService.todayAsCalendarDateString(),
      departureDate:
        this.utilityService.formatDateOnlyForApi(formValue['departureDate'] as Date | null | undefined) ??
        this.utilityService.todayAsCalendarDateString(),
      billingStartDate:
        this.utilityService.formatDateOnlyForApi(formValue['billingStartDate'] as Date | null | undefined) ??
        null,
      billingEndDate:
        this.utilityService.formatDateOnlyForApi(formValue['billingEndDate'] as Date | null | undefined) ??
        null,
      checkInTimeId: normalizeCheckInTimeId(formValue['checkInTimeId'] as number | null | undefined),
      checkOutTimeId: normalizeCheckOutTimeId(formValue['checkOutTimeId'] as number | null | undefined),
      lockBoxCode: (formValue['lockBoxCode'] as string | null | undefined) || null,
      unitTenantCode: (formValue['unitTenantCode'] as string | null | undefined) || null,
      garageCode: (formValue['garageCode'] as string | null | undefined) || null,
      billingTypeId: (formValue['billingTypeId'] as number | null | undefined) ?? BillingType.Monthly,
      billingMethodId: (formValue['billingMethodId'] as number | null | undefined) ?? BillingMethod.Invoice,
      prorateTypeId: formValue['prorateTypeId'] !== null && formValue['prorateTypeId'] !== undefined
        ? Number(formValue['prorateTypeId'])
        : ProrateType.FirstMonth,
      billingRate: formValue['billingRate'] ? parseFloat(String(formValue['billingRate'])) : 0,
      deposit: formValue['deposit'] ? parseFloat(String(formValue['deposit'])) : 0,
      depositTypeId: formValue['depositType'] !== null && formValue['depositType'] !== undefined
        ? Number(formValue['depositType'])
        : DepositType.Deposit,
      departureFee: formValue['departureFee'] ? parseFloat(String(formValue['departureFee'])) : 0,
      propertyProtectionFee: formValue['propertyProtectionFee'] ? parseFloat(String(formValue['propertyProtectionFee'])) : 0,
      administrativeFee: formValue['administrativeFee'] ? parseFloat(String(formValue['administrativeFee'])) : 0,
      applicationFee: formValue['applicationFee'] ? parseFloat(String(formValue['applicationFee'])) : 0,
      monthlyUtilityAllowance: formValue['monthlyUtilityAllowance'] ? parseFloat(String(formValue['monthlyUtilityAllowance'])) : 0,
      maidService: (formValue['maidService'] as boolean | null | undefined) ?? false,
      maidServiceFee: formValue['maidServiceFee'] ? parseFloat(String(formValue['maidServiceFee'])) : 0,
      tenantPaysPets: formValue['tenantPaysPets'] === true,
      tenantPaysMaid: formValue['tenantPaysMaid'] === true,
      ...this.resolveOwnerPayoutRequestFields(formValue),
      frequencyId: (formValue['frequencyId'] as number | null | undefined) ?? Frequency.NA,
      ...this.resolveReferralRequestFieldsFromForm(formValue),
      maidStartDate:
        this.utilityService.formatDateOnlyForApi(formValue['maidStartDate'] as Date | null | undefined) ??
        this.utilityService.todayAsCalendarDateString(),
      maidUserId,
      petFee: formValue['petFee'] ? parseFloat(String(formValue['petFee'])) : 0,
      petSecurityDeposit: formValue['petSecurityDeposit'] ? parseFloat(String(formValue['petSecurityDeposit'])) : 0,
      numberOfPets: formValue['numberOfPets'] ? Number(formValue['numberOfPets']) : 0,
      petDescription: (formValue['petDescription'] as string | null | undefined) || undefined,
      taxes: formValue['taxes'] ? parseFloat(String(formValue['taxes'])) : 0,
      extraFeeLines: this.mapExtraFeeLinesToRequest(),
      notes: formValue['notes'] !== null && formValue['notes'] !== undefined ? String(formValue['notes']) : '',
      allowExtensions: (formValue['allowExtensions'] as boolean | null | undefined) ?? false,
      billedToEmployer: reservationTypeId === ReservationType.Corporate ? ((formValue['billedToEmployer'] as boolean | null | undefined) ?? false) : false,
      collapseCharges: (formValue['collapseCharges'] as boolean | null | undefined) ?? false,
      invoiceMethodId: normalizeInvoiceMethodId(formValue['invoiceMethodId'] as number | null | undefined),
      currencyId: (formValue['currencyId'] as number | null | undefined) ?? Currency.Usd,
      isActive: (formValue['isActive'] as boolean | null | undefined) ?? true
    };
  }

  populateForm(): void {
    if (!this.reservation || !this.form) {
      return;
    }

    this.arrivalChangeOverrideConfirmed = false;
    this.billingStartAfterArrivalOverrideConfirmed = false;

    const reservationOfficeId = this.reservation.officeId;
    this.selectedOffice = this.offices.find(o => o.officeId === reservationOfficeId) || null;
    this.applyAgentFieldLabel();
    this.syncOfficeIdToForm();
    this.selectedContact = this.contacts.find(c => c.contactId === this.getPrimaryReservationContactId(this.reservation));
    if (this.selectedOffice) {
      this.loadCostCodes();
    }
    this.filterPropertiesByOffice();

    // Patch form with reservationTypeId and adjust dropdowns accordingly
    this.form.patchValue({ reservationTypeId: this.reservation.reservationTypeId }, { emitEvent: false });
    this.updateReservationStatusesByReservationType();
    this.updateContactsByReservationType();
    this.updateEnabledFieldsByReservationType();
  
    // Patch all form values directly from reservation (without contact fields first)
    this.form.patchValue({
      isActive: typeof this.reservation.isActive === 'number' ? this.reservation.isActive === 1 : Boolean(this.reservation.isActive),
      allowExtensions: this.reservation.allowExtensions ?? true,
      billedToEmployer: this.reservation.billedToEmployer ?? false,
      collapseCharges: this.reservation.collapseCharges ?? false,
      invoiceMethodId: normalizeInvoiceMethodId(this.reservation.invoiceMethodId),
      currencyId: this.reservation.currencyId ?? Currency.Usd,
      reservationCode: this.reservation.reservationCode || '',
      propertyId: this.reservation.propertyId,
      propertyCode: this.propertyCodes.find(p => p.propertyId === this.reservation.propertyId)?.propertyCode || '',
      propertyAddress: (() => {
        const propertyCodeEntry = this.propertyCodes.find(p => p.propertyId === this.reservation.propertyId);
        return propertyCodeEntry ? this.getPropertyShortAddress(propertyCodeEntry) : '';
      })(),
      agentId: this.reservation.reservationTypeId === ReservationType.Owner
        ? null
        : (this.reservation.agentId || this.noneAgentOptionValue),
      contactId: this.getPrimaryReservationContactId(this.reservation) || null,
      companyName: (this.reservation as { companyName?: string })?.companyName ?? '',
      tenantName: this.reservation.tenantName || '',
      referenceNo: this.reservation.referenceNo || '',
      reservationStatusId: this.reservation.reservationStatusId,
      reservationNoticeId: this.reservation.reservationNoticeId,
      arrivalDate: this.parseDateOnly(this.reservation.arrivalDate),
      departureDate: this.parseDateOnly(this.reservation.departureDate),
      billingStartDate: this.parseDateOnly(this.reservation.billingStartDate),
      billingEndDate: this.parseDateOnly(this.reservation.billingEndDate),
      checkInTimeId: this.reservation.checkInTimeId,
      checkOutTimeId: this.reservation.checkOutTimeId,
      lockBoxCode: this.reservation.lockBoxCode || '',
      unitTenantCode: this.reservation.unitTenantCode || '',
      garageCode: this.reservation.garageCode || '',
      billingTypeId: this.reservation.billingTypeId ?? BillingType.Monthly,
      billingMethodId: this.reservation.billingMethodId ?? BillingMethod.Invoice,
      prorateTypeId: this.reservation.prorateTypeId ?? null,
      billingRate: (this.reservation.billingRate ?? 0).toFixed(2),
      numberOfPeople: this.reservation.numberOfPeople === 0 ? 1 : this.reservation.numberOfPeople,
      depositType: this.reservation.depositTypeId ?? DepositType.Deposit,
      deposit: this.reservation.deposit !== null && this.reservation.deposit !== undefined ? this.reservation.deposit.toFixed(2) : '0.00',
      departureFee: (this.reservation.departureFee ?? 0).toFixed(2),
      administrativeFee: (this.reservation.administrativeFee ?? 0).toFixed(2),
      applicationFee: (this.reservation.applicationFee ?? 0).toFixed(2),
      monthlyUtilityAllowance: (this.reservation.monthlyUtilityAllowance ?? 0).toFixed(2),
      propertyProtectionFee: (this.reservation.propertyProtectionFee ?? 0).toFixed(2),
      pets: this.reservation.hasPets ?? false,
      petFee: (this.reservation.petFee ?? 0).toFixed(2),
      petSecurityDeposit: (this.reservation.petSecurityDeposit ?? 0).toFixed(2),
      numberOfPets: this.reservation.numberOfPets ?? 0,
      petDescription: this.reservation.petDescription || '',
      maidService: this.reservation.maidService ?? false,
      maidStartDate: this.parseDateOnly(this.reservation.maidStartDate),
     maidUserId: (this.reservation.maidUserId && String(this.reservation.maidUserId).trim())
        ? String(this.reservation.maidUserId).trim()
        : this.noneAssignedMaidOptionValue,
      maidServiceFee: (this.reservation.maidServiceFee ?? 0).toFixed(2),
      tenantPaysPets: this.reservation.tenantPaysPets === true,
      tenantPaysMaid: this.reservation.tenantPaysMaid === true,
      ...this.ownerPayoutFormValues(this.reservation),
      frequencyId: this.reservation.frequencyId ?? Frequency.NA,
      referralFee: this.reservation.referralFee ?? false,
      referralMethodId: this.reservation.referralMethodId ?? ReferralMethodType.None,
      referralPercentage: this.formatterService.formatPercentageValue(this.reservation.referralPercentage, 0),
      referralFlatRate: (this.reservation.referralFlatRate ?? 0).toFixed(2),
      taxes: this.reservation.taxes === 0 ? null : this.reservation.taxes,
      notes: this.reservation.notes || ''
    }, { emitEvent: false });
    this.setDisabledControlValue('reservationCode', this.reservation.reservationCode || '');

    // Find selected contact - contacts are guaranteed to be loaded at this point
    this.selectedContact = this.contacts.find(c => c.contactId === this.getPrimaryReservationContactId(this.reservation));
    this.buildAdditionalContactRows(this.reservation.contactIds || []);
    this.updateContactFields();
    this.applyPlatformCompanyDetails(this.reservation.companyId ?? null, this.reservation.companyName ?? null);
   
    // Update pet and maid service fields after patching
    this.updatePetFields(false);
    this.updateMaidServiceFields(false);
    this.updateReferralFeeFields(false);
    this.updateOwnerPayoutFields();
    this.loadExtraFeeLines();
    this.savedBillingRate = Number(this.reservation.billingRate ?? 0);
    this.updateMaidStartDate();
    this.updatePropertyIdEditState();

    const arr = this.form.get('arrivalDate')?.value;
    const dep = this.form.get('departureDate')?.value;
    if (arr && dep) {
      const a = this.parseDateOnly(arr);
      const d = this.parseDateOnly(dep);
      if (!a || !d) {
        this.departureDateStartAt = null;
      } else if (d.getTime() > a.getTime()) {
        this.departureDateStartAt = new Date(d.getTime());
      } else {
        const s = new Date(a.getTime());
        s.setDate(s.getDate() + 1);
        this.departureDateStartAt = s;
      }
    } else if (arr && !dep) {
      const a0 = this.parseDateOnly(arr);
      if (!a0) {
        this.departureDateStartAt = null;
      } else {
        const s = new Date(a0.getTime());
        s.setDate(s.getDate() + 1);
        this.departureDateStartAt = s;
      }
    } else {
      this.departureDateStartAt = null;
    }
    this.form.get('departureDate')?.updateValueAndValidity({ emitEvent: false });
    this.revalidateReservationDateFields();
    this.syncStayDaysFromDates();

    this.refreshSelectedPropertyContext(this.reservation.propertyId, () => {
      this.captureSavedStateSignature();
    });
  }
  //#endregion

  //#region Form Response Methods
  applyAgentFieldLabel(): void {
    const officeId = this.selectedOffice?.officeId ?? this.globalOfficeId;
    this.agentFieldLabel = this.terminologyService.labelFor('Agent', officeId);
    this.selectAgentLabel = this.terminologyService.replaceAgent('Select Agent', officeId);
    this.agentRequiredText = this.terminologyService.replaceAgent('Agent is required', officeId);
    this.applyDepositTypeLabels();
    this.updateReservationStatusesByReservationType();
    this.markViewForCheck();
  }

  applyDepositTypeLabels(): void {
    const officeId = this.selectedOffice?.officeId ?? this.globalOfficeId;
    this.availableDepositTypes = getDepositTypes().map(type => ({
      ...type,
      label: this.terminologyService.applyDepositTerms(type.label, officeId)
    }));
  }

  resolveOfficeScope(officeId: number | null): void {
    this.selectedOffice = this.utilityService.resolveSelectedOfficeById(this.offices, officeId);
    this.applyAgentFieldLabel();
    this.syncOfficeIdToForm();
    this.updateContactsByReservationType();
    this.syncAgentSelectionWithOfficeScope();
  }

  applyCopyFromReservation(source: ReservationResponse): void {
    if (!this.form || !source) return;

    this.selectedOffice = this.offices.find(o => o.officeId === source.officeId) || null;
    this.selectedProperty = null;
    this.selectedContact = this.contacts.find(c => c.contactId === this.getPrimaryReservationContactId(source)) || null;
    if (this.selectedOffice) {
      this.loadCostCodes();
    }
    this.filterPropertiesByOffice();

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const arrivalSource = this.parseDateOnly(source.arrivalDate);
    const departureSource = this.parseDateOnly(source.departureDate);
    const billingTypeId = source.billingTypeId ?? BillingType.Monthly;
    const stayDays = arrivalSource && departureSource
      ? (this.getDisplayedStayDaysFromDates(arrivalSource, departureSource, billingTypeId) ?? 1)
      : 1;
    const departureOffset = this.getCalendarDayOffsetForStayDays(stayDays, billingTypeId) ?? stayDays;
    const departure = new Date(today);
    departure.setDate(departure.getDate() + departureOffset);
    departure.setHours(0, 0, 0, 0);

    this.form.patchValue({ reservationTypeId: source.reservationTypeId }, { emitEvent: false });
    this.updateReservationStatusesByReservationType();
    this.updateContactsByReservationType();
    this.updateEnabledFieldsByReservationType();

    this.form.patchValue({
      isActive: true,
      allowExtensions: source.allowExtensions ?? true,
      billedToEmployer: source.reservationTypeId === ReservationType.Corporate ? (source.billedToEmployer ?? false) : false,
      collapseCharges: source.collapseCharges ?? false,
      invoiceMethodId: normalizeInvoiceMethodId(source.invoiceMethodId),
      currencyId: source.currencyId ?? Currency.Usd,
      reservationCode: '',
      propertyId: '',
      propertyCode: '',
      propertyAddress: '',
      agentId: source.reservationTypeId === ReservationType.Owner
        ? null
        : (source.agentId || this.noneAgentOptionValue),
      contactId: this.getPrimaryReservationContactId(source) || null,
      companyName: (source as { companyName?: string })?.companyName ?? '',
      tenantName: source.tenantName || '',
      referenceNo: source.referenceNo || '',
      reservationStatusId: source.reservationStatusId,
      reservationNoticeId: source.reservationNoticeId ?? undefined,
      arrivalDate: today,
      departureDate: departure,
      billingStartDate: this.parseDateOnly(source.billingStartDate),
      billingEndDate: this.parseDateOnly(source.billingEndDate),
      checkInTimeId: source.checkInTimeId,
      checkOutTimeId: source.checkOutTimeId,
      lockBoxCode: source.lockBoxCode || '',
      unitTenantCode: source.unitTenantCode || '',
      garageCode: source.garageCode || '',
      billingTypeId: source.billingTypeId ?? BillingType.Monthly,
      billingMethodId: source.billingMethodId ?? BillingMethod.Invoice,
      prorateTypeId: source.prorateTypeId ?? null,
      billingRate: (source.billingRate ?? 0).toFixed(2),
      numberOfPeople: source.numberOfPeople === 0 ? 1 : source.numberOfPeople,
      depositType: source.depositTypeId ?? DepositType.Deposit,
      deposit: source.deposit !== null && source.deposit !== undefined ? source.deposit.toFixed(2) : '0.00',
      departureFee: (source.departureFee ?? 0).toFixed(2),
      administrativeFee: (source.administrativeFee ?? 0).toFixed(2),
      applicationFee: (source.applicationFee ?? 0).toFixed(2),
      monthlyUtilityAllowance: (source.monthlyUtilityAllowance ?? 0).toFixed(2),
      propertyProtectionFee: (source.propertyProtectionFee ?? 0).toFixed(2),
      pets: source.hasPets ?? false,
      petFee: (source.petFee ?? 0).toFixed(2),
      petSecurityDeposit: (source.petSecurityDeposit ?? 0).toFixed(2),
      numberOfPets: source.numberOfPets ?? 0,
      petDescription: source.petDescription || '',
      maidService: source.maidService ?? false,
      maidStartDate: (() => {
        const d = new Date(today);
        d.setDate(d.getDate() + 7);
        return d;
      })(),
      maidUserId: (source.maidUserId && String(source.maidUserId).trim())
        ? String(source.maidUserId).trim()
        : this.noneAssignedMaidOptionValue,
      maidServiceFee: (source.maidServiceFee ?? 0).toFixed(2),
      ...this.ownerPayoutFormValues(source),
      frequencyId: source.frequencyId ?? Frequency.NA,
      referralFee: source.referralFee ?? false,
      referralMethodId: source.referralMethodId ?? ReferralMethodType.None,
      referralPercentage: this.formatterService.formatPercentageValue(source.referralPercentage, 0),
      referralFlatRate: (source.referralFlatRate ?? 0).toFixed(2),
      taxes: source.taxes === 0 ? null : source.taxes,
      notes: source.notes || ''
    }, { emitEvent: false });
    this.form.patchValue({ numberOfStayDays: String(stayDays) }, { emitEvent: false });

    const departurePickerStart = new Date(today);
    departurePickerStart.setDate(departurePickerStart.getDate() + 1);
    this.departureDateStartAt = departurePickerStart;
    this.buildAdditionalContactRows(source.contactIds || []);
    this.updateContactFields();
    this.applyPlatformCompanyDetails(source.companyId ?? null, source.companyName ?? null);
    this.updatePetFields(false);
    this.updateMaidServiceFields(false);
    this.updateReferralFeeFields(false);
    this.updateOwnerPayoutFields();
    this.updateMaidStartDate();
    if (source.extraFeeLines?.length) {
      this.extraFeeLines = source.extraFeeLines.map(line => ({
        extraFeeLineId: null,
        feeDescription: line.feeDescription ?? null,
        feeAmount: line.feeAmount,
        feeFrequencyId: line.feeFrequencyId,
        costCodeId: line.costCodeId,
        isNew: true
      }));
    }
    this.syncOfficeIdToForm();
  }

  applyAddModePrefillFromQueryParams(): void {
    this.route.queryParams.pipe(take(1)).subscribe(queryParams => {
      const propertyId = queryParams['propertyId'] as string | undefined;
      const startDateParam = (queryParams['startDate'] || queryParams['arrivalDate']) as string | undefined;

      const patch: Record<string, unknown> = {};

      if (propertyId && this.propertyCodes.some(p => p.propertyId === propertyId)) {
        patch['propertyId'] = propertyId;
      }

      const parsedStartDate = this.parseDateFromQuery(startDateParam);
      if (parsedStartDate) {
        patch['arrivalDate'] = parsedStartDate;
        const start = new Date(parsedStartDate);
        start.setHours(0, 0, 0, 0);
        start.setDate(start.getDate() + 1);
        this.departureDateStartAt = start;
      }

      if (Object.keys(patch).length > 0) {
        this.form.patchValue(patch);
        const patchedPropertyId = patch['propertyId'] as string | undefined;
        if (patchedPropertyId) {
          this.selectPropertyForNewReservation(patchedPropertyId);
        }
      }
    });
  }

  parseDateFromQuery(value?: string): Date | null {
    if (!value) {
      return null;
    }

    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]) - 1;
      const day = Number(ymdMatch[3]);
      const localDate = new Date(year, month, day);
      localDate.setHours(0, 0, 0, 0);
      return isNaN(localDate.getTime()) ? null : localDate;
    }

    const parsed = new Date(value);
    parsed.setHours(0, 0, 0, 0);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  touchAllFormControls(control: AbstractControl): void {
    if (control instanceof FormGroup) {
      Object.keys(control.controls).forEach(key => this.touchAllFormControls(control.controls[key]));
      return;
    }

    control.markAsTouched();
    control.markAsDirty();
    control.updateValueAndValidity({ emitEvent: false });
  }

  updatePropertyIdEditState(): void {
    const control = this.form.get('propertyId');
    if (!control) {
      return;
    }
    if (this.canEditProperty) {
      control.enable({ emitEvent: false });
    } else if (!this.isAddMode) {
      control.disable({ emitEvent: false });
    }
  }

  revalidateReservationDateFields(): void {
    if (!this.form) {
      return;
    }
    ['arrivalDate', 'departureDate', 'billingStartDate', 'billingEndDate'].forEach(fieldName => {
      this.form.get(fieldName)?.updateValueAndValidity({ emitEvent: false });
    });
  }

  getEffectiveBillingArrivalDate(): Date | null {
    if (!this.form) {
      return null;
    }
    return resolveBillingArrivalDate(
      this.parseDateOnly(this.form.get('billingStartDate')?.value),
      this.parseDateOnly(this.form.get('arrivalDate')?.value)
    );
  }

  getEffectiveBillingDepartureDate(): Date | null {
    if (!this.form) {
      return null;
    }
    return resolveBillingDepartureDate(
      this.parseDateOnly(this.form.get('billingEndDate')?.value),
      this.parseDateOnly(this.form.get('departureDate')?.value)
    );
  }

  parseStayDaysInput(value: unknown): number | null {
    if (value == null || value === '') {
      return null;
    }
    const parsed = Number(String(value).trim());
    if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
      return null;
    }
    return parsed;
  }

  isNightlyBillingType(billingTypeId?: number | null): boolean {
    return billingTypeId === BillingType.Nightly;
  }

  getDisplayedStayDaysFromDates(arrival: Date, departure: Date, billingTypeId?: number | null): number | null {
    const span = this.utilityService.getCalendarDaySpanBetweenDates(arrival, departure);
    if (span == null) {
      return null;
    }
    return this.isNightlyBillingType(billingTypeId) ? span : span + 1;
  }

  getCalendarDayOffsetForStayDays(stayDays: number, billingTypeId?: number | null): number | null {
    if (!Number.isFinite(stayDays) || stayDays <= 0) {
      return null;
    }
    if (this.isNightlyBillingType(billingTypeId)) {
      return stayDays;
    }
    const offset = stayDays - 1;
    return offset > 0 ? offset : null;
  }

  syncStayDaysFromDates(): void {
    if (!this.form || this.syncingStayDayFields) {
      return;
    }
    const arrival = this.getEffectiveBillingArrivalDate();
    const departure = this.getEffectiveBillingDepartureDate();
    const billingTypeId = this.form.get('billingTypeId')?.value as number | null | undefined;
    const days = arrival && departure
      ? this.getDisplayedStayDaysFromDates(arrival, departure, billingTypeId)
      : null;
    this.syncingStayDayFields = true;
    this.form.get('numberOfStayDays')?.setValue(days != null ? String(days) : null, { emitEvent: false });
    this.syncingStayDayFields = false;
  }

  applyDepartureFromStayDays(days: number): void {
    if (!this.form || this.syncingStayDayFields) {
      return;
    }
    const arrival = this.parseDateOnly(this.form.get('arrivalDate')?.value);
    if (!arrival) {
      return;
    }
    const billingTypeId = this.form.get('billingTypeId')?.value as number | null | undefined;
    const calendarDayOffset = this.getCalendarDayOffsetForStayDays(days, billingTypeId);
    if (calendarDayOffset == null) {
      return;
    }
    const departure = this.utilityService.addCalendarDaysToDate(arrival, calendarDayOffset);
    if (!departure) {
      return;
    }
    this.syncingStayDayFields = true;
    this.form.get('departureDate')?.setValue(departure, { emitEvent: true });
    this.departureDateStartAt = new Date(departure.getTime());
    this.form.get('departureDate')?.updateValueAndValidity({ emitEvent: false });
    this.syncingStayDayFields = false;
  }

  onNumberOfStayDaysCommitted(): void {
    const days = this.parseStayDaysInput(this.form.get('numberOfStayDays')?.value);
    if (days == null) {
      return;
    }
    this.applyDepartureFromStayDays(days);
  }

  loadPropertyReservationDateRanges(propertyId: string | null | undefined): void {
    const id = propertyId?.trim() ?? '';
    if (!id) {
      this.propertyReservationDateRanges = [];
      this.cdr.markForCheck();
      return;
    }
    const currentReservationId = this.isAddMode ? '' : String(this.reservation?.reservationId || this.reservationId || '');
    this.reservationService.getActiveReservationsByPropertyId(id).pipe(take(1)).subscribe({
      next: (reservations) => {
        const currentPropertyId = String(this.form?.get('propertyId')?.value ?? '').trim();
        if (currentPropertyId !== id) {
          return;
        }
        const ranges: { startMs: number; endMs: number }[] = [];
        for (const reservation of reservations) {
          if (reservation.reservationId === currentReservationId) {
            continue;
          }
          const arrival = this.parseDateOnly(reservation.arrivalDate);
          const departure = this.parseDateOnly(reservation.departureDate);
          if (!arrival || !departure || departure.getTime() <= arrival.getTime()) {
            continue;
          }
          ranges.push({ startMs: arrival.getTime(), endMs: departure.getTime() });
        }
        this.propertyReservationDateRanges = ranges;
        this.revalidateReservationDateFields();
        this.cdr.markForCheck();
      },
      error: () => {
        const currentPropertyId = String(this.form?.get('propertyId')?.value ?? '').trim();
        if (currentPropertyId !== id) {
          return;
        }
        this.propertyReservationDateRanges = [];
        this.revalidateReservationDateFields();
        this.cdr.markForCheck();
      }
    });
  }

  isDateHeldByPropertyReservation(date: Date): boolean {
    const ms = date.getTime();
    return this.propertyReservationDateRanges.some(range => ms >= range.startMs && ms < range.endMs);
  }

  /** Keeps saved arrival/departure valid for matDatepickerFilter when editing in-stay reservations (e.g. extend only). */
  private isPersistedReservationCalendarDate(day: Date): boolean {
    if (this.isAddMode || !this.reservation) {
      return false;
    }
    return this.isSameDateOnly(this.reservation.arrivalDate, day)
      || this.isSameDateOnly(this.reservation.departureDate, day);
  }

  refreshSelectedPropertyContext(
    propertyId: string | null | undefined,
    afterRefresh?: () => void
  ): void {
    this.loadSelectedProperty(propertyId, afterRefresh);
  }

  selectPropertyForNewReservation(propertyId: string | null | undefined): void {
    this.loadSelectedProperty(propertyId, () => this.applyNewReservationPropertyDefaults());
  }

  applyNewReservationPropertyDefaults(): void {
    this.updateDepositValues();
    this.updateBillingValues();
    this.updateDepartureFeeValue();
    this.updateMonthlyUtilityAllowanceValue();
  }

  applyAddModeScopeValidators(): void {
    const officeControl = this.form?.get('officeId');
    if (!officeControl) {
      return;
    }
    if (this.isAddMode) {
      officeControl.setValidators([Validators.required]);
    } else {
      officeControl.clearValidators();
    }
    officeControl.updateValueAndValidity({ emitEvent: false });
  }

  syncOfficeIdToForm(): void {
    if (!this.form) {
      return;
    }
    const officeId = this.selectedOffice?.officeId ?? this.selectedProperty?.officeId ?? null;
    this.form.patchValue({ officeId }, { emitEvent: false });
    this.form.get('officeId')?.updateValueAndValidity({ emitEvent: false });
  }

  setDisabledControlValue(controlName: string, value: unknown): void {
    const control = this.form?.get(controlName);
    if (!control) {
      return;
    }
    if (control.disabled) {
      control.enable({ emitEvent: false });
      control.setValue(value, { emitEvent: false });
      control.disable({ emitEvent: false });
      return;
    }
    control.setValue(value, { emitEvent: false });
  }

  setupFormHandlers(): void {
    // Prevent setting up handlers multiple times
    if (this.handlersSetup) {
      return;
    }
    
    // Set up handlers that depend on loaded data (office, properties, etc.)
    this.setupPropertySelectionHandler();
    this.setupContactSelectionHandler();
    this.setupReservationTypeHandler();
    this.setupDepositHandlers();
    this.setupIsActiveInactivationGuard();
    this.setupBillingTypeHandler();
    this.setupPetFeeHandler();
    this.setupMaidServiceHandler();
    this.setupOwnerPayoutHandler();
    this.setupReferralFeeHandler();
    this.setupReferralAmountExclusivityHandlers();
    this.setupMaidStartDateHandler();
    this.setupDepartureDateStartAtHandler();
    this.setupStayDaysHandler();
    this.setupDateOverrideHandlers();
    this.updateCompanyContactRequirement();
    
    this.handlersSetup = true;
  }
  
  setupPropertySelectionHandler(): void {
    this.form.get('propertyId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(propertyId => {
      const id = propertyId ? String(propertyId).trim() : '';
      if (!id) {
        this.selectedProperty = null;
        this.propertyReservationDateRanges = [];
        this.form.patchValue({ propertyCode: '', propertyAddress: '' }, { emitEvent: false });
        this.updateReferralFeeFields(false);
        return;
      }
      if (!this.isAddMode) {
        const propertyCodeEntry = this.propertyCodes.find(p => p.propertyId === id);
        this.form.patchValue({
          propertyCode: propertyCodeEntry?.propertyCode ?? '',
          propertyAddress: propertyCodeEntry ? this.getPropertyShortAddress(propertyCodeEntry) : ''
        }, { emitEvent: false });
        this.propertyService.getPropertyByGuid(id).pipe(take(1)).subscribe({
          next: (property: PropertyResponse) => {
            this.selectedProperty = property;
            this.updatePetFields(false);
            this.updateMaidServiceFields(false);
        this.updateReferralFeeFields(false);
          },
          error: () => {
            this.selectedProperty = null;
            this.updatePetFields(false);
            this.updateMaidServiceFields(false);
            this.updateReferralFeeFields(false);
          }
        });
        this.loadPropertyReservationDateRanges(id);
        return;
      }
      this.selectPropertyForNewReservation(id);
    });
  }

  setupContactSelectionHandler(): void {
    this.form.get('contactId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(contactId => {
      if (this.newContactDialogService.isNewContactOptionValue(contactId)) {
        this.form.patchValue({ contactId: '' }, { emitEvent: false });
        this.openNewContactDialog();
        return;
      }

      this.selectedContact = contactId ? this.contacts.find(c => c.contactId === contactId) || null : null;
      this.updateContactFields();
      this.applyCompanyBillingDefaults(this.selectedContact);
    });
  }

  setupReservationTypeHandler(): void {
    const reservationTypeControl = this.form.get('reservationTypeId');
    reservationTypeControl?.valueChanges.pipe(startWith(reservationTypeControl.value), pairwise(), takeUntil(this.destroy$)).subscribe(([previousReservationTypeId, reservationTypeId]) => {
      this.updateReservationStatusesByReservationType();
      this.updateContactsByReservationType();
      this.applyDefaultProrateTypeByReservationType(reservationTypeId);
      this.applyDefaultDepositTypeByReservationType(reservationTypeId);
      this.updateEnabledFieldsByReservationType();

      const shouldPreserveContactId = this.isIndividualPlatformReservationTypeChange(previousReservationTypeId as number | null, reservationTypeId as number | null);
      this.form.patchValue({
        contactPhone: '',
        contactEmail: '',
        phone: '',
        email: '',
        companyName: '',
        companyContact: '',
        tenantName: '',
        referenceNo: '',
        contactId: shouldPreserveContactId ? this.form.get('contactId')?.value || '' : '',
        billedToEmployer: reservationTypeId === ReservationType.Corporate ? (this.form.get('billedToEmployer')?.value ?? false) : false
      }, { emitEvent: false });

      // Clear selected contact reference except Individual <-> Platform switches.
      if (shouldPreserveContactId) {
        const preservedContactId = (this.form.get('contactId')?.value || '').toString().trim();
        this.selectedContact = preservedContactId
          ? this.contacts.find(contact => contact.contactId === preservedContactId) || null
          : null;
      } else {
        this.selectedContact = null;
      }
      this.additionalContactRows = [];
      this.updateContactFields();
    });
  }
    
  setupDepositHandlers(): void {
    this.form.get('depositType')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateDepositValues();
    });
  }

  setupIsActiveInactivationGuard(): void {
    this.form.get('isActive')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(isActive => {
      if (isActive !== false || this.isAddMode || !this.reservationId || this.reservationId === 'new') {
        return;
      }

      const officeIdForValidation = Number(
        this.form.get('officeId')?.value
          ?? this.selectedOffice?.officeId
          ?? this.selectedProperty?.officeId
          ?? 0
      );
      this.reservationService.validateReservationDeactivationAllowed(
        this.reservationId,
        officeIdForValidation > 0 ? [officeIdForValidation] : [],
        Number(this.form.get('reservationTypeId')?.value ?? this.reservation?.reservationTypeId)
      ).pipe(take(1)).subscribe({
        next: validation => {
          if (validation.allowed) {
            return;
          }

          this.form.get('isActive')?.setValue(true, { emitEvent: false });
          this.toastr.error(validation.message ?? 'Unable to update reservation.', CommonMessage.Error);
        },
        error: () => {
          this.form.get('isActive')?.setValue(true, { emitEvent: false });
          this.toastr.error('Unable to verify reservation deactivation rules.', CommonMessage.Error);
        }
      });
    });
  }

  setupBillingTypeHandler(): void {
    this.form.get('billingTypeId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateBillingValues();
      this.syncStayDaysFromDates();
    });
  }

  setupPetFeeHandler(): void {
    this.form.get('pets')?.valueChanges.pipe(startWith(this.form.get('pets')?.value ?? false), pairwise(), takeUntil(this.destroy$)).subscribe(([previousPets, currentPets]) => {
      const applyEnabledDefaults = !previousPets && Boolean(currentPets);
      this.updatePetFields(applyEnabledDefaults);
    });
  }

  updateMaidStartDate(): void {
    const arrivalDate = this.form.get('arrivalDate')?.value;
    const maidStartDateControl = this.form.get('maidStartDate');
    
    // Always update maidStartDate to arrivalDate + 7 days when arrivalDate changes
    // (field will be disabled/grayed out if maidService is false)
    if (arrivalDate && maidStartDateControl) {
      const arrival = this.parseDateOnly(arrivalDate);
      if (!arrival) {
        return;
      }
      const arrivalPlus7Days = new Date(arrival.getTime());
      arrivalPlus7Days.setDate(arrivalPlus7Days.getDate() + 7);
      const currentMaidStartDate = this.parseDateOnly(maidStartDateControl.value);
      
      // If maidStartDate is null or before arrivalDate, set it to arrivalDate + 7 days
      if (!currentMaidStartDate || currentMaidStartDate < arrival) {
        maidStartDateControl.setValue(arrivalPlus7Days, { emitEvent: false });
      }
    }
  }

  setupMaidServiceHandler(): void {
    this.form.get('maidService')?.valueChanges.pipe(startWith(this.form.get('maidService')?.value ?? false), pairwise(), takeUntil(this.destroy$)).subscribe(([previousMaidService, currentMaidService]) => {
      const applyEnabledDefaults = !previousMaidService && Boolean(currentMaidService);
      this.updateMaidServiceFields(applyEnabledDefaults);
      
      // When maidService becomes enabled, initialize maidStartDate if arrivalDate exists
      if (applyEnabledDefaults && currentMaidService) {
        this.updateMaidStartDate();
      }
    });
  }

  setupOwnerPayoutHandler(): void {
    this.form.get('overrideOwnerPayout')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateOwnerPayoutFields();
    });
    this.form.get('managementFeeMode')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.syncOwnerPayoutFeeFieldState();
    });
  }

  setupReferralFeeHandler(): void {
    this.form.get('referralFee')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateReferralFeeFields(this.isReferralFeeSelected());
    });
  }

  onReferralFeeSelectionChange(): void {
    this.updateReferralFeeFields(this.isReferralFeeSelected());
  }

  isReferralFeeSelected(): boolean {
    return this.isReferralFeeSelectedValue(this.form?.get('referralFee')?.value);
  }

  private isReferralFeeSelectedValue(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true';
  }

  setupReferralAmountExclusivityHandlers(): void {
    this.form.get('referralPercentage')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (!this.form.get('referralFee')?.value) {
        return;
      }
      this.syncReferralAmountFieldStates();
    });
    this.form.get('referralFlatRate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (!this.form.get('referralFee')?.value) {
        return;
      }
      this.syncReferralAmountFieldStates();
    });
  }

  setupMaidStartDateHandler(): void {
    this.form.get('arrivalDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateMaidStartDate();
    });
  }

  setupDepartureDateStartAtHandler(): void {
    this.form.get('arrivalDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(arrivalDate => {
      const departureControl = this.form.get('departureDate');
      const departureDate = departureControl?.value;

      // If arrival date is set and departure date is unset, start calendar at first allowed departure day
      if (arrivalDate && !departureDate) {
        const a0 = this.parseDateOnly(arrivalDate);
        if (!a0) {
          this.departureDateStartAt = null;
        } else {
          const start = new Date(a0.getTime());
          start.setDate(start.getDate() + 1);
          this.departureDateStartAt = start;
        }
      } else if (!arrivalDate) {
        this.departureDateStartAt = null;
      }

      if (arrivalDate && departureDate) {
        const a = this.parseDateOnly(arrivalDate);
        const dep = this.parseDateOnly(departureDate);
        if (a && dep && dep.getTime() > a.getTime()) {
          this.departureDateStartAt = new Date(dep.getTime());
        } else if (a) {
          const start = new Date(a.getTime());
          start.setDate(start.getDate() + 1);
          this.departureDateStartAt = start;
        }
      }

      this.revalidateReservationDateFields();

      this.updatePropertyIdEditState();
      if (this.canEditProperty) {
        this.filterPropertiesByOffice();
      }
    });
    this.form.get('departureDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.revalidateReservationDateFields();
      if (this.canEditProperty) {
        this.filterPropertiesByOffice();
      }
    });
  }

  setupStayDaysHandler(): void {
    this.form.get('arrivalDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.syncingStayDayFields) {
        return;
      }
      this.syncStayDaysFromDates();
    });

    this.form.get('departureDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.syncingStayDayFields) {
        return;
      }
      this.syncStayDaysFromDates();
    });

    this.form.get('billingStartDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.syncingStayDayFields) {
        return;
      }
      this.syncStayDaysFromDates();
      this.revalidateReservationDateFields();
    });

    this.form.get('billingEndDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.syncingStayDayFields) {
        return;
      }
      this.syncStayDaysFromDates();
      this.revalidateReservationDateFields();
    });
  }

  setupDateOverrideHandlers(): void {
    this.form.get('arrivalDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.promptArrivalOverrideIfNeeded();
    });
    this.form.get('billingStartDate')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.promptBillingStartOverrideIfNeeded();
    });
  }

  initializeEnums(): void {
    this.availableClientTypes = getReservationTypes();
    this.allReservationStatuses = getReservationStatuses();
    this.updateReservationStatusesByReservationType();
    this.colorService.getColors().pipe(take(1), takeUntil(this.destroy$)).subscribe({
      next: colors => {
        this.enabledReservationStatusIds = enabledStatusIdsFromColors(colors);
        this.updateReservationStatusesByReservationType();
        this.cdr.markForCheck();
      }
    });
    this.checkInTimes = getCheckInTimes();
    this.checkOutTimes = getCheckOutTimes();
    this.availableBillingTypes = getBillingTypes();
    this.availableInvoiceMethods = getInvoiceMethods();
    this.availableBillingMethods = getBillingMethods();
    this.availableCurrencies = getCurrencies();
    this.availableProrateTypes = getProrateTypes();
    this.availableFrequencies = getFrequencies();
    this.availableReservationNotices = getReservationNotices();
    this.applyDepositTypeLabels();
    this.availableReferralMethodTypes = getReferralMethodTypes();
  }

  updateContactsByReservationType(): void {
    if (!this.form) {
       return;
    }

    const reservationTypeId = this.form.get('reservationTypeId')?.value as number;
    const contactId = this.form.get('contactId')?.value || this.getPrimaryReservationContactId(this.reservation);

    // Filter our contact drop down list by type and office
    let contactsFilteredByType: ContactResponse[];
    if (reservationTypeId === ReservationType.Individual) 
      contactsFilteredByType = this.contacts.filter(c => c.entityTypeId === EntityType.Tenant);
    else if (reservationTypeId === ReservationType.Corporate) 
      contactsFilteredByType = this.contacts.filter(c => c.entityTypeId === EntityType.Company);
    else if (reservationTypeId === ReservationType.Owner) 
      contactsFilteredByType = this.contacts.filter(c => c.entityTypeId === EntityType.Owner);
    else if (reservationTypeId === ReservationType.Platform)
      contactsFilteredByType = this.contacts.filter(c => c.entityTypeId === EntityType.Tenant);
    else
      contactsFilteredByType = this.contacts;
    this.filteredContacts = this.filterContactsByReservationOffice(contactsFilteredByType);

    // Filter our company contacts for platform or corporate types
    const companyContactsFilteredByType = this.contacts.filter(c => c.entityTypeId === EntityType.Company);
    this.companyContacts = this.filterContactsByReservationOffice(companyContactsFilteredByType);
    
    if (contactId)  {
      this.updateContactFields();
    }
  }

  getReservationOfficeIdForContactFilter(): number | null {
    return this.selectedOffice?.officeId ?? this.selectedProperty?.officeId ?? null;
  }

  filterContactsByReservationOffice(contacts: ContactResponse[]): ContactResponse[] {
    const officeId = this.getReservationOfficeIdForContactFilter();
    return contacts.filter(contact => this.utilityService.contactHasOfficeAccess(contact, officeId));
  }

  mapContactsToSortedSelectOptions(contacts: ContactResponse[]): SearchableSelectOption[] {
    return [...contacts]
      .map(contact => ({
        value: contact.contactId,
        label: this.getContactNameLabel(contact)
      }))
      .sort((a, b) => String(a.label).localeCompare(String(b.label), undefined, { sensitivity: 'base' }));
  }

  addAdditionalContactRow(): void {
    this.additionalContactRows.unshift({
      contactId: '',
      contactPhone: '',
      contactEmail: ''
    });
    this.validateNumberOfPeopleAgainstContacts();
  }

  removeAdditionalContactRow(index: number): void {
    if (index < 0 || index >= this.additionalContactRows.length) {
      return;
    }
    this.additionalContactRows.splice(index, 1);
    this.syncTenantNamesFromSelectedContacts();
    this.validateNumberOfPeopleAgainstContacts();
  }

  buildAdditionalContactRows(contactIds: string[] | null | undefined): void {
    const additionalContactIds = (contactIds || [])
      .map(id => String(id || '').trim())
      .filter((id, index) => id.length > 0 && index > 0);
    this.additionalContactRows = additionalContactIds.map(contactId => {
      const matchedContact = this.contacts.find(c => c.contactId === contactId) || null;
      return {
        contactId,
        contactPhone: matchedContact ? (this.formatterService.phoneNumber(matchedContact.phone) || '') : '',
        contactEmail: matchedContact?.email || ''
      };
    });
  }

  validateNumberOfPeopleAgainstContacts(): boolean {
    const numberOfPeopleControl = this.form?.get('numberOfPeople');
    if (!numberOfPeopleControl) {
      return true;
    }
    const selectedContactCount = this.getSelectedContactCount();
    const numberOfPeople = Number(numberOfPeopleControl.value);
    const isValid = !Number.isNaN(numberOfPeople) && numberOfPeople >= selectedContactCount;
    const errors = { ...(numberOfPeopleControl.errors || {}) } as Record<string, boolean>;
    if (!isValid) {
      errors['minContacts'] = true;
      numberOfPeopleControl.setErrors(errors);
      return false;
    }
    if (errors['minContacts']) {
      delete errors['minContacts'];
      numberOfPeopleControl.setErrors(Object.keys(errors).length > 0 ? errors : null);
    }
    return true;
  }

  updateReservationStatusesByReservationType(): void {
    if (!this.form) {
      this.availableReservationStatuses = this.allReservationStatuses;
      return;
    }

    const reservationTypeId = this.form.get('reservationTypeId')?.value ?? null as number | null;
   
    const currentStatusId = Number(this.form.get('reservationStatusId')?.value);
    const officeId = this.selectedOffice?.officeId ?? this.globalOfficeId;
    const withTerm = (statuses: { value: number, label: string }[]) => statuses.map(status => ({
      value: status.value,
      label: this.terminologyService.labelFor(getReservationStatus(status.value), officeId)
    }));
    if (reservationTypeId === ReservationType.Owner) {
      this.availableReservationStatuses = withTerm(filterEnabledReservationStatuses([
        { value: ReservationStatus.OwnerBlocked, label: getReservationStatus(ReservationStatus.OwnerBlocked) },
        { value: ReservationStatus.Maintenance, label: getReservationStatus(ReservationStatus.Maintenance) }
      ], this.enabledReservationStatusIds, currentStatusId));
    } else {
      this.availableReservationStatuses = withTerm(filterEnabledReservationStatuses(
        this.allReservationStatuses.filter(status => status.value !== ReservationStatus.Maintenance && status.value !== ReservationStatus.OwnerBlocked),
        this.enabledReservationStatusIds,
        currentStatusId
      ));
    }
  }

  updateEnabledFieldsByReservationType(): void {
    const reservationTypeId = this.form.get('reservationTypeId')?.value ?? null as number | null;

    if (reservationTypeId === ReservationType.Owner) {
      // Make billing and fee fields readonly for Owner type
      this.form.get('agentId')?.setValue(null, { emitEvent: false });
      this.disableFieldWithValidation('agentId');
      this.disableFieldWithValidation('billingTypeId');
      this.disableFieldWithValidation('billingMethodId');
      this.disableFieldWithValidation('currencyId');
      this.disableFieldWithValidation('prorateTypeId');
      this.disableFieldWithValidation('billingRate');
      this.disableFieldWithValidation('billingStartDate');
      this.disableFieldWithValidation('billingEndDate');
      this.disableFieldWithValidation('depositType');      
      this.disableFieldWithValidation('deposit');
      this.disableFieldWithValidation('propertyProtectionFee');
      this.disableFieldWithValidation('departureFee');
      this.disableFieldWithValidation('administrativeFee');
      this.disableFieldWithValidation('applicationFee');
      this.disableFieldWithValidation('monthlyUtilityAllowance');
      this.disableFieldWithValidation('pets');
      this.disableFieldWithValidation('petFee');
      this.disableFieldWithValidation('petSecurityDeposit');
      this.disableFieldWithValidation('numberOfPets');
      this.disableFieldWithValidation('petDescription');
      this.disableFieldWithValidation('maidService');
      this.disableFieldWithValidation('maidServiceFee');
      this.disableFieldWithValidation('frequencyId');
      this.disableFieldWithValidation('overrideOwnerPayout');
      this.disableFieldWithValidation('managementFeeMode');
      this.disableFieldWithValidation('managementFlatRateAmount');
      this.disableFieldWithValidation('revenueSplitOwner');
      this.disableFieldWithValidation('revenueSplitOffice');
      this.disableFieldWithValidation('referralFee');
      this.disableFieldWithValidation('referralMethodId');
      this.disableFieldWithValidation('referralPercentage');
      this.disableFieldWithValidation('referralFlatRate');
      this.disableFieldWithValidation('taxes');
    } else {
      // Enable fields for non-Owner types (with appropriate validators)
      this.enableFieldWithValidation('agentId', [this.agentSelectionRequiredValidator]);
      this.enableFieldWithValidation('billingTypeId', [Validators.required]);
      this.enableFieldWithValidation('billingMethodId', [Validators.required]);
      this.enableFieldWithValidation('currencyId', [Validators.required]);
      this.enableFieldWithValidation('prorateTypeId', [Validators.required]);
      this.enableFieldWithValidation('billingRate', [Validators.required]);
      this.enableFieldWithValidation('billingStartDate', [this.billingStartBeforeArrivalValidator, this.billingStartBeforeBillingEndValidator]);
      this.enableFieldWithValidation('billingEndDate', [this.billingEndAfterDepartureValidator, this.billingEndAfterBillingStartValidator]);
      this.enableFieldWithValidation('depositType', [Validators.required]);
      this.enableFieldWithValidation('deposit', [Validators.required]);
      this.enableFieldWithValidation('propertyProtectionFee');
      this.enableFieldWithValidation('departureFee', [Validators.required]);
      this.enableFieldWithValidation('administrativeFee');
      this.enableFieldWithValidation('applicationFee');
      this.enableFieldWithValidation('monthlyUtilityAllowance');
      this.enableFieldWithValidation('taxes');
      this.enableFieldWithValidation('pets', [Validators.required]);      
      this.enableFieldWithValidation('maidService', [Validators.required]);
      this.enableFieldWithValidation('overrideOwnerPayout', [Validators.required]);
      if (this.isReferralFeeAvailableForProperty) {
        this.enableFieldWithValidation('referralFee', [Validators.required]);
      } else {
        this.disableFieldWithValidation('referralFee');
      }
      this.updatePetFields(this.isAddMode);
      this.updateMaidServiceFields(this.isAddMode);
      this.updateReferralFeeFields(this.isAddMode);
      this.updateOwnerPayoutFields();
      
      // Set departureDateStartAt if arrival date is set and departure date is unset
      const arrivalDate = this.form.get('arrivalDate')?.value;
      const departureDate = this.form.get('departureDate')?.value;
      if (arrivalDate && !departureDate) {
        const a0 = this.parseDateOnly(arrivalDate);
        if (a0) {
          const start = new Date(a0.getTime());
          start.setDate(start.getDate() + 1);
          this.departureDateStartAt = start;
        }
      }
    }

    this.updateCompanyContactRequirement();
  }

  updateCompanyContactRequirement(): void {
    const companyContactControl = this.form.get('companyContact');
    if (!companyContactControl) {
      return;
    }

    if (this.showCompanyRow) {
      companyContactControl.setValidators([Validators.required]);
    } else {
      companyContactControl.clearValidators();
    }
    companyContactControl.updateValueAndValidity({ emitEvent: false });
  }

  applyDefaultProrateTypeByReservationType(reservationTypeId: number | null): void {
    const prorateTypeControl = this.form.get('prorateTypeId');
    if (!prorateTypeControl) {
      return;
    }

    if (reservationTypeId === ReservationType.Individual) {
      prorateTypeControl.setValue(ProrateType.SecondMonth, { emitEvent: false });
    } else if (reservationTypeId === ReservationType.Corporate || reservationTypeId === ReservationType.Platform) {
      prorateTypeControl.setValue(ProrateType.FirstMonth, { emitEvent: false });
    } else if (reservationTypeId === ReservationType.Owner) {
      prorateTypeControl.setValue(null, { emitEvent: false });
    }
  }

  /**
   * New reservation defaults from the client's Preferences: the company's on Corporate / Platform reservations,
   * the tenant's on Individual reservations. Staff can still change them on the reservation.
   */
  applyCompanyBillingDefaults(company: ContactResponse | null | undefined): void {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    const isCompanyReservation = reservationTypeId === ReservationType.Corporate || reservationTypeId === ReservationType.Platform;
    const isTenantReservation = reservationTypeId === ReservationType.Individual;
    if (!company) {
      return;
    }
    if (!(isCompanyReservation && company.entityTypeId === EntityType.Company)
      && !(isTenantReservation && company.entityTypeId === EntityType.Tenant)) {
      return;
    }

    if (company.prorateTypeId != null && Number.isFinite(Number(company.prorateTypeId))) {
      this.form.get('prorateTypeId')?.setValue(Number(company.prorateTypeId), { emitEvent: false });
    }
    if (company.invoiceMethodTypeId != null && Number.isFinite(Number(company.invoiceMethodTypeId))) {
      this.form.get('invoiceMethodId')?.setValue(normalizeInvoiceMethodId(company.invoiceMethodTypeId), { emitEvent: false });
    }
  }

  applyDefaultDepositTypeByReservationType(reservationTypeId: number | null): void {
    const depositTypeControl = this.form.get('depositType');
    if (!depositTypeControl) {
      return;
    }

    if (reservationTypeId === ReservationType.Corporate
      || reservationTypeId === ReservationType.Platform
      || reservationTypeId === ReservationType.Owner) {
      depositTypeControl.setValue(DepositType.CLR, { emitEvent: false });
    } else {
      depositTypeControl.setValue(DepositType.Deposit, { emitEvent: false });
    }
    this.updateDepositValues();
  }

  updateContactFields(): void {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    if (reservationTypeId === ReservationType.Owner) {
      const currentContactId = this.form?.get('contactId')?.value as string | null;
      const selectedOwnerContact = currentContactId
        ? this.contacts.find(c => c.contactId === currentContactId) || null
        : null;
      if (selectedOwnerContact) {
        this.selectedContact = selectedOwnerContact;
      } else {
        this.selectedContact = this.contacts.find(c => c.contactId === this.selectedProperty?.owner1Id) || null;
        this.form.patchValue({ contactId: this.selectedContact?.contactId || '' }, { emitEvent: false });
      }
    }

    if (!this.selectedContact) {
      this.form.patchValue({
        contactPhone: '',
        contactEmail: '',
        companyContact: '',
        companyName: '',
        phone: '',
        email: '',
        referenceNo: ''
      }, { emitEvent: false });
      return;
    }

    const givenName = String(this.selectedContact.preferredName || this.selectedContact.firstName || '').trim();
    const lastName = String(this.selectedContact.lastName || '').trim();
    const selectedContactFullName = `${givenName} ${lastName}`.trim();

    // Phone, email and companyName remain disabled (read-only) - just update their values. Prefer displayName so e.g. "Harvard" not "Harvard University".
    const selectedCompanyName = (this.selectedContact.displayName ?? (this.utilityService.getCompanyDisplayToken(this.selectedContact.companyName ?? null) || this.selectedContact.companyName || '')).trim();
    const contactFieldPatch: Record<string, unknown> = {
      contactPhone: this.formatterService.phoneNumber(this.selectedContact.phone) || '',
      contactEmail: this.selectedContact.email || '',
    };

    // In Platform mode, company row is independent and should not auto-select from Contact Name.
    if (!this.showCompanyRow) {
      contactFieldPatch['companyContact'] = this.selectedContact.contactId || '';
      contactFieldPatch['companyName'] = selectedCompanyName;
      contactFieldPatch['phone'] = this.formatterService.phoneNumber(this.selectedContact.phone) || '';
      contactFieldPatch['email'] = this.selectedContact.email || '';
    }

    this.form.patchValue(contactFieldPatch, { emitEvent: false });

    if (reservationTypeId === ReservationType.Owner) {
      this.syncTenantNamesFromSelectedContacts(selectedContactFullName);
      return;
    }

    if (reservationTypeId === ReservationType.Individual || reservationTypeId === ReservationType.Platform) {
      this.syncTenantNamesFromSelectedContacts(selectedContactFullName);
      return;
    }

    // Keep existing behavior for non-individual reservations.
    const tenantName = this.form.get('tenantName')?.value;
    if ((tenantName === null || tenantName === undefined) && this.selectedContact.entityTypeId !== EntityType.Company) {
      this.form.patchValue({ tenantName: selectedContactFullName }, { emitEvent: false });
    }

    if (!this.showPoNumberField) {
      this.form.patchValue({ referenceNo: '' }, { emitEvent: false });
    }
 }

  syncTenantNamesFromSelectedContacts(fallbackName: string = ''): void {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    if (reservationTypeId !== ReservationType.Owner && reservationTypeId !== ReservationType.Individual && reservationTypeId !== ReservationType.Platform) {
      return;
    }

    const tenantNameControl = this.form?.get('tenantName');
    const currentTenantName = String(tenantNameControl?.value ?? '').trim();
    const shouldAutoSyncTenantName = this.isAddMode || currentTenantName.length === 0;
    if (!shouldAutoSyncTenantName) {
      return;
    }

    const selectedContactIds = this.getSelectedContactIdsFromForm();
    const tenantNames = selectedContactIds
      .map(contactId => this.contacts.find(c => c.contactId === contactId) || null)
      .map(contact => this.getContactTenantDisplayName(contact))
      .filter(name => !!name);

    const tenantNameValue = tenantNames.length > 0 ? tenantNames.join(', ') : fallbackName;
    this.form.patchValue({ tenantName: tenantNameValue }, { emitEvent: false });
  }

  applyPlatformCompanyDetails(companyId: string | null, companyName: string | null): void {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    if (reservationTypeId !== ReservationType.Platform) {
      return;
    }

    const normalizedCompanyId = companyId == null || String(companyId).trim() === '' ? null : String(companyId).trim();
    const normalizedCompanyName = companyName == null || String(companyName).trim() === '' ? null : String(companyName).trim();

    const matchedCompanyContact = normalizedCompanyId
      ? this.companyContacts.find(c => c.contactId === normalizedCompanyId) || null
      : this.companyContacts.find(c => {
          const displayName = (c.displayName ?? '').trim();
          const rawCompanyName = (c.companyName ?? '').trim();
          return !!normalizedCompanyName && (displayName === normalizedCompanyName || rawCompanyName === normalizedCompanyName);
        }) || null;

    if (!matchedCompanyContact) {
      this.form.patchValue({
        companyContact: normalizedCompanyId ?? '',
        companyName: normalizedCompanyName ?? '',
        phone: '',
        email: ''
      }, { emitEvent: false });
      return;
    }

    const selectedCompanyName = (matchedCompanyContact.displayName
      ?? (this.utilityService.getCompanyDisplayToken(matchedCompanyContact.companyName ?? null) || matchedCompanyContact.companyName || '')).trim();

    this.form.patchValue({
      companyContact: matchedCompanyContact.contactId || '',
      companyName: selectedCompanyName,
      phone: this.formatterService.phoneNumber(matchedCompanyContact.phone) || '',
      email: matchedCompanyContact.email || ''
    }, { emitEvent: false });
  }

  isIndividualPlatformReservationTypeChange(
    previousReservationTypeId: number | null,
    currentReservationTypeId: number | null
  ): boolean {
    const isPreviousIndividualOrPlatform =
      previousReservationTypeId === ReservationType.Individual || previousReservationTypeId === ReservationType.Platform;
    const isCurrentIndividualOrPlatform =
      currentReservationTypeId === ReservationType.Individual || currentReservationTypeId === ReservationType.Platform;
    return isPreviousIndividualOrPlatform && isCurrentIndividualOrPlatform;
  }

  openNewContactDialog(targetAdditionalContactRowIndex?: number): void {
    const entityTypeId = this.getNewContactEntityTypeIdForReservation();
    if (entityTypeId == null) {
      return;
    }

    this.newContactDialogService.openNewContactDialog({ entityTypeId }).pipe(take(1)).subscribe((result?: { saved?: boolean; contactId?: string; entityTypeId?: number }) => {
      if (!result?.saved || !result.contactId) {
        return;
      }

      if (targetAdditionalContactRowIndex !== undefined) {
        const newContact = this.contacts.find(c => c.contactId === result.contactId) || null;
        if (targetAdditionalContactRowIndex >= 0 && targetAdditionalContactRowIndex < this.additionalContactRows.length) {
          this.additionalContactRows[targetAdditionalContactRowIndex] = {
            contactId: result.contactId,
            contactPhone: newContact ? (this.formatterService.phoneNumber(newContact.phone) || '') : '',
            contactEmail: newContact?.email || ''
          };
        }
        this.updateContactsByReservationType();
        this.syncTenantNamesFromSelectedContacts();
        this.validateNumberOfPeopleAgainstContacts();
        return;
      }

      const currentReservationTypeId = this.form.get('reservationTypeId')?.value as number | null;
      let targetReservationTypeId: number | null = null;
      if (result.entityTypeId === EntityType.Tenant) {
        if (currentReservationTypeId === ReservationType.Platform) {
          targetReservationTypeId = null;
        } else if (currentReservationTypeId !== ReservationType.Individual) {
          targetReservationTypeId = ReservationType.Individual;
        }
      } else if (result.entityTypeId === EntityType.Company) {
        if (currentReservationTypeId === ReservationType.Platform) {
          targetReservationTypeId = null;
        } else if (currentReservationTypeId !== ReservationType.Corporate) {
          targetReservationTypeId = ReservationType.Corporate;
        }
      }

      if (targetReservationTypeId !== null) {
        this.form.patchValue({ reservationTypeId: targetReservationTypeId }, { emitEvent: false });
        this.updateReservationStatusesByReservationType();
        this.updateContactsByReservationType();
        this.applyDefaultProrateTypeByReservationType(targetReservationTypeId);
        this.applyDefaultDepositTypeByReservationType(targetReservationTypeId);
        this.updateEnabledFieldsByReservationType();
      } else {
        this.updateContactsByReservationType();
      }

      this.form.patchValue({ contactId: result.contactId }, { emitEvent: false });
      this.selectedContact = this.contacts.find(c => c.contactId === result.contactId) || null;
      this.updateContactFields();
      if (result.entityTypeId === EntityType.Company) {
        this.applyCompanyBillingDefaults(this.selectedContact);
      }
    });
  }

  updateDepositValues(): void {
    if (!this.selectedOffice) {
      return;
    }

    const depositControl = this.form.get('deposit')!;
    const depositType = this.form.get('depositType')!.value;

    let defaultDeposit = '0.00';
    if (depositType === DepositType.SDW) {
      defaultDeposit = this.selectedOffice.defaultSdw.toFixed(2);
    } else if (depositType === DepositType.Deposit) {
      defaultDeposit = this.selectedOffice.defaultDeposit.toFixed(2);
    }

    depositControl.setValue(defaultDeposit, { emitEvent: false });
  }

  updateBillingValues(): void {
    if (!this.selectedProperty) {
      return;
    }

    const billingTypeId = this.form.get('billingTypeId')?.value;
    const billingControl = this.form.get('billingRate')!;
    const billingRate = billingTypeId === BillingType.Monthly
      ? this.selectedProperty.monthlyRate.toFixed(2)
      : this.selectedProperty.dailyRate.toFixed(2);
    billingControl.setValue(billingRate, { emitEvent: false });
  }

  updateDepartureFeeValue(): void {
    if (!this.selectedProperty) {
      return;
    }

    const departureControl = this.form.get('departureFee')!;
    const departureFee = this.selectedProperty.departureFee != null 
      ? this.selectedProperty.departureFee.toFixed(2) 
      : '0.00';
    departureControl.setValue(departureFee, { emitEvent: false });
  }

  updateMonthlyUtilityAllowanceValue(): void {
    if (!this.selectedProperty) {
      return;
    }

    const allowanceControl = this.form.get('monthlyUtilityAllowance')!;
    const allowance = this.selectedProperty.monthlyUtilityAllowance != null
      ? this.selectedProperty.monthlyUtilityAllowance.toFixed(2)
      : '0.00';
    allowanceControl.setValue(allowance, { emitEvent: false });
  }

  updatePetFields(applyEnabledDefaults: boolean = true): void {
    const hasPets = this.form.get('pets')?.value ?? false;
    const petFeeControl = this.form.get('petFee');
    const petSecurityDepositControl = this.form.get('petSecurityDeposit');
    const numberOfPetsControl = this.form.get('numberOfPets');
    const petDescriptionControl = this.form.get('petDescription');
    
    if (hasPets === false) {
      petFeeControl.setValue('0.00', { emitEvent: false });
      this.disableFieldWithValidation('petFee');

      petSecurityDepositControl.setValue('0.00', { emitEvent: false });
      this.disableFieldWithValidation('petSecurityDeposit');

      numberOfPetsControl.setValue(0, { emitEvent: false });
      this.disableFieldWithValidation('numberOfPets');
      
      petDescriptionControl.setValue('', { emitEvent: false });
      this.disableFieldWithValidation('petDescription');  
    } 
    else {
      if (applyEnabledDefaults && this.selectedProperty) {
        const petFee = this.selectedProperty.petFee != null
          ? this.selectedProperty.petFee.toFixed(2)
          : '0.00';
        petFeeControl.setValue(petFee, { emitEvent: false });
        numberOfPetsControl.setValue(1, { emitEvent: false });
      }
      this.enableFieldWithValidation('petFee', [Validators.required]);
      this.enableFieldWithValidation('petSecurityDeposit');
      this.enableFieldWithValidation('numberOfPets', [Validators.required]);
      this.enableFieldWithValidation('petDescription', [Validators.required]);
    }
  }
  
  updateMaidServiceFields(applyEnabledDefaults: boolean = true): void {
    const hasMaidService = this.form.get('maidService')?.value ?? false;
    const maidServiceFeeControl = this.form.get('maidServiceFee');
    const frequencyControl = this.form.get('frequencyId');
    
    if (hasMaidService === false) {
      maidServiceFeeControl.setValue('0.00', { emitEvent: false });
      this.disableFieldWithValidation('maidServiceFee');
      
      frequencyControl.setValue(Frequency.NA, { emitEvent: false });
      this.disableFieldWithValidation('frequencyId');

      this.disableFieldWithValidation('maidStartDate');
      this.disableFieldWithValidation('maidUserId');

    } 
    else {
      if (applyEnabledDefaults && this.selectedProperty) {
        maidServiceFeeControl.setValue(this.selectedProperty.maidServiceFee.toFixed(2), { emitEvent: false });
      }
      this.enableFieldWithValidation('maidServiceFee', [Validators.required]);

      // Only set frequency default on explicit defaulting flows.
      if (applyEnabledDefaults) {
        const currentFrequency = frequencyControl.value;
        if (currentFrequency === null || currentFrequency === undefined || currentFrequency === Frequency.NA) {
          frequencyControl.setValue(Frequency.OneTime, { emitEvent: false });
        }
      }
      this.enableFieldWithValidation('frequencyId', [Validators.required]);
      this.enableFieldWithValidation('maidStartDate', [Validators.required]);
      this.enableFieldWithValidation('maidUserId');
    }
  }

  get managementFlatRateFieldLabel(): string {
    return this.form?.get('managementFeeMode')?.value === ManagementFeeType.Minimum ? 'Minimum Amount' : 'Flat Rate Amount';
  }

  ownerPayoutFormValues(reservation: ReservationResponse): {
    overrideOwnerPayout: boolean;
    managementFeeMode: ManagementFeeType;
    managementFlatRateAmount: string;
    revenueSplitOwner: string;
    revenueSplitOffice: string;
  } {
    return {
      overrideOwnerPayout: reservation.overrideOwnerPayout === true,
      managementFeeMode: normalizeManagementFeeTypeId(reservation.managementFeeTypeId),
      managementFlatRateAmount: this.formatOwnerPayoutDecimalForDisplay(reservation.flatRateAmount),
      revenueSplitOwner: this.formatOwnerPayoutPercentForDisplay(reservation.revenueSplitOwner),
      revenueSplitOffice: this.formatOwnerPayoutPercentForDisplay(reservation.revenueSplitOffice)
    };
  }

  resolveOwnerPayoutRequestFields(formValue: Record<string, unknown>): Pick<ReservationRequest, 'overrideOwnerPayout' | 'managementFeeTypeId' | 'flatRateAmount' | 'revenueSplitOwner' | 'revenueSplitOffice'> {
    const override = formValue['overrideOwnerPayout'] === true;
    const mode = normalizeManagementFeeTypeId(formValue['managementFeeMode'] as number | null | undefined);
    if (!override) {
      return {
        overrideOwnerPayout: false,
        managementFeeTypeId: null,
        flatRateAmount: null,
        revenueSplitOwner: null,
        revenueSplitOffice: null
      };
    }
    const percentageOrMinimum = mode === ManagementFeeType.Percentage || mode === ManagementFeeType.Minimum;
    return {
      overrideOwnerPayout: true,
      managementFeeTypeId: mode,
      flatRateAmount: mode === ManagementFeeType.Percentage ? null : this.parseOwnerPayoutDecimal(formValue['managementFlatRateAmount']),
      revenueSplitOwner: percentageOrMinimum ? this.parseOwnerPayoutPercent(formValue['revenueSplitOwner']) : null,
      revenueSplitOffice: percentageOrMinimum ? this.parseOwnerPayoutPercent(formValue['revenueSplitOffice']) : null
    };
  }

  updateOwnerPayoutFields(): void {
    if (this.form.get('reservationTypeId')?.value === ReservationType.Owner) {
      return;
    }
    if (this.form.get('overrideOwnerPayout')?.value !== true) {
      this.form.get('managementFeeMode')?.setValue(ManagementFeeType.FlatRate, { emitEvent: false });
      this.form.get('managementFlatRateAmount')?.setValue(this.formatOwnerPayoutDecimalForDisplay(0), { emitEvent: false });
      this.form.get('revenueSplitOwner')?.setValue(this.formatOwnerPayoutPercentForDisplay(0), { emitEvent: false });
      this.form.get('revenueSplitOffice')?.setValue(this.formatOwnerPayoutPercentForDisplay(0), { emitEvent: false });
      this.disableFieldWithValidation('managementFeeMode');
      this.disableFieldWithValidation('managementFlatRateAmount');
      this.disableFieldWithValidation('revenueSplitOwner');
      this.disableFieldWithValidation('revenueSplitOffice');
      return;
    }
    this.enableFieldWithValidation('managementFeeMode');
    this.syncOwnerPayoutFeeFieldState();
  }

  syncOwnerPayoutFeeFieldState(): void {
    if (this.form.get('reservationTypeId')?.value === ReservationType.Owner || this.form.get('overrideOwnerPayout')?.value !== true) {
      return;
    }
    const mode = this.form.get('managementFeeMode')?.value;
    if (mode === ManagementFeeType.Percentage) {
      this.disableFieldWithValidation('managementFlatRateAmount');
      this.enableFieldWithValidation('revenueSplitOwner');
      this.enableFieldWithValidation('revenueSplitOffice');
    } else if (mode === ManagementFeeType.Minimum) {
      this.enableFieldWithValidation('managementFlatRateAmount');
      this.enableFieldWithValidation('revenueSplitOwner');
      this.enableFieldWithValidation('revenueSplitOffice');
    } else {
      this.enableFieldWithValidation('managementFlatRateAmount');
      this.disableFieldWithValidation('revenueSplitOwner');
      this.disableFieldWithValidation('revenueSplitOffice');
    }
  }

  formatOwnerPayoutDecimalBlur(): void {
    const control = this.form.get('managementFlatRateAmount');
    control?.setValue(this.formatOwnerPayoutDecimalForDisplay(control.value), { emitEvent: false });
    this.form.markAsDirty();
  }

  formatOwnerPayoutPercentBlur(controlName: 'revenueSplitOwner' | 'revenueSplitOffice'): void {
    this.formatterService.formatPercentageOnBlur(this.form.get(controlName), 0);
    this.form.markAsDirty();
  }

  clearOwnerPayoutPercentOnFocus(event: FocusEvent, controlName: 'revenueSplitOwner' | 'revenueSplitOffice'): void {
    this.formatterService.clearPercentageOnFocus(event, this.form.get(controlName));
  }

  allowOwnerPayoutNumericOnly(event: KeyboardEvent): void {
    const key = event.key;
    if (['Backspace', 'Tab', 'End', 'Home', 'ArrowLeft', 'ArrowRight', 'Delete'].includes(key)) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && ['a', 'c', 'v', 'x'].includes(key.toLowerCase())) {
      return;
    }
    if (!/[0-9.]/.test(key)) {
      event.preventDefault();
    }
  }

  formatOwnerPayoutDecimalForDisplay(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '$0.00';
    }
    const n = Number(String(value).replace(/[$,]/g, ''));
    return isNaN(n) ? '$0.00' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  formatOwnerPayoutPercentForDisplay(value: number | string | null | undefined): string {
    if (value == null || value === '') {
      return '0%';
    }
    const n = Number(String(value).replace(/%\s*$/, ''));
    if (isNaN(n)) {
      return '0%';
    }
    const rounded = Math.round(n * 100) / 100;
    const plain = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return `${plain}%`;
  }

  parseOwnerPayoutDecimal(value: unknown): number {
    if (value == null || value === '') {
      return 0;
    }
    const n = parseFloat(String(value).replace(/[$,\s]/g, ''));
    return isNaN(n) ? 0 : n;
  }

  parseOwnerPayoutPercent(value: unknown): number {
    if (value == null || value === '') {
      return 0;
    }
    const n = Number(String(value).replace(/%\s*$/, '').trim());
    return isNaN(n) ? 0 : Math.round(n * 100) / 100;
  }

  get isReferralFeeAvailableForProperty(): boolean {
    const leaseTypeId = this.resolveSelectedPropertyLeaseTypeId();
    if (leaseTypeId === null) {
      return false;
    }
    return leaseTypeId === PropertyLeaseType.Direct || leaseTypeId === PropertyLeaseType.ThirdParty;
  }

  resolveSelectedPropertyLeaseTypeId(): number | null {
    const propertyId = this.form?.get('propertyId')?.value;
    const normalizedPropertyId = propertyId ? String(propertyId).trim() : '';
    if (normalizedPropertyId) {
      const fromPropertyCodes = this.propertyCodes.find(p => p.propertyId === normalizedPropertyId);
      if (fromPropertyCodes?.propertyLeaseTypeId != null && !Number.isNaN(Number(fromPropertyCodes.propertyLeaseTypeId))) {
        return Number(fromPropertyCodes.propertyLeaseTypeId);
      }
    }
    if (this.selectedProperty?.propertyLeaseTypeId != null && !Number.isNaN(Number(this.selectedProperty.propertyLeaseTypeId))) {
      return Number(this.selectedProperty.propertyLeaseTypeId);
    }
    return null;
  }

  get referralMethodOptionsForForm(): { value: number, label: string }[] {
    const hasReferralFee = this.form?.get('referralFee')?.value ?? false;
    if (!hasReferralFee) {
      return this.availableReferralMethodTypes;
    }
    return this.availableReferralMethodTypes.filter(option => option.value !== ReferralMethodType.None);
  }

  getReferralParsedPercentage(): number {
    return this.formatterService.parsePercentageValue(this.form?.get('referralPercentage')?.value, 0);
  }

  getReferralParsedFlatRate(): number {
    const raw = this.form?.get('referralFlatRate')?.value;
    const parsed = parseFloat(String(raw ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  resolveReferralRequestFieldsFromForm(
    formValue: Record<string, unknown> = this.form?.getRawValue() ?? {}
  ): Pick<ReservationRequest, 'referralFee' | 'referralMethodId' | 'referralPercentage' | 'referralFlatRate'> {
    if (!this.isReferralFeeAvailableForProperty) {
      return {
        referralFee: false,
        referralMethodId: ReferralMethodType.None,
        referralPercentage: 0,
        referralFlatRate: 0
      };
    }

    const referralFee = (formValue['referralFee'] as boolean | null | undefined) ?? false;
    if (!referralFee) {
      return {
        referralFee: false,
        referralMethodId: ReferralMethodType.None,
        referralPercentage: 0,
        referralFlatRate: 0
      };
    }

    let referralPercentage = this.formatterService.parsePercentageValue(
      formValue['referralPercentage'] as string | number | null | undefined,
      0
    );
    let referralFlatRate = this.getReferralParsedFlatRate();
    if (referralPercentage > 0) {
      referralFlatRate = 0;
    } else if (referralFlatRate > 0) {
      referralPercentage = 0;
    }

    return {
      referralFee: true,
      referralMethodId: (formValue['referralMethodId'] as number | null | undefined) ?? ReferralMethodType.None,
      referralPercentage,
      referralFlatRate
    };
  }

  getReferralAmountValidationErrors(): ValidationErrors | null {
    if (!this.form?.get('referralFee')?.value) {
      return null;
    }
    const percentage = this.getReferralParsedPercentage();
    const flatRate = this.getReferralParsedFlatRate();
    if (percentage > 0 && flatRate > 0) {
      return { referralAmountMutuallyExclusive: true };
    }
    if (percentage <= 0 && flatRate <= 0) {
      return { referralAmountRequired: true };
    }
    return null;
  }

  syncReferralAmountFieldStates(): void {
    if (this.syncingReferralAmountFields || !this.isReferralFeeSelected()) {
      return;
    }

    this.syncingReferralAmountFields = true;
    try {
      const percentage = this.getReferralParsedPercentage();
      const flatRate = this.getReferralParsedFlatRate();
      const amountValidators = [this.referralPercentageAmountValidator];
      const percentageControl = this.form.get('referralPercentage');
      const flatRateControl = this.form.get('referralFlatRate');

      if (percentage > 0) {
        flatRateControl?.setValue('0.00', { emitEvent: false });
        this.disableFieldWithValidation('referralFlatRate');
        this.enableFieldWithValidation('referralPercentage', amountValidators);
      } else if (flatRate > 0) {
        percentageControl?.setValue('0%', { emitEvent: false });
        this.disableFieldWithValidation('referralPercentage');
        this.enableFieldWithValidation('referralFlatRate', amountValidators);
      } else {
        this.enableFieldWithValidation('referralPercentage', amountValidators);
        this.enableFieldWithValidation('referralFlatRate', amountValidators);
      }

      percentageControl?.updateValueAndValidity({ emitEvent: false });
      flatRateControl?.updateValueAndValidity({ emitEvent: false });
    } finally {
      this.syncingReferralAmountFields = false;
    }
  }

  updateReferralFeeFields(applyEnabledDefaults: boolean = true): void {
    if (!this.isReferralFeeAvailableForProperty) {
      this.form.get('referralFee')?.setValue(false, { emitEvent: false });
      this.disableFieldWithValidation('referralFee');
    } else if (this.form.get('reservationTypeId')?.value !== ReservationType.Owner) {
      this.enableFieldWithValidation('referralFee', [Validators.required]);
    }

    const hasReferralFee = this.isReferralFeeSelected();
    const referralMethodControl = this.form.get('referralMethodId');
    const referralPercentageControl = this.form.get('referralPercentage');
    const referralFlatRateControl = this.form.get('referralFlatRate');

    if (!hasReferralFee) {
      referralMethodControl?.setValue(ReferralMethodType.None, { emitEvent: false });
      referralPercentageControl?.setValue('0%', { emitEvent: false });
      referralFlatRateControl?.setValue('0.00', { emitEvent: false });
      this.disableFieldWithValidation('referralMethodId');
      this.disableFieldWithValidation('referralPercentage');
      this.disableFieldWithValidation('referralFlatRate');
      return;
    }

    this.enableFieldWithValidation('referralMethodId', [this.referralMethodRequiredValidator]);
    if (applyEnabledDefaults) {
      const currentMethod = referralMethodControl?.value;
      if (currentMethod === null || currentMethod === undefined || currentMethod === ReferralMethodType.None) {
        referralMethodControl?.setValue(ReferralMethodType.NetInvoice, { emitEvent: false });
      }
    }
    this.syncReferralAmountFieldStates();
    referralMethodControl?.updateValueAndValidity({ emitEvent: false });
    this.markViewForCheck();
  }

  filterPropertiesByOffice(): void {
    const officeFiltered = !this.selectedOffice
      ? this.propertyCodes
      : this.propertyCodes.filter(p => p.officeId === this.selectedOffice!.officeId);

    if (!this.canEditProperty || !this.reservation) {
      this.availablePropertyCodes = officeFiltered;
      this.applySelectedPropertyClearIfOfficeMismatch();
      return;
    }

    const arrivalRaw = this.form.get('arrivalDate')?.value ?? this.reservation?.arrivalDate;
    const departureRaw = this.form.get('departureDate')?.value ?? this.reservation?.departureDate;
    if (!arrivalRaw || !departureRaw) {
      this.availablePropertyCodes = officeFiltered;
      this.applySelectedPropertyClearIfOfficeMismatch();
      return;
    }

    const arrival = this.normalizeDateForConflict(arrivalRaw);
    const departure = this.normalizeDateForConflict(departureRaw);
    const currentReservationId = this.reservation.reservationId;
    const currentPropertyId = this.reservation.propertyId;

    this.reservationService.getReservationList().pipe(take(1), catchError(() => of([] as ReservationListResponse[]))).subscribe(list => {
      const propertyIdsWithConflict = new Set<string>();
      for (const r of list) {
        if (r.reservationId === currentReservationId || !r.isActive) continue;
        if (!r.arrivalDate || !r.departureDate) continue;
        const rArr = this.normalizeDateForConflict(r.arrivalDate);
        const rDep = this.normalizeDateForConflict(r.departureDate);
        if (arrival <= rDep && departure >= rArr) {
          propertyIdsWithConflict.add(r.propertyId);
        }
      }
      this.availablePropertyCodes = officeFiltered.filter(p =>
        !propertyIdsWithConflict.has(p.propertyId) || p.propertyId === currentPropertyId
      );
      this.applySelectedPropertyClearIfOfficeMismatch();
    });
  }

  normalizeDateForConflict(value: string | Date | null | undefined): Date {
    return this.parseDateOnly(value) ?? new Date(NaN);
  }

  applySelectedPropertyClearIfOfficeMismatch(): void {
    if (this.selectedProperty && this.selectedOffice && this.selectedProperty.officeId !== this.selectedOffice.officeId) {
      this.selectedProperty = null;
      this.form.patchValue({
        propertyId: '',
        propertyAddress: '',
        propertyCode: ''
      }, { emitEvent: false });
    }
  }

  addExtraFeeLine(): void {
    const newLine: ExtraFeeLineDisplay = {
      extraFeeLineId: null,
      feeDescription: null,
      feeAmount: undefined,
      feeFrequencyId: undefined,
      costCodeId: undefined,
      isNew: true
    };
    this.extraFeeLines.push(newLine);
    setTimeout(() => this.focusLastExtraFeeDescriptionInput(), 0);
  }

  removeExtraFeeLine(index: number): void {
    if (index >= 0 && index < this.extraFeeLines.length) {
      this.extraFeeLines.splice(index, 1);
    }
  }

  updateExtraFeeLineField(
    index: number,
    field: keyof ExtraFeeLineDisplay,
    value: ExtraFeeLineDisplay[keyof ExtraFeeLineDisplay]
  ): void {
    if (index >= 0 && index < this.extraFeeLines.length) {
      this.extraFeeLines[index] = { ...this.extraFeeLines[index], [field]: value };
    }
  }

  validateExtraFeeLines(): boolean {
    if (!this.extraFeeLines || this.extraFeeLines.length === 0) {
      return true; // Empty list is valid
    }

    for (let i = 0; i < this.extraFeeLines.length; i++) {
      const line = this.extraFeeLines[i];
      
      // Check if feeDescription is provided
      if (!line.feeDescription || line.feeDescription.trim() === '') {
        this.toastr.error(`Extra Fee Line ${i + 1}: Fee Description is required`, CommonMessage.Error);
        return false;
      }

      // Check if feeAmount is provided and greater than 0
      if (line.feeAmount === undefined || line.feeAmount === null || line.feeAmount == 0) {
        this.toastr.error(`Extra Fee Line ${i + 1}: Fee Amount should not be 0`, CommonMessage.Error);
        return false;
      }

      // Check if feeFrequencyId is provided (must be a valid Frequency enum value)
      if (line.feeFrequencyId === undefined || line.feeFrequencyId === null) {
        this.toastr.error(`Extra Fee Line ${i + 1}: Frequency is required`, CommonMessage.Error);
        return false;
      }

      // Check if costCodeId is provided
      if (line.costCodeId === undefined || line.costCodeId === null) {
        this.toastr.error(`Extra Fee Line ${i + 1}: Cost Code is required`, CommonMessage.Error);
        return false;
      }
    }

    return true;
  }

  mapExtraFeeLinesToRequest(): ExtraFeeLineRequest[] {
    if (!this.extraFeeLines || this.extraFeeLines.length === 0) {
      return [];
    }

    return this.extraFeeLines.map(line => ({
      extraFeeLineId: line.extraFeeLineId || undefined,
      reservationId: this.isAddMode ? undefined : (this.reservationId || undefined),
      feeDescription: line.feeDescription || null,
      feeAmount: line.feeAmount || 0,
      feeFrequencyId: line.feeFrequencyId !== undefined && line.feeFrequencyId !== null ? Number(line.feeFrequencyId) : Frequency.OneTime,
      costCodeId: line.costCodeId !== undefined && line.costCodeId !== null ? Number(line.costCodeId) : 0,
      tenantPays: line.tenantPays === true,
      startDate: this.utilityService.formatDateOnlyForApi(line.startDate ?? null)
    }));
  }

  focusLastExtraFeeDescriptionInput(): void {
    const lastInput = this.extraFeeDescriptionInputs?.last?.nativeElement;
    if (!lastInput) {
      return;
    }
    lastInput.focus();
    lastInput.select();
  }

  disableFieldWithValidation(controlName: string): void {
    const control = this.form?.get(controlName);
    if (control) {
      // Clear validators when disabling
      control.clearValidators();
      control.disable({ emitEvent: false });
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  enableFieldWithValidation(controlName: string, validators?: ValidatorFn[]): void {
    const control = this.form?.get(controlName);
    if (control) {
      // Restore validators when enabling
      if (validators && validators.length > 0) {
        control.setValidators(validators);
      }
      control.enable({ emitEvent: false });
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  validateDates(offendingField: 'arrivalDate' | 'departureDate' | 'save'): void {
    const propertyId = this.form.get('propertyId')?.value;
    const arrivalDate = this.form.get('arrivalDate')?.value;
    const departureDate = this.form.get('departureDate')?.value;

    // Need property and both dates to check for overlaps
    if (!propertyId || !arrivalDate || !departureDate) {
      // If called from save and dates are missing, proceed with save (validation will catch it)
      if (offendingField === 'save') {
        this.performSave();
      }
      return;
    }

    const arrival = this.parseDateOnly(arrivalDate);
    const departure = this.parseDateOnly(departureDate);
    if (!arrival || !departure) {
      if (offendingField === 'save') {
        this.performSave();
      }
      return;
    }

    if (departure.getTime() <= arrival.getTime()) {
      this.toastr.error('Departure date must be after the arrival date.', CommonMessage.Error);
      return;
    }

    const runAvailabilityValidation = (property: PropertyResponse | null) => {
      if (!property) {
        if (offendingField === 'save') {
          this.performSave();
        }
        return;
      }

      const availableFrom = this.parseDateOnly(property.availableFrom);
      if (availableFrom && arrival < availableFrom) {
        const message = `This property is not available until ${this.formatDateForMessage(availableFrom)}.`;
        this.handleAvailabilityDateError(message, offendingField === 'save' ? 'arrivalDate' : offendingField, offendingField === 'save');
        return;
      }

      const availableUntil = this.parseDateOnly(property.availableUntil);
      if (availableUntil && departure > availableUntil) {
        const message = `This property is not available after ${this.formatDateForMessage(availableUntil)}.`;
        this.handleAvailabilityDateError(message, offendingField === 'save' ? 'departureDate' : offendingField, offendingField === 'save');
        return;
      }

      this.continueReservationOverlapValidation(propertyId, arrival, departure, offendingField);
    };

    if (this.selectedProperty?.propertyId === propertyId) {
      runAvailabilityValidation(this.selectedProperty);
      return;
    }

    this.propertyService.getPropertyByGuid(String(propertyId)).pipe(take(1)).subscribe({
      next: (property) => runAvailabilityValidation(property),
      error: () => {
        if (offendingField === 'save') {
          this.performSave();
        }
      }
    });
  }

  continueReservationOverlapValidation(
    propertyId: string,
    arrival: Date,
    departure: Date,
    offendingField: 'arrivalDate' | 'departureDate' | 'save'
  ): void {
    this.reservationService.getReservationsByPropertyId(propertyId).pipe(take(1)).subscribe({
      next: (reservations) => {
      // Filter out the current reservation if editing
      const otherReservations = reservations.filter(r => 
        !this.reservation || r.reservationId !== this.reservation.reservationId
      );

      // Check for overlaps
      const conflictingReservation = otherReservations.find(r => {
        if (!r.arrivalDate || !r.departureDate) {
          return false;
        }

        const rArrival = this.parseDateOnly(r.arrivalDate);
        const rDeparture = this.parseDateOnly(r.departureDate);
        if (!rArrival || !rDeparture) {
          return false;
        }

        // Strict overlap: both `arrival < rDeparture` and `departure > rArrival`. Boundary equality = no conflict
        // (same calendar day for one's departure and the other's arrival is allowed).
        return arrival < rDeparture && departure > rArrival;
      });

      if (conflictingReservation) {
        const reservationCode = conflictingReservation.reservationCode || conflictingReservation.reservationId;
        
        if (offendingField === 'save') {
          // On save, clear both dates and prevent save
          this.showDateOverlapDialog(reservationCode, true);
        } else {
          // On date change, clear the offending date
          this.showDateOverlapDialog(reservationCode, false);
          this.clearOffendingDate(offendingField);
        }
      } else if (offendingField === 'save') {
        // No overlap, proceed with save
        this.performSave();
      }
      },
      error: () => {
        if (offendingField === 'save') {
          this.toastr.error('Unable to validate reservation dates. Please try again.', CommonMessage.Error);
        }
      }
    });
  }

  handleAvailabilityDateError(
    message: string,
    fieldToClear: 'arrivalDate' | 'departureDate',
    preserveOnSave: boolean
  ): void {
    this.toastr.error(message, CommonMessage.Error);
    if (!preserveOnSave) {
      this.clearOffendingDate(fieldToClear);
    }
  }

  clearOffendingDate(field: 'arrivalDate' | 'departureDate'): void {
    if (field === 'arrivalDate') {
      this.form.patchValue({ arrivalDate: null }, { emitEvent: false });
      this.departureDateStartAt = null;
    } else if (field === 'departureDate') {
      this.form.patchValue({ departureDate: null }, { emitEvent: false });
    }
  }

  showDateOverlapDialog(reservationCode: string, resetDates: boolean = false): void {
    const dialogData: GenericModalData = {
      title: 'Date Conflict',
      message: `The selected dates overlap with an existing reservation.<br><div style="text-align: center; margin-top: 10px;"><strong>${reservationCode}</strong></div>`,
      icon: 'warning',
      iconColor: 'warn',
      no: '',
      yes: 'OK',
      callback: (dialogRef) => {
        if (resetDates) {
          // Reset arrival and departure dates
          this.form.patchValue({
            arrivalDate: null,
            departureDate: null
          }, { emitEvent: false });
          this.departureDateStartAt = null;
        }
        dialogRef.close();
      },
      useHTML: true
    };

    this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });
  }

  discardUnsavedChanges(): void {
    if (!this.form || !this.savedFormState) {
      return;
    }

    this.form.reset(this.cloneFormState(this.savedFormState), { emitEvent: false });
    this.extraFeeLines = this.cloneExtraFeeLines(this.savedExtraFeeLinesState || []);

    const propertyId = this.form.get('propertyId')?.value as string | null;
    this.refreshSelectedPropertyContext(propertyId || null);
    const contactId = this.form.get('contactId')?.value as string | null;
    this.selectedContact = contactId ? this.contacts.find(c => c.contactId === contactId) || null : null;

    this.updateReservationStatusesByReservationType();
    this.updateContactsByReservationType();
    this.updateEnabledFieldsByReservationType();
    this.updateContactFields();
    this.updatePetFields(false);
    this.updateMaidServiceFields(false);
    this.updateReferralFeeFields(false);
    this.updateMaidStartDate();

    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  cloneFormState<T>(value: T): T {
    if (value instanceof Date) {
      return new Date(value.getTime()) as T;
    }
    if (Array.isArray(value)) {
      return value.map(item => this.cloneFormState(item)) as T;
    }
    if (value && typeof value === 'object') {
      const clonedObject: Record<string, unknown> = {};
      Object.keys(value as Record<string, unknown>).forEach(key => {
        clonedObject[key] = this.cloneFormState((value as Record<string, unknown>)[key]);
      });
      return clonedObject as T;
    }
    return value;
  }

  cloneExtraFeeLines(lines: ExtraFeeLineDisplay[]): ExtraFeeLineDisplay[] {
    return lines.map(line => ({
      extraFeeLineId: line.extraFeeLineId,
      feeDescription: line.feeDescription,
      feeAmount: line.feeAmount,
      feeFrequencyId: line.feeFrequencyId,
      costCodeId: line.costCodeId,
      isNew: line.isNew
    }));
  }
  //#endregion

  //#region Top Bar Response Methods
  initializeOfficeFromShell(officeId: number | null): void {
    if (!this.isAddMode) {
      return;
    }
    this.syncOfficeFromShell(officeId);
  }

  syncOfficeFromShell(officeId: number | null): void {
    if (!this.isAddMode) {
      return;
    }
    this.resolveOfficeScope(officeId);
    if (this.selectedOffice) {
      this.loadCostCodes();
    } else {
      this.chargeCostCodes = [];
      this.availableChargeCostCodes = [];
    }
    this.filterPropertiesByOffice();
    this.syncOfficeIdToForm();
  }

  onTitleBarOfficeChange(officeId: number | null): void {
    const currentPropertyId = String(this.form.get('propertyId')?.value ?? '').trim();
    const keepSelectedProperty = this.isAddMode
      && !!currentPropertyId
      && officeId != null
      && this.selectedProperty?.officeId === officeId;

    this.resolveOfficeScope(officeId);
    if (this.selectedOffice) {
      this.loadCostCodes();
    } else {
      this.chargeCostCodes = [];
      this.availableChargeCostCodes = [];
    }
    this.filterPropertiesByOffice();

    if (this.isAddMode && !keepSelectedProperty) {
      this.selectedProperty = null;
      this.form.patchValue({ propertyId: '', propertyCode: '', propertyAddress: '' }, { emitEvent: false });
      this.form.get('propertyId')?.updateValueAndValidity({ emitEvent: false });
    }
    this.syncOfficeIdToForm();
  }

  get titleBarOfficeOptions(): SearchableSelectOption[] {
    if (this.shellOfficeOptions?.length) {
      return this.shellOfficeOptions;
    }
    return this.availableOffices.map(office => ({ value: office.value, label: office.name }));
  }

  get showTitleBarOfficeError(): boolean {
    const control = this.form?.get('officeId');
    return this.isAddMode && !!(control?.invalid && control?.touched);
  }

  get showTitleBarPropertyError(): boolean {
    const control = this.form?.get('propertyId');
    return this.isAddMode && !!(control?.invalid && control?.touched);
  }

  onContactNameChange(contactId: string | number | null): void {
    const normalizedContactId = contactId === null || contactId === undefined ? '' : String(contactId);
    const contactControl = this.form.get('contactId');
    contactControl?.setValue(normalizedContactId);
    contactControl?.markAsTouched();
    contactControl?.markAsDirty();
    this.validateNumberOfPeopleAgainstContacts();
  }

  hasContactSelected(): boolean {
    const value = this.form?.get('contactId')?.value;
    return !!value && !this.newContactDialogService.isNewContactOptionValue(value);
  }

  hasAdditionalContactSelected(index: number): boolean {
    const value = this.additionalContactRows[index]?.contactId;
    return !!value && !this.newContactDialogService.isNewContactOptionValue(value);
  }

  onContactNameClick(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const value = this.form?.get('contactId')?.value;
    if (value && !this.newContactDialogService.isNewContactOptionValue(value)) {
      this.openEditContactDialog(String(value));
    }
  }

  onAdditionalContactNameClick(event: Event, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    const value = this.additionalContactRows[index]?.contactId;
    if (value && !this.newContactDialogService.isNewContactOptionValue(value)) {
      this.openEditContactDialog(String(value));
    }
  }

  openEditContactDialog(contactId: string): void {
    if (!contactId || this.newContactDialogService.isNewContactOptionValue(contactId)) {
      return;
    }

    this.contactService.getContactByGuid(contactId).pipe(take(1)).subscribe({
      next: (contact) => {
        this.newContactDialogService.openEditContactDialog({
          contact,
          entityTypeId: contact.entityTypeId ?? this.getNewContactEntityTypeIdForReservation() ?? EntityType.Tenant
        }).pipe(take(1)).subscribe();
      },
      error: () => {
        this.toastr.error('Failed to load contact.');
      }
    });
  }

  onAdditionalContactNameChange(index: number, contactId: string | number | null): void {
    const normalizedContactId = contactId === null || contactId === undefined ? '' : String(contactId).trim();
    if (this.newContactDialogService.isNewContactOptionValue(normalizedContactId)) {
      this.additionalContactRows[index] = {
        contactId: '',
        contactPhone: '',
        contactEmail: ''
      };
      this.openNewContactDialog(index);
      return;
    }

    const selectedContact = normalizedContactId ? this.contacts.find(c => c.contactId === normalizedContactId) || null : null;
    this.additionalContactRows[index] = {
      contactId: normalizedContactId,
      contactPhone: selectedContact ? (this.formatterService.phoneNumber(selectedContact.phone) || '') : '',
      contactEmail: selectedContact?.email || ''
    };
    this.syncTenantNamesFromSelectedContacts();
    this.validateNumberOfPeopleAgainstContacts();
  }

  onCompanyContactChange(contactId: string | number | null): void {
    const normalizedContactId = contactId === null || contactId === undefined ? '' : String(contactId);
    const companyContactControl = this.form.get('companyContact');
    companyContactControl?.setValue(normalizedContactId);
    companyContactControl?.markAsTouched();
    companyContactControl?.markAsDirty();
    if (!normalizedContactId) {
      return;
    }

    const selectedCompanyContact = this.companyContacts.find(c => c.contactId === normalizedContactId) || null;
    if (!selectedCompanyContact) {
      return;
    }

    const selectedCompanyName = (selectedCompanyContact.displayName
      ?? (this.utilityService.getCompanyDisplayToken(selectedCompanyContact.companyName ?? null) || selectedCompanyContact.companyName || '')).trim();
    this.form.patchValue({
      companyName: selectedCompanyName,
      phone: this.formatterService.phoneNumber(selectedCompanyContact.phone) || '',
      email: selectedCompanyContact.email || ''
    }, { emitEvent: false });
    this.applyCompanyBillingDefaults(selectedCompanyContact);
  }

  onReservationNumberDropdownChange(controlName: 'reservationTypeId' | 'reservationStatusId' | 'reservationNoticeId' | 'checkInTimeId' | 'checkOutTimeId' | 'currencyId', value: string | number | null): void {
    const control = this.form.get(controlName);
    control?.setValue(value == null || value === '' ? null : Number(value));
    control?.markAsTouched();
    control?.markAsDirty();
  }

  onPropertyDropdownChange(value: string | number | null): void {
    const normalizedPropertyId = value == null ? '' : String(value).trim();
    const propertyControl = this.form.get('propertyId');
    propertyControl?.setValue(normalizedPropertyId);
    propertyControl?.markAsTouched();
    propertyControl?.markAsDirty();
  }

  onAgentDropdownChange(value: string | number | null): void {
    const normalizedAgentId = value == null ? null : String(value).trim();
    const agentControl = this.form.get('agentId');
    agentControl?.setValue(normalizedAgentId);
    agentControl?.markAsTouched();
    agentControl?.markAsDirty();
  }

  onAssignedMaidDropdownChange(value: string | number | null): void {
    const normalized = value == null || value === '' ? this.noneAssignedMaidOptionValue : String(value).trim();
    const maidUserControl = this.form.get('maidUserId');
    maidUserControl?.setValue(normalized === '' ? this.noneAssignedMaidOptionValue : normalized);
    maidUserControl?.markAsTouched();
    maidUserControl?.markAsDirty();
  }

  onLeaseOfficeIdChange(officeId: number | null): void {
    if (officeId !== null && officeId !== undefined && this.offices.length > 0) {
      const newOffice = this.offices.find(o => o.officeId === officeId) || null;
      if (newOffice && newOffice !== this.selectedOffice) {
        this.selectedOffice = newOffice;
        this.loadCostCodes();
        this.filterPropertiesByOffice();
        this.syncAgentSelectionWithOfficeScope();
      }
    } else if (officeId === null && this.selectedOffice) {
      this.selectedOffice = null;
      this.filterPropertiesByOffice();
      this.syncAgentSelectionWithOfficeScope();
    }
  }

  get sharedOfficeId(): number | null {
    return this.selectedOffice?.officeId ?? this.selectedProperty?.officeId ?? this.reservation?.officeId ?? null;
  }

  get sharedPropertyId(): string | null {
    const formPropertyId = this.form?.get('propertyId')?.value;
    if (formPropertyId) {
      return String(formPropertyId);
    }
    return this.selectedProperty?.propertyId ?? this.reservation?.propertyId ?? null;
  }

  get sharedPropertyCode(): string | null {
    const formCode = this.form?.get('propertyCode')?.value;
    if (typeof formCode === 'string' && formCode.trim().length > 0) {
      return formCode.trim();
    }
    return this.selectedProperty?.propertyCode
      ?? this.propertyCodes.find(p => p.propertyId === this.reservation?.propertyId)?.propertyCode
      ?? null;
  }

  get reservationCodeDisplay(): string {
    return this.form?.get('reservationCode')?.value || '';
  }

  get sharedReservationId(): string | null {
    if (this.isAddMode) {
      return null;
    }
    return this.reservationId ?? this.reservation?.reservationId ?? null;
  }
  //#endregion

  //#region Get Methods
  getPrimaryReservationContactId(reservation: ReservationResponse | null | undefined): string | null {
    const contactIds = reservation?.contactIds || [];
    const firstContactId = contactIds.find(id => String(id || '').trim().length > 0);
    return firstContactId ? String(firstContactId) : null;
  }

  getReservationNotificationContext(formValue: ReservationNotificationFormValue): ReservationNotificationContext {
    if (this.isAddMode) {
      return {
        shouldNotify: true,
        isNewReservation: true,
        isCancellation: false,
        arrivalDateChanged: false,
        departureDateChanged: false,
        leaseAgreementUploaded: false
      };
    }

    if (!this.reservation) {
      return {
        shouldNotify: false,
        isNewReservation: false,
        isCancellation: false,
        arrivalDateChanged: false,
        departureDateChanged: false,
        leaseAgreementUploaded: false
      };
    }

    const arrivalDateChanged = !this.isSameDateOnly(this.reservation.arrivalDate, formValue.arrivalDate);
    const departureDateChanged = !this.isSameDateOnly(this.reservation.departureDate, formValue.departureDate);
    const shouldNotify = arrivalDateChanged || departureDateChanged;

    return {
      shouldNotify,
      isNewReservation: false,
      isCancellation: false,
      arrivalDateChanged,
      departureDateChanged,
      leaseAgreementUploaded: false
    };
  }

  getReservationNotificationEmailList(officeId: number): string {
    if (!officeId) {
      return '';
    }
    const office = this.offices.find(item => item.officeId === officeId)
      || (this.selectedOffice?.officeId === officeId ? this.selectedOffice : null);
    return String(office?.emailListForReservations || '').trim();
  }

  getReservationNotificationLabel(reservation: ReservationResponse): string {
    const contactId = this.getPrimaryReservationContactId(reservation);
    const contact = this.contacts.find(item => item.contactId === contactId) || this.selectedContact || null;
    return this.utilityService.getReservationDropdownLabel(reservation, contact)
      || reservation.reservationCode
      || reservation.reservationId;
  }

  getReservationNotificationReason(context: ReservationNotificationContext): string {
    if (context.leaseAgreementUploaded) {
      return 'A rental agreement was uploaded.';
    }
    if (context.isNewReservation) {
      return 'A new reservation was created.';
    }
    if (context.isCancellation) {
      return 'A reservation was cancelled.';
    }
    if (context.arrivalDateChanged && context.departureDateChanged) {
      return 'Reservation arrival and departure dates were updated.';
    }
    if (context.arrivalDateChanged) {
      return 'Reservation arrival date was updated.';
    }
    if (context.departureDateChanged) {
      return 'Reservation departure date was updated.';
    }
    return 'Reservation was updated.';
  }

  getReservationNotificationPropertyCode(reservation: ReservationResponse): string {
    const propertyId = String(reservation.propertyId || '').trim();
    return this.selectedProperty?.propertyCode
      || this.propertyCodes.find(property => property.propertyId === propertyId)?.propertyCode
      || '';
  }

  getReservationNotificationDateText(value: string | Date | null | undefined): string {
    const parsed = this.parseDateOnly(value);
    return parsed ? this.formatDateForMessage(parsed) : '';
  }

  getReservationNotificationUrl(reservationId: string): string {
    const relativePath = `/${RouterUrl.replaceTokens(RouterUrl.Reservation, [reservationId])}`;
    if (typeof window === 'undefined' || !window.location?.origin) {
      return relativePath;
    }
    return `${window.location.origin}${relativePath}`;
  }

  get canEditProperty(): boolean {
    if (this.isAddMode || !this.reservation) {
      return false;
    }
    const arrival = this.form.get('arrivalDate')?.value as Date | null;
    if (!arrival) {
      return false;
    }
    const arrivalStart = new Date(arrival);
    arrivalStart.setHours(0, 0, 0, 0);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return arrivalStart > todayStart;
  }

  get canEditArrivalDate(): boolean {
    if (this.isAddMode || !this.reservation) {
      return true;
    }
    const isPreBooking = Number(this.reservation.reservationStatusId) === ReservationStatus.PreBooking;
    if (isPreBooking) {
      return true;
    }
    const arrival = this.parseDateOnly(this.reservation.arrivalDate);
    if (!arrival) {
      return true;
    }
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now < arrival;
  }

  isPersistedBillingStartAfterArrivalPair(billingStart: Date, arrival: Date): boolean {
    return this.isSameDateOnly(this.reservation?.billingStartDate, billingStart)
      && this.isSameDateOnly(this.reservation?.arrivalDate, arrival);
  }

  canOverrideReservationDateRules(): boolean {
    return this.authService.hasRole(UserGroups.SuperAdmin)
      || this.authService.hasRole(UserGroups.Admin)
      || this.authService.hasRole(UserGroups.OfficeAdmin)
      || this.authService.hasRole(UserGroups.AccountingAdmin)
      || this.authService.hasRole(UserGroups.Accounting);
  }

  needsDateRuleOverride(): boolean {
    return !!this.form?.get('arrivalDate')?.hasError('arrivalNotChangedAfterStart')
      || !!this.form?.get('billingStartDate')?.hasError('billingStartBeforeArrival');
  }

  promptArrivalOverrideIfNeeded(): void {
    if (this.dateOverrideDialogOpen || this.syncingStayDayFields || this.arrivalChangeOverrideConfirmed || this.canEditArrivalDate) {
      return;
    }
    if (this.isSameDateOnly(this.reservation?.arrivalDate, this.form.get('arrivalDate')?.value)) {
      return;
    }
    if (!this.canOverrideReservationDateRules()) {
      return;
    }
    this.dateOverrideDialogOpen = true;
    this.passwordCheckDialogService.confirm({
      message: 'This reservation has already started.',
      hint: 'Enter your password to change the arrival date.'
    }).pipe(take(1), finalize(() => { this.dateOverrideDialogOpen = false; })).subscribe(password => {
      if (!password) {
        this.form.get('arrivalDate')?.setValue(this.parseDateOnly(this.reservation?.arrivalDate), { emitEvent: false });
        this.revalidateReservationDateFields();
        this.syncStayDaysFromDates();
        return;
      }
      this.arrivalChangeOverrideConfirmed = true;
      this.form.get('arrivalDate')?.updateValueAndValidity({ emitEvent: false });
    });
  }

  promptBillingStartOverrideIfNeeded(): void {
    if (this.dateOverrideDialogOpen || this.syncingStayDayFields || this.billingStartAfterArrivalOverrideConfirmed) {
      return;
    }
    const billingStart = this.parseDateOnly(this.form.get('billingStartDate')?.value);
    const arrival = this.parseDateOnly(this.form.get('arrivalDate')?.value);
    if (!billingStart || !arrival || billingStart.getTime() <= arrival.getTime() || this.isPersistedBillingStartAfterArrivalPair(billingStart, arrival)) {
      return;
    }
    if (!this.canOverrideReservationDateRules()) {
      return;
    }
    this.dateOverrideDialogOpen = true;
    this.passwordCheckDialogService.confirm({
      message: 'Billing start is after the arrival date.',
      hint: 'Enter your password to save a billing start date after arrival.'
    }).pipe(take(1), finalize(() => { this.dateOverrideDialogOpen = false; })).subscribe(password => {
      if (!password) {
        this.form.get('billingStartDate')?.setValue(this.parseDateOnly(this.reservation?.billingStartDate), { emitEvent: false });
        this.revalidateReservationDateFields();
        this.syncStayDaysFromDates();
        return;
      }
      this.billingStartAfterArrivalOverrideConfirmed = true;
      this.form.get('billingStartDate')?.updateValueAndValidity({ emitEvent: false });
    });
  }

  confirmDateChangeOverride(): void {
    const needsArrivalOverride = !!this.form.get('arrivalDate')?.hasError('arrivalNotChangedAfterStart');
    const needsBillingStartOverride = !!this.form.get('billingStartDate')?.hasError('billingStartBeforeArrival');
    if (!this.canOverrideReservationDateRules()) {
      if (needsArrivalOverride) {
        this.toastr.error('Arrival date cannot be changed after the reservation has started.', CommonMessage.Error);
      } else {
        this.toastr.error('Billing start must be on or before arrival date.', CommonMessage.Error);
      }
      return;
    }
    const message = needsArrivalOverride && needsBillingStartOverride
      ? 'This reservation has already started, and billing start is after the arrival date.'
      : needsArrivalOverride
        ? 'This reservation has already started.'
        : 'Billing start is after the arrival date.';
    const hint = needsArrivalOverride && needsBillingStartOverride
      ? 'Enter your password to save these date changes.'
      : needsArrivalOverride
        ? 'Enter your password to change the arrival date.'
        : 'Enter your password to save a billing start date after arrival.';
    this.passwordCheckDialogService.confirm({ message, hint }).pipe(take(1)).subscribe(password => {
      if (!password) {
        return;
      }
      if (needsArrivalOverride) {
        this.arrivalChangeOverrideConfirmed = true;
        this.form.get('arrivalDate')?.updateValueAndValidity({ emitEvent: false });
      }
      if (needsBillingStartOverride) {
        this.billingStartAfterArrivalOverrideConfirmed = true;
        this.form.get('billingStartDate')?.updateValueAndValidity({ emitEvent: false });
      }
      this.saveReservation();
    });
  }

  getMinDepartureDate(): Date | null {
    if (!this.form) {
      return null;
    }
    const arrivalDate = this.form.get('arrivalDate')?.value;
    if (!arrivalDate) {
      return null;
    }
    const base = this.parseDateOnly(arrivalDate);
    if (!base) {
      return null;
    }
    const d = new Date(base.getTime());
    d.setDate(d.getDate() + 1);
    return d;
  }

  getPropertyShortAddress(property: PropertyResponse | PropertyCodeResponse | null): string {
    if (!property) {
      return '';
    }
    if ('shortAddress' in property && property.shortAddress) {
      return property.shortAddress;
    }
    const response = property as PropertyResponse;
    return [response.address1, response.suite].filter(part => !!part && String(part).trim()).join(' ').trim();
  }

  getNewContactEntityTypeIdForReservation(): number | null {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    if (reservationTypeId === ReservationType.Individual || reservationTypeId === ReservationType.Platform) {
      return EntityType.Tenant;
    }
    if (reservationTypeId === ReservationType.Corporate) {
      return EntityType.Company;
    }
    if (reservationTypeId === ReservationType.Owner) {
      return EntityType.Owner;
    }
    return null;
  }

  getNewContactDropdownOption(): SearchableSelectOption<string> {
    const entityTypeId = this.getNewContactEntityTypeIdForReservation();
    if (entityTypeId == null) {
      return { value: this.newContactDialogService.getNewContactOptionValue(EntityType.Tenant), label: 'New Contact' };
    }
    return this.newContactDialogService.buildSearchableSelectOption(entityTypeId);
  }

  get contactNameOptions(): SearchableSelectOption[] {
    return [
      this.getNewContactDropdownOption(),
      ...this.mapContactsToSortedSelectOptions(this.filteredContacts)
    ];
  }

  get contactNameOptionsNoCreate(): SearchableSelectOption[] {
    return [
      this.getNewContactDropdownOption(),
      ...this.mapContactsToSortedSelectOptions(this.filteredContacts)
    ];
  }

  get companyContactOptions(): SearchableSelectOption[] {
    return this.mapContactsToSortedSelectOptions(this.companyContacts);
  }

  getContactNameLabel(contact: ContactResponse): string {
    if (contact.entityTypeId === EntityType.Company) {
      return `${contact.displayName ?? contact.companyName}: ${contact.firstName} ${contact.lastName}`;
    }
    const givenName = String(contact.preferredName || contact.firstName || '').trim();
    const lastName = String(contact.lastName || '').trim();
    return `${givenName} ${lastName}`.trim();
  }

  getSelectedContactIdsFromForm(): string[] {
    const primaryContactIdRaw = this.form?.get('contactId')?.value;
    const primaryContactId = primaryContactIdRaw == null ? '' : String(primaryContactIdRaw).trim();
    const additionalContactIds = this.additionalContactRows
      .map(row => String(row.contactId || '').trim())
      .filter(id => id.length > 0 && !this.newContactDialogService.isNewContactOptionValue(id));
    const contactIds = [primaryContactId, ...additionalContactIds].filter(
      id => id.length > 0 && !this.newContactDialogService.isNewContactOptionValue(id)
    );
    return [...new Set(contactIds)];
  }

  getSelectedContactCount(): number {
    return this.getSelectedContactIdsFromForm().length;
  }

  get canAddAdditionalContactRow(): boolean {
    const primaryContactId = String(this.form?.get('contactId')?.value || '').trim();
    if (!primaryContactId || this.newContactDialogService.isNewContactOptionValue(primaryContactId)) {
      return false;
    }
    if (this.additionalContactRows.length === 0) {
      return true;
    }
    const topContactId = String(this.additionalContactRows[0]?.contactId || '').trim();
    return !!topContactId;
  }

  get propertyOptions(): SearchableSelectOption[] {
    return this.availablePropertyCodes.map(property => ({ value: property.propertyId, label: property.propertyCode }));
  }

  get agentOptions(): SearchableSelectOption[] {
    const scopedAgents = filterAgentsByOffice(this.agents, this.getReservationOfficeIdForContactFilter(), { activeOnly: true });
    return [
      { value: this.noneAgentOptionValue, label: 'None' },
      ...scopedAgents.map(agent => ({ value: agent.agentId, label: agentDropdownLabel(agent) }))
    ];
  }

  syncAgentSelectionWithOfficeScope(): void {
    const agentControl = this.form?.get('agentId');
    if (!agentControl || this.form?.get('reservationTypeId')?.value === ReservationType.Owner) {
      return;
    }

    const currentAgentId = agentControl.value == null ? null : String(agentControl.value).trim();
    if (!currentAgentId || currentAgentId === this.noneAgentOptionValue) {
      return;
    }

    const scopedAgents = filterAgentsByOffice(this.agents, this.getReservationOfficeIdForContactFilter(), { activeOnly: true });
    const isCurrentAgentValid = scopedAgents.some(agent => String(agent.agentId) === currentAgentId);
    if (!isCurrentAgentValid) {
      agentControl.setValue(this.noneAgentOptionValue, { emitEvent: false });
    }
  }

  get assignedMaidHousekeepingOptions(): SearchableSelectOption[] {
    return [
      { value: this.noneAssignedMaidOptionValue, label: 'None' },
      ...this.housekeepingUsers.map(u => ({
        value: u.userId,
        label: this.housekeepingById.get(u.userId) || u.email || u.userId
      }))
    ];
  }

  getContactTenantDisplayName(contact: ContactResponse | null): string {
    if (!contact) {
      return '';
    }
    if (contact.entityTypeId === EntityType.Company) {
      return String(contact.displayName || contact.companyName || '').trim();
    }
    return String(contact.fullName || `${contact.firstName || ''} ${contact.lastName || ''}`).trim();
  }

  get showPoNumberField(): boolean {
    if (!this.selectedContact) {
      return false;
    }
    return this.selectedContact.entityTypeId === EntityType.Company;
  }

  get showCompanyRow(): boolean {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    return reservationTypeId === ReservationType.Platform;
  }

  get isOwnerReservationType(): boolean {
    const reservationTypeId = this.form?.get('reservationTypeId')?.value as number | null;
    return reservationTypeId === ReservationType.Owner;
  }

  get showBillingPeriodFields(): boolean {
    return true;
  }

  getExtraFeeFrequencyValue(frequencyId: number | undefined | null): number | null {
    if (frequencyId === undefined || frequencyId === null) {
      return null;
    }
    // Ensure it's a number and matches one of the available frequencies (Frequency enum)
    const numValue = Number(frequencyId);
    const isValidFrequency = this.availableFrequencies.some(f => f.value === numValue);
    return isValidFrequency ? numValue : null;
  }

  //#endregion
 
  //#region Format Methods
  sendReservationChangeNotification(response: ReservationResponse | null | undefined, context: ReservationNotificationContext): void {
    if (!response || !context.shouldNotify) {
      return;
    }
    if (context.isCancellation && !this.isReservationMarkedDeleted(response)) {
      return;
    }

    const officeId = Number(response.officeId || this.selectedOffice?.officeId || 0);
    const emailList = this.getReservationNotificationEmailList(officeId);
    const toRecipients = this.parseSemicolonEmailRecipients(emailList);
    if (!officeId || !toRecipients.length) {
      return;
    }

    const user = this.authService.getUser();
    const fromEmail = String(user?.email || '').trim();
    if (!fromEmail) {
      return;
    }

    const fromName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'RentAll User';
    const reservationLabel = this.getReservationNotificationLabel(response);
    const propertyCode = this.getReservationNotificationPropertyCode(response);
    const arrivalDate = this.getReservationNotificationDateText(response.arrivalDate);
    const departureDate = this.getReservationNotificationDateText(response.departureDate);
    const reservationStatus = this.terminologyService.labelFor(getReservationStatus(response.reservationStatusId), response.officeId ?? null);
    const reservationUrl = this.getReservationNotificationUrl(response.reservationId);
    const reason = this.getReservationNotificationReason(context);
    const subject = `Reservation Update: ${reservationLabel}`;
    const includeLink = !context.isCancellation;
    const plainTextContent = includeLink
      ? `${reason}\n\nPropertyCode: ${propertyCode}\nReservation: ${reservationLabel}\nArrival Date: ${arrivalDate}\nDeparture Date: ${departureDate}\nReservation Status: ${reservationStatus}\nLink: ${reservationUrl}`
      : `${reason}\n\nPropertyCode: ${propertyCode}\nReservation: ${reservationLabel}\nArrival Date: ${arrivalDate}\nDeparture Date: ${departureDate}\nReservation Status: ${reservationStatus}`;
    const htmlContent = includeLink
      ? `<p>${reason}</p><p><strong>PropertyCode:</strong> ${propertyCode}<br><strong>Reservation:</strong> ${reservationLabel}<br><strong>Arrival Date:</strong> ${arrivalDate}<br><strong>Departure Date:</strong> ${departureDate}<br><strong>Reservation Status:</strong> ${reservationStatus}</p><p><a href="${reservationUrl}">${reservationUrl}</a></p>`
      : `<p>${reason}</p><p><strong>PropertyCode:</strong> ${propertyCode}<br><strong>Reservation:</strong> ${reservationLabel}<br><strong>Arrival Date:</strong> ${arrivalDate}<br><strong>Departure Date:</strong> ${departureDate}<br><strong>Reservation Status:</strong> ${reservationStatus}</p>`;

    const request: EmailRequest = {
      organizationId: response.organizationId || user?.organizationId || '',
      officeId,
      propertyId: response.propertyId || null,
      reservationId: response.reservationId || null,
      fromRecipient: {
        email: fromEmail,
        name: fromName
      },
      toRecipients,
      ccRecipients: [],
      bccRecipients: [],
      subject,
      plainTextContent,
      htmlContent,
      emailTypeId: EmailType.Reservation
    };

    this.emailService.sendEmail(request).pipe(take(1)).subscribe({
      next: () => {},
      error: () => {}
    });
  }

  parseSemicolonEmailRecipients(value: string): { email: string; name: string | null }[] {
    return (value || '')
      .split(';')
      .map(email => email.trim())
      .filter(email => email.length > 0)
      .map(email => ({ email, name: null }));
  }

  isSameDateOnly(left: string | Date | null | undefined, right: string | Date | null | undefined): boolean {
    const leftDate = this.parseDateOnly(left);
    const rightDate = this.parseDateOnly(right);
    if (!leftDate && !rightDate) {
      return true;
    }
    if (!leftDate || !rightDate) {
      return false;
    }
    return leftDate.getTime() === rightDate.getTime();
  }

  isReservationMarkedDeleted(reservation: ReservationResponse | null | undefined): boolean {
    return reservation?.isDeleted === true;
  }

  parseDateOnly(value: string | Date | null | undefined): Date | null {
    if (value == null || value === '') {
      return null;
    }
    if (value instanceof Date) {
      const d = new Date(value.getTime());
      if (isNaN(d.getTime())) {
        return null;
      }
      d.setHours(0, 0, 0, 0);
      return d;
    }
    const d = this.utilityService.parseDateOnlyStringToDate(String(value));
    if (!d) {
      return null;
    }
    d.setHours(0, 0, 0, 0);
    return d;
  }

  formatDateForMessage(date: Date): string {
    return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
  }

  formatDecimal(fieldName: string): void {
    this.formatterService.formatDecimalControl(this.form.get(fieldName));
    if (fieldName === 'referralFlatRate') {
      this.syncReferralAmountFieldStates();
    }
  }

  onDecimalInput(event: Event, fieldName: string): void {
    this.formatterService.formatDecimalInput(event, this.form.get(fieldName));
    if (fieldName === 'referralFlatRate') {
      this.syncReferralAmountFieldStates();
    }
  }

  onReferralPercentageInput(event: Event): void {
    this.formatterService.formatPercentageInput(event, this.form.get('referralPercentage'));
    this.syncReferralAmountFieldStates();
  }

  clearReferralPercentageOnFocus(event: FocusEvent): void {
    this.formatterService.clearPercentageOnFocus(event, this.form.get('referralPercentage'));
  }

  formatReferralPercentageOnBlur(): void {
    this.formatterService.formatPercentageOnBlur(this.form.get('referralPercentage'), 0);
    this.syncReferralAmountFieldStates();
  }

  formatReferralPercentageOnEnter(event: KeyboardEvent): void {
    this.formatterService.formatPercentageOnEnter(event, this.form.get('referralPercentage'), 0);
    this.syncReferralAmountFieldStates();
  }

  selectAllOnFocus(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  onIntegerInput(event: Event, fieldName: string): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/[^0-9]/g, '');
    input.value = value;
    this.form.get(fieldName)?.setValue(value, { emitEvent: false });
    if (fieldName === 'numberOfPeople') {
      this.validateNumberOfPeopleAgainstContacts();
    }
  }

  onExtraFeeAmountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    let value = input.value;
    
    // Check if value starts with minus sign
    const isNegative = value.startsWith('-');
    
    // Strip non-numeric characters except decimal point
    value = value.replace(/[^0-9.]/g, '');
    
    // Allow negative sign if present
    if (isNegative) {
      value = '-' + value;
    }
    
    // Allow only one decimal point
    const parts = value.split('.');
    if (parts.length > 2) {
      input.value = parts[0] + '.' + parts.slice(1).join('');
    } else {
      input.value = value;
    }
  }

  onExtraFeeAmountFocus(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const line = this.extraFeeLines[index];
    // Set initial value on focus - show raw number without formatting (same as ledger line)
    if (line && line.feeAmount != null && line.feeAmount !== undefined) {
      input.value = line.feeAmount.toString();
      input.select(); // Select all text (same as selectAllOnFocus)
    } else {
      input.value = '';
    }
  }

  onExtraFeeAmountBlur(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const line = this.extraFeeLines[index];
    if (line) {
      // Check if value is negative
      const isNegative = input.value.startsWith('-');
      // Parse and format exactly like ledger line amount
      const rawValue = input.value.replace(/[^0-9.]/g, '').trim();
      let numValue: number;
      let formattedValue: string;
      
      if (rawValue !== '' && rawValue !== null) {
        const parsed = parseFloat(rawValue);
        if (!isNaN(parsed)) {
          // Use sign from input (allow negative amounts)
          const finalValue = isNegative ? -parsed : parsed;
          // Format to 2 decimal places (same as ledger line)
          formattedValue = finalValue.toFixed(2);
          numValue = parseFloat(formattedValue);
        } else {
          formattedValue = '0.00';
          numValue = 0;
        }
      } else {
        formattedValue = '0.00';
        numValue = 0;
      }
      
      // Update the input display value
      input.value = formattedValue;
      
      // Update the model
      this.updateExtraFeeLineField(index, 'feeAmount', numValue);
    }
  }

  onExtraFeeAmountEnter(event: Event): void {
    // Prevent default form submission behavior
    event.preventDefault();
    // Blur the input to complete the edit (same as pressing Tab)
    const input = event.target as HTMLInputElement;
    input.blur();
  }
  //#endregion

  //#region Navigation methods
  captureSavedStateSignature(): void {
    this.savedFormState = this.cloneFormState(this.form?.getRawValue() ?? {});
    this.savedExtraFeeLinesState = this.cloneExtraFeeLines(this.extraFeeLines || []);
    this.form?.markAsPristine();
    this.form?.markAsUntouched();
  }

  hasUnsavedChanges(): boolean {
    return this.hasUnsavedReservationChanges() || this.hasUnsavedTenantIncidentalsChanges();
  }

  hasUnsavedReservationChanges(): boolean {
    if (!this.form || this.isSubmitting) {
      return false;
    }
    return this.form.dirty;
  }

  hasUnsavedTenantIncidentalsChanges(): boolean {
    return this.tenantIncidentalsSection?.hasUnsavedChanges() ?? false;
  }

  /** Leaving with unsaved changes: Save saves every section that has changes (reservation and Tenant Incidentals). */
  async confirmNavigationWithUnsavedChanges(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) {
      return true;
    }
    const action = await this.unsavedChangesDialogService.confirmLeaveOrSave();
    if (action === 'save') {
      if (this.hasUnsavedTenantIncidentalsChanges()) {
        // Tenant Incidentals first: when it cannot save (e.g. no tenant contact), stay on the page.
        const tenantSaved = await (this.tenantIncidentalsSection?.saveIfChanged() ?? Promise.resolve(true));
        if (!tenantSaved) {
          return false;
        }
      }
      if (this.hasUnsavedReservationChanges()) {
        this.captureSavedStateSignature();
        this.saveReservation();
      }
      return true;
    }

    if (action === 'discard') {
      if (this.hasUnsavedReservationChanges()) {
        this.discardUnsavedChanges();
      }
      this.tenantIncidentalsSection?.discardChanges();
    }
    return true;
  }

  @HostListener('window:beforeunload', ['$event'])
  handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) {
      return;
    }
    event.preventDefault();
  }

  navigateToReservationEntryOrigin(): void {
    const qp = this.route.snapshot.queryParamMap;
    const urlQp = this.router.parseUrl(this.router.url).queryParamMap;
    const dashboardReturnUrl = this.dashboardNavigation.resolveDashboardReturnUrl(
      qp.get('returnUrl') || urlQp.get('returnUrl')
    );
    if (dashboardReturnUrl) {
      void this.router.navigateByUrl(dashboardReturnUrl);
      return;
    }
    const returnTo = qp.get('returnTo') || urlQp.get('returnTo');
    if (returnTo === 'reservation-board') {
      this.router.navigateByUrl(RouterUrl.ReservationBoard);
      return;
    }
    if (returnTo === 'property' || returnTo === 'property-reservation-history') {
      const propertyId = (qp.get('propertyId') || urlQp.get('propertyId'))?.trim();
      if (propertyId) {
        const propertyUrl = RouterUrl.replaceTokens(RouterUrl.Property, [propertyId]);
        const tab = returnTo === 'property-reservation-history' ? '?tab=reservation-history' : '';
        this.router.navigateByUrl(`/${propertyUrl}${tab}`);
        return;
      }
    }
    if (returnTo === 'invoice-list') {
      const listReturnPath = (qp.get('listReturnPath') || urlQp.get('listReturnPath'))?.trim();
      if (listReturnPath) {
        this.router.navigateByUrl(listReturnPath.startsWith('/') ? listReturnPath : `/${listReturnPath}`);
        return;
      }

      const params: string[] = [];
      const officeId = qp.get('officeId') || urlQp.get('officeId');
      const reservationId = qp.get('reservationId') || urlQp.get('reservationId');
      const companyId = qp.get('companyId') || urlQp.get('companyId');
      const organizationId = qp.get('organizationId') || urlQp.get('organizationId');

      if (officeId) {
        params.push(`officeId=${officeId}`);
      }
      if (reservationId) {
        params.push(`reservationId=${reservationId}`);
      }
      if (companyId) {
        params.push(`companyId=${companyId}`);
      }
      if (organizationId) {
        params.push(`organizationId=${organizationId}`);
      }

      const accountingUrl = params.length > 0 ? `${RouterUrl.AccountingList}?${params.join('&')}` : RouterUrl.AccountingList;
      this.router.navigateByUrl(accountingUrl);
      return;
    }
    if (returnTo === 'reservation-list') {
      const path = (qp.get('listReturnPath') || urlQp.get('listReturnPath'))?.trim();
      if (path && this.isAllowedReservationListReturnPath(path)) {
        this.router.navigateByUrl(path.startsWith('/') ? path : `/${path}`);
        return;
      }
      this.router.navigateByUrl(RouterUrl.ReservationList);
      return;
    }
    if (returnTo === 'security-deposits') {
      const path = (qp.get('listReturnPath') || urlQp.get('listReturnPath'))?.trim();
      if (path && this.isAllowedSecurityDepositsReturnPath(path)) {
        this.router.navigateByUrl(path.startsWith('/') ? path : `/${path}`);
        return;
      }

      const params: string[] = ['tab=2', 'bankActivity=securityDeposits'];
      const officeId = qp.get('officeId') || urlQp.get('officeId');
      if (officeId) {
        params.push(`officeId=${officeId}`);
      }
      this.router.navigateByUrl(`${RouterUrl.AccountingList}?${params.join('&')}`);
      return;
    }
    this.router.navigateByUrl(RouterUrl.ReservationList);
  }

  isAllowedSecurityDepositsReturnPath(path: string): boolean {
    const normalized = path.split('?')[0].replace(/^\/+/, '');
    return normalized === RouterUrl.AccountingList;
  }

  isAllowedReservationListReturnPath(path: string): boolean {
    const normalized = path.split('?')[0].replace(/^\/+/, '');
    return normalized === RouterUrl.ReservationList;
  }
  //#endregion

//#region Utility 
  back(): void {
    this.confirmNavigationWithUnsavedChanges().then(canLeave => {
      if (!canLeave) {
        return;
      }
      this.navigateToReservationEntryOrigin();
    });
  }

  openProperty(): void {
    const propertyId = String(this.sharedPropertyId ?? '').trim();
    if (!propertyId) {
      return;
    }
    const queryParams: Record<string, string> = {};
    const reservationId = String(this.reservationId ?? '').trim();
    if (!this.isAddMode && reservationId && reservationId !== 'new') {
      queryParams['returnTo'] = 'reservation';
      queryParams['reservationId'] = reservationId;
    }
    void this.router.navigate(['/' + RouterUrl.replaceTokens(RouterUrl.Property, [propertyId])], { queryParams });
  }

  openAddAlertDialog(): void {
    const dialogData: AddAlertDialogData = {
      officeId: this.sharedOfficeId,
      propertyId: this.sharedPropertyId,
      reservationId: this.selectedHeaderReservationId ?? (this.isAddMode ? null : this.reservationId),
      source: 'reservation'
    };
    this.dialog.open(AddAlertDialogComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '95vh',
      panelClass: 'add-alert-dialog-panel',
      data: dialogData
    });
  }

  canDeactivate(): Promise<boolean> | boolean {
    return this.confirmNavigationWithUnsavedChanges();
  }

  quickInsertCodeSymbol(controlName: string, symbol: string): void {
    const codeControl = this.form.get(controlName);
    if (!codeControl) {
      return;
    }

    const currentValue = String(codeControl.value ?? '');
    const nextValue = `${currentValue}${symbol}`.slice(0, 20);
    codeControl.setValue(nextValue);
    codeControl.markAsDirty();
    codeControl.markAsTouched();
  }

  toggleCodePalette(controlName: string, event: Event): void {
    event.stopPropagation();
    this.codePaletteTargetControl = this.codePaletteTargetControl === controlName ? null : controlName;
  }

  insertCodePaletteSymbol(symbol: string, event?: Event): void {
    event?.stopPropagation();
    if (!this.codePaletteTargetControl) {
      return;
    }

    this.quickInsertCodeSymbol(this.codePaletteTargetControl, symbol);
    this.clearCodePaletteTarget();
  }

  clearCodePaletteTarget(): void {
    this.codePaletteTargetControl = null;
  }

  loadRentHistories(): void {
    if (this.isAddMode || !this.reservationId) {
      this.rentHistories = [];
      return;
    }
    this.loadRentHistories$().pipe(take(1)).subscribe();
  }

  loadRentHistories$() {
    if (this.isAddMode || !this.reservationId) {
      this.rentHistories = [];
      this.rentHistoryBaselines.clear();
      return of([]);
    }
    this.isLoadingRentHistories = true;
    return this.reservationService.getRentHistories(this.reservationId).pipe(
      tap(rentHistories => this.mapRentHistories(rentHistories)),
      finalize(() => {
        this.isLoadingRentHistories = false;
        this.markViewForCheck();
      })
    );
  }

  mapRentHistories(rentHistories: RentHistoryResponse[]): void {
    this.rentHistories = (rentHistories || []).map(rentHistory => this.toRentHistoryDisplay(rentHistory));
    this.captureRentHistoryBaselines(rentHistories);
  }

  captureRentHistoryBaselines(rentHistories: RentHistoryResponse[]): void {
    this.rentHistoryBaselines.clear();
    for (const rentHistory of rentHistories || []) {
      const rentHistoryId = Number(rentHistory.rentHistoryId);
      if (!Number.isFinite(rentHistoryId) || rentHistoryId <= 0) {
        continue;
      }

      this.rentHistoryBaselines.set(rentHistoryId, {
        amount: Number(rentHistory.amount ?? 0),
        startDate: String(rentHistory.startDate ?? '').trim(),
        endDate: String(rentHistory.endDate ?? '').trim()
      });
    }
  }

  isRentHistoryRowChanged(index: number): boolean {
    const row = this.rentHistories[index];
    if (!row) {
      return false;
    }

    if (row.rentHistoryId == null) {
      return true;
    }

    const baseline = this.rentHistoryBaselines.get(row.rentHistoryId);
    if (!baseline) {
      return true;
    }

    const startDate = this.utilityService.formatDateOnlyForApi(row.startDate);
    const endDate = this.utilityService.formatDateOnlyForApi(row.endDate);
    if (!startDate || !endDate) {
      return true;
    }

    return baseline.amount !== Number(row.amount ?? 0)
      || baseline.startDate !== startDate
      || baseline.endDate !== endDate;
  }

  getRentHistoryChangedSaveOrderIndices(): number[] {
    return this.getRentHistorySaveOrderIndices()
      .filter(index => this.isRentHistoryRowChanged(index));
  }

  toRentHistoryDisplay(rentHistory: RentHistoryResponse): RentHistoryDisplay {
    return {
      rentHistoryId: rentHistory.rentHistoryId,
      reservationId: rentHistory.reservationId,
      amount: Number(rentHistory.amount ?? 0),
      startDate: this.parseDateOnly(rentHistory.startDate),
      endDate: this.parseDateOnly(rentHistory.endDate),
      modifiedOn: rentHistory.modifiedOn ?? null,
      modifiedByName: String(rentHistory.modifiedByName ?? '').trim() || null
    };
  }

  formatRentHistoryModifiedLabel(rentHistory: RentHistoryDisplay): string {
    const when = rentHistory.modifiedOn ? this.formatterService.formatDateString(rentHistory.modifiedOn) : '';
    const who = String(rentHistory.modifiedByName ?? '').trim();
    if (who && when) {
      return `${who} · ${when}`;
    }
    return who || when || '';
  }

  getRentChangeEffectiveDateForSave(): Date | null {
    const billingStart = this.getReservationBillingStartDate();
    const billingEnd = this.getReservationBillingEndDate();
    if (!billingStart || !billingEnd) {
      return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let candidate = today;
    if (candidate < billingStart) {
      candidate = billingStart;
    }
    if (candidate > billingEnd) {
      candidate = billingEnd;
    }
    return candidate;
  }

  getReservationBillingStartDate(): Date | null {
    return resolveBillingArrivalDate(
      this.parseDateOnly(this.form?.get('billingStartDate')?.value),
      this.parseDateOnly(this.form?.get('arrivalDate')?.value)
    );
  }

  getReservationBillingEndDate(): Date | null {
    return resolveBillingDepartureDate(
      this.parseDateOnly(this.form?.get('billingEndDate')?.value),
      this.parseDateOnly(this.form?.get('departureDate')?.value)
    );
  }

  updateRentHistoryField(
    index: number,
    field: keyof RentHistoryDisplay,
    value: RentHistoryDisplay[keyof RentHistoryDisplay]
  ): void {
    if (index < 0 || index >= this.rentHistories.length) {
      return;
    }
    this.rentHistories[index] = { ...this.rentHistories[index], [field]: value };
  }

  formatRentHistoryDateDisplay(date: Date | null | undefined): string {
    return this.formatRentHistoryDateForEdit(date);
  }

  formatRentHistoryDateForEdit(date: Date | null | undefined): string {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
      return '';
    }
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    return `${month}/${day}/${year}`;
  }

  getRentHistoryDateInputValue(
    rentHistory: RentHistoryDisplay,
    field: 'startDate' | 'endDate'
  ): string {
    const draft = field === 'startDate' ? rentHistory.startDateDraft : rentHistory.endDateDraft;
    if (draft != null) {
      return draft;
    }
    const date = field === 'startDate' ? rentHistory.startDate : rentHistory.endDate;
    return this.formatRentHistoryDateDisplay(date);
  }

  onRentHistoryDateInput(index: number, field: 'startDate' | 'endDate', event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = String(input.value || '')
      .replace(/[^\d/]/g, '')
      .replace(/\/{2,}/g, '/');
    input.value = sanitized;
    this.updateRentHistoryField(index, field === 'startDate' ? 'startDateDraft' : 'endDateDraft', sanitized);
    this.clearRentHistoryOverlapHighlights();
  }

  onRentHistoryDateFocus(event: Event, index: number, field: 'startDate' | 'endDate'): void {
    const input = event.target as HTMLInputElement;
    const row = this.rentHistories[index];
    if (!row) {
      return;
    }

    const currentDate = field === 'startDate' ? row.startDate : row.endDate;
    const draft = this.formatRentHistoryDateForEdit(currentDate);
    input.value = draft;
    this.updateRentHistoryField(index, field === 'startDate' ? 'startDateDraft' : 'endDateDraft', draft);
    input.select();
  }

  onRentHistoryDateBlur(event: Event, index: number, field: 'startDate' | 'endDate'): void {
    const input = event.target as HTMLInputElement;
    this.commitRentHistoryDateField(index, field, input.value, input);
  }

  onRentHistoryDateEnter(event: Event, index: number, field: 'startDate' | 'endDate'): void {
    event.preventDefault();
    const input = event.target as HTMLInputElement;
    this.commitRentHistoryDateField(index, field, input.value, input);
    input.blur();
  }

  commitRentHistoryDateField(
    index: number,
    field: 'startDate' | 'endDate',
    rawValue: string,
    input?: HTMLInputElement
  ): boolean {
    const row = this.rentHistories[index];
    if (!row) {
      return false;
    }

    const draftField = field === 'startDate' ? 'startDateDraft' : 'endDateDraft';
    const currentDate = field === 'startDate' ? row.startDate : row.endDate;
    const trimmed = String(rawValue || row[draftField] || '').trim();

    if (!trimmed) {
      if (input) {
        input.value = this.formatRentHistoryDateDisplay(currentDate);
      }
      this.rentHistories[index] = { ...row, [draftField]: null };
      this.markViewForCheck();
      return false;
    }

    const parsed = this.parseDateOnly(trimmed);
    if (!parsed) {
      this.toastr.error('Enter a valid date (MM/DD/YY).', CommonMessage.Error);
      if (input) {
        input.value = this.formatRentHistoryDateDisplay(currentDate);
      }
      this.rentHistories[index] = { ...row, [draftField]: null };
      this.markViewForCheck();
      return false;
    }

    const billingStart = this.getReservationBillingStartDate();
    const billingEnd = this.getReservationBillingEndDate();
    if (billingStart && billingEnd && (parsed < billingStart || parsed > billingEnd)) {
      this.toastr.error('Rent dates must fall within the reservation billing period.', CommonMessage.Error);
      if (input) {
        input.value = this.formatRentHistoryDateDisplay(currentDate);
      }
      this.rentHistories[index] = { ...row, [draftField]: null };
      this.markViewForCheck();
      return false;
    }

    const updatedRow: RentHistoryDisplay = {
      ...row,
      [field]: parsed,
      [draftField]: null
    };
    this.rentHistories[index] = updatedRow;

    if (input) {
      input.value = this.formatRentHistoryDateDisplay(parsed);
    }

    this.markViewForCheck();
    return true;
  }

  validateRentHistoryAmount(amount: number): boolean {
    if (amount <= 0) {
      this.toastr.error('Rent amount must be greater than zero.', CommonMessage.Error);
      return false;
    }
    return true;
  }

  getRentHistoryAmountInputValue(rentHistory: RentHistoryDisplay): string {
    if (rentHistory.amountDraft != null) {
      return rentHistory.amountDraft;
    }
    return this.formatRentHistoryAmountDisplay(rentHistory.amount);
  }

  formatRentHistoryAmountDisplay(amount: number | null | undefined): string {
    if (amount == null || amount === undefined || Number.isNaN(Number(amount))) {
      return this.formatterService.currencyUsd(0);
    }
    return this.formatterService.currencyUsd(Number(amount));
  }

  onRentHistoryAmountInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const trimmed = String(input.value || '').trim();
    const isNegative = trimmed.startsWith('-');
    let value = trimmed.replace(/[^0-9.]/g, '');
    const parts = value.split('.');
    if (parts.length > 2) {
      value = parts[0] + '.' + parts.slice(1).join('');
    }
    if (isNegative) {
      value = value ? `-${value}` : '-';
    }
    input.value = value;
    this.updateRentHistoryField(index, 'amountDraft', value);
  }

  onRentHistoryAmountFocus(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const row = this.rentHistories[index];
    const draft = row && row.amount != null && row.amount !== undefined
      ? Number(row.amount).toFixed(2)
      : '';
    input.value = draft;
    this.updateRentHistoryField(index, 'amountDraft', draft);
    input.select();
  }

  onRentHistoryAmountBlur(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const row = this.rentHistories[index];
    if (!row) {
      return;
    }

    const normalized = String(input.value || '').replace(/[$,\s]/g, '').trim();
    let numValue = parseFloat(normalized);
    if (!Number.isFinite(numValue)) {
      numValue = 0;
    }

    if (!this.validateRentHistoryAmount(numValue)) {
      input.value = this.formatRentHistoryAmountDisplay(row.amount);
      this.rentHistories[index] = { ...row, amountDraft: null };
      this.markViewForCheck();
      return;
    }

    const formattedValue = this.formatterService.currencyUsd(numValue);
    input.value = formattedValue;
    this.rentHistories[index] = {
      ...row,
      amount: numValue,
      amountDraft: null
    };
    this.markViewForCheck();
  }

  onRentHistoryAmountEnter(event: Event): void {
    event.preventDefault();
    (event.target as HTMLInputElement)?.blur();
  }

  getRentHistorySaveOrderIndices(): number[] {
    return this.rentHistories
      .map((row, index) => ({ index, row }))
      .sort((a, b) => {
        const aHasId = a.row.rentHistoryId != null;
        const bHasId = b.row.rentHistoryId != null;
        if (aHasId !== bHasId) {
          return aHasId ? -1 : 1;
        }

        const startDiff = (a.row.startDate?.getTime() ?? 0) - (b.row.startDate?.getTime() ?? 0);
        if (startDiff !== 0) {
          return startDiff;
        }

        return a.index - b.index;
      })
      .map(item => item.index);
  }

  markOverlappingRentHistoryRows(): boolean {
    const startDateHasOverlap = this.rentHistories.map(() => false);
    const endDateHasOverlap = this.rentHistories.map(() => false);

    for (let i = 0; i < this.rentHistories.length; i++) {
      for (let j = i + 1; j < this.rentHistories.length; j++) {
        const left = this.rentHistories[i];
        const right = this.rentHistories[j];
        if (!this.rentHistoryDatesOverlap(left, right) || !left.startDate || !left.endDate || !right.startDate || !right.endDate) {
          continue;
        }

        const overlapStart = Math.max(left.startDate.getTime(), right.startDate.getTime());
        const overlapEnd = Math.min(left.endDate.getTime(), right.endDate.getTime());
        this.markRentHistoryDateIfInOverlap(i, overlapStart, overlapEnd, startDateHasOverlap, endDateHasOverlap);
        this.markRentHistoryDateIfInOverlap(j, overlapStart, overlapEnd, startDateHasOverlap, endDateHasOverlap);
      }
    }

    this.rentHistories = this.rentHistories.map((row, index) => ({
      ...row,
      startDateHasOverlap: startDateHasOverlap[index],
      endDateHasOverlap: endDateHasOverlap[index]
    }));
    this.markViewForCheck();
    return startDateHasOverlap.some(Boolean) || endDateHasOverlap.some(Boolean);
  }

  markRentHistoryDateIfInOverlap(index: number, overlapStart: number, overlapEnd: number, startDateHasOverlap: boolean[], endDateHasOverlap: boolean[]): void {
    const row = this.rentHistories[index];
    if (row.startDate && row.startDate.getTime() >= overlapStart && row.startDate.getTime() <= overlapEnd) {
      startDateHasOverlap[index] = true;
    }
    if (row.endDate && row.endDate.getTime() >= overlapStart && row.endDate.getTime() <= overlapEnd) {
      endDateHasOverlap[index] = true;
    }
  }

  clearRentHistoryOverlapHighlights(): void {
    this.rentHistories = this.rentHistories.map(row => ({
      ...row,
      startDateHasOverlap: false,
      endDateHasOverlap: false
    }));
  }

  rentHistoryDatesOverlap(left: RentHistoryDisplay, right: RentHistoryDisplay): boolean {
    if (!left.startDate || !left.endDate || !right.startDate || !right.endDate) {
      return false;
    }

    return left.startDate.getTime() <= right.endDate.getTime() && right.startDate.getTime() <= left.endDate.getTime();
  }

  isRentHistoryOverlapError(err: HttpErrorResponse): boolean {
    return this.getRentHistoryErrorMessage(err).toLowerCase().includes('overlap');
  }

  validateRentHistoryRowsForSave(): boolean {
    const billingStart = this.getReservationBillingStartDate();
    const billingEnd = this.getReservationBillingEndDate();

    for (const row of this.rentHistories) {
      if (!row.startDate || !row.endDate) {
        this.toastr.error('Each rent history row requires a start date and end date.', CommonMessage.Error);
        return false;
      }

      if (row.startDate > row.endDate) {
        this.toastr.error('Rent start date must be on or before end date.', CommonMessage.Error);
        return false;
      }

      if (billingStart && billingEnd && (row.startDate < billingStart || row.endDate > billingEnd)) {
        this.toastr.error('Rent dates must fall within the reservation billing period.', CommonMessage.Error);
        return false;
      }
    }

    if (this.markOverlappingRentHistoryRows()) {
      this.toastr.error('Rent dates cannot overlap another rent history record for this reservation.', CommonMessage.Error);
      return false;
    }

    return true;
  }

  saveAllRentHistories(): void {
    if (this.isAddMode || !this.reservationId || this.rentHistories.length === 0) {
      return;
    }

    this.commitAllRentHistoryDrafts();

    for (const row of this.rentHistories) {
      if (!this.validateRentHistoryAmount(Number(row.amount ?? 0))) {
        return;
      }
    }

    if (!this.validateRentHistoryRowsForSave()) {
      return;
    }

    const changedIndices = this.getRentHistoryChangedSaveOrderIndices();
    if (changedIndices.length === 0) {
      this.toastr.info('No rent history changes to save.');
      return;
    }

    const saveRequests = changedIndices
      .map(index => this.buildRentHistorySaveRequest(index))
      .filter((request): request is NonNullable<typeof request> => request != null);

    if (saveRequests.length !== changedIndices.length) {
      this.toastr.error('Each changed rent history row requires a start date and end date.', CommonMessage.Error);
      return;
    }

    this.isSavingRentHistoryAction = true;
    changedIndices.forEach(index => {
      this.rentHistories[index].isSaving = true;
    });

    from(saveRequests).pipe(
      concatMap(request => {
        if (request.rentHistoryId) {
          return this.reservationService.updateRentHistory({
            rentHistoryId: request.rentHistoryId,
            reservationId: request.reservationId,
            amount: request.amount,
            startDate: request.startDate,
            endDate: request.endDate
          });
        }

        return this.reservationService.createRentHistory({
          reservationId: request.reservationId,
          amount: request.amount,
          startDate: request.startDate,
          endDate: request.endDate
        });
      }),
      toArray(),
      take(1),
      finalize(() => {
        this.isSavingRentHistoryAction = false;
        this.rentHistories.forEach(row => {
          row.isSaving = false;
        });
        this.markViewForCheck();
      })
    ).subscribe({
      next: () => {
        this.toastr.success('Rent history saved.', CommonMessage.Success);
        this.loadRentHistories();
      },
      error: (err: HttpErrorResponse) => {
        this.toastr.error(this.getRentHistoryErrorMessage(err), CommonMessage.Error);
        if (this.isRentHistoryOverlapError(err)) {
          this.markOverlappingRentHistoryRows();
        }
        this.markViewForCheck();
      }
    });
  }

  addRentHistoryRow(): void {
    if (this.isAddMode || !this.reservationId) {
      return;
    }

    this.rentHistories.push({
      rentHistoryId: null,
      reservationId: this.reservationId,
      amount: 0,
      startDate: null,
      endDate: null
    });
    this.markViewForCheck();
  }

  deleteRentHistoryRow(index: number): void {
    if (this.isAddMode || !this.reservationId) {
      return;
    }

    const row = this.rentHistories[index];
    if (!row) {
      return;
    }

    if (!row.rentHistoryId) {
      this.rentHistories.splice(index, 1);
      this.markViewForCheck();
      return;
    }

    row.isDeleting = true;
    this.reservationService.deleteRentHistory(row.rentHistoryId).pipe(take(1), finalize(() => {
      row.isDeleting = false;
      this.markViewForCheck();
    })).subscribe({
      next: () => {
        this.rentHistories.splice(index, 1);
        this.toastr.success('Rent history record deleted.', CommonMessage.Success);
        this.markViewForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.toastr.error(this.getRentHistoryErrorMessage(err), CommonMessage.Error);
      }
    });
  }

  commitAllRentHistoryDrafts(): void {
    this.rentHistories.forEach((row, index) => {
      this.commitRentHistoryAmountDraft(index);
      if (row.startDateDraft != null) {
        this.commitRentHistoryDateField(index, 'startDate', row.startDateDraft);
      }
      if (row.endDateDraft != null) {
        this.commitRentHistoryDateField(index, 'endDate', row.endDateDraft);
      }
    });
  }

  commitRentHistoryAmountDraft(index: number): void {
    const row = this.rentHistories[index];
    if (!row?.amountDraft) {
      return;
    }

    const normalized = String(row.amountDraft).replace(/[$,\s]/g, '').trim();
    let numValue = parseFloat(normalized);
    if (!Number.isFinite(numValue)) {
      numValue = 0;
    }

    this.rentHistories[index] = {
      ...row,
      amount: numValue,
      amountDraft: null
    };
  }

  buildRentHistorySaveRequest(index: number) {
    if (this.isAddMode || !this.reservationId) {
      return null;
    }

    const row = this.rentHistories[index];
    if (!row) {
      return null;
    }

    const startDate = this.utilityService.formatDateOnlyForApi(row.startDate);
    const endDate = this.utilityService.formatDateOnlyForApi(row.endDate);
    if (!startDate || !endDate) {
      this.toastr.error('Start and end dates are required.', CommonMessage.Error);
      return null;
    }

    return {
      rentHistoryId: row.rentHistoryId,
      reservationId: this.reservationId,
      amount: Number(row.amount ?? 0),
      startDate,
      endDate
    };
  }

  getRentHistoryErrorMessage(err: HttpErrorResponse): string {
    return typeof err.error === 'string'
      ? err.error
      : err.error?.message || err.error?.title || 'Unable to save rent history.';
  }

  initializeRentHistory(): void {
    if (this.isAddMode || !this.reservationId) {
      return;
    }
    const billingStart = this.getReservationBillingStartDate();
    const billingEnd = this.getReservationBillingEndDate();
    const startDate = this.utilityService.formatDateOnlyForApi(billingStart);
    const endDate = this.utilityService.formatDateOnlyForApi(billingEnd);
    const amount = parseFloat(String(this.form.get('billingRate')?.value ?? 0)) || 0;
    if (!startDate || !endDate) {
      this.toastr.error('Reservation billing dates are required.', CommonMessage.Error);
      return;
    }
    this.isSavingRentHistoryAction = true;
    this.reservationService.createRentHistory({
      reservationId: this.reservationId,
      amount,
      startDate,
      endDate
    }).pipe(take(1), finalize(() => {
      this.isSavingRentHistoryAction = false;
      this.markViewForCheck();
    })).subscribe({
      next: () => {
        this.toastr.success('Rent history initialized.', CommonMessage.Success);
        this.loadRentHistories();
      },
      error: (err: HttpErrorResponse) => {
        const message = typeof err.error === 'string'
          ? err.error
          : err.error?.message || err.error?.title || 'Unable to initialize rent history.';
        this.toastr.error(String(message), CommonMessage.Error);
      }
    });
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.clearCodePaletteTarget();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
