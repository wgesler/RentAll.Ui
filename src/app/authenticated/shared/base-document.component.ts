import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { take } from 'rxjs';
import { DocumentExportService } from '../../services/document-export.service';
import { DocumentHtmlService } from '../../services/document-html.service';
import { GenerateDocumentFromHtmlDto } from '../documents/models/document.model';
import { AuthService } from '../../services/auth.service';
import { GlobalSelectionService } from '../organizations/services/global-selection.service';
import { OfficeService } from '../organizations/services/office.service';
import { OfficeResponse } from '../organizations/models/office.model';
import { DocuSignService } from '../email/services/docusign.service';
import { EmailService } from '../email/services/email.service';
import { DocumentService } from '../documents/services/document.service';
import { extractDocuSignConsentUrl, isDocuSignConsentRequired } from '../email/utils/docusign-error.util';
import { sendDocumentDocuSign } from '../email/utils/send-document-docusign';
import { sendDocumentEmail } from '../email/utils/send-document-email';
import { DocuSignConsentDialogComponent } from './modals/docusign-consent-dialog/docusign-consent-dialog.component';
import { DocumentConfig, DocuSignConfig, DownloadConfig, EmailConfig } from './models/base-document.model';

export abstract class BaseDocumentComponent {
  protected documentService = inject(DocumentService);
  protected documentExportService = inject(DocumentExportService);
  protected documentHtmlService = inject(DocumentHtmlService);
  protected toastr = inject(ToastrService);
  protected emailService = inject(EmailService);
  protected authService = inject(AuthService);
  protected docuSignService = inject(DocuSignService);
  private readonly docuSignGlobalSelectionService = inject(GlobalSelectionService);
  private readonly docuSignOfficeService = inject(OfficeService);
  private readonly dialog = inject(MatDialog);
  private readonly docuSignDestroyRef = inject(DestroyRef);

  isSendingDocuSign = false;
  docuSignOffices: OfficeResponse[] = [];
  docuSignGlobalOfficeId: number | null = null;

  constructor() {
    this.docuSignOfficeService.getAllOffices().pipe(takeUntilDestroyed(this.docuSignDestroyRef)).subscribe(offices => {
      this.docuSignOffices = offices || [];
    });
    this.docuSignGlobalSelectionService.getSelectedOfficeId$().pipe(takeUntilDestroyed(this.docuSignDestroyRef)).subscribe(officeId => {
      this.docuSignGlobalOfficeId = officeId;
    });
  }

  //#region Form Response Methods
  async onDownload(downloadConfig: DownloadConfig): Promise<void> {
    const config = this.getDocumentConfig();

    if (!config.previewIframeHtml) {
      this.toastr.warning(downloadConfig.noPreviewMessage, 'No Preview');
      return;
    }

    if (!config.organizationId || !config.selectedOfficeId) {
      this.toastr.warning(downloadConfig.noSelectionMessage, 'No Selection');
      return;
    }

    this.setDownloading(true);
    
    const htmlWithStyles = this.documentHtmlService.getPdfHtmlWithStyles(
      config.previewIframeHtml,
      config.previewIframeStyles,
      config.printStyleOptions
    );

    const generateDto: GenerateDocumentFromHtmlDto = {
      htmlContent: htmlWithStyles,
      organizationId: config.organizationId,
      officeId: config.selectedOfficeId,
      officeName: config.selectedOfficeName || '',
      propertyId: config.propertyId || null,
      reservationId: config.selectedReservationId || null,
      documentTypeId: Number(downloadConfig.documentType), 
      fileName: downloadConfig.fileName,
      landscape: config.printStyleOptions?.landscape === true
    };

    // Use server-side PDF generation
    this.documentService.generateDownload(generateDto).pipe(take(1)).subscribe({
      next: (pdfBlob: Blob) => {
        this.documentExportService.downloadBlob(pdfBlob, downloadConfig.fileName);
        this.setDownloading(false);
      },
      error: (error: HttpErrorResponse) => {
        this.setDownloading(false);
        const errorMsg = downloadConfig.errorMessage || 'The PDF could not be created. Please try again later, or contact your administrator.';
        this.toastr.error(errorMsg, 'Error');
        console.error('PDF generation error:', error);
      }
    });
  }

