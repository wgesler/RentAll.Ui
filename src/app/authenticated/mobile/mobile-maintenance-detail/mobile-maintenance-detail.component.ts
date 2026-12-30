import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatAccordion } from '@angular/material/expansion';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subject, concatMap, finalize, from, take, takeUntil, tap } from 'rxjs';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { MobileMaintenanceItemListComponent } from './mobile-maintenance-item-list/mobile-maintenance-item-list.component';
import { MobileMaintenanceApplianceListComponent } from './mobile-maintenance-appliance-list/mobile-maintenance-appliance-list.component';
import { MobileMaintenanceUtilityListComponent } from './mobile-maintenance-utility-list/mobile-maintenance-utility-list.component';
import { MaintenanceComponent } from '../../maintenance/maintenance/maintenance.component';
import { ApplianceRequest } from '../../maintenance/models/appliance.model';
import { MaintenanceItemRequest } from '../../maintenance/models/maintenance-item.model';
import { UtilityRequest } from '../../maintenance/models/utility.model';
import { ApplianceService } from '../../maintenance/services/appliance.service';
import { MaintenanceItemsService } from '../../maintenance/services/maintenance-items.service';
import { MaintenanceUtilityService } from '../../maintenance/services/maintenance-utility.service';
import { PropertyService } from '../../properties/services/property.service';

interface MobileLineSave<TRequest, TResponse> {
  upserts: TRequest[];
  deleteIds: number[];
  save: (request: TRequest) => Observable<TResponse>;
  remove: (id: number) => Observable<void>;
  onSaved: (request: TRequest, saved: TResponse) => void;
  onRemoved: (id: number) => void;
  setSaving: (saving: boolean) => void;
  singleName: string;
  pluralName: string;
}

