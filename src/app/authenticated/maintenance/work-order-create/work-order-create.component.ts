import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, catchError, filter, finalize, firstValueFrom, forkJoin, of, switchMap, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { PdfThumbnailService } from '../../../services/pdf-thumbnail.service';
import { UtilityService } from '../../../services/utility.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { ContactService } from '../../contacts/services/contact.service';
import { DocumentType } from '../../documents/models/document-enum';
import { GenerateDocumentFromHtmlDto } from '../../documents/models/document.model';
import { DocumentReloadService } from '../../documents/services/document-reload.service';
import { EmailType } from '../../email/models/email-enum';
import { EmailCreateDraftService } from '../../email/services/email-create-draft.service';
import { EmailHtmlResponse } from '../../email/models/email-html.model';
import { EmailHtmlService } from '../../email/services/email-html.service';
import { WorkOrderType } from '../models/maintenance-enums';
import { ReceiptResponse, Split } from '../models/receipt.model';
import { WorkOrderItemResponse, WorkOrderResponse } from '../models/work-order.model';
import { ReceiptService } from '../services/receipt.service';
import { WorkOrderService } from '../services/work-order.service';
import { BaseDocumentComponent } from '../../shared/base-document.component';
import { DocumentConfig, DownloadConfig, EmailConfig } from '../../shared/models/base-document.model';
import { PropertyResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { ReservationResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { OrganizationResponse } from '../../organizations/models/organization.model';
import { OrganizationService } from '../../organizations/services/organization.service';
import { getBillingMethod } from '../../reservations/models/reservation-enum';

@Component({
  standalone: true,
  selector: 'app-work-order-create',
  imports: [CommonModule, MaterialModule],
  templateUrl: './work-order-create.component.html',
  styleUrl: './work-order-create.component.scss'
})
export class WorkOrderCreateComponent extends BaseDocumentComponent implements OnInit, OnChanges, OnDestroy {

  @Input() shellMode = false;
  @Input() workOrderIdInput: string | null = null;
  @Input() propertyIdInput: string | null = null;
  @Input() reservationIdInput: string | null = null;
  @Output() backEvent = new EventEmitter<void>();

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private workOrderService = inject(WorkOrderService);
  private propertyService = inject(PropertyService);
  private reservationService = inject(ReservationService);
  private contactService = inject(ContactService);
  private receiptService = inject(ReceiptService);
  private pdfThumbnailService = inject(PdfThumbnailService);
  private emailHtmlService = inject(EmailHtmlService);
  private http = inject(HttpClient);
  private formatter = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private sanitizer = inject(DomSanitizer);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private documentReloadService = inject(DocumentReloadService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private organizationService = inject(OrganizationService);
  private formatterService = inject(FormatterService);
  private cdr = inject(ChangeDetectorRef);

  override toastr: ToastrService;

  workOrderId: string | null = null;
  propertyId: string | null = null;
  reservationId: string | null = null;
  returnTo: string | null = null;

  templateHtml = '';
  previewIframeHtml = '';
  previewIframeStyles = '';
  safePreviewIframeHtml: SafeHtml = '';
  iframeKey = 0;
  isDownloading = false;
  isSubmitting = false;
  organizationId = '';

  workOrder: WorkOrderResponse | null = null;
  property: PropertyResponse | null = null;
  selectedReservation: ReservationResponse | null = null;
  selectedContact: ContactResponse | null = null;
  contacts: ContactResponse[] = [];

  propertyReceipts: ReceiptResponse[] = [];
  receiptPdfPagesById = new Map<string, string[]>();
  emailHtml: EmailHtmlResponse | null = null;
  accountingOffices: AccountingOfficeResponse[] = [];
  selectedAccountingOffice: AccountingOfficeResponse | null = null;
  accountingOfficeLogo = '';
  organization: OrganizationResponse | null = null;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['reservation', 'property', 'emailHtml', 'workOrder', 'previewHtml', 'template', 'propertyReceipts', 'organization']));
  destroy$ = new Subject<void>();

  constructor() {
    super();
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml('');
  }

  //#region Work Order Create
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() || '';

    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.itemsToLoad$.pipe(
      filter(items => items.size === 1 && items.has('previewHtml')),
      take(1),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.syncAccountingOfficeFromLists();
      this.loadClientPartyData();
      this.tryGeneratePreview();
    });

    if (this.shellMode) {
      this.applyShellInputs();
    } else {
      this.applyRouteParams(this.route.snapshot.queryParamMap);
    }

    this.initializeWorkOrderPreview();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.shellMode) {
      return;
    }

    if (changes['workOrderIdInput'] || changes['propertyIdInput'] || changes['reservationIdInput']) {
      this.applyShellInputs();
      if (this.workOrderId) {
        this.initializeWorkOrderPreview();
      }
    }
  }

applyShellInputs(): void {
    this.workOrderId = (this.workOrderIdInput || '').trim() || null;
    this.propertyId = (this.propertyIdInput || '').trim() || null;
    this.reservationId = (this.reservationIdInput || '').trim() || null;
    this.returnTo = 'work-order';
  }

