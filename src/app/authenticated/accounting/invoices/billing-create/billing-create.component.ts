import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Observable, Subject, filter, finalize, firstValueFrom, map, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../../app.routes';
import { CommonMessage } from '../../../../enums/common-message.enum';
import { MaterialModule } from '../../../../material.module';
import { FormatterService } from '../../../../services/formatter-service';
import { MappingService } from '../../../../services/mapping.service';
import { UtilityService } from '../../../../services/utility.service';
import { DocumentType } from '../../../documents/models/document.enum';
import { GenerateDocumentFromHtmlDto } from '../../../documents/models/document.model';
import { EmailType } from '../../../email/models/email.enum';
import { EmailCreateDraftService } from '../../../email/services/email-create-draft.service';
import { DocumentReloadService } from '../../../documents/services/document-reload.service';
import { AccountingOfficeResponse } from '../../../organizations/models/accounting-office.model';
import { OrganizationResponse } from '../../../organizations/models/organization.model';
import { AccountingOfficeService } from '../../../organizations/services/accounting-office.service';
import { OrganizationListService } from '../../../organizations/services/organization-list.service';
import { BaseDocumentComponent } from '../../../shared/base-document.component';
import { DocumentConfig, DownloadConfig, EmailConfig } from '../../../shared/models/base-document.model';
import { TransactionType } from '../../models/accounting-enum';
import { InvoiceResponse, LedgerLineResponse } from '../../models/invoice.model';
import { InvoiceService } from '../../services/invoice.service';
import { EmailHtmlResponse } from '../../../email/models/email-html.model';
import { EmailHtmlService } from '../../../email/services/email-html.service';
import { buildInvoiceEmailSubject } from '../../../email/utils/invoice-email-subject';
import { TitleBarSelectComponent } from '../../../shared/titlebar-select/titlebar-select.component';

@Component({
    standalone: true,
    selector: 'app-billing-create',
    imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule, TitleBarSelectComponent],
    templateUrl: './billing-create.component.html',
    styleUrls: ['./billing-create.component.scss']
})
export class BillingCreateComponent extends BaseDocumentComponent implements OnInit, OnDestroy, OnChanges {
  @Input() organizationId: string | null = null; 
  @Input() invoiceId: string | null = null;
  @Input() shellMode = false;
  @Output() backEvent = new EventEmitter<void>();
  @ViewChild('previewIframe') previewIframe?: ElementRef<HTMLIFrameElement>;

  private cdr = inject(ChangeDetectorRef);
  private accountingService = inject(InvoiceService);
  private fb = inject(FormBuilder);
  private utilityService = inject(UtilityService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private http = inject(HttpClient);
  private documentReloadService = inject(DocumentReloadService);
  private sanitizer = inject(DomSanitizer);
  private emailHtmlService = inject(EmailHtmlService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private organizationListService = inject(OrganizationListService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private emailCreateDraftService = inject(EmailCreateDraftService);

  override toastr: ToastrService; 
  form: FormGroup;
  organizations: OrganizationResponse[] = [];
  billingOrganization: OrganizationResponse | null = null;
  recipientOrganization: OrganizationResponse | null = null;
  selectedOrganizationId: string | null = null;
  
  orgLogo: string = '';
  accountingOfficeLogo: string = '';
  selectedAccountingOffice: AccountingOfficeResponse | null = null;
  clearBankAccountNo = '';
  accountingOffices: AccountingOfficeResponse[] = [];

  invoices: InvoiceResponse[] = [];
  availableInvoices: { value: InvoiceResponse, label: string }[] = [];
  selectedInvoice: InvoiceResponse | null = null;
  billingTemplateHtml = '';

  emailHtml: EmailHtmlResponse | null = null;
  previewIframeHtml: string = '';
  previewIframeStyles: string = '';
  safePreviewIframeHtml: SafeHtml = '';
  iframeKey: number = 0;
  isDownloading: boolean = false;
  isSubmitting: boolean = false;
  logoSourcesLoaded = { organizations: false, accountingOffice: false };
  accountingOfficeWatchStarted = false;
  recipientInvoiceSearchKey: string | null = null;

  isPageReady: boolean = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['organizations', 'emailHtml', 'billingHtml', 'accountingOffice', 'logo', 'previewHtml']));
  destroy$ = new Subject<void>();

  constructor() {
    super();
    this.form = this.buildForm();
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml('');
  }

  //#region Create Invoice Methods
  ngOnInit(): void {
    this.itemsToLoad$.pipe(filter(items => items.size === 0), take(1)).subscribe(() => {
      this.isPageReady = true;
      this.cdr.markForCheck();
    });

    this.route.queryParams.pipe(take(1)).subscribe((queryParams) => {
      const organizationIdParam = queryParams['organizationId'];
      if (organizationIdParam) {
        this.selectedOrganizationId = organizationIdParam;
      } else if (this.organizationId) {
        this.selectedOrganizationId = this.organizationId;
      }
      const invoiceIdParam = queryParams['invoiceId'];
      if (invoiceIdParam && this.invoiceId === null) {
        this.invoiceId = invoiceIdParam;
      }
      if (!this.invoiceId) {
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'previewHtml');
      }
      
      this.loadOrganizationsList();
      this.loadAccountingOffice();
      this.loadEmailHtml();
      
      this.http.get('assets/billing.html', { responseType: 'text' }).pipe(
        take(1),
        finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'billingHtml'))
      ).subscribe({
        next: (html: string) => {
          if (html) {
            this.billingTemplateHtml = html;
            this.form.patchValue({ invoice: html });
          }
        }
      });

      if (this.invoiceId !== null) {
        setTimeout(() => {
          this.selectInvoiceAfterDataLoad(this.invoiceId);
        }, 300);
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['organizationId']) {
      const newOrganizationId = changes['organizationId'].currentValue;
      if (newOrganizationId && newOrganizationId !== this.selectedOrganizationId) {
        this.selectedOrganizationId = newOrganizationId;
        if (this.organizations.length) {
          this.applyRecipientOrganization(newOrganizationId, false);
        }
      }
    }

    if (changes['invoiceId']) {
      const newInvoiceId = changes['invoiceId'].currentValue;
      if (newInvoiceId) {
        this.invoiceId = newInvoiceId;
        if (newInvoiceId !== (this.selectedInvoice?.invoiceId ?? null)) {
          this.selectInvoiceAfterDataLoad(newInvoiceId);
        }
      }
    }
  }