@Component({
  standalone: true,
  selector: 'app-mobile-maintenance-detail',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MaterialModule,
    MobileMaintenanceItemListComponent,
    MobileMaintenanceApplianceListComponent,
    MobileMaintenanceUtilityListComponent
  ],
  templateUrl: './mobile-maintenance-detail.component.html',
  styleUrl: './mobile-maintenance-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileMaintenanceDetailComponent extends MaintenanceComponent implements OnChanges, OnDestroy {
  @Input() propertyId = '';
  @Output() propertyCodeChange = new EventEmitter<string>();
  @ViewChild('itemList') itemList?: MobileMaintenanceItemListComponent;
  @ViewChild('applianceList') applianceList?: MobileMaintenanceApplianceListComponent;
  @ViewChild('utilityList') utilityList?: MobileMaintenanceUtilityListComponent;

  @ViewChild(MatAccordion) accordion?: MatAccordion;

  private propertyService = inject(PropertyService);
  private lineApplianceService = inject(ApplianceService);
  private lineItemsService = inject(MaintenanceItemsService);
  private lineUtilityService = inject(MaintenanceUtilityService);
  private mobileToastr = inject(ToastrService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  isMobilePageReady = false;

  mobileDestroy$ = new Subject<void>();

  //#region Mobile-Maintenance-Detail
  override ngOnChanges(changes: SimpleChanges): void {
    if (changes['propertyId']) {
      this.loadMobileProperty();
      return;
    }
    super.ngOnChanges(changes);
  }

  saveAllMaintenance(): void {
    if (!this.property || this.isSavingAny) {
      return;
    }

    const itemsValid = this.itemList?.prepareSaveValidation() ?? true;
    const appliancesValid = this.applianceList?.prepareSaveValidation() ?? true;
    const utilitiesValid = this.utilityList?.prepareSaveValidation() ?? true;
    const listsValid = itemsValid && appliancesValid && utilitiesValid;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
    }

    if (!listsValid || this.form.invalid) {
      this.mobileToastr.error('Please complete the required fields and try again.', CommonMessage.Error);
      this.showFirstMissingField();
      this.markViewForCheck();
      return;
    }

    this.onSave(() => {
      this.itemList?.onSaveChanges();
      this.applianceList?.onSaveChanges();
      this.utilityList?.onSaveChanges();
    });
  }

  override ngOnDestroy(): void {
    this.mobileDestroy$.next();
    this.mobileDestroy$.complete();
    super.ngOnDestroy();
  }
  //#endregion

  //#region Line Save Methods
  override onMaintenanceItemSaveChanges(payload: { upserts: MaintenanceItemRequest[]; deleteIds: number[] }): void {
    this.saveLines({
      upserts: payload.upserts,
      deleteIds: payload.deleteIds,
      save: request => request.maintenanceItemId ? this.lineItemsService.updateMaintenanceItem(request) : this.lineItemsService.createMaintenanceItem(request),
      remove: id => this.lineItemsService.deleteMaintenanceItem(id),
      onSaved: (request, saved) => {
        this.itemList?.markRowSaved(request, saved.maintenanceItemId);
        this.maintenanceItems = this.maintenanceItems.some(item => item.maintenanceItemId === saved.maintenanceItemId)
          ? this.maintenanceItems.map(item => item.maintenanceItemId === saved.maintenanceItemId ? saved : item)
          : [...this.maintenanceItems, saved];
      },
      onRemoved: id => this.maintenanceItems = this.maintenanceItems.filter(item => item.maintenanceItemId !== id),
      setSaving: saving => this.isSavingMaintenanceItems = saving,
      singleName: 'maintenance item',
      pluralName: 'maintenance items'
    });
  }

  override onApplianceSaveChanges(payload: { upserts: ApplianceRequest[]; deleteIds: number[] }): void {
    this.saveLines({
      upserts: payload.upserts,
      deleteIds: payload.deleteIds,
      save: request => request.applianceId ? this.lineApplianceService.updateAppliance(request) : this.lineApplianceService.createAppliance(request),
      remove: id => this.lineApplianceService.deleteAppliance(id),
      onSaved: (request, saved) => {
        this.applianceList?.markRowSaved(request, saved.applianceId);
        this.appliances = this.appliances.some(item => item.applianceId === saved.applianceId)
          ? this.appliances.map(item => item.applianceId === saved.applianceId ? saved : item)
          : [...this.appliances, saved];
      },
      onRemoved: id => this.appliances = this.appliances.filter(item => item.applianceId !== id),
      setSaving: saving => this.isSavingAppliances = saving,
      singleName: 'appliance',
      pluralName: 'appliances'
    });
  }

  override onUtilitySaveChanges(payload: { upserts: UtilityRequest[]; deleteIds: number[] }): void {
    this.saveLines({
      upserts: payload.upserts,
      deleteIds: payload.deleteIds,
      save: request => request.utilityId ? this.lineUtilityService.updateUtility(request) : this.lineUtilityService.createUtility(request),
      remove: id => this.lineUtilityService.deleteUtility(id),
      onSaved: (request, saved) => {
        this.utilityList?.markRowSaved(request, saved.utilityId);
        this.utilities = this.utilities.some(item => item.utilityId === saved.utilityId)
          ? this.utilities.map(item => item.utilityId === saved.utilityId ? saved : item)
          : [...this.utilities, saved];
      },
      onRemoved: id => this.utilities = this.utilities.filter(item => item.utilityId !== id),
      setSaving: saving => this.isSavingUtilities = saving,
      singleName: 'utility',
      pluralName: 'utilities'
    });
  }

  /** Removes, then saves, one at a time. The page is not reloaded, so whatever is not saved yet stays on the screen. */
  saveLines<TRequest, TResponse>(work: MobileLineSave<TRequest, TResponse>): void {
    const operations: Observable<unknown>[] = [
      ...work.deleteIds.map(id => work.remove(id).pipe(tap({ complete: () => work.onRemoved(id) }))),
      ...work.upserts.map(request => work.save(request).pipe(tap(saved => work.onSaved(request, saved))))
    ];
    if (operations.length === 0) {
      return;
    }

    const removedText = work.deleteIds.length > 0 ? `The ${work.singleName} was removed.` : '';
    const savedText = work.upserts.length > 0 ? `The ${work.pluralName} were saved.` : '';
    work.setSaving(true);
    from(operations).pipe(
      concatMap(operation => operation.pipe(finalize(() => this.markViewForCheck()))),
      finalize(() => {
        work.setSaving(false);
        this.markViewForCheck();
      })
    ).subscribe({
      complete: () => this.mobileToastr.success([removedText, savedText].filter(text => !!text).join(' '), CommonMessage.Success),
      error: () => this.mobileToastr.error(`Some changes to the ${work.pluralName} could not be saved. Please try again later, or contact your administrator.`, CommonMessage.Error)
    });
  }

  get isSavingAny(): boolean {
    return this.isSaving || this.isSavingMaintenanceItems || this.isSavingAppliances || this.isSavingUtilities;
  }

  showFirstMissingField(): void {
    this.accordion?.openAll();
    setTimeout(() => this.host.nativeElement.querySelector('.mobile-maintenance-line-field.mat-form-field-invalid')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
  }
  //#endregion

  //#region Data Load Methods
  loadMobileProperty(): void {
    const propertyId = this.propertyId.trim();
    this.isMobilePageReady = false;
    this.property = null;
    this.markViewForCheck();
    if (!propertyId) {
      this.isMobilePageReady = true;
      this.markViewForCheck();
      return;
    }
    this.propertyService.getPropertyByGuid(propertyId).pipe(
      take(1),
      takeUntil(this.mobileDestroy$),
      finalize(() => {
        this.isMobilePageReady = true;
        this.markViewForCheck();
      })
    ).subscribe({
      next: property => {
        this.property = property;
        this.propertyCodeChange.emit(property?.propertyCode || '');
        this.loadMaintenance();
        this.loadAppliances();
        this.loadUtilities();
        this.loadMaintenanceItems();
        this.markViewForCheck();
      },
      error: () => {
        this.property = null;
        this.propertyCodeChange.emit('');
        this.markViewForCheck();
      }
    });
  }
  //#endregion
}
