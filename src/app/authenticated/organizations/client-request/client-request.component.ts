import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { ClientRequestResponse } from '../models/client-request.model';
import { ClientRequestStatus, getClientRequestStatus, getOrganizationType } from '../models/organization-enum';
import { ClientRequestService } from '../services/client-request.service';

/** Super Admin: one Get Started form request. Convert opens a new Organization filled in from it; Decline closes it. */
@Component({
  standalone: true,
  selector: 'app-client-request',
  templateUrl: './client-request.component.html',
  styleUrl: './client-request.component.scss',
  imports: [CommonModule, MaterialModule],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClientRequestComponent implements OnInit, OnDestroy {
  private clientRequestService = inject(ClientRequestService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private formatterService = inject(FormatterService);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  clientRequestId = '';
  clientRequest: ClientRequestResponse | null = null;
  featureLabels: string[] = [];
  isSubmitting = false;

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['clientRequest']));
  destroy$ = new Subject<void>();

  //#region Client-Request
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.clientRequestId = this.route.snapshot.paramMap.get('id') || '';
    this.loadClientRequest();
  }

  convertClientRequest(): void {
    this.router.navigate([RouterUrl.replaceTokens(RouterUrl.Organization, ['new'])], { queryParams: { clientRequestId: this.clientRequestId } });
  }

  declineClientRequest(): void {
    this.updateStatus(ClientRequestStatus.Declined, 'Client request declined');
  }

  reopenClientRequest(): void {
    this.updateStatus(ClientRequestStatus.New, 'Client request reopened');
  }

  updateStatus(clientRequestStatusId: ClientRequestStatus, message: string): void {
    if (this.isSubmitting) {
      return;
    }
    this.isSubmitting = true;
    this.clientRequestService.updateClientRequestStatus(this.clientRequestId, { clientRequestStatusId }).pipe(take(1), finalize(() => { this.isSubmitting = false; this.markViewForCheck(); })).subscribe({
      next: response => {
        this.applyClientRequest({ ...response, logo: this.clientRequest?.logo });
        this.toastr.success(message, CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {}
    });
  }
  //#endregion

  //#region Data Load Methods
  loadClientRequest(): void {
    this.clientRequestService.getClientRequestById(this.clientRequestId).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'clientRequest'); })).subscribe({
      next: response => this.applyClientRequest(response),
      error: () => {
        this.isServiceError = true;
        this.markViewForCheck();
      }
    });
  }

  applyClientRequest(response: ClientRequestResponse): void {
    this.clientRequest = response;
    this.featureLabels = this.mappingService.mapClientRequestFeatureLabels(response.featureTypeIds);
    this.markViewForCheck();
  }
  //#endregion

  //#region Get Methods
  get isNew(): boolean {
    return this.clientRequest?.clientRequestStatusId === ClientRequestStatus.New;
  }

  get isConverted(): boolean {
    return this.clientRequest?.clientRequestStatusId === ClientRequestStatus.Converted;
  }

  get statusLabel(): string {
    return getClientRequestStatus(this.clientRequest?.clientRequestStatusId);
  }

  get organizationTypeLabel(): string {
    return getOrganizationType(this.clientRequest?.organizationTypeId);
  }

  get addressLines(): string[] {
    const request = this.clientRequest;
    if (!request) {
      return [];
    }
    const cityLine = request.isInternational ? '' : [request.city, [request.state, request.zip].filter(part => !!part).join(' ')].filter(part => !!part).join(', ');
    return [request.address1, request.address2, request.isInternational ? '' : request.suite, cityLine].filter((line): line is string => !!line);
  }

  get createdOnLabel(): string {
    return this.formatterService.formatDateString(this.clientRequest?.createdOn);
  }

  get logoUrl(): string {
    const logo = this.clientRequest?.logo;
    if (!logo?.file) {
      return '';
    }
    return logo.dataUrl || `data:${logo.contentType || 'image/png'};base64,${logo.file}`;
  }

  get phoneLabel(): string {
    return this.formatterService.phoneNumber(this.clientRequest?.phone);
  }

  get contactPhoneLabel(): string {
    return this.formatterService.phoneNumber(this.clientRequest?.contactPhone);
  }

  get faxLabel(): string {
    return this.formatterService.phoneNumber(this.clientRequest?.fax);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }

  back(): void {
    this.router.navigateByUrl(RouterUrl.ClientRequestList);
  }
  //#endregion
}
