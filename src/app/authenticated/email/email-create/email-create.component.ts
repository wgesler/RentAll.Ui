import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { RouterUrl } from '../../../app.routes';
import { MaterialModule } from '../../../material.module';
import { CommonMessage } from '../../../enums/common-message-enum';
import { DocumentHtmlService } from '../../../services/document-html.service';
import { ImageOptimizationFailedError, UtilityService } from '../../../services/utility.service';
import { FileDetails } from '../../documents/models/document.model';
import { DocumentService } from '../../documents/services/document.service';
import { EmailConfig } from '../../shared/models/base-document.model';
import { EmailCreateDraft } from '../models/email-create.model';
import { EmailService } from '../services/email.service';
import { EmailCreateDraftService } from '../services/email-create-draft.service';
import { sendDocumentEmail, splitEmailList } from '../utils/send-document-email';
import { applySystemUserOutboundSender, isSystemUserAccountSender } from '../utils/system-user-outbound-sender';

@Component({
  standalone: true,
  selector: 'app-email-create',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './email-create.component.html',
  styleUrl: './email-create.component.scss'
})
export class EmailCreateComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private draftService = inject(EmailCreateDraftService);
  private documentService = inject(DocumentService);
  private documentHtmlService = inject(DocumentHtmlService);
  private emailService = inject(EmailService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);
  private sanitizer = inject(DomSanitizer);

  draft: EmailCreateDraft | null = null;
  form: FormGroup = this.buildForm();
  isSending = false;
  isMissingDraft = false;
  isViewOnly = false;
  additionalAttachments: FileDetails[] = [];
  usesFixedSystemSender = false;
  maxAdditionalAttachments = 5;
  maxAdditionalAttachmentBytes = 10 * 1024 * 1024;
  initialPlainTextContent = '';
  handedOff = false;
  keepWait = false;

  //#region Email Create
  ngOnInit(): void {
    const draft = this.draftService.getDraft();
    if (!draft) {
      this.isMissingDraft = true;
      return;
    }

    this.isViewOnly = draft.viewOnly === true;
    const emailConfig = this.isViewOnly ? draft.emailConfig : applySystemUserOutboundSender(draft.emailConfig);
    this.usesFixedSystemSender = !this.isViewOnly && isSystemUserAccountSender(draft.emailConfig.fromEmail, draft.emailConfig.fromName);
    this.draft = { ...draft, emailConfig };
    const initialPlainTextContent = emailConfig.plainTextContent || this.htmlToPlainText(emailConfig.htmlContent || '');
    this.initialPlainTextContent = initialPlainTextContent;

    this.form.patchValue({
      subject: emailConfig.subject || '',
      toEmail: draft.emailConfig.toEmail || '',
      toName: draft.emailConfig.toName || '',
      fromEmail: emailConfig.fromEmail || '',
      fromName: emailConfig.fromName || '',
      ccEmails: (draft.emailConfig.ccEmails || []).join(', '),
      bccEmails: (draft.emailConfig.bccEmails || []).join(', '),
      plainTextContent: initialPlainTextContent
    });

    if (this.isViewOnly) {
      this.form.disable({ emitEvent: false });
    }

    this.cdr.detectChanges();
  }

  removeAdditionalAttachment(index: number): void {
    if (index < 0 || index >= this.additionalAttachments.length) {
      return;
    }

    this.additionalAttachments = this.additionalAttachments.filter((_, attachmentIndex) => attachmentIndex !== index);
    this.cdr.detectChanges();
  }

  async send(): Promise<void> {
    if (this.isViewOnly) {
      return;
    }

    if (!this.draft) {
      this.isMissingDraft = true;
      return;
    }

    const toEmailValue = (this.form.get('toEmail')?.value || '').trim();
    const toNameControl = this.form.get('toName');
    if (toNameControl && !(toNameControl.value || '').trim() && toEmailValue) {
      toNameControl.setValue(toEmailValue);
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toastr.warning(
        this.form.get('toEmail')?.invalid ? 'Please enter a recipient email address.' : 'Please complete the required email fields.',
        CommonMessage.Error
      );
      return;
    }

    const formValue = this.form.getRawValue();
    const plainTextBody = (formValue.plainTextContent || '').trim()
      || ((this.draft.emailConfig.htmlContent || '').trim() ? '' : 'Please see the attached document.');
    const isBodyModified = this.isBodyChanged(plainTextBody);
    const emailConfig: EmailConfig = {
      ...this.draft.emailConfig,
      subject: (formValue.subject || '').trim(),
      toEmail: (formValue.toEmail || '').trim(),
      toName: (formValue.toName || '').trim(),
      fromEmail: (formValue.fromEmail || '').trim(),
      fromName: (formValue.fromName || '').trim(),
      ccEmails: splitEmailList(formValue.ccEmails || ''),
      bccEmails: splitEmailList(formValue.bccEmails || ''),
      plainTextContent: plainTextBody,
      htmlContent: this.showsHtmlBody || !isBodyModified ? (this.draft.emailConfig.htmlContent || '').trim() : '',
      additionalFileDetails: [...this.additionalAttachments]
    };

    if (!this.isValidDraft(this.draft, emailConfig)) {
      return;
    }

    this.isSending = true;
    this.cdr.detectChanges();

    try {
      await sendDocumentEmail(
        {
          documentService: this.documentService,
          documentHtmlService: this.documentHtmlService,
          emailService: this.emailService
        },
        this.draft.documentConfig,
        emailConfig
      );
      this.toastr.success('Email sent successfully.', 'Success');
      this.navigateBackAndClear();
    } catch {
      this.toastr.error(this.draft.emailConfig.errorMessage || 'The email could not be sent. Please try again later, or contact your administrator.', 'Error');
    } finally {
      this.isSending = false;
    }
  }

  cancel(): void {
    this.navigateBackAndClear();
  }

  openAttachment(): void {
    const documentId = this.attachmentDocumentId;
    if (!documentId) {
      this.toastr.warning('No document is linked to this attachment.', CommonMessage.Error);
      return;
    }

    this.keepWait = true;
    this.router.navigate([RouterUrl.replaceTokens(RouterUrl.DocumentView, [documentId])], { queryParams: { returnTo: 'emailCreate' } });
  }

  navigateBackAndClear(): void {
    const returnUrl = this.draft?.returnUrl || RouterUrl.EmailList;
    const waiting = this.draftService.hasPendingWait();
    this.handedOff = true;
    this.draftService.clearDraft();
    void this.router.navigateByUrl(returnUrl).then(() => {
      if (waiting) {
        this.draftService.finishWait();
      }
    });
  }
  //#endregion

  //#region Build Form
  buildForm(): FormGroup {
    return this.fb.group({
      subject: new FormControl('', [Validators.required]),
      toEmail: new FormControl('', [Validators.required, Validators.email]),
      toName: new FormControl(''),
      fromEmail: new FormControl('', [Validators.required, Validators.email]),
      fromName: new FormControl('', [Validators.required]),
      ccEmails: new FormControl(''),
      bccEmails: new FormControl(''),
      plainTextContent: new FormControl('')
    });
  }
  //#endregion

  //#region Form Response Methods
  async onAdditionalAttachmentsSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files || []);
    if (files.length === 0) {
      return;
    }

    const remainingSlots = this.maxAdditionalAttachments - this.additionalAttachments.length;
    if (remainingSlots <= 0) {
      this.toastr.warning(`You can add up to ${this.maxAdditionalAttachments} additional attachments.`, CommonMessage.Error);
      if (input) {
        input.value = '';
      }
      return;
    }

    const filesToAdd = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      this.toastr.warning(`Only ${remainingSlots} more ${remainingSlots === 1 ? 'attachment' : 'attachments'} can be added.`, CommonMessage.Error);
    }

    for (const file of filesToAdd) {
      const alreadyAdded = this.additionalAttachments.some(attachment =>
        (attachment.fileName || '').toLowerCase() === file.name.replace(/\.(heic|heif)$/i, '.jpg').toLowerCase()
        || (attachment.fileName || '').toLowerCase() === file.name.toLowerCase()
      );
      if (alreadyAdded) {
        continue;
      }

      try {
        const payload = await this.utilityService.buildOptimizedUploadPayload(file);
        const optimizedSize = payload.uploadFile?.size ?? file.size;
        if (optimizedSize > this.maxAdditionalAttachmentBytes) {
          this.toastr.error(`${payload.fileDetails.fileName || file.name} is larger than the 10 MB limit. Please choose a smaller file.`, CommonMessage.Error);
          continue;
        }

        this.additionalAttachments = [...this.additionalAttachments, {
          ...payload.fileDetails,
          size: optimizedSize
        }];
      } catch (error) {
        if (error instanceof ImageOptimizationFailedError) {
          this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
        } else {
          this.toastr.error(`${file.name} could not be uploaded. Please try again, or choose a different file.`, CommonMessage.Error);
        }
      }
    }

    if (input) {
      input.value = '';
    }
    this.cdr.detectChanges();
  }
  //#endregion

  //#region Get Methods
  get pageTitle(): string {
    return this.isViewOnly ? 'View Email' : 'Create Email';
  }

  get showsHtmlBody(): boolean {
    return this.draft?.emailConfig.includeDocumentAttachment === false && !!(this.draft?.emailConfig.htmlContent || '').trim();
  }

  get htmlPreview(): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this.draft?.emailConfig.htmlContent || '');
  }

  get autoAttachmentName(): string {
    if (this.draft?.emailConfig.includeDocumentAttachment === false) {
      return '';
    }
    return this.draft?.emailConfig.fileDetails?.fileName || (this.isViewOnly ? '' : 'document.pdf');
  }

  get attachmentDocumentId(): string {
    return (this.draft?.attachmentDocumentId || '').trim();
  }

  get canAddMoreAttachments(): boolean {
    return this.additionalAttachments.length < this.maxAdditionalAttachments;
  }

  get fromRecipientLine(): string {
    return this.formatAddressLine(this.form.get('fromName')?.value, this.form.get('fromEmail')?.value);
  }
  //#endregion

  //#region Helper Methods
  formatAddressLine(name: string | null | undefined, email: string | null | undefined): string {
    const safeName = (name || '').trim();
    const safeEmail = (email || '').trim();
    if (safeName && safeEmail) {
      return `${safeName}<${safeEmail}>`;
    }

    return safeEmail || safeName || '';
  }

  htmlToPlainText(html: string): string {
    if (!html) {
      return '';
    }

    const strippedScripts = html.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
    const withAnchorsExpanded = strippedScripts.replace(
      /<\s*a\s+[^>]*\bhref\s*=\s*(["'])([^"']*)\1[^>]*>([\s\S]*?)<\s*\/\s*a\s*>/gi,
      (_m, _q, href: string, inner: string) => {
        const innerPlain = inner.replace(/<[^>]+>/g, '').trim();
        const h = String(href || '').trim();
        if (!h) {
          return innerPlain;
        }
        return innerPlain ? `${innerPlain}\n${h}\n` : `${h}\n`;
      }
    );

    const normalized = withAnchorsExpanded
      .replace(/<\s*br\s*\/?>/gi, '')
      .replace(/<\s*\/p\s*>/gi, '\n\n')
      .replace(/<\s*\/div\s*>/gi, '\n')
      .replace(/<\s*\/li\s*>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '- ');

    const text = normalized.replace(/<[^>]+>/g, '');
    const decoded = this.decodeHtmlEntities(text)
      .replace(/\u00a0/g, ' ')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    const cleanedLines = decoded
      .split('\n')
      .map(line => line.replace(/[ \t]+/g, ' ').trim());

    return cleanedLines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  decodeHtmlEntities(value: string): string {
    const parser = new DOMParser();
    const doc = parser.parseFromString(value, 'text/html');
    return doc.documentElement.textContent || '';
  }

  isBodyChanged(currentText: string): boolean {
    return this.normalizeForComparison(currentText) !== this.normalizeForComparison(this.initialPlainTextContent);
  }

  normalizeForComparison(value: string): string {
    return (value || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .trim();
  }

  isValidDraft(draft: EmailCreateDraft, emailConfig: EmailConfig): boolean {
    if (emailConfig.includeDocumentAttachment !== false && !draft.documentConfig.previewIframeHtml) {
      this.toastr.warning('There is no document to email. Please generate the document first.', 'No Preview');
      return false;
    }

    if (!draft.documentConfig.organizationId || !draft.documentConfig.selectedOfficeId) {
      this.toastr.warning('Please select an office and try again.', 'No Selection');
      return false;
    }

    if (!emailConfig.fromEmail || !emailConfig.fromName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', 'No Sender');
      return false;
    }

    if (!emailConfig.toEmail || !emailConfig.toName) {
      this.toastr.warning("The recipient's email is missing. Please add it and try again.", 'No Email');
      return false;
    }

    return true;
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    if (!this.handedOff && !this.keepWait && this.draftService.hasPendingWait()) {
      this.draftService.finishWait();
    }
  }
  //#endregion

}
