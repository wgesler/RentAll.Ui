import { ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { PdfThumbnailService } from '../../../services/pdf-thumbnail.service';
import { UtilityService } from '../../../services/utility.service';
import { FileDetails } from '../../documents/models/document.model';
import { LeaseAgreementResponse } from '../models/lease-agreement.model';
import { LeaseAgreementService } from '../services/lease-agreement.service';

@Component({
  standalone: true,
  selector: 'app-lease-agreement',
  imports: [MaterialModule],
  templateUrl: './lease-agreement.component.html',
  styleUrl: './lease-agreement.component.scss'
})
export class LeaseAgreementComponent implements OnChanges, OnInit, OnDestroy {
  @Input() reservationId: string | null = null;
  @Output() uploaded = new EventEmitter<void>();
  @ViewChild('leaseAgreementFileInput') leaseAgreementFileInputRef: ElementRef<HTMLInputElement> | null = null;

  private leaseAgreementService = inject(LeaseAgreementService);
  private utilityService = inject(UtilityService);
  private pdfThumbnailService = inject(PdfThumbnailService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  isSaving = false;
  fileName: string | null = null;
  fileDataUrl: string | null = null;
  fileContentType: string | null = null;
  filePath: string | null = null;
  pdfThumbnailUrl: string | null = null;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set());
  destroy$ = new Subject<void>();

  //#region Lifecycle
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reservationId']) {
      this.loadLeaseAgreement();
    }
  }
  //#endregion

  //#region Load
  loadLeaseAgreement(): void {
    this.clearUi();
    if (!this.reservationId) {
      return;
    }
    this.utilityService.addLoadItem(this.itemsToLoad$, 'leaseAgreement');
    this.leaseAgreementService.getLeaseAgreement(this.reservationId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'leaseAgreement'); this.markViewForCheck(); })).subscribe({
      next: response => this.populate(response),
      error: () => this.toastr.error('The lease agreement could not be loaded. Please try again later, or contact your administrator.', CommonMessage.Error)
    });
  }

  populate(response: LeaseAgreementResponse | null): void {
    const fd = response?.leaseAgreementFileDetails ?? null;
    const path = response?.leaseAgreementPath ?? null;
    if (!path) {
      this.clearUi();
      return;
    }
    this.filePath = path;
    this.fileDataUrl = this.utilityService.resolveFileDetailsDataUrl(fd, path);
    this.fileContentType = (this.utilityService.getContentTypeFromDataUrl(this.fileDataUrl) || fd?.contentType || this.utilityService.getContentTypeFromPath(path) || '').trim() || null;
    this.fileName = fd?.fileName || path.replace(/^.*[/\\]/, '') || 'Lease Agreement';
    this.setPdfThumbnail();
  }

  clearUi(): void {
    this.fileName = null;
    this.fileDataUrl = null;
    this.fileContentType = null;
    this.filePath = null;
    this.pdfThumbnailUrl = null;
    if (this.leaseAgreementFileInputRef?.nativeElement) {
      this.leaseAgreementFileInputRef.nativeElement.value = '';
    }
  }

  setPdfThumbnail(): void {
    this.pdfThumbnailUrl = null;
    if (!this.fileDataUrl || !this.fileContentType?.toLowerCase().includes('pdf')) {
      return;
    }
    this.pdfThumbnailService.getFirstPageDataUrl(this.fileDataUrl).then(url => { this.pdfThumbnailUrl = url; this.markViewForCheck(); });
  }
  //#endregion

  //#region Upload / Delete
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length || !this.reservationId) {
      return;
    }
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = (): void => {
      const dataUrl = reader.result as string;
      const fileDetails: FileDetails = { contentType: file.type, fileName: file.name, file: dataUrl.split(',')[1] ?? '', dataUrl: '' };
      this.upload(fileDetails);
    };
    reader.readAsDataURL(file);
  }

  upload(fileDetails: FileDetails): void {
    if (!this.reservationId) {
      return;
    }
    this.isSaving = true;
    this.leaseAgreementService.updateLeaseAgreement(this.reservationId, { leaseAgreementPath: null, leaseAgreementFileDetails: fileDetails })
      .pipe(take(1), finalize(() => { this.isSaving = false; this.markViewForCheck(); }))
      .subscribe({
        next: response => {
          this.populate(response);
          this.toastr.success('Lease agreement uploaded.', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
          this.uploaded.emit();
        },
        error: () => this.toastr.error('The lease agreement could not be uploaded. Please try again later, or contact your administrator.', CommonMessage.Error)
      });
  }

  removeLeaseAgreement(): void {
    if (!this.reservationId) {
      return;
    }
    this.isSaving = true;
    this.leaseAgreementService.deleteLeaseAgreement(this.reservationId)
      .pipe(take(1), finalize(() => { this.isSaving = false; this.markViewForCheck(); }))
      .subscribe({
        next: () => {
          this.clearUi();
          this.toastr.success('Lease agreement deleted.', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        },
        error: () => this.toastr.error('The lease agreement could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error)
      });
  }

  /** Opens the lease agreement full screen in a new browser tab (PDFs in the browser's viewer). */
  openLeaseAgreement(): void {
    if (!this.fileDataUrl?.startsWith('data:')) {
      this.toastr.warning('This file could not be opened. Please upload it again.', 'Lease Agreement');
      return;
    }
    const [header, base64] = this.fileDataUrl.split(',');
    const headerType = header.replace(/^data:/, '').replace(/;base64$/, '');
    const contentType = headerType || this.fileContentType || 'application/octet-stream';
    const bytes = Uint8Array.from(atob(base64 ?? ''), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: contentType }));
    // Not 'noopener': browsers block a blob URL in a tab opened that way. The opener link is cut instead.
    const newTab = window.open(url, '_blank');
    if (!newTab) {
      URL.revokeObjectURL(url);
      this.toastr.warning('Your browser blocked the new tab. Please allow pop-ups for this site.', 'Lease Agreement');
      return;
    }
    newTab.opener = null;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  //#endregion
}