  onPrint(noPreviewMessage: string): void {
    const config = this.getDocumentConfig();

    if (!config.previewIframeHtml) {
      this.toastr.warning(noPreviewMessage, 'No Preview');
      return;
    }

    // Get the HTML with styles injected
    const htmlWithStyles = this.documentHtmlService.getPreviewHtmlWithStyles(
      config.previewIframeHtml,
      config.previewIframeStyles,
      config.printStyleOptions
    );
    this.documentExportService.printHTML(htmlWithStyles);
  }

  async onEmail(emailConfig: EmailConfig): Promise<void> {
    const config = this.getDocumentConfig();

    if (!config.previewIframeHtml) {
      this.toastr.warning('There is no document to email. Please generate the document first.', 'No Preview');
      return;
    }

    if (!config.organizationId || !config.selectedOfficeId) {
      this.toastr.warning('Please select an office and try again.', 'No Selection');
      return;
    }

    const fromEmail = emailConfig?.fromEmail?.trim() || '';
    const fromName = emailConfig?.fromName?.trim() || '';
    if (!fromEmail || !fromName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', 'No Sender');
      return;
    }

    const toEmail = emailConfig?.toEmail?.trim() || '';
    const toName = emailConfig?.toName?.trim() || '';
    if (!toEmail || !toName) {
      this.toastr.warning("The recipient's email is missing. Please add it and try again.", 'No Email');
      return;
    }

    const plainTextContent = emailConfig?.plainTextContent?.trim() || '';
    const htmlContent = emailConfig?.htmlContent?.trim() || '';
 
    try {
      await sendDocumentEmail(
        {
          documentService: this.documentService,
          documentHtmlService: this.documentHtmlService,
          emailService: this.emailService
        },
        config,
        {
          ...emailConfig,
          fromEmail,
          fromName,
          toEmail,
          toName,
          plainTextContent,
          htmlContent
        }
      );
      this.toastr.success('Email sent successfully.', 'Success');
    } catch (error) {
      const errorMsg = emailConfig.errorMessage || 'The email could not be sent. Please try again later, or contact your administrator.';
      this.toastr.error(errorMsg, 'Error');
    }
  }

  async onDocuSign(docuSignConfig: DocuSignConfig): Promise<void> {
    if (!this.canUseDocuSign) {
      return;
    }

    const config = this.getDocumentConfig();

    if (!config.previewIframeHtml) {
      this.toastr.warning('There is no document to send for signature. Please generate the document first.', 'No Preview');
      return;
    }

    if (!config.organizationId || !config.selectedOfficeId) {
      this.toastr.warning('Please select an office and try again.', 'No Selection');
      return;
    }

    const signers = (docuSignConfig?.signers || [])
      .map(signer => ({
        email: signer.email?.trim() || '',
        name: signer.name?.trim() || '',
        routingOrder: signer.routingOrder
      }))
      .filter(signer => signer.email && signer.name);

    if (signers.length === 0) {
      this.toastr.warning("The signer's email is missing. Please add it and try again.", 'No Signer');
      return;
    }

    const subject = docuSignConfig?.subject?.trim() || '';
    if (!subject) {
      this.toastr.warning('Email subject is required.', 'No Subject');
      return;
    }

    const currentUser = this.authService.getUser();
    const senderEmail = currentUser?.email?.trim() || '';
    const senderName = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim();
    if (!senderEmail || !senderName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', 'No Sender');
      return;
    }

    const returnUrl = this.buildDocuSignReturnUrl();
    if (!returnUrl) {
      this.toastr.warning('DocuSign could not be opened. Please refresh the page and try again.', 'DocuSign');
      return;
    }

    const docuSignWindow = window.open('', '_blank');
    if (!docuSignWindow) {
      this.toastr.warning('Please allow pop-ups to open DocuSign in a new tab.', 'DocuSign');
      return;
    }

    docuSignWindow.document.title = 'DocuSign';
    docuSignWindow.document.body.innerHTML =
      '<p style="font-family: Arial, sans-serif; padding: 12px;">Preparing DocuSign...</p>';

    const { userId, apiAccountId, baseUri } = this.resolveDocuSignCredentials(config.selectedOfficeId);

    this.isSendingDocuSign = true;

    try {
      const response = await sendDocumentDocuSign(
        {
          documentHtmlService: this.documentHtmlService,
          docuSignService: this.docuSignService
        },
        config,
        {
          ...docuSignConfig,
          subject,
          signers
        },
        {
          returnUrl,
          senderEmail,
          senderName,
          userId,
          apiAccountId,
          baseUri
        }
      );

      const senderViewUrl = this.resolveDocuSignSenderViewUrl(response);
      if (!senderViewUrl) {
        docuSignWindow.close();
        this.toastr.warning('The DocuSign draft was created, but it could not be opened. Please open it from DocuSign.', 'DocuSign');
        return;
      }

      docuSignWindow.location.href = senderViewUrl;
      this.toastr.success('DocuSign opened in a new tab. Place signature fields, then send the envelope.', 'Success');
    } catch (error) {
      docuSignWindow.close();
      const fallbackMsg = docuSignConfig.errorMessage || 'The document could not be sent for signature. Please try again later, or contact your administrator.';
      this.handleDocuSignError(error, fallbackMsg);
    } finally {
      this.isSendingDocuSign = false;
    }
  }
  //#endregion

