import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, inject } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { BehaviorSubject, Subject, Subscription, finalize, firstValueFrom, skip, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { environment } from '../../../../environments/environment';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { DocumentType } from '../../documents/models/document-enum';
import { GenerateDocumentFromHtmlDto } from '../../documents/models/document.model';
import { DocumentReloadService } from '../../documents/services/document-reload.service';
import { EmailType } from '../../email/models/email-enum';
import { EmailCreateDraftService } from '../../email/services/email-create-draft.service';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { AccountingOfficeService } from '../../organizations/services/accounting-office.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { BaseDocumentComponent } from '../../shared/base-document.component';
import { DocumentConfig, DownloadConfig, EmailConfig } from '../../shared/models/base-document.model';
import { TitleBarSelectComponent } from '../../shared/titlebar-select/titlebar-select.component';
import { PropertyResponse } from '../models/property.model';
import { QuoteListingColumnFlags, QuotePropertyListingLink } from '../models/quote.model';
import { PartnerService } from '../../partners/services/partner.service';
import { PropertyService } from '../services/property.service';
import { PropertyListingShareService } from '../services/property-listing-share.service';
import { QuoteComponent } from '../quote/quote.component';
import { LeadsService } from '../../leads/services/leads.service';
import { MappingService } from '../../../services/mapping.service';
import { PartialResultToast } from '../../../services/single-error-toastr.service';

@Component({
  standalone: true,
  selector: 'app-quote-create',
  imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule, QuoteComponent, TitleBarSelectComponent],
  templateUrl: './quote-create.component.html',
  styleUrl: './quote-create.component.scss'
})
export class QuoteCreateComponent extends BaseDocumentComponent implements OnInit, OnChanges, OnDestroy {
  @Input() propertyIds: string[] = [];
  @ViewChild('previewIframe') previewIframe?: ElementRef<HTMLIFrameElement>;

  private fb = inject(FormBuilder);
  private sanitizer = inject(DomSanitizer);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private officeService = inject(OfficeService);
  private accountingOfficeService = inject(AccountingOfficeService);
  private globalSelectionService = inject(GlobalSelectionService);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private mappingService = inject(MappingService);
  private documentReloadService = inject(DocumentReloadService);
  private propertyService = inject(PropertyService);
  private propertyListingShareService = inject(PropertyListingShareService);
  private partnerService = inject(PartnerService);
  private leadsService = inject(LeadsService);
  private cdr = inject(ChangeDetectorRef);

  globalOfficeId: number | null = null;
  quoteSnapshotQueryKeys = { preparedForName: 'qpfn', quoteEmail: 'qem', agentName: 'qag', quoteValidFor: 'qvf'};

