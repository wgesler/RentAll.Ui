import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { MappingService } from '../../../services/mapping.service';
import { AuthService } from '../../../services/auth.service';
import { skip, BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { EmailGetRequest, EmailListDisplay, EmailResponse } from '../models/email.model';
import { EmailService } from '../services/email.service';
import { EmailCreateDraftService } from '../services/email-create-draft.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { DocumentType } from '../../documents/models/document-enum';
import { OfficeResponse } from '../../organizations/models/office.model';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { ReservationCodeResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { UtilityService } from '../../../services/utility.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { EmailType, getEmailTypes } from '../models/email-enum';

@Component({
  selector: 'app-email-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, TitleBarSelectComponent, DataTableComponent],
  templateUrl: './email-list.component.html',
  styleUrl: './email-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmailListComponent implements OnInit, OnDestroy, OnChanges {

  @Input() hideHeader: boolean = false;
  @Input() hideFilters: boolean = false;
  @Input() source: 'property' | 'reservation' | 'invoice' | 'emails' | 'maintenance' | null = null;
  @Input() propertyId?: string;
  @Input() propertyCode: string | null = null;
  @Input() organizationId: string | null = null;
  @Input() officeId: number | null = null;
  @Input() companyId: string | null = null;
  @Input() reservationId: string | null = null;
  @Input() emailTypeId?: number;
  /** When set, keep only rows with this document type (e.g. Inspection). Rows without `documentTypeId` match if subject starts with "Inspection Issues". */
  @Input() filterDocumentTypeId?: number;
  @Input() activeOnly: boolean = false;
  @Input() emailSearchDateRange: { startDate: string | null; endDate: string | null } | null = null;
  @Input() reservations: ReservationCodeResponse[] = []; // Shared reservations list from parent (or loaded internally)
  @Output() companyIdChange = new EventEmitter<string | null>();
  @Output() officeIdChange = new EventEmitter<number | null>();
  @Output() reservationIdChange = new EventEmitter<string | null>();

  private emailService = inject(EmailService);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private router = inject(Router);
  private mappingService = inject(MappingService);
  private officeService = inject(OfficeService);
  private reservationService = inject(ReservationService);
  private utilityService = inject(UtilityService);
  private authService = inject(AuthService);
  private contactService = inject(ContactService);
  private toastr = inject(ToastrService);
  private globalSelectionService = inject(GlobalSelectionService);
  private cdr = inject(ChangeDetectorRef);
 
  globalOfficeId: number | null = null;
  emails: EmailListDisplay[] = [];
  allEmails: EmailListDisplay[] = [];

  offices: OfficeResponse[] = [];
  selectedOfficeId: number | null = null;
  availableReservations: { value: ReservationCodeResponse, label: string }[] = [];
  selectedReservationId: string | null = null;

  companyContacts: ContactResponse[] = [];
  availableCompanyContacts: { value: ContactResponse, label: string }[] = [];
  selectedCompanyContact: ContactResponse | null = null;
  selectedEmailTypeId: number | null = null;
  emailTypes: { value: number, label: string }[] = [];
  
  showOfficeDropdown = false;

  emailsDisplayedColumns: ColumnSet = {
    propertyCode: { displayAs: 'Property', maxWidth: '16ch', sortType: 'natural' },
    reservationCode: { displayAs: 'Reservation', maxWidth: '16ch', sortType: 'natural' },
    emailTypeName: { displayAs: 'Email Type', maxWidth: '20ch' },
    attachmentPath: { displayAs: 'Attachment', wrap: false, sort: false, maxWidth: '12ch', alignment: 'center' },
    subject: { displayAs: 'Subject', maxWidth: '50ch' },
    toEmail: { displayAs: 'To Email', maxWidth: '25ch' },
    fromEmail: { displayAs: 'From Email', maxWidth: '25ch' },
    createdOn: { displayAs: 'Sent', maxWidth: '35ch', alignment: 'center' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['emails', 'companies']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Email-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.organizationId = this.organizationId || this.authService.getUser()?.organizationId?.trim() || null;
    if (!this.source) {
      this.source = 'emails';
    }

    if (this.officeId !== null && this.officeId !== undefined) {
      this.selectedOfficeId = this.officeId;
    } else if (this.source === 'emails') {
      this.selectedOfficeId = this.globalOfficeId;
    }

    if (this.reservationId !== null && this.reservationId !== undefined && this.reservationId !== '') {
      this.selectedReservationId = this.reservationId;
    }

    this.loadOffices();
    this.initializeEmailTypes();

    if (this.source !== 'emails') {
      this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
        if (this.offices.length > 0 && (this.officeId === null || this.officeId === undefined)) {
          this.resolveOfficeScope(officeId, true);
        }
        this.markViewForCheck();
      });
    }
    this.loadCompanies();
    this.loadReservations();
    this.loadEmails();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Handle reservations input changes from parent
    if (changes['reservations'] && !changes['reservations'].firstChange) {
      if (this.reservations && this.reservations.length > 0) {
        this.filterReservations();
        this.applyFilters();
      }
    }
    
    if (changes['officeId']) {
      this.onTitleBarOfficeIdUpdate(changes['officeId'].currentValue);
    }

    if (changes['reservationId']) {
      this.onTitleBarReservationIdUpdate(changes['reservationId'].currentValue);
    }

    if (changes['companyId']) {
      const newCompanyId = changes['companyId'].currentValue;
      if (newCompanyId && this.companyContacts.length > 0) {
        this.selectedCompanyContact = this.companyContacts.find(c =>
          c.contactId === newCompanyId &&
          (!this.selectedOfficeId || c.officeId === this.selectedOfficeId)
        ) || null;
      } else {
        this.selectedCompanyContact = null;
      }
      this.filterReservations();
      this.applyFilters();
    }

    if (changes['activeOnly'] && !changes['activeOnly'].firstChange) {
      this.applyFilters();
    }

    if (changes['propertyId'] && !changes['propertyId'].firstChange) {
      this.applyFilters();
    }

    if (changes['filterDocumentTypeId']) {
      this.applyFilters();
    }

    if (this.source === 'emails' && changes['emailSearchDateRange']) {
      const range = changes['emailSearchDateRange'].currentValue as { startDate: string | null; endDate: string | null } | null;
      if (range?.startDate && range?.endDate) {
        this.refreshEmailsForCurrentScope();
      }
    }

    if (this.source === 'emails' && changes['propertyId'] && !changes['propertyId'].firstChange) {
      this.refreshEmailsForCurrentScope();
    }
  }

  //#region Title Bar Updates
  onTitleBarOfficeIdUpdate(officeId: number | null): void {
    this.selectedOfficeId = officeId;
    this.filterCompanies();
    this.filterReservations();
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }
    this.applyFilters();
  }

  onTitleBarReservationIdUpdate(reservationId: string | null): void {
    this.selectedReservationId = reservationId;
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }
    this.applyFilters();
  }

  resolveOfficeScope(officeId: number | null, emitChange: boolean): void {
    this.selectedOfficeId = this.offices.length > 0
      ? this.utilityService.resolveSelectedOfficeById(this.offices, officeId)?.officeId ?? officeId ?? null
      : officeId ?? null;
    if (emitChange) {
      this.officeIdChange.emit(this.selectedOfficeId);
    }
    this.filterCompanies();
    this.filterReservations();
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }
    this.applyFilters();
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId || '').pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.allEmails = this.mappingService.mapEmailOfficeNames(this.allEmails, this.offices);
          if (this.source === 'emails') {
            // Shell owns the office dropdown; still need office ids for dated search (All Offices).
            if (this.usesServerSearchCriteria()) {
              this.refreshEmailsForCurrentScope();
            } else {
              this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emails');
            }
            this.markViewForCheck();
            return;
          }
          this.globalSelectionService.getOfficeUiState$(this.offices, { explicitOfficeId: this.officeId, useGlobalSelection: this.source !== 'invoice', disableSingleOfficeRule: this.source === 'invoice' }).pipe(take(1)).subscribe({
            next: uiState => {
              this.showOfficeDropdown = uiState.showOfficeDropdown;
              this.resolveOfficeScope(uiState.selectedOfficeId, this.officeId === null || this.officeId === undefined);
              this.markViewForCheck();
            }
          });
          this.markViewForCheck();
        });
      },
      error: () => {
        this.offices = [];
        this.showOfficeDropdown = false;
        if (this.source !== 'emails') {
          this.resolveOfficeScope(null, false);
        }
        if (this.usesServerSearchCriteria()) {
          // Dated search waits on offices; they failed, so stop waiting.
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emails');
        }
        this.markViewForCheck();
      }
    });
  }

  loadEmails(): void {
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }

    this.utilityService.addLoadItem(this.itemsToLoad$, 'emails');
    this.emailService.getEmails().pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emails');
      this.markViewForCheck();
    })).subscribe({
      next: (emails) => {
        this.allEmails = this.mappingService.mapEmailListDisplays(emails || []);
        this.allEmails = this.mappingService.mapEmailOfficeNames(this.allEmails, this.offices);
        this.applyFilters();
        this.isServiceError = false;
        this.markViewForCheck();
      },
      error: () => {
        this.allEmails = [];
        this.emails = [];
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }

  refreshEmailsForCurrentScope(): void {
    if (!this.usesServerSearchCriteria()) {
      this.loadEmails();
      return;
    }

    const officeIds = this.resolveOfficeIdsForSearch();
    if (officeIds.length === 0) {
      // Offices may still be loading — keep 'emails' in itemsToLoad so the spinner stays honest.
      this.markViewForCheck();
      return;
    }

    this.utilityService.addLoadItem(this.itemsToLoad$, 'emails');
    this.emailService.searchEmails(this.buildEmailSearchRequest(officeIds)).pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emails');
      this.markViewForCheck();
    })).subscribe({
      next: emails => {
        this.allEmails = this.mappingService.mapEmailListDisplays(emails || []);
        this.allEmails = this.mappingService.mapEmailOfficeNames(this.allEmails, this.offices);
        this.applyFilters();
        this.isServiceError = false;
        this.markViewForCheck();
      },
      error: () => {
        this.allEmails = [];
        this.emails = [];
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }

  loadReservations(): void {
    this.reservationService.ensureReservationCodesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.reservationService.getAllReservationCodes().pipe(takeUntil(this.destroy$)).subscribe({
          next: reservations => {
            this.reservations = reservations || [];
            this.filterReservations();
            if (this.usesServerSearchCriteria()) {
              this.refreshEmailsForCurrentScope();
            } else {
              this.applyFilters();
            }
            this.markViewForCheck();
          },
          error: () => {
            this.reservations = [];
            this.availableReservations = [];
            this.markViewForCheck();
          }
        });
      },
      error: () => {
        this.reservations = [];
        this.availableReservations = [];
        this.markViewForCheck();
      }
    });
  }

  loadCompanies(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.contactService.getAllCompanyContacts().pipe(takeUntil(this.destroy$)).subscribe(contacts => {
          this.companyContacts = contacts || [];
          this.filterCompanies();
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'companies');
          this.markViewForCheck();
        });
      },
      error: () => {
        this.companyContacts = [];
        this.availableCompanyContacts = [];
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'companies');
        this.markViewForCheck();
      }
    });
  }

  //#endregion

  //#region Form Response Methods
  onOfficeChange(): void {
    this.officeIdChange.emit(this.selectedOfficeId);
    this.filterCompanies();
    this.filterReservations();
    this.selectedReservationId = null;
    this.reservationIdChange.emit(this.selectedReservationId);
    this.applyFilters();
  }

  onCompanyChange(): void {
    this.companyIdChange.emit(this.selectedCompanyContact?.contactId || null);
    this.filterReservations();
    this.selectedReservationId = null;
    this.reservationIdChange.emit(this.selectedReservationId);
    this.applyFilters();
  }

  onReservationChange(): void {
    this.reservationIdChange.emit(this.selectedReservationId);
    this.applyFilters();
  }

  get officeOptions(): { value: number, label: string }[] {
    return this.offices.map(office => ({
      value: office.officeId,
      label: office.name
    }));
  }

  get companyOptions(): { value: string, label: string }[] {
    return this.availableCompanyContacts.map(company => ({
      value: company.value.contactId,
      label: company.label
    }));
  }

  get selectedCompanyContactId(): string | null {
    return this.selectedCompanyContact?.contactId ?? null;
  }

  get reservationOptions(): { value: string, label: string }[] {
    return this.availableReservations.map(reservation => ({
      value: reservation.value.reservationId,
      label: reservation.label
    }));
  }

  onOfficeDropdownChange(value: string | number | null): void {
    this.selectedOfficeId = value == null || value === '' ? null : Number(value);
    this.onOfficeChange();
  }

  onCompanyDropdownChange(value: string | number | null): void {
    const contactId = value == null || value === '' ? null : String(value);
    this.selectedCompanyContact = contactId
      ? this.companyContacts.find(contact => contact.contactId === contactId) || null
      : null;
    this.onCompanyChange();
  }

  onReservationDropdownChange(value: string | number | null): void {
    this.selectedReservationId = value == null || value === '' ? null : String(value);
    this.onReservationChange();
  }

  onEmailTypeDropdownChange(value: string | number | null): void {
    this.selectedEmailTypeId = value == null || value === '' ? null : Number(value);
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }
    this.applyFilters();
  }

  filterReservations(): void {
    if (this.source !== 'emails' && this.source !== 'property' && this.source !== 'reservation' && this.source !== 'invoice' && this.source !== 'maintenance') {
      this.availableReservations = [];
      return;
    }

    if (!this.selectedOfficeId) {
      let allReservations = [...this.reservations];
      if ((this.source === 'property' || this.source === 'reservation' || this.source === 'maintenance') && this.propertyId) {
        allReservations = allReservations.filter(r => r.propertyId === this.propertyId);
      }
      if (this.source === 'invoice' && this.selectedCompanyContact?.contactId) {
        const selectedContactId = this.selectedCompanyContact.contactId;
        allReservations = allReservations.filter(r => {
          const reservationAny = r as ReservationCodeResponse & { entityId?: string | null; EntityId?: string | null; contactId?: string };
          const reservationEntityId = reservationAny.entityId ?? reservationAny.EntityId ?? reservationAny.contactId ?? null;
          return reservationEntityId === selectedContactId;
        });
      }
      this.availableReservations = allReservations.map(r => ({
        value: r,
        label: this.utilityService.getReservationDropdownLabel(r, this.companyContacts.find(c => c.contactId === r.contactId) ?? null)
      }));
      return;
    }

    const filteredReservations = this.reservations.filter(r => r.officeId === this.selectedOfficeId);
    const propertyFilteredReservations = ((this.source === 'property' || this.source === 'reservation' || this.source === 'maintenance') && this.propertyId)
      ? filteredReservations.filter(r => r.propertyId === this.propertyId)
      : filteredReservations;
    const companyFilteredReservations = (this.source === 'invoice' && this.selectedCompanyContact?.contactId)
      ? propertyFilteredReservations.filter(r => {
          const reservationAny = r as ReservationCodeResponse & { entityId?: string | null; EntityId?: string | null; contactId?: string };
          const reservationEntityId = reservationAny.entityId ?? reservationAny.EntityId ?? reservationAny.contactId ?? null;
          return reservationEntityId === this.selectedCompanyContact!.contactId;
        })
      : propertyFilteredReservations;
    this.availableReservations = companyFilteredReservations.map(r => ({
      value: r,
      label: this.utilityService.getReservationDropdownLabel(r, this.companyContacts.find(c => c.contactId === r.contactId) ?? null)
    }));

    if (this.selectedReservationId && !companyFilteredReservations.some(r => r.reservationId === this.selectedReservationId)) {
      this.selectedReservationId = null;
      this.reservationIdChange.emit(null);
    }
  }

  filterCompanies(): void {
    const filtered = this.selectedOfficeId
      ? this.companyContacts.filter(c => c.officeId === this.selectedOfficeId && c.isActive)
      : this.companyContacts.filter(c => c.isActive);

    this.availableCompanyContacts = filtered.map(c => ({
      value: c,
      label: this.utilityService.getCompanyDropdownLabel(c)
    }));

    if (this.selectedCompanyContact && !filtered.some(c => c.contactId === this.selectedCompanyContact?.contactId)) {
      this.selectedCompanyContact = null;
      this.companyIdChange.emit(null);
    }

    if (this.companyId && !this.selectedCompanyContact) {
      const matching = filtered.find(c => c.contactId === this.companyId) || null;
      if (matching) {
        this.selectedCompanyContact = matching;
      }
    }
  }

  initializeEmailTypes(): void {
    this.emailTypes = getEmailTypes();
  }

  applyFilters(): void {
    let filtered = [...this.allEmails];

    // Keep alerts on the sidebar Emails page only; hide them in shell-embedded email tabs.
    if (this.source !== 'emails') {
      filtered = filtered.filter(email => email.emailTypeId !== EmailType.Alert);
    }

    const serverSearch = this.usesServerSearchCriteria();

    if (!serverSearch && this.source !== 'reservation' && this.selectedOfficeId !== null && this.selectedOfficeId !== undefined) {
      filtered = filtered.filter(email => email.officeId === String(this.selectedOfficeId));
    }

    const reservationIdToFilter = this.selectedReservationId || this.reservationId || null;
    const propertyIdToFilter = this.propertyId || null;
    const useShellScopeFilter = this.source === 'reservation' || this.source === 'property' || this.source === 'maintenance' || this.source === 'invoice';
    if (!serverSearch) {
      if (useShellScopeFilter) {
        if (reservationIdToFilter) {
          filtered = filtered.filter(email => email.reservationId === reservationIdToFilter);
        } else if (propertyIdToFilter) {
          filtered = filtered.filter(email => email.propertyId === propertyIdToFilter);
        }
      } else if (this.source === 'emails' && this.selectedReservationId !== null && this.selectedReservationId !== undefined && this.selectedReservationId !== '') {
        filtered = filtered.filter(email => email.reservationId === this.selectedReservationId);
      }
    }

    const emailTypeToFilter = this.selectedEmailTypeId ?? this.emailTypeId;
    if (!serverSearch && emailTypeToFilter !== null && emailTypeToFilter !== undefined) {
      filtered = filtered.filter(email => email.emailTypeId === emailTypeToFilter);
    }

    if (this.filterDocumentTypeId !== null && this.filterDocumentTypeId !== undefined) {
      filtered = filtered.filter(email => this.emailMatchesDocumentTypeFilter(email));
    }

    const activeReservationsOnly = this.activeOnly;
    if (activeReservationsOnly && this.reservations && this.reservations.length > 0) {
      const activeReservationIds = new Set(
        this.reservations
          .filter(r => r.isActive)
          .map(r => r.reservationId)
      );
      filtered = filtered.filter(email => !email.reservationId || activeReservationIds.has(email.reservationId));
    }

    this.emails = filtered;
  }

  reload(): void {
    if (this.usesServerSearchCriteria()) {
      this.refreshEmailsForCurrentScope();
      return;
    }
    this.loadEmails();
  }

  openEmailAttachment(email: EmailListDisplay): void {
    const documentId = (email?.documentId || '').trim();
    if (!documentId) {
      this.toastr.warning('No document is linked to this attachment.', CommonMessage.Error);
      return;
    }

    const reservationId = this.reservationId || email.reservationId || null;
    const queryParams = this.source === 'reservation' && reservationId
      ? {
          returnTo: 'reservationTab',
          tab: 'emails',
          reservationId,
          ...(this.propertyId ? { propertyId: this.propertyId } : {}),
          ...(this.selectedOfficeId != null ? { officeId: String(this.selectedOfficeId) } : {})
        }
      : { returnTo: 'email' };

    this.router.navigate([RouterUrl.replaceTokens(RouterUrl.DocumentView, [documentId])], { queryParams });
  }

  viewEmail(email: EmailListDisplay): void {
    const emailId = (email?.emailId || '').trim();
    if (!emailId) {
      return;
    }

    this.emailService.getEmailByGuid(emailId).pipe(take(1)).subscribe({
      next: fullEmail => {
        this.openSentEmailInCreateTemplate(fullEmail);
        this.markViewForCheck();
      },
      error: () => {
        this.toastr.error('The email could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error);
        this.markViewForCheck();
      }
    });
  }

  openSentEmailInCreateTemplate(email: EmailResponse): void {
    const to = (email.toRecipients || [])[0];
    const from = email.fromRecipient;
    const attachmentName = (email.attachmentName || '').trim();

    this.emailCreateDraftService.setDraft({
      viewOnly: true,
      returnUrl: this.router.url,
      attachmentDocumentId: email.documentId ?? email.attachmentDocumentId ?? null,
      emailConfig: {
        subject: email.subject || '',
        toEmail: to?.email || email.toEmail || '',
        toName: to?.name || email.toName || '',
        fromEmail: from?.email || email.fromEmail || '',
        fromName: from?.name || email.fromName || '',
        ccEmails: (email.ccRecipients || []).map(recipient => recipient.email).filter(address => !!address),
        bccEmails: (email.bccRecipients || []).map(recipient => recipient.email).filter(address => !!address),
        documentType: DocumentType.Other,
        emailType: Number(email.emailTypeId ?? EmailType.Other),
        plainTextContent: email.plainTextContent || '',
        htmlContent: email.htmlContent || '',
        fileDetails: attachmentName
          ? { fileName: attachmentName, contentType: '', file: '' }
          : null
      },
      documentConfig: {
        previewIframeHtml: ' ',
        previewIframeStyles: '',
        organizationId: email.organizationId || this.organizationId || this.authService.getUser()?.organizationId || null,
        selectedOfficeId: email.officeId ?? this.selectedOfficeId ?? this.officeId ?? null,
        selectedReservationId: email.reservationId ?? this.reservationId ?? null,
        propertyId: email.propertyId ?? this.propertyId ?? null,
        isDownloading: false
      }
    });

    void this.router.navigateByUrl(RouterUrl.EmailCreate);
  }

  deleteEmail(email: EmailListDisplay): void {
    this.emailService.deleteEmail(email.emailId).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Email deleted successfully', CommonMessage.Success);
        this.allEmails = this.allEmails.filter(e => e.emailId !== email.emailId);
        this.applyFilters();
        this.markViewForCheck();
      },
      error: () => {
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }
  //#endregion

  //#region Search Methods
   emailMatchesDocumentTypeFilter(email: EmailListDisplay): boolean {
    const want = this.filterDocumentTypeId;
    if (want === null || want === undefined) {
      return true;
    }
    const rowDt = email.documentTypeId;
    if (rowDt === want) {
      return true;
    }
    if (rowDt === undefined || rowDt === null || Number.isNaN(Number(rowDt))) {
      return (email.subject || '').trim().startsWith('Inspection Issues');
    }
    return false;
  }

  usesServerSearchCriteria(): boolean {
    return this.source === 'emails'
      && !!(this.emailSearchDateRange?.startDate && this.emailSearchDateRange?.endDate);
  }

  resolveOfficeIdsForSearch(): number[] {
    const scopedOfficeId = this.officeId ?? this.selectedOfficeId;
    if (scopedOfficeId != null) {
      return [scopedOfficeId];
    }
    const fromOffices = (this.offices || []).map(office => office.officeId).filter(id => id > 0);
    if (fromOffices.length > 0) {
      return fromOffices;
    }
    return [...new Set((this.reservations || []).map(reservation => reservation.officeId).filter(id => id > 0))];
  }

  buildEmailSearchRequest(officeIds: number[]): EmailGetRequest {
    const reservationId = this.reservationId || this.selectedReservationId || null;
    const emailTypeToFilter = this.selectedEmailTypeId ?? this.emailTypeId;
    return {
      officeIds,
      propertyId: this.propertyId ?? null,
      reservationId,
      emailTypeIds: emailTypeToFilter != null ? String(emailTypeToFilter) : null,
      startDate: this.emailSearchDateRange?.startDate ?? null,
      endDate: this.emailSearchDateRange?.endDate ?? null
    };
  }

  get emailTypeOptions(): { value: number, label: string }[] {
    return this.emailTypes;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