  async saveInvoice(): Promise<void> {
    if (!this.selectedInvoice) {
      this.toastr.warning('Please select an invoice to generate the invoice', 'Missing Selection');
      this.isSubmitting = false;
      return;
    }

    this.isSubmitting = true;
    try {
      await this.ensureAllDataLoaded();

      const invoiceHtml = this.form.get('invoice')?.value || '';
      if (!invoiceHtml || !String(invoiceHtml).trim()) {
        throw new Error('Invoice HTML template is empty');
      }

      this.clearBankAccountNo = await firstValueFrom(this.accountingOfficeService.resolveOfficeBankAccountNo(this.selectedAccountingOffice));
      const processedHtml = this.replacePlaceholders(invoiceHtml);
      const processed = this.documentHtmlService.processHtml(processedHtml, true);
      const htmlWithStyles = this.documentHtmlService.getPdfHtmlWithStyles(
        processed.processedHtml,
        processed.extractedStyles,
        { marginBottom: '0.25in' }
      );

      const fileName = this.utilityService.generateDocumentFileName(
        'invoice',
        this.billingOrganization?.name || this.selectedInvoice.officeName || 'Billing',
        this.selectedInvoice.invoiceCode || this.selectedInvoice.invoiceId || 'Invoice'
      );

      const generateDto: GenerateDocumentFromHtmlDto = {
        htmlContent: htmlWithStyles,
        organizationId: this.billingOrganization?.organizationId || '',
        officeId: this.selectedInvoice.officeId || 1,
        officeName: this.selectedInvoice.officeName || '',
        propertyId: null,
        reservationId: this.selectedInvoice.reservationId || this.recipientOrganization?.organizationId || null,
        documentTypeId: Number(DocumentType.Invoice),
        fileName: fileName
      };

      await firstValueFrom(this.documentService.generate(generateDto));
      this.toastr.success('Document generated successfully', 'Success');
      this.isSubmitting = false;
      this.iframeKey++;
      this.documentReloadService.triggerReload();
    } catch (err: any) {
      this.toastr.error('Document generation failed. ' + CommonMessage.TryAgain, CommonMessage.ServiceError);
      console.error('Document save error:', err);
      console.error('Document save error payload:', err?.error);
      console.error('Document save validation errors:', err?.error?.errors);
      console.error('Document save validation errors (json):', JSON.stringify(err?.error?.errors || {}, null, 2));
      this.isSubmitting = false;
      this.iframeKey++;
    }
  }

  async ensureAllDataLoaded(): Promise<void> {
    if (!this.billingOrganization && this.organizations.length > 0) {
      const currentUserOrganizationId = this.authService.getUser()?.organizationId || null;
      this.billingOrganization = currentUserOrganizationId
        ? this.organizations.find(o => o.organizationId === currentUserOrganizationId) || null
        : null;
    }
    if (this.billingOrganization && !this.orgLogo) {
       this.updateOrgLogo();
    }
  }
  //#endregion

  //#region Form Methods
  buildForm(): FormGroup {
    return this.fb.group({
      selectedOrganizationId: new FormControl(null),
      selectedInvoiceId: new FormControl({ value: null, disabled: true }),
      invoice: new FormControl('')
    });
  }
  //#endregion