  form: FormGroup;
  isLoadingLinks = false;
  isDownloading = false;
  isSubmitting = false;  
  previewIframeHtml = '';
  previewIframeStyles = '';
  safePreviewIframeHtml: SafeHtml = '';
  iframeKey = 0;
  returnTo: string = 'property-list';
  propertyListingLinks: QuotePropertyListingLink[] = [];
  organizationId = '';
  offices: OfficeResponse[] = [];
  accountingOffices: AccountingOfficeResponse[] = [];
  selectedOffice: OfficeResponse | null = null;
  selectedAccountingOffice: AccountingOfficeResponse | null = null;
  accountingOfficesSubscription?: Subscription;
  queryParamsSubscription?: Subscription;
  formSubscription?: Subscription;
  headerOfficeId: number | null = null;
  firstPropertyOfficeId: number | null = null;
  isViewMode = false;
  leadRentalIdForAttachment: number | null = null;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['quoteTemplate']));
  destroy$ = new Subject<void>();

  constructor() {
    super();
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
    this.form = this.buildForm();
  }

  //#region Quote-Create
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(() => this.syncPageReadyFromLoadItems());

    this.headerOfficeId = this.globalOfficeId;
    this.globalSelectionService.getSelectedOfficeId$().pipe(skip(1), takeUntil(this.destroy$)).subscribe(officeId => {
      if (this.firstPropertyOfficeId === null) {
        this.headerOfficeId = officeId;
        this.applyHeaderOfficeSelection();
      }
    });

    this.loadOffices();
    this.loadAccountingOffices();
    this.loadQuoteTemplate();
    this.queryParamsSubscription?.unsubscribe();
    this.queryParamsSubscription = this.route.queryParams.subscribe(params => {
      this.isViewMode = String(params['view'] || '').toLowerCase() === 'true';
      const leadRentalIdRaw = parseInt(String(params['lrid'] || '').trim(), 10);
      this.leadRentalIdForAttachment = Number.isFinite(leadRentalIdRaw) && leadRentalIdRaw > 0 ? leadRentalIdRaw : null;
      const queryPropertyIds = String(params['propertyIds'] || '')
        .split(',')
        .map(propertyId => decodeURIComponent(propertyId || '').trim())
        .filter(propertyId => propertyId.length > 0);
      if (queryPropertyIds.length > 0) {
        const mergedPropertyIds = new Set([...(this.propertyIds || []), ...queryPropertyIds]);
        this.propertyIds = Array.from(mergedPropertyIds);
      }
      this.returnTo = String(params['returnTo'] || 'property-list');
      this.patchQuoteSnapshotFromQueryParams(params);
      this.loadPropertyListingLinks();
    });
    this.formSubscription?.unsubscribe();
    this.formSubscription = this.form.valueChanges.subscribe(() => {
      this.refreshQuoteDocumentPreview();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['propertyIds'] && !changes['propertyIds'].firstChange) {
      this.loadPropertyListingLinks();
    }
  }

  loadQuoteTemplate(): void {
    this.http.get('assets/quote.html', { responseType: 'text' }).pipe(take(1),finalize(() => {this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'quoteTemplate');})).subscribe({
      next: (html: string) => {
        this.form.patchValue({ quoteHtml: html || '' }, { emitEvent: false });
        this.refreshQuoteDocumentPreview();
      },
      error: () => {
        this.form.patchValue({ quoteHtml: '' }, { emitEvent: false });
        this.refreshQuoteDocumentPreview();
      }
    });
  }
  //#endregion

  //#region Form Methods
  buildForm(): FormGroup {
    return this.fb.group({
      quoteHtml: new FormControl<string>(''),
      preparedForName: new FormControl<string>(''),
      quoteEmail: new FormControl<string>(''),
      agentName: new FormControl<string>(this.currentUserFullName),
      quoteValidFor: new FormControl<string>(this.getDefaultQuoteValidUntilDate())
    });
  }

  patchQuoteSnapshotFromQueryParams(params: Params): void {
    const k = this.quoteSnapshotQueryKeys;
    const keys = [k.preparedForName, k.quoteEmail, k.agentName, k.quoteValidFor];
    if (!keys.some(key => params[key] !== undefined && params[key] !== null)) {
      return;
    }

    const cell = (paramKey: string) => String(params[paramKey] ?? '').trim();

    this.form.patchValue({
      preparedForName: cell(k.preparedForName),
      quoteEmail: cell(k.quoteEmail),
      agentName: cell(k.agentName),
      quoteValidFor: cell(k.quoteValidFor)
    }, { emitEvent: true });
  }

  appendQuoteSnapshotQueryParts(queryParams: string[]): void {
    const k = this.quoteSnapshotQueryKeys;
    const enc = (controlName: 'preparedForName' | 'quoteEmail' | 'agentName' | 'quoteValidFor') =>
      encodeURIComponent(String(this.form.get(controlName)?.value ?? '').trim());
    queryParams.push(`${k.preparedForName}=${enc('preparedForName')}`);
    queryParams.push(`${k.quoteEmail}=${enc('quoteEmail')}`);
    queryParams.push(`${k.agentName}=${enc('agentName')}`);
    queryParams.push(`${k.quoteValidFor}=${enc('quoteValidFor')}`);
  }

  listingShareUrlsPresentAndValid(): boolean {
    if (!this.propertyListingLinks.length) {
      return true;
    }
    for (const link of this.propertyListingLinks) {
      const rawUrl = this.getResolvedListingUrl(link);
      if (!rawUrl) {
        this.toastr.error('A property listing link is missing. Please reload the quote and try again.', 'Listing Link');
        return false;
      }
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        this.toastr.error('A property listing link is not valid. Please reload the quote and try again.', 'Listing Link');
        return false;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        this.toastr.error('A property listing link is not valid. Please reload the quote and try again.', 'Listing Link');
        return false;
      }
    }
    return true;
  }

  refreshQuoteDocumentPreview(): void {
    const rawTemplate = this.form.get('quoteHtml')?.value?.trim() || '';
    if (!rawTemplate) {
      this.previewIframeHtml = '';
      this.previewIframeStyles = '';
      this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml('');
      this.iframeKey++;
      return;
    }

    const replaced = this.replacePlaceholders(rawTemplate);
    const result = this.documentHtmlService.processHtml(replaced, true);
    this.previewIframeHtml = result.processedHtml;
    this.previewIframeStyles = result.extractedStyles;
    this.safePreviewIframeHtml = this.sanitizer.bypassSecurityTrustHtml(result.processedHtml);
    this.iframeKey++;
  }

  onPreviewIframeLoad(): void {
    this.injectStylesIntoIframe();
    this.resizePreviewIframeToContent();
    window.setTimeout(() => this.resizePreviewIframeToContent(), 150);
    window.setTimeout(() => this.resizePreviewIframeToContent(), 500);
  }

  resizePreviewIframeToContent(): void {
    const iframe = this.previewIframe?.nativeElement;
    if (!iframe) {
      return;
    }

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      return;
    }

    const body = doc.body;
    const htmlEl = doc.documentElement;
    const contentHeight = Math.max(
      body?.scrollHeight || 0,
      body?.offsetHeight || 0,
      htmlEl?.clientHeight || 0,
      htmlEl?.scrollHeight || 0,
      htmlEl?.offsetHeight || 0
    );

    if (contentHeight > 0) {
      iframe.style.height = `${contentHeight + 12}px`;
    }
  }

  applyHeaderOfficeSelection(): void {
    this.selectedOffice = this.offices.find(office => office.officeId === this.headerOfficeId) || null;
    this.selectedAccountingOffice = this.accountingOffices.find(office => office.officeId === this.headerOfficeId) || null;
    this.refreshQuoteDocumentPreview();
  }

  onOfficeChanged(officeId: number | null): void {
    this.headerOfficeId = officeId;
    this.applyHeaderOfficeSelection();
  }

  onViewOfficeChange(value: string | number | null): void {
    if (value == null || value === '') {
      this.onOfficeChanged(null);
      return;
    }
    this.onOfficeChanged(Number(value));
  }

  viewQuote(): void {
    const url = `${RouterUrl.QuoteCreate}${this.buildQuoteCreateQueryString(true)}`;
    void this.router.navigateByUrl(url).then(navigated => {
      if (navigated) {
        this.refreshQuoteDocumentPreview();
      }
    });
  }

  buildQuoteCreateQueryString(includeView: boolean): string {
    const selectedPropertyIds = Array.from(new Set((this.propertyIds || []).map(propertyId => String(propertyId || '').trim()).filter(propertyId => propertyId.length > 0)));
    const queryParams: string[] = [];
    if (includeView) {
      queryParams.push('view=true');
    }
    if (selectedPropertyIds.length > 0) {
      queryParams.push(`propertyIds=${selectedPropertyIds.join(',')}`);
    }
    if (this.returnTo) {
      queryParams.push(`returnTo=${encodeURIComponent(this.returnTo)}`);
    }
    if (this.leadRentalIdForAttachment && this.leadRentalIdForAttachment > 0) {
      queryParams.push(`lrid=${this.leadRentalIdForAttachment}`);
    }
    this.appendQuoteSnapshotQueryParts(queryParams);
    return queryParams.length > 0 ? `?${queryParams.join('&')}` : '';
  }

  async saveQuote(): Promise<void> {
    const rawTemplate = this.form.get('quoteHtml')?.value?.trim() || '';
    if (!rawTemplate || !this.previewIframeHtml) {
      this.toastr.warning('The quote preview is not available. Please load the preview first.', 'Missing Preview');
      return;
    }

    const organizationId = this.authService.getUser()?.organizationId?.trim() || '';
    const officeId = this.selectedOffice?.officeId ?? this.headerOfficeId ?? this.authService.getUser()?.defaultOfficeId ?? null;
    if (!organizationId || officeId == null) {
      this.toastr.warning('The organization or office is not available. Please select an office.', 'Missing Selection');
      return;
    }

    this.isSubmitting = true;
    try {
      const htmlWithStyles = this.documentHtmlService.getPdfHtmlWithStyles(this.previewIframeHtml, this.previewIframeStyles);
      const fileName = `Quote_${this.utilityService.todayAsCalendarDateString()}.pdf`;

      const generateDto: GenerateDocumentFromHtmlDto = {
        htmlContent: htmlWithStyles,
        organizationId,
        officeId,
        officeName: this.selectedOffice?.name || this.companyNameDisplay || '',
        propertyId: this.propertyListingLinks[0]?.propertyId ?? null,
        reservationId: null,
        documentTypeId: Number(DocumentType.Quote),
        fileName
      };

      const generatedDocument = await firstValueFrom(this.documentService.generate(generateDto));
      await this.attachGeneratedQuoteToRentalLeadIfPresent(generatedDocument.documentPath);
      this.toastr.success('Document generated successfully', 'Success');
      this.documentReloadService.triggerReload();
      this.iframeKey++;
    } catch (err: unknown) {
      console.error('Quote save error:', err);
      this.toastr.error('The quote could not be created. Please try again later, or contact your administrator.', 'Error');
      this.iframeKey++;
    } finally {
      this.isSubmitting = false;
    }
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
          this.applyHeaderOfficeSelection();
        });
      },
      error: () => {
        this.offices = [];
        this.selectedOffice = null;
      }
    });
  }

  loadAccountingOffices(): void {
    this.accountingOfficeService.ensureAccountingOfficesLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.accountingOfficesSubscription?.unsubscribe();
        this.accountingOfficesSubscription = this.accountingOfficeService.getAllAccountingOffices().subscribe(offices => {
          this.accountingOffices = offices || [];
          this.applyHeaderOfficeSelection();
        });
      },
      error: () => {
        this.accountingOffices = [];
        this.selectedAccountingOffice = null;
      }
    });
  }

  loadQuoteProperty(propertyId: string): Promise<PropertyResponse | null> {
    return firstValueFrom(this.propertyService.getPropertyByGuid(propertyId)).catch(() => firstValueFrom(this.partnerService.getPropertyById(propertyId)));
  }

  createQuoteListingShare(property: PropertyResponse) {
    const propertyOrganizationId = String(property.organizationId || '').trim();
    if (propertyOrganizationId && propertyOrganizationId !== this.organizationId) {
      return this.partnerService.createPropertyShareLink(property.propertyId);
    }
    return this.propertyListingShareService.createPropertyShareLink(property.propertyId);
  }

  removePropertyListing(propertyId: string): void {
    const normalizedPropertyId = String(propertyId || '').trim();
    if (!normalizedPropertyId) {
      return;
    }
    this.propertyIds = (this.propertyIds || []).filter(id => String(id || '').trim() !== normalizedPropertyId);
    this.propertyListingLinks = this.propertyListingLinks.filter(link => link.propertyId !== normalizedPropertyId);
    if (this.propertyListingLinks.length === 0) {
      this.firstPropertyOfficeId = null;
    } else if (this.firstPropertyOfficeId != null && !this.propertyListingLinks.some(link => link.officeId === this.firstPropertyOfficeId)) {
      this.firstPropertyOfficeId = this.propertyListingLinks[0]?.officeId ?? null;
      this.headerOfficeId = this.firstPropertyOfficeId ?? this.globalOfficeId;
      this.applyHeaderOfficeSelection();
    }
    this.refreshQuoteDocumentPreview();
    this.markViewForCheck();
  }

  loadPropertyListingLinks(): void {
    const uniquePropertyIds = Array.from(new Set((this.propertyIds || [])
      .map(propertyId => String(propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)));
    if (uniquePropertyIds.length === 0) {
      this.propertyListingLinks = [];
      this.isLoadingLinks = false;
      this.refreshQuoteDocumentPreview();
      this.cdr.markForCheck();
      return;
    }

    this.isLoadingLinks = true;
    const requestedCount = uniquePropertyIds.length;
    Promise.all(uniquePropertyIds.map(async propertyId => {
      try {
        const property = await this.loadQuoteProperty(propertyId);
        if (!property) {
          return null;
        }
        const shareResponse = await firstValueFrom(this.createQuoteListingShare(property));
        const token = shareResponse.token;
        const listingUrl = this.propertyListingShareService.getPublicListingUrl(token);
        if (!listingUrl) {
          console.error('Quote listing URL missing: set propertyListingUiOrigin in environment or open RentAll in a normal browser context.', {
            propertyId
          });
          return null;
        }
        return {
          propertyId,
          propertyCode: property.propertyCode || propertyId,
          addressLine1: this.getPropertyQuoteAddressLine1(property),
          addressLine2: this.getPropertyQuoteAddressLine2(property),
          area: this.getAreaText(property),
          beds: `${property.bedrooms ?? 0}/${property.bathrooms ?? 0}`,
          price: this.getPriceText(property),
          parking: property.parking ? 'Yes' : 'No',
          petFriendly: property.petsAllowed ? 'Yes' : 'No',
          petFee: this.getFeeDollarsText(property, 'petFee'),
          departureFee: this.getFeeDollarsText(property, 'departureFee'),
          maidServiceFee: this.getFeeDollarsText(property, 'maidServiceFee'),
          url: listingUrl,
          officeId: property.officeId ?? null
        } as QuotePropertyListingLink;
      } catch (err: unknown) {
        console.error('Quote listing link failed', { propertyId }, err);
        return null;
      }
    })).then(links => {
      const resolved = links.filter((link): link is QuotePropertyListingLink => link !== null);
      if (resolved.length < requestedCount) {
        this.toastr.warning('Some listing links could not be created. Please try again later, or contact your administrator.', 'Quote Links');
      }
      if (!environment.production && environment.propertyListingHrefLogDebug && resolved.length > 0) {
        console.info('[Quote listing href debug]', resolved.map(l => ({ propertyCode: l.propertyCode, url: l.url })));
      }
      const previousPriceByPropertyId = new Map(this.propertyListingLinks.map(link => [link.propertyId, link.price]));
      const previousPetFeeByPropertyId = new Map(this.propertyListingLinks.map(link => [link.propertyId, link.petFee]));
      const previousDepartureFeeByPropertyId = new Map(this.propertyListingLinks.map(link => [link.propertyId, link.departureFee]));
      const previousMaidServiceFeeByPropertyId = new Map(this.propertyListingLinks.map(link => [link.propertyId, link.maidServiceFee]));
      this.propertyListingLinks = resolved.map(link => {
        let next = link;
        if (previousPriceByPropertyId.has(link.propertyId)) {
          next = { ...next, price: previousPriceByPropertyId.get(link.propertyId)! };
        }
        if (previousPetFeeByPropertyId.has(link.propertyId)) {
          next = { ...next, petFee: previousPetFeeByPropertyId.get(link.propertyId)! };
        }
        if (previousDepartureFeeByPropertyId.has(link.propertyId)) {
          next = { ...next, departureFee: previousDepartureFeeByPropertyId.get(link.propertyId)! };
        }
        if (previousMaidServiceFeeByPropertyId.has(link.propertyId)) {
          next = { ...next, maidServiceFee: previousMaidServiceFeeByPropertyId.get(link.propertyId)! };
        }
        return next;
      });
      this.firstPropertyOfficeId = this.propertyListingLinks[0]?.officeId ?? null;
      this.headerOfficeId = this.firstPropertyOfficeId ?? this.globalOfficeId;
      this.applyHeaderOfficeSelection();
    }).finally(() => {
      this.isLoadingLinks = false;
      this.refreshQuoteDocumentPreview();
      this.cdr.markForCheck();
    });
  }

  syncPageReadyFromLoadItems(): void {
    this.isPageReady = this.itemsToLoad$.value.size === 0;
    this.markViewForCheck();
  }
  //#endregion

  //#region Get Methods
  get officeTitleBarOptions(): { value: number, label: string }[] {
    return this.offices.map(office => ({
      value: office.officeId,
      label: office.name
    }));
  }

  get currentUserFullName(): string {
    const currentUser = this.authService.getUser();
    const fullName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    return fullName || '';
  }

  get officeLogoUrl(): string | null {
    const fileDetails = this.selectedAccountingOffice?.fileDetails || this.selectedOffice?.fileDetails;
    if (!fileDetails) {
      return null;
    }
    if (fileDetails.dataUrl) {
      return fileDetails.dataUrl;
    }
    if (fileDetails.file) {
      if (fileDetails.file.startsWith('data:')) {
        return fileDetails.file;
      }
      return `data:${fileDetails.contentType || 'image/png'};base64,${fileDetails.file}`;
    }
    return null;
  }

  get companyNameDisplay(): string {
    const organizationName = String((this.authService.getUser() as any)?.organizationName || '').trim() || 'AvenueWest';
    const officeName = this.selectedAccountingOffice?.name?.trim() || this.selectedOffice?.name?.trim() || '';
    if (!officeName) {
      return organizationName;
    }
    if (officeName.toLowerCase().startsWith(organizationName.toLowerCase())) {
      return officeName;
    }
    return `${organizationName} ${officeName}`.trim();
  }

  get companyAddressLine1(): string {
    const address1 = this.selectedAccountingOffice?.address1?.trim() || this.selectedOffice?.address1?.trim() || '';
    const suite = this.selectedAccountingOffice?.suite?.trim() || this.selectedOffice?.suite?.trim() || '';
    return [address1, suite].filter(Boolean).join(' ');
  }

  get companyAddressLine2(): string {
    const city = this.selectedAccountingOffice?.city?.trim() || this.selectedOffice?.city?.trim() || '';
    const state = this.selectedAccountingOffice?.state?.trim() || this.selectedOffice?.state?.trim() || '';
    const zip = this.selectedAccountingOffice?.zip?.trim() || this.selectedOffice?.zip?.trim() || '';
    const stateZip = [state, zip].filter(Boolean).join(' ');
    return [city, stateZip].filter(Boolean).join(', ');
  }

  get currentUserEmail(): string {
    return this.selectedAccountingOffice?.email?.trim() || this.authService.getUser()?.email || '';
  }

  get quoteListingColumnFlags(): QuoteListingColumnFlags {
    const o = this.selectedOffice;
    return {
      propertyCode: !!o?.quotePropertyCode,
      petFee: !!o?.quotePetFee,
      departureFee: !!o?.quoteDepartureFee,
      maidFee: !!o?.quoteMaidFee
    };
  }
  //#endregion

  //#region Formatting Methods
  getPropertyQuoteAddressLine1(property: PropertyResponse): string {
    const address1 = String(property.address1 || '').trim();
    const suite = String(property.suite || '').trim().replace(/^#+\s*/, '');
    const streetParts: string[] = [];
    if (address1) {
      streetParts.push(address1);
    }
    if (suite) {
      streetParts.push(`#${suite}`);
    }
    return streetParts.join(' ');
  }

  getPropertyQuoteAddressLine2(property: PropertyResponse): string {
    const city = String(property.city || '').trim();
    const state = String(property.state || '').trim();
    const zip = String(property.zip || '').trim();
    const stateZip = [state, zip].filter(Boolean).join(' ');
    return [city, stateZip].filter(Boolean).join(', ');
  }

  getAreaText(property: PropertyResponse): string {
    return property.neighborhood?.trim() || property.city?.trim() || property.officeName?.trim() || '';
  }

  getPriceText(property: PropertyResponse): string {
    const monthly = Number(property.monthlyRate || 0);
    const daily = Number(property.dailyRate || 0);
    return `$${this.formatWholeCurrency(monthly)}/$${this.formatWholeCurrency(daily)}`;
  }

  getFeeDollarsText(property: PropertyResponse, field: 'departureFee' | 'maidServiceFee' | 'petFee'): string {
    const raw = property[field];
    const n = Number(raw ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    return `$${safe.toFixed(2)}`;
  }

  formatWholeCurrency(value: number): string {
    const normalized = Number.isFinite(value) ? value : 0;
    return String(Math.round(normalized));
  }

  getDefaultQuoteValidUntilDate(): string {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return date.toLocaleDateString('en-US');
  }
  //#endregion

  //#region Quote Template Replacement
  escapeHtml(text: string | null | undefined): string {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  escapeHtmlAttribute(text: string | null | undefined): string {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;');
  }

  getResolvedListingUrl(link: QuotePropertyListingLink): string {
    const diagnostic = String(environment.propertyListingHrefDiagnostic || '').trim();
    const chosen = diagnostic.length > 0 ? diagnostic : link.url || '';
    return this.stripSurroundingAngleBracketsFromUrl(String(chosen).trim());
  }

  stripSurroundingAngleBracketsFromUrl(url: string): string {
    const trimmed = String(url || '').trim();
    if (trimmed.length >= 2 && trimmed.startsWith('<') && trimmed.endsWith('>')) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  }

  replacePlaceholders(html: string): string {
    let result = html;

    const logo = this.officeLogoUrl || '';
    if (logo) {
      result = result.replace(/\{\{officeLogoBase64\}\}/g, logo);
    } else {
      result = result.replace(/<img[^>]*src=["']\{\{officeLogoBase64\}\}["'][^>]*\/?>/gi, '');
      result = result.replace(/\{\{officeLogoBase64\}\}/g, '');
    }

    result = result.replace(/\{\{companyNameDisplay\}\}/g, this.escapeHtml(this.companyNameDisplay));
    result = result.replace(/\{\{companyAddressLine1\}\}/g, this.escapeHtml(this.companyAddressLine1));
    result = result.replace(/\{\{companyAddressLine2\}\}/g, this.escapeHtml(this.companyAddressLine2));
    result = result.replace(/\{\{quoteContactEmail\}\}/g, this.escapeHtml(this.currentUserEmail));

    result = result.replace(/\{\{preparedForName\}\}/g, this.escapeHtml(this.form.get('preparedForName')?.value ?? ''));
    result = result.replace(/\{\{quoteEmail\}\}/g, this.escapeHtml(this.form.get('quoteEmail')?.value ?? ''));
    result = result.replace(/\{\{agentName\}\}/g, this.escapeHtml(this.form.get('agentName')?.value ?? ''));
    result = result.replace(/\{\{quoteValidThru\}\}/g, this.escapeHtml(this.form.get('quoteValidFor')?.value ?? ''));

    result = result.replace(/\{\{propertyListingColgroup\}\}/g, this.buildPropertyListingColgroupHtml());
    result = result.replace(/\{\{propertyListingHeaderRow\}\}/g, this.buildPropertyListingHeaderRowHtml());
    result = result.replace(/\{\{propertyListingRows\}\}/g, this.buildPropertyListingRowsHtml());

    result = result.replace(/\{\{quotePrefaceBlock\}\}/g, this.buildQuoteOfficePrefaceBlock());
    result = result.replace(/\{\{quoteSuffixBlock\}\}/g, this.buildQuoteOfficeSuffixBlock());
    result = result.replace(/\{\{quoteDisclaimerBlock\}\}/g, this.buildQuoteOfficeDisclaimerBlock());

    result = result.replace(/\{\{[^}]+\}\}/g, '');
    return result;
  }

  buildQuoteOfficeMultilineHtml(text: string): string {
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      return '';
    }
    if (this.looksLikeOfficeHtmlContent(trimmed)) {
      return trimmed;
    }
    return this.escapeHtml(trimmed).replace(/\r\n|\r|\n/g, '<br>');
  }

  looksLikeOfficeHtmlContent(value: string): boolean {
    return /<[a-z/!?]/i.test(value);
  }

  /** Merge tokens in office quote HTML; includes {{deposit}} / {{sdw}} from office default deposit / SDW. */
  replaceQuoteTextMergeTokens(text: string): string {
    if (!text) {
      return text;
    }
    const f = this.form;
    const esc = (v: unknown) => this.escapeHtml(String(v ?? ''));
    const office = this.selectedOffice;
    const replacements: Array<[RegExp, string]> = [
      [/\{\{preparedForName\}\}/g, esc(f?.get('preparedForName')?.value)],
      [/\{\{quoteEmail\}\}/g, esc(f?.get('quoteEmail')?.value)],
      [/\{\{agentName\}\}/g, esc(f?.get('agentName')?.value)],
      [/\{\{quoteValidThru\}\}/g, esc(f?.get('quoteValidFor')?.value)],
      [/\{\{companyNameDisplay\}\}/g, esc(this.companyNameDisplay)],
      [/\{\{companyAddressLine1\}\}/g, esc(this.companyAddressLine1)],
      [/\{\{companyAddressLine2\}\}/g, esc(this.companyAddressLine2)],
      [/\{\{quoteContactEmail\}\}/g, esc(this.currentUserEmail)],
      [/\{\{officeName\}\}/g, esc(office?.name)],
      [/\{\{officeCode\}\}/g, esc(office?.officeCode)],
      [/\{\{deposit\}\}/g, esc(this.formatterService.currencyUsd(Number(office?.defaultDeposit ?? 0)))],
      [/\{\{sdw\}\}/g, esc(this.formatterService.currencyUsd(Number(office?.defaultSdw ?? 0)))]
    ];
    let result = text;
    for (const [pattern, value] of replacements) {
      result = result.replace(pattern, value);
    }
    return result;
  }

  buildQuoteOfficePrefaceBlock(): string {
    const raw = this.selectedOffice?.quotePreface?.trim() || '';
    if (!raw) {
      return '';
    }
    const merged = this.replaceQuoteTextMergeTokens(raw);
    return `<div class="quote-office-preface">${this.buildQuoteOfficeMultilineHtml(merged)}</div>`;
  }

  buildQuoteOfficeSuffixBlock(): string {
    const raw = this.selectedOffice?.quoteSuffix?.trim() || '';
    if (!raw) {
      return '';
    }
    const merged = this.replaceQuoteTextMergeTokens(raw);
    return `<div class="quote-office-suffix">${this.buildQuoteOfficeMultilineHtml(merged)}</div>`;
  }

  buildQuoteOfficeDisclaimerBlock(): string {
    const raw = this.selectedOffice?.quoteDisclaimer?.trim() || '';
    if (!raw) {
      return '';
    }
    const merged = this.replaceQuoteTextMergeTokens(raw);
    return `<div class="quote-office-disclaimer">${this.buildQuoteOfficeMultilineHtml(merged)}</div>`;
  }

  buildPropertyListingColgroupHtml(): string {
    const f = this.quoteListingColumnFlags;
    const cols: string[] = ['<colgroup>'];
    if (f.propertyCode) {
      cols.push('<col style="width:12ch" />');
    }
    cols.push('<col style="width:17ch" />');
    cols.push('<col style="width:3.65rem" />');
    cols.push('<col />');
    cols.push('<col />');
    cols.push('<col />');
    if (f.petFee) {
      cols.push('<col />');
    }
    if (f.departureFee) {
      cols.push('<col />');
    }
    if (f.maidFee) {
      cols.push('<col />');
    }
    cols.push('<col />');
    cols.push('</colgroup>');
    return cols.join('');
  }

  getPropertyListingColumnCount(): number {
    const f = this.quoteListingColumnFlags;
    let n = 0;
    if (f.propertyCode) {
      n++;
    }
    n += 5;
    if (f.petFee) {
      n++;
    }
    if (f.departureFee) {
      n++;
    }
    if (f.maidFee) {
      n++;
    }
    n++;
    return n;
  }

  buildPropertyListingHeaderRowHtml(): string {
    const f = this.quoteListingColumnFlags;
    const cells: string[] = [];
    if (f.propertyCode) {
      cells.push('<th class="quote-property-col">Property</th>');
    }
    cells.push('<th class="quote-address-col">Address</th>');
    cells.push('<th class="text-center quote-beds-col">B/B</th>');
    cells.push('<th class="text-center quote-rate-col">Rate</th>');
    cells.push('<th class="text-center quote-parking-col">Parking</th>');
    cells.push('<th class="text-center quote-pet-friendly-col">Pets</th>');
    if (f.petFee) {
      cells.push('<th class="text-center quote-pet-fee-col">Pet Fee</th>');
    }
    if (f.departureFee) {
      cells.push('<th class="text-center quote-departure-fee-col">Departure</th>');
    }
    if (f.maidFee) {
      cells.push('<th class="text-center quote-maid-fee-col">Maid</th>');
    }
    cells.push('<th class="text-center quote-link-col">Link</th>');
    return `<tr>${cells.join('')}</tr>`;
  }

  buildPropertyListingRowsHtml(): string {
    if (!this.propertyListingLinks.length) {
      const colspan = this.getPropertyListingColumnCount();
      return `<tr><td colspan="${colspan}">No property listings selected.</td></tr>`;
    }
    const f = this.quoteListingColumnFlags;
    return this.propertyListingLinks.map(link => {
      const rawUrl = this.getResolvedListingUrl(link);
      const href = this.escapeHtmlAttribute(rawUrl);
      const linkCell = `<td class="quote-link-col"><a href="${href}" class="quote-link" target="_blank" rel="noopener noreferrer">View Listing</a></td>`;
      const cells: string[] = [];
      if (f.propertyCode) {
        cells.push(`<td class="quote-property-col">${this.escapeHtml(link.propertyCode)}</td>`);
      }
      const addrParts: string[] = [];
      if (link.addressLine1) {
        addrParts.push(`<div class="quote-address-line1">${this.escapeHtml(link.addressLine1)}</div>`);
      }
      if (link.addressLine2) {
        addrParts.push(`<div class="quote-address-line2">${this.escapeHtml(link.addressLine2)}</div>`);
      }
      const addrInner = addrParts.length > 0 ? addrParts.join('') : '&nbsp;';
      cells.push(`<td class="quote-address-col">${addrInner}</td>`);
      cells.push(`<td class="text-center quote-beds-col">${this.escapeHtml(link.beds)}</td>`);
      cells.push(`<td class="text-center quote-rate-col">${this.escapeHtml(link.price)}</td>`);
      cells.push(`<td class="text-center quote-parking-col">${this.escapeHtml(link.parking)}</td>`);
      cells.push(`<td class="text-center quote-pet-friendly-col">${this.escapeHtml(link.petFriendly)}</td>`);
      if (f.petFee) {
        cells.push(`<td class="text-center quote-pet-fee-col">${this.escapeHtml(link.petFee)}</td>`);
      }
      if (f.departureFee) {
        cells.push(`<td class="text-center quote-departure-fee-col">${this.escapeHtml(link.departureFee)}</td>`);
      }
      if (f.maidFee) {
        cells.push(`<td class="text-center quote-maid-fee-col">${this.escapeHtml(link.maidServiceFee)}</td>`);
      }
      cells.push(linkCell);
      return `<tr class="ledger-line-row">${cells.join('')}</tr>`;
    }).join('\n');
  }
  //#endregion

  //#region Abstract BaseDocumentComponent
  getDocumentConfig(): DocumentConfig {
    const currentUser = this.authService.getUser();
    return {
      previewIframeHtml: this.previewIframeHtml,
      previewIframeStyles: this.previewIframeStyles,
      organizationId: currentUser?.organizationId || null,
      selectedOfficeId: this.selectedOffice?.officeId ?? this.headerOfficeId ?? currentUser?.defaultOfficeId ?? null,
      selectedOfficeName: this.selectedOffice?.name || this.companyNameDisplay || '',
      selectedReservationId: null,
      propertyId: this.propertyListingLinks[0]?.propertyId ?? null,
      isDownloading: this.isDownloading
    };
  }

  setDownloading(value: boolean): void {
    this.isDownloading = value;
  }

  override async onEmail(_emailConfig?: EmailConfig): Promise<void> {
    if (!this.previewIframeHtml) {
      this.toastr.warning('Please load the quote preview before emailing.', 'No Preview');
      return;
    }

    if (!this.listingShareUrlsPresentAndValid()) {
      return;
    }

    const toEmail = String(this.form.get('quoteEmail')?.value || '').trim();
    const toName = String(this.form.get('preparedForName')?.value || '').trim();

    const currentUser = this.authService.getUser();
    const fromEmail = currentUser?.email || '';
    const fromName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    if (!fromEmail || !fromName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', 'No Sender');
      return;
    }

    const attachmentFileName = `Quote_${this.utilityService.todayAsCalendarDateString()}.pdf`;
    const salutationFirstName = this.getQuoteEmailRecipientFirstName(toName);
    const helloPlain = salutationFirstName ? `Hello ${salutationFirstName},\n\n` : `Hello,\n\n`;
    const helloHtml = salutationFirstName
      ? `<p>Hello ${this.escapeHtml(salutationFirstName)},</p>`
      : `<p>Hello,</p>`;
    const senderPhoneRaw = String(currentUser?.phone || '').trim();
    const senderPhone = senderPhoneRaw ? (this.formatterService.phoneNumber(senderPhoneRaw) || '').trim() : '';
    const plainTextContent =
      helloPlain +
      `Please find your corporate housing proposal attached.\n\n` +
      `Regards,\n${fromName}` +
      (senderPhone ? `\n${senderPhone}` : '') +
      `\n`;
    const signatureHtml =
      `<p>Regards,<br />${this.escapeHtml(fromName)}` +
      (senderPhone ? `<br />${this.escapeHtml(senderPhone)}` : '') +
      `</p>`;
    const emailBodyHtml =
      helloHtml +
      `<p>Please find your corporate housing proposal attached.</p>` +
      signatureHtml;

    const emailConfig: EmailConfig = {
      subject: 'Corporate Housing Proposal',
      toEmail,
      toName,
      fromEmail,
      fromName,
      documentType: DocumentType.Quote,
      emailType: EmailType.Proposal,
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
    this.navigateToEmailCreatePage();
  }

  navigateToEmailCreatePage(): void {
    this.router.navigateByUrl(RouterUrl.EmailCreate);
  }

  override onPrint(): void {
    super.onPrint('Please load the quote preview before printing.');
  }

  override async onDownload(): Promise<void> {
    const fileName = `Quote_${this.utilityService.todayAsCalendarDateString()}.pdf`;
    const downloadConfig: DownloadConfig = {
      fileName,
      documentType: DocumentType.Quote,
      noPreviewMessage: 'Please load the quote preview before downloading.',
      noSelectionMessage: 'The organization or office is not available. Please select an office.'
    };
    await super.onDownload(downloadConfig);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  getQuoteEmailRecipientFirstName(preparedForDisplayName: string): string {
    const trimmed = String(preparedForDisplayName || '').trim();
    if (!trimmed) {
      return '';
    }
    return trimmed.split(/\s+/)[0] || trimmed;
  }

  async attachGeneratedQuoteToRentalLeadIfPresent(documentPath: string | null | undefined): Promise<void> {
    const rentalId = this.leadRentalIdForAttachment;
    const normalizedPath = String(documentPath || '').trim();
    if (!rentalId || !normalizedPath) {
      return;
    }
    try {
      const rentalLead = await firstValueFrom(this.leadsService.getRentalLeadById(rentalId));
      const updateBody = this.mappingService.mapLeadRentalResponseToUpdateRequest(rentalLead, normalizedPath);
      await firstValueFrom(this.leadsService.updateRentalLead(updateBody));
    } catch (error: unknown) {
      console.error('Quote attachment update failed for rental lead', { rentalId, documentPath: normalizedPath }, error);
      this.toastr.warning('The quote was saved, but it could not be attached to the lead.', 'Attachment Warning', PartialResultToast);
    }
  }

  back(): void {
    if (this.isViewMode) {
      this.router.navigateByUrl(`${RouterUrl.QuoteCreate}${this.buildQuoteCreateQueryString(false)}`);
      return;
    }

    if (this.returnTo === 'reservation-board') {
      this.router.navigateByUrl(RouterUrl.ReservationBoard);
      return;
    }

    this.router.navigateByUrl(RouterUrl.PropertyList);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.accountingOfficesSubscription?.unsubscribe();
    this.queryParamsSubscription?.unsubscribe();
    this.formSubscription?.unsubscribe();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