initializeWorkOrderPreview(): void {
    if (!this.workOrderId) {
      this.toastr.error('Please select a work order.', 'No Work Order');
      this.utilityService.setLoadItems(this.itemsToLoad$, []);
      return;
    }

    if (!this.reservationId?.trim()) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation');
    }

    this.loadAccountingOffices();
    this.loadOrganization();
    this.loadContacts();
    this.loadEmailHtml();
    this.loadTemplate();
    this.loadProperty();
    this.loadWorkOrder();

    if (this.reservationId?.trim()) {
      this.loadReservation(this.reservationId);
    }
  }

  applyRouteParams(paramMap: { get: (key: string) => string | null }): void {
    const workOrderId = paramMap.get('workOrderId')?.trim() ?? '';
    this.workOrderId = workOrderId || null;

    const propertyId = paramMap.get('propertyId')?.trim() ?? '';
    this.propertyId = propertyId || null;

    const reservationId = paramMap.get('reservationId')?.trim();
    if (reservationId) {
      this.reservationId = reservationId;
    }

    this.returnTo = paramMap.get('returnTo') ?? null;
  }

  async saveWorkOrder(): Promise<void> {
    if (!this.previewIframeHtml || !this.workOrder) {
      this.toastr.warning('There is no work order to save.', 'No Preview');
      return;
    }

    this.isSubmitting = true;
    try {
      const config = this.getDocumentConfig();
      if (!config.organizationId || !config.selectedOfficeId) {
        this.toastr.warning('Please select an office and try again.', 'Missing Data');
        return;
      }

      const htmlWithStyles = this.documentHtmlService.getPdfHtmlWithStyles(
        config.previewIframeHtml,
        config.previewIframeStyles
      );

      const generateDto: GenerateDocumentFromHtmlDto = {
        htmlContent: htmlWithStyles,
        organizationId: config.organizationId,
        officeId: config.selectedOfficeId,
        officeName: config.selectedOfficeName || '',
        propertyId: config.propertyId || null,
        reservationId: this.workOrder.reservationId ?? this.selectedReservation?.reservationId ?? null,
        reservationCode: this.workOrder.reservationCode ?? this.selectedReservation?.reservationCode ?? null,
        documentTypeId: DocumentType.WorkOrder,
        fileName: this.getWorkOrderFileName(),
        generatePdf: true
      };

      await firstValueFrom(this.documentService.generate(generateDto).pipe(take(1)));
      this.toastr.success('Document generated successfully', 'Success');
      this.documentReloadService.triggerReload();
      this.iframeKey++;
    } catch (error) {
      this.toastr.error('The document could not be created. Please try again later, or contact your administrator.', 'Error');
      this.iframeKey++;
    } finally {
      this.isSubmitting = false;
    }
  }
  //#endregion

  //#region Data Load Methods
  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: (offices: AccountingOfficeResponse[]) => {
        this.accountingOffices = offices || [];
        this.loadAccountingOffice();
      },
      error: () => {
        this.accountingOffices = [];
        this.loadAccountingOffice();
      }
    });
  }

  loadOrganization(): void {
    if (!this.organizationId) {
      this.organization = null;
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organization');
      return;
    }

    this.organizationService.getOrganizationByGuid(this.organizationId).pipe(take(1), finalize(() => {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'organization');
    })).subscribe({
      next: organization => {
        this.organization = organization;
      },
      error: () => {
        this.organization = null;
      }
    });
  }

  loadContacts(): void {
    this.contactService.ensureContactsLoaded().pipe(take(1)).subscribe({
      next: (contacts) => {
        this.contacts = contacts || [];
        this.loadClientPartyData();
      },
      error: () => {
        this.contacts = [];
      }
    });
  }

  loadEmailHtml(): void {
    this.emailHtmlService.getEmailHtml(this.workOrder?.officeId ?? this.property?.officeId ?? null).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'emailHtml'); })).subscribe({
      next: html => this.emailHtml = html,
      error: () => this.emailHtml = null
    });
  }

  loadTemplate(): void {
    this.http.get('assets/work-order.html', { responseType: 'text' }).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'template'); })).subscribe({
      next: html => {
        this.templateHtml = html || '';
      },
      error: () => {
        this.templateHtml = '';
        this.toastr.error('The work order template could not be found. Please contact your administrator.', 'No Template');
      }
    });
  }

  loadReservation(reservationId?: string | null): void {
    const id = reservationId?.trim();
    if (!id) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation');
      return;
    }

    this.reservationService.getReservationByGuid(id).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation'); })).subscribe({
      next: (response: ReservationResponse) => {
        this.reservationId = response.reservationId;
        this.selectedReservation = response;
        this.loadClientPartyData();
      },
      error: () => {
        this.selectedReservation = null;
        this.loadClientPartyData();
      }
    });
  }

  loadWorkOrder(): void {
    this.workOrderService.getWorkOrderById(this.workOrderId!).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'workOrder'); })).subscribe({
      next: wo => {
        this.workOrder = wo;
        this.applyLoadedWorkOrder(wo);
      },
      error: () => {
        this.workOrder = null;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation');
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyReceipts');
        this.toastr.error('The work order could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }

  applyLoadedWorkOrder(wo: WorkOrderResponse): void {
    const woPropertyId = (wo.propertyId || '').trim();
    if (!this.propertyId && woPropertyId) {
      this.propertyId = woPropertyId;
      this.loadProperty();
    }

    const woReservationId = wo.reservationId?.trim() || '';
    if (woReservationId) {
      if (!this.selectedReservation || this.selectedReservation.reservationId !== woReservationId) {
        this.reservationId = woReservationId;
        this.loadReservation(woReservationId);
      }
    } else {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'reservation');
    }

    this.loadPropertyReceipts();
    this.syncAccountingOfficeFromLists();
    this.loadClientPartyData();
  }

  loadProperty(): void {
    if (!this.propertyId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      return;
    }

    this.propertyService.getPropertyByGuid(this.propertyId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property'); })).subscribe({
      next: p => {
        this.property = p;
        this.loadClientPartyData();
      },
      error: () => {
        this.property = null;
      }
    });
  }

  loadPropertyReceipts(): void {
        if (!this.propertyId) {
      this.propertyReceipts = [];
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyReceipts');
      return;
    }

    this.receiptService.getReceiptsByPropertyId(this.propertyId).pipe(take(1)).subscribe({
      next: receipts => {
        const baseReceipts = receipts ?? [];
        const includedReceiptIds = this.getIncludedReceiptIds();
        const organizationId = this.organizationId;
        if (!includedReceiptIds.length) {
          this.propertyReceipts = baseReceipts.map(receipt => this.withReceiptDataUrl(receipt));
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyReceipts');
          return;
        }

        const detailRequests = includedReceiptIds.map(receiptId => {
          const detail$ = organizationId? this.receiptService.getReceipt(organizationId, receiptId) : this.receiptService.getReceiptById(receiptId);
          return detail$.pipe(take(1), catchError(() => of(null)));
        });
        forkJoin(detailRequests).pipe(take(1), switchMap(detailedReceipts => this.loadReceiptPdfPages(detailedReceipts)), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyReceipts'); })).subscribe({
          next: detailedReceipts => {
            const detailsById = new Map<string, ReceiptResponse>();
            detailedReceipts.forEach(receipt => {
              if (receipt?.receiptId != null) {
                detailsById.set(receipt.receiptId, receipt);
              }
            });

            const mergedReceipts = baseReceipts.map(receipt => detailsById.get(receipt.receiptId) ?? receipt);
            detailsById.forEach((receipt, receiptId) => {
              if (!mergedReceipts.some(existing => existing.receiptId === receiptId)) {
                mergedReceipts.push(receipt);
              }
            });

            this.propertyReceipts = mergedReceipts.map(receipt => this.withReceiptDataUrl(receipt));
          },
          error: () => {
            this.propertyReceipts = baseReceipts.map(receipt => this.withReceiptDataUrl(receipt));
          }
        });
      },
      error: () => {
        this.propertyReceipts = [];
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'propertyReceipts');
      }
    });
  }

  /** PDF receipts become page images before the preview is built: an embedded PDF viewer prints and downloads as a grey box. */
  async loadReceiptPdfPages(receipts: (ReceiptResponse | null)[]): Promise<(ReceiptResponse | null)[]> {
    const pdfPagesById = new Map<string, string[]>();
    for (const receipt of receipts) {
      const pdfSrc = receipt ? this.getReceiptPdfSrc(receipt) : '';
      if (receipt && pdfSrc) {
        pdfPagesById.set(receipt.receiptId, await this.pdfThumbnailService.getAllPageDataUrls(pdfSrc));
      }
    }
    this.receiptPdfPagesById = pdfPagesById;
    return receipts;
  }

  loadAccountingOffice(): void {
    const officeId = this.workOrder?.officeId ?? this.property?.officeId ?? null;
    if (!officeId) {
      this.selectedAccountingOffice = null;
      this.accountingOfficeLogo = '';
      return;
    }

    const officeFromList = this.accountingOffices.find(o => o.officeId === officeId) ?? null;
    if (officeFromList) {
      this.selectedAccountingOffice = officeFromList;
      this.updateAccountingOfficeLogo();
      return;
    }

    this.accountingOfficeService.getAccountingOfficeById(officeId).pipe(take(1)).subscribe({
      next: office => {
        this.selectedAccountingOffice = office;
        this.updateAccountingOfficeLogo();
      },
      error: () => {
        this.selectedAccountingOffice = null;
        this.accountingOfficeLogo = '';
      }
    });
  }

  syncAccountingOfficeFromLists(): void {
    if (this.accountingOffices.length > 0) {
      this.loadAccountingOffice();
    }
  }

  loadClientPartyData(): void {
    if (!this.workOrder) return;

    this.selectedContact = null;
    switch(this.workOrder.workOrderTypeId)
    {
      case WorkOrderType.Tenant:
        this.selectedContact = this.getPrimaryResponsibleContact();
        break;
     case WorkOrderType.Owner:
        this.selectedContact = this.contacts.find(c => c.contactId === this.property?.owner1Id) ?? null;
        break;
     default:
        return;
    }
  }
  //#endregion

  //#region Preview Methods
  tryGeneratePreview(): void {
    if (!this.templateHtml?.trim() || !this.workOrder) {
      this.clearPreview();
      return;
    }

    const processedHtml = this.replacePlaceholders(this.templateHtml);
    const processed = this.documentHtmlService.processHtml(processedHtml, true);
    this.previewIframeHtml = processed.processedHtml;
    this.previewIframeStyles = processed.extractedStyles;
    const htmlWithStyles = this.documentHtmlService.getPreviewHtmlWithStyles(
      processed.processedHtml,
      processed.extractedStyles
    );
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml(htmlWithStyles);
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'previewHtml');
    this.iframeKey++;
    this.cdr.markForCheck();
  }

  clearPreview(): void {
    this.previewIframeHtml = '';
    this.previewIframeStyles = '';
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml('');
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'previewHtml');
    this.cdr.markForCheck();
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

  getOrganizationLogoDataUrl(): string {
    if (this.organization?.fileDetails?.dataUrl) {
      return this.organization.fileDetails.dataUrl;
    }
    if (this.organization?.fileDetails?.file && this.organization?.fileDetails?.contentType) {
      return `data:${this.organization.fileDetails.contentType};base64,${this.organization.fileDetails.file}`;
    }
    return '';
  }
  //#endregion

  //#region Form Replacement Methods
  replacePlaceholders(html: string): string {
    if (!this.workOrder) {
      return html;
    }

    const total = this.workOrder.workOrderItems?.reduce((sum, item) => sum + (Number(item.itemAmount) || 0), 0) ?? 0;
    const workOrderDateDisplay = this.formatter.formatDateString(this.workOrder.workOrderDate) || '';
    const isTenantWorkOrder = this.workOrder.workOrderTypeId === WorkOrderType.Tenant;
    const tenantSpacingClass = isTenantWorkOrder ? this.getTenantSpacingClass(this.getPrintedChargeLineCount()) : '';
    const chargeSections = this.generateWorkOrderChargeSections();
    const organizationLogoDataUrl = this.getOrganizationLogoDataUrl();
    const preferredLogoDataUrl = this.accountingOfficeLogo || organizationLogoDataUrl;

    let result = html;
    result = result.replace(/\{\{invoiceName\}\}/g, this.workOrder.workOrderId || '');
     
    // Replace responsible parties block.
    const isCompanyWorkOrder = this.workOrder.workOrderTypeId === WorkOrderType.Company;
    if (isCompanyWorkOrder || this.selectedReservation || this.selectedContact) {
      result = result.replace(/\{\{responsiblePartiesBlock\}\}/g, this.getResponsiblePartiesBlock() || '');
    }

    // Replace property placeholders
    if (this.property) {
       result = result.replace(/\{\{propertySideBlock\}\}/g, this.getPropertySideBlock() || '');
    }
   
    result = result.replace(/\{\{workOrderCode\}\}/g, this.workOrder.workOrderCode ?? '');
    result = result.replace(/\{\{workOrderTitle\}\}/g, (this.workOrder.title ?? '').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    result = result.replace(/\{\{workOrderDateDisplay\}\}/g, workOrderDateDisplay);
    result = result.replace(/\{\{workOrderDescription\}\}/g, (this.workOrder.description ?? '').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    result = result.replace(/\{\{workOrderChargeSections\}\}/g, chargeSections);
    result = result.replace(/\{\{workOrderItems\}\}/g, chargeSections);
    result = result.replace(/\{\{workOrderItemRows\}\}/g, chargeSections);
    result = result.replace(/\{\{totalDue\}\}/g, this.formatter.currencyUsd(total));
    result = result.replace(/\{\{tenantSpacingClass\}\}/g, tenantSpacingClass);

    // Owner work orders should not show the Company Name row.
    if (this.workOrder.workOrderTypeId === WorkOrderType.Owner) {
      result = result.replace(/<span class="label">Company Name:<\/span>\s*\{\{companyName\}\}<br>\s*/g, '');
    }
    // Company work orders should not show the Client Name row.
    if (this.workOrder.workOrderTypeId === WorkOrderType.Company) {
      result = result.replace(/<span class="label">Client Name:<\/span>\s*\{\{contactName\}\}<br>\s*/g, '');
    }
    // Owner and Company work orders should not show Payment Information section.
    if (this.workOrder.workOrderTypeId === WorkOrderType.Owner || this.workOrder.workOrderTypeId === WorkOrderType.Company) {
      result = result.replace(
        /<tr valign="top">\s*<td colspan="2" style="padding: 5px;">\s*<div class="border">\s*<h3 style="text-align: left; padding-left: 15px;">Payment Information<\/h3>[\s\S]*?<\/div>\s*<\/td>\s*<\/tr>/i,
        ''
      );
      result = result.replace(
        /<div class="border charges-border">/i,
        '<div class="border charges-border charges-border-fill">'
      );
    }

    result = result.replace(/\{\{officeLogoBase64\}\}/g, preferredLogoDataUrl || '');
    result = result.replace(/\{\{orgLogoBase64\}\}/g, preferredLogoDataUrl || '');
    result = result.replace(/\{\{companyName\}\}/g, this.organization?.name || '');
    result = result.replace(/\{\{accountingOfficeName\}\}/g, this.selectedAccountingOffice?.name || '');
    result = result.replace(/\{\{accountingOfficeAddress\}\}/g, this.getAccountingOfficeAddress() || '');
    result = result.replace(/\{\{accountingOfficeAddressSingleLine\}\}/g, this.getAccountingOfficeAddressSingleLine());
    result = result.replace(/\{\{accountingOfficeCityStateZip\}\}/g, `${this.selectedAccountingOffice?.city || ''}, ${this.selectedAccountingOffice?.state || ''} ${this.selectedAccountingOffice?.zip || ''}`.trim());
    result = result.replace(/\{\{accountingOfficeEmail\}\}/g, this.selectedAccountingOffice?.email || '');
    result = result.replace(/\{\{accountingOfficePhone\}\}/g, this.formatter.phoneNumber(this.selectedAccountingOffice?.phone) || '');
    result = result.replace(/\{\{accountingOfficeWebsite\}\}/g, this.selectedAccountingOffice?.website || '');
    result = result.replace(/\{\{accountingOfficeBank\}\}/g, this.selectedAccountingOffice?.bankName || '');
    result = result.replace(/\{\{accountingOfficeBankRouting\}\}/g, this.selectedAccountingOffice?.bankRouting || '');
    result = result.replace(/\{\{accountingOfficeBankAccount\}\}/g, this.selectedAccountingOffice?.accountNo || '');
    result = result.replace(/\{\{accountingOfficeSwithCode\}\}/g, this.selectedAccountingOffice?.bankSwiftCode || '');
    result = result.replace(/\{\{accountingOfficeBankAddress\}\}/g, this.selectedAccountingOffice?.bankAddress || '');
    result = result.replace(/\{\{accountingOfficeBankPhone\}\}/g, this.formatter.phoneNumber(this.selectedAccountingOffice?.bankPhone) || '');
    result = result.replace(/\{\{thankYou\}\}/g, this.getThankYou());

    if (!preferredLogoDataUrl) {
      result = result.replace(/<img[^>]*\{\{officeLogoBase64\}\}[^>]*\s*\/?>/gi, '');
      result = result.replace(/<img[^>]*\{\{orgLogoBase64\}\}[^>]*\s*\/?>/gi, '');
    }

    const receiptPagesHtml = this.generateIncludedReceiptPagesHtml();
    if (receiptPagesHtml) {
      if (/<\/body>/i.test(result)) {
        result = result.replace(/<\/body>/i, `${receiptPagesHtml}</body>`);
      } else {
        result += receiptPagesHtml;
      }
    }

    // Remove any unresolved placeholders.
    result = result.replace(/\{\{[^}]+\}\}/g, '');
    return result;
  }

  generateWorkOrderChargeSections(): string {
    if (!this.workOrder?.workOrderItems?.length) {
      return '';
    }

    const usedSplitIndexesByReceipt = new Map<string, Set<number>>();
    const receiptRows: string[] = [];
    const laborRows: string[] = [];

    this.workOrder.workOrderItems.forEach(item => {
      const resolvedSplit = this.resolveSplitForWorkOrderItem(item, usedSplitIndexesByReceipt);
      const itemDescription = (resolvedSplit?.description || item.description || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const receiptAmountValue = this.getReceiptAmountForWorkOrderItem(item);
      const laborHours = this.parseLaborHours(item.laborHours);
      const laborCost = Number(item.laborCost) || 0;

      if (this.isReceiptChargeLine(item)) {
        receiptRows.push(`              <tr class="ledger-line-row">
                <td>${itemDescription}</td>
                <td class="text-center"></td>
                <td class="text-right">${this.formatter.currencyUsd(receiptAmountValue)}</td>
                <td class="text-right">${this.formatter.currencyUsd(receiptAmountValue)}</td>
              </tr>`);
      }

      if (this.isLaborChargeLine(item)) {
        const laborTotal = laborHours * laborCost;
        laborRows.push(`              <tr class="ledger-line-row">
                <td>${itemDescription}</td>
                <td class="text-center">${laborHours}</td>
                <td class="text-right">${this.formatter.currencyUsd(laborCost)}</td>
                <td class="text-right">${this.formatter.currencyUsd(laborTotal)}</td>
              </tr>`);
      }
    });

    const receiptsTable = `
            <h4 class="charges-section-title">Receipts</h4>
            <table class="charges-table">
              <colgroup>
                <col class="charges-col-description">
                <col class="charges-col-hours">
                <col class="charges-col-cost">
                <col class="charges-col-total">
              </colgroup>
              <thead>
                <tr>
                  <th>Description</th>
                  <th class="text-center"></th>
                  <th class="text-right">Amount</th>
                  <th class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${receiptRows.length > 0 ? receiptRows.join('\n') : '<tr class="ledger-line-row"><td colspan="4">No receipt charges.</td></tr>'}
              </tbody>
            </table>`;

    const laborTable = `
            <h4 class="charges-section-title charges-section-title-labor">Labor</h4>
            <table class="charges-table">
              <colgroup>
                <col class="charges-col-description">
                <col class="charges-col-hours">
                <col class="charges-col-cost">
                <col class="charges-col-total">
              </colgroup>
              <thead>
                <tr>
                  <th>Description</th>
                  <th class="text-center">Hours</th>
                  <th class="text-right">Labor Cost</th>
                  <th class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${laborRows.length > 0 ? laborRows.join('\n') : '<tr class="ledger-line-row"><td colspan="4">No labor charges.</td></tr>'}
              </tbody>
            </table>`;

    return `${receiptsTable}\n${laborTable}`;
  }

  resolveSplitForWorkOrderItem(
    item: WorkOrderItemResponse,
    usedSplitIndexesByReceipt: Map<string, Set<number>>
  ): { description: string; amount: number } | null {
    const receiptId = String(item.receiptId ?? '').trim();
    if (!receiptId) {
      return null;
    }

    const receipt = this.propertyReceipts.find(r => r.receiptId === receiptId);
    if (!receipt) {
      return null;
    }

    const currentWorkOrderCode = (this.workOrder?.workOrderCode || '').trim();
    const candidateSplits = this.getReceiptSplitsForWorkOrder(receipt, currentWorkOrderCode);
    if (!candidateSplits.length) {
      return null;
    }

    const usedIndexes = usedSplitIndexesByReceipt.get(receiptId) ?? new Set<number>();
    const availableSplits = candidateSplits.filter(candidate => !usedIndexes.has(candidate.index));
    const targetAmount = this.getReceiptAmountForWorkOrderItem(item);
    const targetDescription = (item.description || '').trim().toLowerCase();

    const findBy = (
      predicate: (candidate: { split: Split; index: number }) => boolean
    ): { split: Split; index: number } | null => availableSplits.find(predicate) ?? null;

    const amountMatches = (value: number): boolean =>
      this.utilityService.areCurrencyAmountsEqual(value, targetAmount);
    const descriptionMatches = (value: string | undefined): boolean => (value || '').trim().toLowerCase() === targetDescription;

    const chosen =
      findBy(candidate => amountMatches(Number(candidate.split.amount) || 0) && descriptionMatches(candidate.split.description)) ||
      findBy(candidate => amountMatches(Number(candidate.split.amount) || 0)) ||
      findBy(candidate => descriptionMatches(candidate.split.description)) ||
      (availableSplits[0] ?? null);

    if (!chosen) {
      return null;
    }

    usedIndexes.add(chosen.index);
    usedSplitIndexesByReceipt.set(receiptId, usedIndexes);

    return {
      description: (chosen.split.description || '').trim() || (item.description || ''),
      amount: this.roundCurrency(Number(chosen.split.amount) || 0)
    };
  }

  getReceiptSplitsForWorkOrder(receipt: ReceiptResponse, workOrderCode: string): { split: Split; index: number }[] {
    const normalizedSplits = (receipt.splits && receipt.splits.length > 0)
      ? receipt.splits
      : [{
          amount: Number(receipt.amount) || 0,
          description: receipt.description || '',
          workOrder: ''
        }];

    return normalizedSplits
      .map((split, index) => ({ split, index }))
      .filter(({ split }) => {
        const assignedCode = (split.workOrderCode || split.workOrder || '').trim();
        return !assignedCode || (!!workOrderCode && assignedCode === workOrderCode);
      });
  }

  getReceiptAmountForWorkOrderItem(item: WorkOrderItemResponse): number {
    const laborHours = this.parseLaborHours(item.laborHours);
    const laborCost = Number(item.laborCost) || 0;
    const itemAmount = Number(item.itemAmount) || 0;
    return this.roundCurrency(itemAmount - laborHours * laborCost);
  }

  roundCurrency(value: number): number {
    return this.utilityService.roundCurrency(value);
  }

  parseLaborHours(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return this.roundCurrency(parsed);
  }

  generateIncludedReceiptPagesHtml(): string {
    if (!this.workOrder?.workOrderItems?.length || !this.propertyReceipts?.length) {
      return '';
    }

    const includedReceiptIds = this.getIncludedReceiptIds();
    if (!includedReceiptIds.length) {
      return '';
    }

    // Photos print two to a page. Each page of a PDF receipt gets its own page, so its text is readable.
    const pages: string[] = [];
    let halfPageBlocks: string[] = [];
    const addHalfPages = () => {
      for (let i = 0; i < halfPageBlocks.length; i += 2) {
        const secondBlock = halfPageBlocks[i + 1] ?? '';
        const secondBlockHtml = secondBlock
          ? `<div style="position: absolute; top: 50%; left: 0; right: 0;">${secondBlock}</div>`
          : '';
        pages.push(`<div class="page" style="position: relative; min-height: 10.5in;"><div style="padding: 0 10px;">${halfPageBlocks[i]}</div>${secondBlockHtml}</div>`);
      }
      halfPageBlocks = [];
    };

    includedReceiptIds.forEach(receiptId => {
      const receipt = this.propertyReceipts.find(r => r.receiptId === receiptId);
      if (!receipt) {
        return;
      }

      const description = this.escapeHtml(this.getShortReceiptDescription(receipt.description));
      const amount = this.escapeHtml(this.formatter.currencyUsd(receipt.amount ?? 0));
      const imageSrc = this.getReceiptImageSrc(receipt);
      const pdfPages = this.receiptPdfPagesById.get(receiptId) ?? [];
      const isPdf = this.getReceiptPdfSrc(receipt) !== '';
      const summaryLine = (pageNote: string) => `<p style="text-align: left; margin: 0 0 8px; font-size: 10pt; line-height: 1.4;">
      <span style="font-weight: 700;">Receipt Description:</span>
      <span style="font-weight: 400;">${description}</span>
      <span style="font-weight: 700; margin-left: 8px;">Amount:</span>
      <span style="font-weight: 400;">${amount}</span>${pageNote}
    </p>`;
      const receiptBlock = (contentHtml: string, pageNote = '') => `<div style="padding: 8px 10px 10px;">
  ${summaryLine(pageNote)}
  ${contentHtml}
</div>`;
      const imageTag = (src: string, maxHeight: string) => `<img src="${src}" alt="Receipt #${receipt.receiptId}" style="max-width: 100%; max-height: ${maxHeight}; display: block; margin-top: 6px; border: 1px solid #ddd;">`;
      const noticeTag = (text: string) => `<div style="margin-top: 12px; padding: 12px; border: 1px dashed #ccc; color: #666; font-size: 10pt;">${text}</div>`;

      if (pdfPages.length > 0) {
        addHalfPages();
        pdfPages.forEach((pageSrc, index) => {
          const pageNote = pdfPages.length > 1 ? ` <span style="font-weight: 400; margin-left: 8px;">(Page ${index + 1} of ${pdfPages.length})</span>` : '';
          pages.push(`<div class="page" style="padding: 0 10px;">${receiptBlock(imageTag(pageSrc, '8.9in'), pageNote)}</div>`);
        });
        return;
      }

      halfPageBlocks.push(receiptBlock(imageSrc
        ? imageTag(imageSrc, '3.8in')
        : noticeTag(isPdf ? 'This receipt could not be displayed.' : 'No uploaded receipt image available.')));
    });
    addHalfPages();

    if (!pages.length) {
      return '';
    }

    return `<p class="breakhere"></p>${pages.join('\n<p class="breakhere"></p>\n')}`;
  }

  getIncludedReceiptIds(): string[] {
    if (!this.workOrder?.workOrderItems?.length) {
      return [];
    }

    return [...new Set(
      this.workOrder.workOrderItems
        .map(item => String(item.receiptId ?? '').trim())
        .filter(receiptId => receiptId.length > 0)
    )];
  }

  getShortReceiptDescription(description: string | null | undefined): string {
    const text = (description ?? '').trim();
    if (text.length <= 120) {
      return text;
    }
    return `${text.slice(0, 117)}...`;
  }

  // Tenant work orders print Payment Information and must fit on one page (receipts follow on their own pages):
  // always compact, and extra compact from 6 printed lines (compact fits about 7, extra compact about 10).
  getTenantSpacingClass(printedLineCount: number): string {
    return printedLineCount >= 6 ? 'tenant-compact tenant-extra-compact' : 'tenant-compact';
  }

  // Every receipt line and labor line printed in the charges section (one item can print both).
  getPrintedChargeLineCount(): number {
    return (this.workOrder?.workOrderItems ?? []).reduce((count, item) => count + (this.isReceiptChargeLine(item) ? 1 : 0) + (this.isLaborChargeLine(item) ? 1 : 0), 0);
  }

  isReceiptChargeLine(item: WorkOrderItemResponse): boolean {
    return item.receiptId != null || Math.abs(this.getReceiptAmountForWorkOrderItem(item)) > 0.000001;
  }

  isLaborChargeLine(item: WorkOrderItemResponse): boolean {
    return this.parseLaborHours(item.laborHours) > 0;
  }

  getReceiptImageSrc(receipt: ReceiptResponse): string {
    const rawSrc = this.getRawReceiptImageSrc(receipt);
    return rawSrc.startsWith('data:image/') ? rawSrc : '';
  }

  getReceiptPdfSrc(receipt: ReceiptResponse): string {
    const rawSrc = this.getRawReceiptImageSrc(receipt);
    return rawSrc.startsWith('data:application/pdf;') ? rawSrc : '';
  }

  getRawReceiptImageSrc(receipt: ReceiptResponse): string {
    const dataUrl = receipt.fileDetails?.dataUrl;
    if (typeof dataUrl === 'string' && dataUrl.trim() !== '') {
      const normalizedDataUrl = this.normalizeImageDataUrl(dataUrl.trim());
      if (normalizedDataUrl) {
        return normalizedDataUrl;
      }
    }
    const file = receipt.fileDetails?.file;
    const contentType = receipt.fileDetails?.contentType;
    if (typeof file === 'string' && file.trim() !== '' && typeof contentType === 'string' && contentType.trim() !== '') {
      if (file.startsWith('data:')) {
        const normalizedEmbeddedFile = this.normalizeImageDataUrl(file);
        return normalizedEmbeddedFile || '';
      }
      const normalizedBase64 = this.normalizeBase64(file);
      if (!normalizedBase64) {
        return '';
      }
      const normalizedDataUrl = this.normalizeImageDataUrl(`data:${contentType};base64,${normalizedBase64}`);
      return normalizedDataUrl || '';
    }

    return '';
  }

  withReceiptDataUrl(receipt: ReceiptResponse): ReceiptResponse {
    const dataUrl = this.getRawReceiptImageSrc(receipt);
    if (!dataUrl.startsWith('data:image/') && !dataUrl.startsWith('data:application/pdf;')) {
      return receipt;
    }
    const base64Payload = dataUrl.split(',')[1] || '';
    const mimeType = (dataUrl.match(/^data:([^;]+);base64,/i)?.[1] || 'image/jpeg').toLowerCase();
    return {
      ...receipt,
      fileDetails: {
        ...(receipt.fileDetails || {}),
        dataUrl,
        file: base64Payload || receipt.fileDetails?.file || '',
        contentType: mimeType
      }
    };
  }

  normalizeImageDataUrl(dataUrl: string): string | null {
    const value = (dataUrl || '').trim();
    const match = value.match(/^data:((?:image\/[a-z0-9.+-]+)|(?:application\/pdf));base64,(.+)$/i);
    if (!match) {
      return null;
    }
    const mimeType = match[1].toLowerCase();
    const normalizedBase64 = this.normalizeBase64(match[2]);
    if (!normalizedBase64) {
      return null;
    }
    try {
      atob(normalizedBase64);
    } catch {
      return null;
    }
    return `data:${mimeType};base64,${normalizedBase64}`;
  }

  normalizeBase64(base64: string): string {
    const normalized = (base64 || '').trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!normalized) {
      return '';
    }
    const remainder = normalized.length % 4;
    if (remainder === 0) {
      return normalized;
    }
    if (remainder === 1) {
      return '';
    }
    return normalized + '='.repeat(4 - remainder);
  }

  getResponsiblePartiesBlock(): string {
    const isCompanyWorkOrder = this.workOrder?.workOrderTypeId === WorkOrderType.Company;
    if (isCompanyWorkOrder) {
      const responsibleParty = this.escapeHtml(this.organization?.name || '');
      return [
        `<span style="font-weight: bold">Client:</span> ${responsibleParty}<br>`,
        ].join('');
    }
    else {
      const pContact = this.contacts.find(c => c.contactId === this.selectedReservation?.companyId) ?? this.selectedContact;
      const responsibleParty = this.escapeHtml(this.utilityService.getResponsibleParty(this.selectedReservation, pContact));
      const responsiblePartyAddress1 = this.escapeHtml(this.utilityService.getResponsiblePartyAddress1(pContact));
      const responsiblePartyAddress2 = this.escapeHtml(this.utilityService.getResponsiblePartyAddress2(pContact));
      const responsiblePartyOccupant = this.escapeHtml(this.selectedReservation?.tenantName || '');
      const responsiblePartyRefNo = this.escapeHtml(this.selectedReservation?.referenceNo || '');
      const useSingleAddressLine = this.utilityService.isAddressSingleLine("Address:", responsiblePartyAddress1, responsiblePartyAddress2);

      return [
        `<span style="font-weight: bold">Client:</span> ${responsibleParty}<br>`,
        useSingleAddressLine
          ? `<span style="font-weight: bold">Address:</span> ${responsiblePartyAddress1}, ${responsiblePartyAddress2}<br>`
          : `<span style="font-weight: bold">Address:</span> ${responsiblePartyAddress1}<br>`,
        ...(responsiblePartyAddress2 ? [`&nbsp;&nbsp;&nbsp;&nbsp;${responsiblePartyAddress2}<br>`] : []),
        ...(responsiblePartyOccupant ? [`<span style="font-weight: bold">Occupant:</span> ${responsiblePartyOccupant}<br>`] : []),
        ...(responsiblePartyRefNo ? [`<span style="font-weight: bold">Ref No:</span> ${responsiblePartyRefNo}<br>`] : [])
      ].join('');
    }
  }

  getPropertySideBlock(): string {
    if (!this.property) 
      return '';
  
    const propertyAddress1 = this.escapeHtml(this.getPropertyAddress1());
    const propertyAddress2 = this.escapeHtml(this.getPropertyAddress2());
    const propertyAddressSingleLine = [propertyAddress1, propertyAddress2].filter(part => part).join(', ');
    const propertyCode = this.escapeHtml(this.property.propertyCode || '');
    const billingType = this.escapeHtml(getBillingMethod(this.selectedReservation?.billingMethodId));
    const useSingleAddressLine = this.utilityService.isAddressSingleLine("Address:", propertyAddress1, propertyAddress2);
    const isTenantWorkOrder = this.workOrder?.workOrderTypeId === WorkOrderType.Tenant;

    const propertyLines = [
      `<span style="font-weight: bold">Property Code:</span> ${propertyCode}<br>`,
      useSingleAddressLine
        ? `<span style="font-weight: bold">Address:</span> ${propertyAddressSingleLine}<br>`
        : `<span style="font-weight: bold">Address:</span> ${propertyAddress1}<br>`,
      ...(!useSingleAddressLine && propertyAddress2 ? [`&nbsp;&nbsp;&nbsp;&nbsp;${propertyAddress2}<br>`] : []),
      ...(billingType ? [`<span style="font-weight: bold">Billing Type:</span> ${billingType}<br>`] : [])
    ].join('');

    if (!isTenantWorkOrder) {
      return propertyLines;
    }

    const tenantLines = [
      `<span style="font-weight: bold">Property Code:</span> ${propertyCode}`,
      useSingleAddressLine
        ? `<span style="font-weight: bold">Address:</span> ${propertyAddressSingleLine}`
        : `<span style="font-weight: bold">Address:</span> ${propertyAddress1}`,
      ...(!useSingleAddressLine && propertyAddress2 ? [`&nbsp;&nbsp;&nbsp;&nbsp;${propertyAddress2}`] : []),
      ...(billingType ? [`<span style="font-weight: bold">Billing Type:</span> ${billingType}`] : [])
    ];
    return tenantLines.join('<br>');
  }

  getPropertyAddress1() {
    if (!this.property) {
      return '';
    }
    return [this.property.address1, this.property.suite]
      .map(part => String(part ?? '').trim())
      .filter(part => part.length > 0)
      .join(' ');
  }

  getPropertyAddress2() {
    if (!this.property) {
      return '';
    }
    const city = String(this.property.city ?? '').trim();
    const state = String(this.property.state ?? '').trim();
    const zip = String(this.property.zip ?? '').trim();
    const stateZip = [state, zip].filter(part => part.length > 0).join(' ');
    return [city, stateZip].filter(part => part.length > 0).join(', ');
  }

  getThankYou() {
    if (!this.workOrder || this.workOrder.workOrderTypeId !== WorkOrderType.Tenant) {
      return '';
    }
    const companyName = (this.organization?.name || '').trim();
    const officeName = (this.selectedAccountingOffice?.name || '').trim();
    const thankYouName = `${companyName} ${officeName}`.trim();
    return thankYouName ? `Thank you for staying with ${thankYouName}.` : '';
  }
  
  getPrimaryResponsibleContact(): ContactResponse | null {
    return this.getResponsibleContacts()[0] || null;
  }

  getResponsibleContacts(): ContactResponse[] {
    const selectedContactIds = this.selectedReservation?.contactIds || [];
    const uniqueContactIds = new Set<string>();
    const contacts: ContactResponse[] = [];

    selectedContactIds.forEach(contactId => {
      const normalizedContactId = String(contactId || '').trim();
      if (!normalizedContactId || uniqueContactIds.has(normalizedContactId)) {
        return;
      }
      const reservationContact = this.contacts.find(c => c.contactId === normalizedContactId);
      if (reservationContact) {
        uniqueContactIds.add(normalizedContactId);
        contacts.push(reservationContact);
      }
    });

    if (contacts.length === 0 && this.selectedContact) {
      contacts.push(this.selectedContact);
    }

    return contacts;
  }

  escapeHtml(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  getAccountingOfficeAddress(): string {
    if (!this.selectedAccountingOffice) return '';
    return `${this.selectedAccountingOffice.address1 || ''} ${this.selectedAccountingOffice.suite || ''}`.trim(); 
  }

  // Payment Information remit-to address on one line, as on invoices: "street, City, ST zip".
  getAccountingOfficeAddressSingleLine(): string {
    const city = (this.selectedAccountingOffice?.city || '').trim();
    const state = (this.selectedAccountingOffice?.state || '').trim();
    const zip = (this.selectedAccountingOffice?.zip || '').trim();
    const cityStateZip = city && state ? `${city}, ${state}${zip ? ` ${zip}` : ''}` : [city, state, zip].filter(part => part.length > 0).join(' ');
    return [this.getAccountingOfficeAddress(), cityStateZip].filter(part => part.length > 0).join(', ');
  }

  //#endregion

  //#region Base Class Overrides
  getDocumentConfig(): DocumentConfig {
    return {
      previewIframeHtml: this.previewIframeHtml,
      previewIframeStyles: this.previewIframeStyles,
      organizationId: this.organizationId || null,
      selectedOfficeId: this.workOrder?.officeId || this.property?.officeId || null,
      selectedOfficeName: this.workOrder?.officeName || this.property?.officeName || '',
      selectedReservationId: null,
      propertyId: this.workOrder?.propertyId || this.property?.propertyId || null,
      contacts: [] as ContactResponse[],
      isDownloading: this.isDownloading
    };
  }

  setDownloading(value: boolean): void {
    this.isDownloading = value;
  }

  override onPrint(): void {
    super.onPrint('No work order preview is available to print.');
  }



  override async onDownload(): Promise<void> {
    if (!this.workOrder) {
      this.toastr.warning('Please select a work order.', 'No Work Order');
      return;
    }
    const fileName = this.getWorkOrderFileName();

    const downloadConfig: DownloadConfig = {
      fileName,
      documentType: DocumentType.WorkOrder,
      noPreviewMessage: 'No work order preview is available to download.',
      noSelectionMessage: 'Please select an office and try again.'
    };
    await super.onDownload(downloadConfig);
  }

  override async onEmail(): Promise<void> {
    if (!this.workOrder) {
      this.toastr.warning('Please select a work order.', 'No Work Order');
      return;
    }
    const currentUser = this.authService.getUser();
    const fromEmail = currentUser?.email || '';
    const fromName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    const recipient = this.getEmailRecipientByType();
    const accountingName = this.selectedAccountingOffice?.name;
    const accountingPhone = this.formatterService.phoneNumber(this.selectedAccountingOffice?.phone) || '';

    const subject = (this.emailHtml?.invoiceSubject || 'Work Order {{workOrderId}}')
      .replace(/\{\{invoiceCode\}\}/g, this.workOrder.workOrderId || '')
      .replace(/\{\{workOrderId\}\}/g, this.workOrder.workOrderId || '');
    const body = (this.emailHtml?.invoice || '<p>Please find your work order attached.</p>')
      .replace(/\{\{salutationName\}\}/g, recipient.salutationName)
      .replace(/\{\{fromName\}\}/g, fromName)
      .replace(/\{\{fromEmail\}\}/g, fromEmail)
      .replace(/\{\{companyName\}\}/g, this.organization?.name || '')
      .replace(/\{\{accountingName\}\}/g, accountingName)
      .replace(/\{\{accountingPhone\}\}/g, accountingPhone);

    const emailConfig: EmailConfig = {
      subject,
      toEmail: recipient.email,
      toName: recipient.name,
      fromEmail,
      fromName,
      documentType: DocumentType.WorkOrder,
      emailType: EmailType.WorkOrder,
      plainTextContent: '',
      htmlContent: body,
      fileDetails: {
        fileName: this.getWorkOrderFileName(),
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
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  goBack(): void {
    if (this.shellMode) {
      this.backEvent.emit();
      return;
    }

    const workOrderId = this.workOrder?.workOrderId ?? this.workOrderId;
    const propertyId = (this.property?.propertyId || this.workOrder?.propertyId || this.propertyId || '').trim() || null;
    if ((this.returnTo === 'work-order' || this.returnTo === 'work-order-list') && propertyId) {
      const path = '/' + RouterUrl.replaceTokens(RouterUrl.Maintenance, [propertyId]);
      this.router.navigate([path], { queryParams: { tab: 3, clearProperty: 1 } });
      return;
    }
    if (workOrderId && propertyId) {
      const path = '/' + RouterUrl.replaceTokens(RouterUrl.Maintenance, [propertyId]);
      this.router.navigate([path], {
        queryParams: {
          tab: 3,
          workOrderId
        }
      });
      return;
    }
    if (workOrderId) {
      this.router.navigate(['/' + RouterUrl.MaintenanceList], {
        queryParams: {
          tab: 3,
          workOrderId
        }
      });
      return;
    }
    this.router.navigateByUrl(RouterUrl.MaintenanceList);
  }

  getWorkOrderFileName(): string {
    const propertyCode = (this.property?.propertyCode || this.workOrder?.propertyCode || 'Property').replace(/[^a-zA-Z0-9-]/g, '');
    const workOrderCode = (this.workOrder?.workOrderId || 'WorkOrder').replace(/[^a-zA-Z0-9-]/g, '');
    const date = this.utilityService.todayAsCalendarDateString();
    return `WorkOrder_${propertyCode}_${workOrderCode}_${date}.pdf`;
  }

  getEmailRecipientByType(): { email: string; name: string; salutationName: string } {
    if (!this.workOrder) {
      return { email: '', name: '', salutationName: '' };
    }

    return {
      email: this.selectedContact?.email || '',
      name: this.selectedContact?.fullName || `${this.selectedContact?.firstName || ''} ${this.selectedContact?.lastName || ''}`.trim(),
      salutationName: this.utilityService.getContactSalutationName(this.selectedContact)
    };
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