  //#region Get Methods
  get hasDocuSignAccess(): boolean {
    return this.authService.hasDocuSignAccess();
  }

  get canUseDocuSign(): boolean {
    return this.authService.canUseDocuSign();
  }
  //#endregion

  //#region Helper Methods
  abstract getDocumentConfig(): DocumentConfig;

  abstract setDownloading(value: boolean): void;

resolveDocuSignCredentials(officeId: number | null): { userId: string | null; apiAccountId: string | null; baseUri: string | null }
 {
    const docuSignUserId = this.authService.getUser()?.docuSignUserId?.trim() || null;

    const resolvedOfficeId = officeId ?? this.docuSignGlobalOfficeId;
    if (!resolvedOfficeId) {
      return { userId: docuSignUserId, apiAccountId: null, baseUri: null };
    }

    const office = this.docuSignOffices.find(o => o.officeId === resolvedOfficeId);
    return {
      userId: docuSignUserId,
      apiAccountId: office?.docuSignApiAccountId?.trim() || null,
      baseUri: office?.docuSignBaseUri?.trim() || null
    };
  }

buildDocuSignReturnUrl(): string {
    if (typeof window === 'undefined') {
      return '';
    }

    return new URL('assets/docusign-return.html', window.location.origin + '/').href;
  }

resolveDocuSignSenderViewUrl(
    response: { senderViewUrl?: string; SenderViewUrl?: string } | null | undefined
  ): string {
    return String(response?.senderViewUrl || response?.SenderViewUrl || '').trim();
  }

  fitPreviewIframe(event: Event): void {
    this.documentHtmlService.fitIframeToContent(event.target as HTMLIFrameElement | null);
  }

  injectStylesIntoIframe(): void {
    const config = this.getDocumentConfig();
    this.documentHtmlService.injectStylesIntoIframe(config.previewIframeStyles);
  }

handleDocuSignError(error: unknown, fallbackMsg: string): void {
    const errorMsg = this.getDocuSignErrorMessage(error, fallbackMsg);
    console.error('DocuSign error:', error);

    if (isDocuSignConsentRequired(errorMsg)) {
      const consentUrl = extractDocuSignConsentUrl(errorMsg);
      if (consentUrl) {
        this.dialog.open(DocuSignConsentDialogComponent, {
          data: { consentUrl },
          width: '32rem'
        });
        return;
      }
    }

    // The server's text for a failed send is short; the fallback also says what to do next.
    const isServerFailure = error instanceof HttpErrorResponse && error.status >= 500;
    this.toastr.error(isServerFailure ? fallbackMsg : errorMsg, 'Error');
  }

getDocuSignErrorMessage(error: unknown, fallbackMsg: string): string {
    if (!(error instanceof HttpErrorResponse)) {
      return fallbackMsg;
    }

    const payload = error.error;
    if (typeof payload === 'string' && payload.trim()) {
      return payload.trim();
    }

    if (payload && typeof payload === 'object' && 'message' in payload) {
      const message = (payload as { message?: unknown }).message;
      if (typeof message === 'string' && message.trim()) {
        return message.trim();
      }
    }

    return fallbackMsg;
  }
  //#endregion
}