  //#region Data Loading Methods
  applyOrganizationsFromCache(organizations: OrganizationResponse[]): void {
    this.organizations = (organizations || []).filter(o => o.isActive);
    const currentUserOrganizationId = this.authService.getUser()?.organizationId || null;
    this.billingOrganization = currentUserOrganizationId ? this.organizations.find(o => o.organizationId === currentUserOrganizationId) || null : null;
    this.updateOrgLogo();
    this.applyRecipientFromInvoice(this.selectedInvoice);

    const recipientOrganizationId = this.selectedOrganizationId || this.selectedInvoice?.reservationId || null;
    this.recipientOrganization = this.recipientOrganization
      || (recipientOrganizationId ? this.organizations.find(o => o.organizationId === recipientOrganizationId) || null : null);

    if (this.recipientOrganization) {
      this.selectedOrganizationId = this.recipientOrganization.organizationId;
      this.form.patchValue({ selectedOrganizationId: this.selectedOrganizationId }, { emitEvent: false });
      this.loadInvoicesForRecipientOrganization();
    } else if (this.invoiceId) {
      this.selectInvoiceAfterDataLoad(this.invoiceId);
    } else {
      this.form.patchValue({ selectedOrganizationId: this.selectedOrganizationId, selectedInvoiceId: null }, { emitEvent: false });
      this.form.get('selectedInvoiceId')?.disable();
    }

    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organizations');
    this.markLogoSourceLoaded('organizations');
  }

  loadOrganizationsList(): void {
    this.organizationListService.getOrganizations().pipe(takeUntil(this.destroy$)).subscribe(organizations => {
      if ((organizations || []).length === 0) {
        return;
      }
      this.applyOrganizationsFromCache(organizations);
    });
  }

  loadInvoicesForRecipientOrganization(): void {
    const recipientId = this.recipientOrganization?.organizationId ?? null;
    if (!recipientId) {
      this.invoices = [];
      this.availableInvoices = [];
      this.form.get('selectedInvoiceId')?.disable();
      return;
    }

    const officeIds = (this.accountingOffices || []).map(o => o.officeId).filter(id => id > 0);
    if (officeIds.length === 0) {
      if (this.invoiceId && this.selectedInvoice?.invoiceId !== this.invoiceId) {
        this.selectInvoiceAfterDataLoad(this.invoiceId);
      }
      return;
    }

    if (this.recipientInvoiceSearchKey === recipientId) {
      return;
    }
    this.recipientInvoiceSearchKey = recipientId;

    this.accountingService.searchInvoices({
      officeIds,
      reservationId: recipientId,
      includeInactive: true,
      includePaid: true
    }).pipe(take(1)).subscribe({
      next: (invoices: InvoiceResponse[]) => {
        if (this.recipientOrganization?.organizationId !== recipientId) {
          return;
        }
        this.invoices = (invoices || []).filter(inv => inv.reservationId === recipientId);
        this.availableInvoices = this.invoices.map(inv => ({
          value: inv,
          label: inv.invoiceCode || `Invoice ${inv.invoiceId}`
        }));

        if (this.invoices.length > 0) {
          this.form.get('selectedInvoiceId')?.enable();
        } else {
          this.form.get('selectedInvoiceId')?.disable();
        }

        const invoiceIdToOpen = this.invoiceId && this.invoices.some(i => i.invoiceId === this.invoiceId)
          ? this.invoiceId
          : (this.invoices[0]?.invoiceId ?? null);
        if (invoiceIdToOpen && this.selectedInvoice?.invoiceId !== invoiceIdToOpen) {
          this.onInvoiceSelected(invoiceIdToOpen);
        }
      },
      error: () => {
        if (this.recipientInvoiceSearchKey === recipientId) {
          this.recipientInvoiceSearchKey = null;
        }
        this.invoices = [];
        this.availableInvoices = [];
        this.form.get('selectedInvoiceId')?.disable();
      }
    });
  }

  applyRecipientFromInvoice(invoice: InvoiceResponse | null): void {
    const organizationId = invoice?.reservationId || this.selectedOrganizationId;
    if (!organizationId) {
      return;
    }

    const normalizedId = String(organizationId).toLowerCase();
    const recipient = (this.organizations || []).find(o => String(o.organizationId).toLowerCase() === normalizedId)
      || (invoice?.reservationCode
        ? (this.organizations || []).find(o => o.organizationCode === invoice.reservationCode) || null
        : null);

    if (!recipient) {
      return;
    }

    this.recipientOrganization = recipient;
    this.selectedOrganizationId = recipient.organizationId;
    this.form.patchValue({ selectedOrganizationId: recipient.organizationId }, { emitEvent: false });
    this.refreshPreview();
  }

  refreshPreview(): void {
    const template = this.billingTemplateHtml || this.form?.value?.invoice;
    if (!this.selectedInvoice || !template || !String(template).trim()) {
      return;
    }

    this.accountingOfficeService.resolveOfficeBankAccountNo(this.selectedAccountingOffice).pipe(take(1), takeUntil(this.destroy$)).subscribe(accountNo => {
      this.clearBankAccountNo = accountNo;
      this.processAndSetHtml(this.replacePlaceholders(template));
    });
  }

  loadInvoice(): void {
    if (!this.selectedInvoice?.invoiceId) {
      return;
    }

    this.accountingService.getInvoiceByGuid(this.selectedInvoice.invoiceId).pipe(take(1)).subscribe({
      next: (response: InvoiceResponse) => {
        this.selectedInvoice = response;
        this.applyRecipientFromInvoice(response);
        if (!this.selectedAccountingOffice) {
          this.loadAccountingOffice();
        }
        const formHtml = this.form.value.invoice;
        if (formHtml && formHtml.trim()) {
          this.refreshPreview();
        } else {
          this.loadInvoiceHtml();
        }
      },
      error: () => {
        this.clearPreview();
      }
    });
  }

