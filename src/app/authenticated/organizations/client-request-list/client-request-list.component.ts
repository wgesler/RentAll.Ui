import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { MaterialModule } from '../../../material.module';
import { MappingService } from '../../../services/mapping.service';
import { UtilityService } from '../../../services/utility.service';
import { DataTableComponent } from '../../shared/data-table/data-table.component';
import { ColumnSet } from '../../shared/data-table/models/column-data';
import { ClientRequestListDisplay } from '../models/client-request.model';
import { getClientRequestStatus, ClientRequestStatus } from '../models/organization-enum';
import { ClientRequestService } from '../services/client-request.service';

/** Super Admin: Get Started form requests. New requests by default; the toggle shows converted and declined ones. */
@Component({
  standalone: true,
  selector: 'app-client-request-list',
  templateUrl: './client-request-list.component.html',
  imports: [CommonModule, MaterialModule, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClientRequestListComponent implements OnInit, OnDestroy {
  private clientRequestService = inject(ClientRequestService);
  private router = inject(Router);
  private mappingService = inject(MappingService);
  private utilityService = inject(UtilityService);
  private cdr = inject(ChangeDetectorRef);

  showClosed = false;
  allClientRequests: ClientRequestListDisplay[] = [];
  clientRequestsDisplay: ClientRequestListDisplay[] = [];

  clientRequestsDisplayedColumns: ColumnSet = {
    createdOn: { displayAs: 'Received', maxWidth: '12ch' },
    status: { displayAs: 'Status', maxWidth: '12ch' },
    name: { displayAs: 'Organization', maxWidth: '30ch' },
    organizationType: { displayAs: 'Type', maxWidth: '22ch' },
    contactName: { displayAs: 'Contact', maxWidth: '24ch' },
    contactEmail: { displayAs: 'Email', maxWidth: '30ch' },
    phone: { displayAs: 'Phone', maxWidth: '16ch' },
    propertyCount: { displayAs: 'Properties', maxWidth: '12ch', alignment: 'right' },
    officeCount: { displayAs: 'Offices', maxWidth: '10ch', alignment: 'right' },
    features: { displayAs: 'Features', maxWidth: '40ch' }
  };

  isServiceError = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['clientRequests']));
  destroy$ = new Subject<void>();

  //#region Client-Request-List
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    this.loadClientRequests();
  }

  goToClientRequest(event: ClientRequestListDisplay): void {
    this.router.navigateByUrl(RouterUrl.replaceTokens(RouterUrl.ClientRequest, [event.clientRequestId]));
  }
  //#endregion

  //#region Data Load Methods
  loadClientRequests(): void {
    this.clientRequestService.getClientRequests().pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'clientRequests'); })).subscribe({
      next: clientRequests => {
        this.allClientRequests = this.mappingService.mapClientRequests(clientRequests);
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

  //#region Filter Methods
  toggleClosed(): void {
    this.showClosed = !this.showClosed;
    this.applyFilters();
  }

  applyFilters(): void {
    const newStatus = getClientRequestStatus(ClientRequestStatus.New);
    this.clientRequestsDisplay = this.allClientRequests.filter(clientRequest => this.showClosed ? clientRequest.status !== newStatus : clientRequest.status === newStatus);
    this.markViewForCheck();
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
  //#endregion
}
