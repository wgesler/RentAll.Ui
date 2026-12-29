import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, take } from 'rxjs';
import { CommonMessage } from '../../enums/common-message-enum';
import { AuthService } from '../../services/auth.service';
import { ImageOptimizationFailedError, UtilityService } from '../../services/utility.service';
import { ReceiptExtractResponse } from '../maintenance/models/receipt.model';
import { ReceiptService } from '../maintenance/services/receipt.service';
import { GlobalSelectionService } from '../organizations/services/global-selection.service';
import { isWordDocumentFile, ReceiptWordFileDialogComponent } from '../maintenance/receipt/receipt-word-file-dialog.component';
import { MobileCaptureReceiptDraftService } from './mobile-capture-receipt-draft.service';
import { PartialResultToast } from '../../services/single-error-toastr.service';

@Injectable({
  providedIn: 'root'
})
export class MobileReceiptCaptureService {
  private router = inject(Router);
  private authService = inject(AuthService);
  private utilityService = inject(UtilityService);
  private receiptService = inject(ReceiptService);
  private globalSelectionService = inject(GlobalSelectionService);
  private captureReceiptDraftService = inject(MobileCaptureReceiptDraftService);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);

  private readonly captureInProgressSubject = new BehaviorSubject<boolean>(false);
  readonly captureInProgress$ = this.captureInProgressSubject.asObservable();

  get isCaptureInProgress(): boolean {
    return this.captureInProgressSubject.value;
  }

  private setCaptureInProgress(inProgress: boolean): void {
    this.captureInProgressSubject.next(inProgress);
  }

  openCameraPicker(fileInput: HTMLInputElement): void {
    if (this.isCaptureInProgress) {
      return;
    }
    fileInput.click();
  }

  openUploadPicker(fileInput: HTMLInputElement): void {
    if (this.isCaptureInProgress) {
      return;
    }
    fileInput.click();
  }

  async handleReceiptFileSelected(event: Event): Promise<void> {
    const file = this.utilityService.getFirstSelectedFile(event);
    const inputElement = event.target as HTMLInputElement | null;
    if (inputElement) {
      inputElement.value = '';
    }
    if (!file || this.isCaptureInProgress) {
      return;
    }
    if (isWordDocumentFile(file)) {
      this.dialog.open(ReceiptWordFileDialogComponent, { width: '35rem', panelClass: 'accounting-form-dialog-panel' });
      return;
    }

    const organizationId = this.authService.getUser()?.organizationId?.trim() ?? '';
    const selectedOfficeId = Number(this.globalSelectionService.getSelectedOfficeIdValue() ?? 0);
    const officeId = Number.isFinite(selectedOfficeId) && selectedOfficeId > 0 ? selectedOfficeId : null;
    if (!organizationId) {
      this.toastr.error('The receipt could not be saved. Please log in again.', CommonMessage.Error);
      return;
    }

    this.setCaptureInProgress(true);
    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      let extraction: ReceiptExtractResponse | null = null;
      try {
        extraction = await this.receiptService.extractReceipt(organizationId, payload.fileDetails, officeId ?? undefined).pipe(take(1)).toPromise() ?? null;
        if ((extraction?.warnings || []).length > 0) {
          this.toastr.warning('The receipt was read. Please review the highlighted items.', 'Receipt');
        }
      } catch {
        this.toastr.warning('The receipt was uploaded, but it could not be read automatically. Please enter the details by hand.', 'Receipt', PartialResultToast);
      }

      this.captureReceiptDraftService.setDraft({
        officeId: officeId ?? 0,
        propertyId: null,
        fileDetails: payload.fileDetails,
        extraction
      });
      await this.router.navigate(['/mobile', 'maintenance', 'receipts', 'new'], {
        queryParams: {}
      });
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      } else {
        this.toastr.error(`${file.name} could not be uploaded. Please try again, or choose a different file.`, CommonMessage.Error);
      }
    } finally {
      this.setCaptureInProgress(false);
    }
  }
}