  loadInvoiceHtml(): void {
    this.http.get('assets/billing.html', { responseType: 'text' }).pipe(take(1)).subscribe({
      next: (html: string) => {
        if (html) {
          this.billingTemplateHtml = html;
          this.form.patchValue({ invoice: html });
          if (this.selectedInvoice) {
            this.refreshPreview();
          }
        } else {
          this.clearPreview();
          this.toastr.warning('No billing HTML template found in assets.', 'No Template');
        }
      },
      error: () => {
        this.clearPreview();
      }
    });
  }

  loadEmailHtml(): void {
    this.emailHtmlService.getEmailHtml(this.selectedInvoice?.officeId ?? this.selectedAccountingOffice?.officeId ?? null).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emailHtml'); })).subscribe({
      next: (response: EmailHtmlResponse) => {
        this.emailHtml = this.mappingService.mapEmailHtml(response as any);
      },
      error: () => {
      }
    });
  }

  assignRemittanceOffice(offices: AccountingOfficeResponse[]): void {
    const list = offices || [];
    this.accountingOffices = list;
    this.selectedAccountingOffice =
      list.find(o => o.officeId === 1 && !!o.bankName) ||
      list.find(o => o.officeId === 1) ||
      list.find(o => !!o.bankName) ||
      list[0] ||
      null;
    this.updateAccountingOfficeLogo();
    this.refreshPreview();
  }

  loadAccountingOffice(): void {
    if (this.accountingOfficeWatchStarted) {
      return;
    }
    this.accountingOfficeWatchStarted = true;
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficeService.getAllAccountingOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.assignRemittanceOffice(offices);
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'accountingOffice');
          this.markLogoSourceLoaded('accountingOffice');
          if (this.recipientOrganization) {
            this.loadInvoicesForRecipientOrganization();
          }
        });
      },
      error: () => {
        this.accountingOfficeWatchStarted = false;
        this.selectedAccountingOffice = null;
        this.accountingOfficeLogo = '';
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'accountingOffice');
        this.markLogoSourceLoaded('accountingOffice');
      }
    });
  }

  markLogoSourceLoaded(source: 'organizations' | 'accountingOffice'): void {
    this.logoSourcesLoaded[source] = true;
    if (this.logoSourcesLoaded.organizations && this.logoSourcesLoaded.accountingOffice) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'logo');
    }
  }
  //#endregion

  //#region Logo Update Methods
  updateAccountingOfficeLogo(): void {
    if (this.selectedAccountingOffice?.fileDetails?.dataUrl) {
      this.accountingOfficeLogo = this.selectedAccountingOffice.fileDetails.dataUrl;
      return;
    }
    if (this.selectedAccountingOffice?.fileDetails?.file && this.selectedAccountingOffice?.fileDetails?.contentType) {
      this.accountingOfficeLogo = `data:${this.selectedAccountingOffice.fileDetails.contentType};base64,${this.selectedAccountingOffice.fileDetails.file}`;
      return;
    }
    this.accountingOfficeLogo = '';
  }

  updateOrgLogo(): void {
    if (this.billingOrganization?.fileDetails?.dataUrl) {
      this.orgLogo = this.billingOrganization.fileDetails.dataUrl;
    } else if (this.billingOrganization?.fileDetails?.file && this.billingOrganization?.fileDetails?.contentType) {
      this.orgLogo = `data:${this.billingOrganization.fileDetails.contentType};base64,${this.billingOrganization.fileDetails.file}`;
    } else {
      this.orgLogo = '';
    }
  }
  //#endregion

  //#region Form Response Methods
  applyRecipientOrganization(organizationId: string | null, resetInvoice: boolean): void {
    this.selectedOrganizationId = organizationId;
    this.form.patchValue({ selectedOrganizationId: organizationId }, { emitEvent: false });

    this.recipientOrganization = organizationId
      ? this.organizations.find(o => o.organizationId === organizationId) || null
      : null;

    if (resetInvoice) {
      this.invoiceId = null;
      this.selectedInvoice = null;
      this.availableInvoices = [];
      this.recipientInvoiceSearchKey = null;
      this.form.patchValue({ selectedInvoiceId: null }, { emitEvent: false });
      this.form.get('selectedInvoiceId')?.disable();
      this.clearPreview();
    }

    if (!this.recipientOrganization) {
      if (this.invoiceId) {
        this.selectInvoiceAfterDataLoad(this.invoiceId);
      }
      return;
    }

    this.loadInvoicesForRecipientOrganization();
  }

  onOrganizationSelected(organizationId: string | null): void {
    this.applyRecipientOrganization(organizationId, true);
  }

  onTitleBarOrganizationChange(value: string | number | null): void {
    this.onOrganizationSelected(value ? String(value) : null);
  }

  onInvoiceSelected(invoiceId: string | null): void {
    if (!invoiceId) {
      this.selectedInvoice = null;
      this.clearPreview();
      return;
    }

    const alreadyLoaded = this.invoiceId === invoiceId && this.selectedInvoice?.invoiceId === invoiceId;
    this.invoiceId = invoiceId;
    this.selectedInvoice = this.invoices.find(i => i.invoiceId === invoiceId) || null;
    if (!this.selectedInvoice) {
      this.selectInvoiceAfterDataLoad(invoiceId);
      return;
    }

    this.form.patchValue({ selectedInvoiceId: invoiceId }, { emitEvent: false });
    this.form.get('selectedInvoiceId')?.enable();
    if (alreadyLoaded) {
      return;
    }
    this.loadAccountingOffice();
    this.loadInvoice();
  }

  selectInvoiceAfterDataLoad(invoiceId: string): void {
    if (this.invoices.some(invoice => invoice.invoiceId === invoiceId)) {
      this.onInvoiceSelected(invoiceId);
      return;
    }

    this.accountingService.getInvoiceByGuid(invoiceId).pipe(take(1)).subscribe({
      next: (invoice) => {
        if (!this.invoices.some(existing => existing.invoiceId === invoice.invoiceId)) {
          this.invoices = [...this.invoices, invoice];
          this.availableInvoices = this.invoices.map(item => ({
            value: item,
            label: item.invoiceCode || `Invoice ${item.invoiceId}`
          }));
        }
        this.onInvoiceSelected(invoiceId);
      }
    });
  }

  get organizationTitleBarOptions(): { value: string, label: string }[] {
    return (this.organizations || []).map((organization) => ({
      value: organization.organizationId,
      label: organization.name || ''
    }));
  }

  get invoiceCodeDisplay(): string {
    return this.selectedInvoice?.invoiceCode || ' ';
  }
  //#endregion

  //#region Form Replacement Methods
  replacePlaceholders(html: string): string {
    let result = html;

    // Replace invoice placeholders
    if (this.selectedInvoice) {
      const selectedInvoiceAny = this.selectedInvoice as any;
      const resolvedStartDate = this.selectedInvoice.startDate || selectedInvoiceAny.invoiceStartDate || '';
      const resolvedEndDate = this.selectedInvoice.endDate || selectedInvoiceAny.invoiceEndDate || '';
      const resolvedInvoicePeriod =
        this.selectedInvoice.invoicePeriod ||
        selectedInvoiceAny.InvoicePeriod ||
        (
          resolvedStartDate && resolvedEndDate
            ? `${this.formatterService.formatDateString(resolvedStartDate)} - ${this.formatterService.formatDateString(resolvedEndDate)}`
            : ''
        );

      result = result.replace(/\{\{invoiceName\}\}/g, this.selectedInvoice.invoiceCode || '');
      result = result.replace(/\{\{invoiceDate\}\}/g, this.formatterService.formatDateString(this.selectedInvoice.invoiceDate) || '');
      result = result.replace(/\{\{invoiceDueDate\}\}/g, this.formatterService.formatDateString(this.selectedInvoice.dueDate) || '');
      result = result.replace(/\{\{InvoiceDueDate\}\}/g, this.formatterService.formatDateString(this.selectedInvoice.dueDate) || '');
      result = result.replace(/\{\{invoicePeriod\}\}/g, resolvedInvoicePeriod);
      result = result.replace(/\{\{InvoicePeriod\}\}/g, resolvedInvoicePeriod);
      result = result.replace(/\{\{startDate\}\}/g, resolvedStartDate ? this.formatterService.formatDateString(resolvedStartDate) : '');
      result = result.replace(/\{\{endDate\}\}/g, resolvedEndDate ? this.formatterService.formatDateString(resolvedEndDate) : '');
      result = result.replace(/\{\{totalAmount\}\}/g, this.formatterService.currency(this.selectedInvoice.totalAmount || 0));
      result = result.replace(/\{\{paidAmount\}\}/g, this.formatterService.currency(this.selectedInvoice.paidAmount || 0));
      result = result.replace(/\{\{totalDue\}\}/g, this.formatterService.currency((this.selectedInvoice.totalAmount || 0) - (this.selectedInvoice.paidAmount || 0)));
    }

    const companyName = this.recipientOrganization?.name || this.selectedInvoice?.responsibleParty || '';
    const companyCode = this.recipientOrganization?.organizationCode || this.selectedInvoice?.reservationCode || '';
    result = result.replace(/\{\{companyName\}\}/g, companyName);
    result = result.replace(/\{\{companyCode\}\}/g, companyCode);
    result = result.replace(/\{\{billingOrganizationName\}\}/g, this.billingOrganization?.name || '');
    result = result.replace(/\{\{contactName\}\}/g, this.recipientOrganization?.contactName || '');
    result = result.replace(/\{\{contactEmail\}\}/g, this.recipientOrganization?.contactEmail || '');
    result = result.replace(/\{\{contactPhone\}\}/g, this.formatterService.phoneNumber(this.recipientOrganization?.phone) || '');
    result = result.replace(/\{\{contactAddress1\}\}/g, this.recipientOrganization?.address1 || '');
    result = result.replace(/\{\{contactAddress2\}\}/g, this.recipientOrganization?.address2 || '');
    result = result.replace(/\{\{contactCity\}\}/g, this.recipientOrganization?.city || '');
    result = result.replace(/\{\{contactState\}\}/g, this.recipientOrganization?.state || '');
    result = result.replace(/\{\{contactZip\}\}/g, this.recipientOrganization?.zip || '');
    result = result.replace(/\{\{contactAddress\}\}/g, this.getOrganizationAddress() || '');

    // Preferred logo: accounting office first, then billing organization logo.
    const preferredLogoDataUrl = this.accountingOfficeLogo || this.orgLogo || '';
    if (preferredLogoDataUrl) {
      result = result.replace(/\{\{officeLogoBase64\}\}/g, preferredLogoDataUrl);
      result = result.replace(/\{\{orgLogoBase64\}\}/g, preferredLogoDataUrl);
    }

    // Remove logo image tags if no logo is available at all.
    if (!preferredLogoDataUrl) {
      result = result.replace(/<img[^>]*\{\{officeLogoBase64\}\}[^>]*\s*\/?>/gi, '');
      result = result.replace(/<img[^>]*\{\{orgLogoBase64\}\}[^>]*\s*\/?>/gi, '');
    }

    // Replace accounting office placeholders
    if (this.selectedAccountingOffice) {
      result = result.replace(/\{\{accountingOfficeName\}\}/g, this.selectedAccountingOffice.name || '');
      result = result.replace(/\{\{accountingOfficeAddress\}\}/g, this.selectedAccountingOffice.address1 || '');
      result = result.replace(/\{\{accountingOfficeCityStateZip\}\}/g, this.selectedAccountingOffice.city + ', ' + this.selectedAccountingOffice.state + ' ' + this.selectedAccountingOffice.zip|| '');
      result = result.replace(/\{\{accountingOfficeEmail\}\}/g, this.selectedAccountingOffice.email || '');
      result = result.replace(/\{\{accountingOfficePhone\}\}/g, this.formatterService.phoneNumber(this.selectedAccountingOffice.phone) || '');
      result = result.replace(/\{\{accountingOfficeWebsite\}\}/g, this.selectedAccountingOffice.website || '');
      result = result.replace(/\{\{accountingOfficeBank\}\}/g, this.selectedAccountingOffice.bankName || '');
      result = result.replace(/\{\{accountingOfficeBankRouting\}\}/g, this.selectedAccountingOffice.bankRouting || '');
      result = result.replace(/\{\{accountingOfficeBankAccount\}\}/g, this.clearBankAccountNo || this.selectedAccountingOffice.accountNo || '');
      result = result.replace(/\{\{accountingOfficeSwithCode\}\}/g, this.selectedAccountingOffice.bankSwiftCode || '');
      result = result.replace(/\{\{accountingOfficeBankAddress\}\}/g, this.selectedAccountingOffice.bankAddress || '');
      result = result.replace(/\{\{accountingOfficeBankPhone\}\}/g, this.formatterService.phoneNumber(this.selectedAccountingOffice.bankPhone) || '');
    }

    const ledgerLines = this.selectedInvoice?.ledgerLines || [];
    const paymentLines = ledgerLines.filter(line => line.transactionTypeId === TransactionType.Payment);
    const chargeLines = ledgerLines.filter(line => line.transactionTypeId !== TransactionType.Payment);
    const hasPayments = paymentLines.length > 0;
    result = result.replace(/\{\{chargeLedgerLineRows\}\}/g, this.generateLedgerLineRows(chargeLines));
    result = result.replace(/\{\{paymentLedgerLineRows\}\}/g, this.generateLedgerLineRows(paymentLines));
    result = result.replace(/\{\{totalCharges\}\}/g, this.formatterService.currency(chargeLines.reduce((sum, line) => sum + (line.amount || 0), 0)));
    result = result.replace(/\{\{totalPayments\}\}/g, this.formatterService.currency(paymentLines.reduce((sum, line) => sum + (line.amount || 0), 0)));
    result = result.replace(/\{\{totalChargesRowStyle\}\}/g, hasPayments ? '' : 'display: none;');
    result = result.replace(/\{\{balanceDueAfterChargesRowStyle\}\}/g, hasPayments ? 'display: none;' : '');
    result = result.replace(/\{\{paymentsSectionStyle\}\}/g, hasPayments ? '' : 'display: none;');

    // Replace any remaining placeholders with empty string
    result = result.replace(/\{\{[^}]+\}\}/g, '');

    return result;
  }

  generateLedgerLineRows(lines: LedgerLineResponse[]): string {
    return lines.map(line => {
      const date = this.formatterService.formatDateString(line.ledgerLineDate || this.selectedInvoice.invoiceDate) || '';
      const description = (line.description || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const amount = this.formatterService.currency(line.amount || 0);
      return `              <tr class="ledger-line-row">
                <td>${date}</td>
                <td>${description}</td>
                <td class="text-right">${amount}</td>
              </tr>`;
    }).join('\n');
  }

  getOrganizationAddress(): string {
    if (!this.recipientOrganization) return '';
      const address = this.recipientOrganization.address1 + ' ' + this.recipientOrganization.city + ', ' +  this.recipientOrganization.state + ' ' +   this.recipientOrganization.zip
      return address
  }

  //#endregion

  //#region Html Processing
  generatePreviewIframe(): void {
    if (!this.selectedInvoice) {
      this.clearPreview();
      return;
    }

    this.loadHtmlFiles().pipe(take(1)).subscribe({
      next: (htmlFiles) => {
        const selectedDocuments: string[] = [];

        if (htmlFiles.invoice) {
          selectedDocuments.push(htmlFiles.invoice);
        }

        if (selectedDocuments.length === 0) {
          this.clearPreview();
          return;
        }

        try {
          if (selectedDocuments.length === 1) {
            const processedHtml = this.replacePlaceholders(selectedDocuments[0]);
            this.processAndSetHtml(processedHtml);
            return;
          }

          let combinedHtml = this.replacePlaceholders(selectedDocuments[0]);

          const allExtractedStyles: string[] = [];
          const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;

          let match;
          styleRegex.lastIndex = 0;
          while ((match = styleRegex.exec(combinedHtml)) !== null) {
            if (match[1]) {
              let styleContent = match[1].trim();
              styleContent = styleContent.replace(/color:\s*#ccc\s*;/gi, 'color: #000 !important;');
              styleContent = styleContent.replace(/color:\s*#999\s*;/gi, 'color: #000 !important;');
              allExtractedStyles.push(styleContent);
            }
          }

          for (let i = 1; i < selectedDocuments.length; i++) {
            if (selectedDocuments[i]) {
              const processed = this.replacePlaceholders(selectedDocuments[i]);

              styleRegex.lastIndex = 0;
              while ((match = styleRegex.exec(processed)) !== null) {
                if (match[1]) {
                  let styleContent = match[1].trim();
                  styleContent = styleContent.replace(/color:\s*#ccc\s*;/gi, 'color: #000 !important;');
                  styleContent = styleContent.replace(/color:\s*#999\s*;/gi, 'color: #000 !important;');
                  allExtractedStyles.push(styleContent);
                }
              }
              
              const stripped = this.stripAndReplace(processed);
              combinedHtml += stripped;
            }
          }
          
          combinedHtml = combinedHtml.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

          if (allExtractedStyles.length > 0) {
            const combinedStyles = allExtractedStyles.join('\n\n');
            if (combinedHtml.includes('<head>')) {
              combinedHtml = combinedHtml.replace(/<head[^>]*>/i, `$&<style>${combinedStyles}</style>`);
            } else {
              if (combinedHtml.includes('<body>')) {
                combinedHtml = combinedHtml.replace(/<body[^>]*>/i, `<head><style>${combinedStyles}</style></head>$&`);
              } else {
                combinedHtml = `<head><style>${combinedStyles}</style></head>${combinedHtml}`;
              }
            }
          }

          this.processAndSetHtml(combinedHtml);
        } catch (error) {
          this.clearPreview();
        }
      },
      error: () => {
        this.clearPreview();
      }
    });
  }

  processAndSetHtml(html: string): void {
    const result = this.documentHtmlService.processHtml(html, true);
    this.previewIframeHtml = result.processedHtml;
    this.previewIframeStyles = result.extractedStyles;
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml(result.processedHtml);
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'previewHtml');
    this.iframeKey++;
  }

  clearPreview(): void {
    this.previewIframeHtml = '';
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml('');
    this.previewIframeStyles = '';
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'previewHtml');
  }

  stripAndReplace(html: string): string {
    return this.documentHtmlService.stripAndReplace(html);
  }

  loadHtmlFiles(): Observable<{ invoice: string}> {
    return this.http.get('assets/billing.html', { responseType: 'text' }).pipe(
      map(invoice => ({ invoice }))
    );
  }
  //#endregion

  //#region Abstract BaseDocumentComponent
  protected getDocumentConfig(): DocumentConfig {
    return {
      previewIframeHtml: this.previewIframeHtml,
      previewIframeStyles: this.previewIframeStyles,
      organizationId: this.billingOrganization?.organizationId || this.authService.getUser()?.organizationId || null,
      selectedOfficeId: this.selectedAccountingOffice?.officeId || this.selectedInvoice?.officeId || null,
      selectedOfficeName: this.selectedAccountingOffice?.name || this.selectedInvoice?.officeName || '',
      selectedReservationId: this.recipientOrganization?.organizationId || null,
      propertyId: null,
      contacts: [],
      isDownloading: this.isDownloading,
      printStyleOptions: { marginBottom: '0.25in' }
    };
  }

  protected setDownloading(value: boolean): void {
    this.isDownloading = value;
  }
 
  override async onDownload(): Promise<void> {
    if (!this.selectedInvoice) {
      this.toastr.warning('Please select an Invoice', 'No Invoice');
      return;
    }

    const invoiceCode = this.selectedInvoice.invoiceCode?.replace(/[^a-zA-Z0-9-]/g, '') || this.selectedInvoice.invoiceId;
    const dateStamp = this.utilityService.todayAsCalendarDateString();
    const fileName = `Invoice_${invoiceCode}_${dateStamp}.pdf`;

    const downloadConfig: DownloadConfig = {
      fileName: fileName,
      documentType: DocumentType.Invoice,
      noPreviewMessage: 'Please select an Invoice to generate the invoice',
      noSelectionMessage: 'Organization or Invoice not available'
    };

    await super.onDownload(downloadConfig);
  }

  override onPrint(): void {
    super.onPrint('Please select an Invoice to generate the invoice');
  }

  override async onEmail(): Promise<void> {
    if (!this.selectedInvoice || !this.previewIframeHtml) {
      this.toastr.warning('Please select an Invoice to generate the invoice', 'No Invoice');
      return;
    }

    const toEmail = this.recipientOrganization?.contactEmail || '';
    const toName = (this.recipientOrganization?.contactName || '').trim();
    const salutationName = toName.split(/\s+/)[0] || '';
    const currentUser = this.authService.getUser();
    const fromEmail = currentUser?.email || '';
    const fromName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    const accountingName = this.selectedAccountingOffice?.name;
    const accountingPhone = this.formatterService.phoneNumber(this.selectedAccountingOffice?.phone) || '';
    const plainTextContent = '';
    const invoiceCode = this.selectedInvoice?.invoiceCode?.replace(/[^a-zA-Z0-9-]/g, '') || this.selectedInvoice?.invoiceId || 'Invoice';
    const attachmentFileName = `Invoice_${invoiceCode}_${this.utilityService.todayAsCalendarDateString()}.pdf`;
    // Organization billing has no office preference, so the invoice number is always included.
    const emailSubject = buildInvoiceEmailSubject(
      this.billingOrganization?.name,
      this.selectedInvoice?.accountingPeriod || this.selectedInvoice?.invoiceDate,
      this.selectedInvoice?.invoiceCode
    );
    const emailTemplateHtml = this.emailHtml?.billing || '';
    const emailBodyHtml = emailTemplateHtml
      .replace(/\{\{salutationName\}\}/g, salutationName)
      .replace(/\{\{toName\}\}/g, salutationName)
      .replace(/\{\{contactName\}\}/g, salutationName)
      .replace(/\{\{fromName\}\}/g, fromName)
      .replace(/\{\{companyName\}\}/g, this.billingOrganization?.name || '')
      .replace(/\{\{accountingName\}\}/g, accountingName || '')
      .replace(/\{\{accountingPhone\}\}/g, accountingPhone || '');

    const emailConfig: EmailConfig = {
      subject: emailSubject,
      toEmail,
      toName,
      fromEmail,
      fromName,
      documentType: DocumentType.Invoice,
      emailType: EmailType.Invoice,
      plainTextContent,
      htmlContent: emailBodyHtml,
      fileDetails: {
        fileName: attachmentFileName,
        contentType: 'application/pdf',
        file: ''
      }
    };

    this.emailCreateDraftService.setDraft({
      emailConfig,
      documentConfig: this.getDocumentConfig(),
      returnUrl: this.router.url
    });

    this.router.navigateByUrl(RouterUrl.EmailCreate);
  }
    
  onPreviewIframeLoad(): void {
    this.injectStylesIntoIframe();
    this.resizePreviewIframeToContent();
  }

  resizePreviewIframeToContent(): void {
    if (!this.previewIframe?.nativeElement) {
      return;
    }

    const iframeElement = this.previewIframe.nativeElement;

    setTimeout(() => {
      const doc = iframeElement.contentDocument || iframeElement.contentWindow?.document;
      if (!doc?.body) {
        return;
      }

      const bodyHeight = doc.body.scrollHeight;
      const documentHeight = doc.documentElement?.scrollHeight || 0;
      const targetHeight = Math.max(bodyHeight, documentHeight, 500);
      iframeElement.style.height = `${targetHeight}px`;
    }, 0);
  }
  //#endregion

  //#region Utility Methods
  goBack(): void {
    if (this.shellMode) {
      this.backEvent.emit();
      return;
    }
    const queryParams = this.route.snapshot.queryParams;
    const returnTo = queryParams['returnTo'];
    
    const params: string[] = [];

    const invoiceId = this.selectedInvoice?.invoiceId || this.invoiceId;
    const organizationId = this.recipientOrganization?.organizationId || this.selectedOrganizationId;
    
    if (organizationId) {
      params.push(`organizationId=${organizationId}`);
    }
    if (invoiceId !== null && invoiceId !== undefined && invoiceId !== '') {
      params.push(`invoiceId=${invoiceId}`);
    }
    
    if (returnTo === 'accounting' || !returnTo) {
      const accountingUrl = params.length > 0 
        ? `${RouterUrl.AccountingList}?${params.join('&')}`
        : RouterUrl.AccountingList;
      this.router.navigateByUrl(accountingUrl);
    } else if (returnTo === 'billing') {
      this.router.navigateByUrl(RouterUrl.BillingList);
    } else {
      const accountingUrl = params.length > 0 
        ? `${RouterUrl.AccountingList}?${params.join('&')}`
        : RouterUrl.AccountingList;
      this.router.navigateByUrl(accountingUrl);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  } 
  //#endregion
}
