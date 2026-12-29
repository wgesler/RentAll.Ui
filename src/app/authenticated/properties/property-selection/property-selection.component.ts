import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, Subject, catchError, combineLatest, debounceTime, filter, finalize, forkJoin, map, of, take, takeUntil } from 'rxjs';
import { RouterUrl } from '../../../app.routes';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { CommonService } from '../../../services/common.service';
import { UtilityService } from '../../../services/utility.service';
import { AreaResponse } from '../../organizations/models/area.model';
import { BuildingResponse } from '../../organizations/models/building.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { RegionResponse } from '../../organizations/models/region.model';
import { AreaService } from '../../organizations/services/area.service';
import { BuildingService } from '../../organizations/services/building.service';
import { GlobalSelectionService } from '../../organizations/services/global-selection.service';
import { OfficeService } from '../../organizations/services/office.service';
import { RegionService } from '../../organizations/services/region.service';
import { PropertyStatus, getPropertyLeaseTypes, getPropertyTypes } from '../models/property-enums';
import { PropertySelectionRequest, PropertySelectionResponse } from '../models/property-selection.model';
import { PropertySelectionFilterService } from '../services/property-selection-filter.service';
import { PropertyService } from '../services/property.service';

@Component({
    standalone: true,
    selector: 'app-property-selection',
    imports: [CommonModule, MaterialModule, ReactiveFormsModule],
    templateUrl: './property-selection.component.html',
    styleUrl: './property-selection.component.scss'
})
export class PropertySelectionComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private propertyService = inject(PropertyService);
  private authService = inject(AuthService);
  private toastr = inject(ToastrService);
  private commonService = inject(CommonService);
  private utilityService = inject(UtilityService);
  private officeService = inject(OfficeService);
  private regionService = inject(RegionService);
  private areaService = inject(AreaService);
  private buildingService = inject(BuildingService);
  private globalSelectionService = inject(GlobalSelectionService);
  private propertySelectionFilterService = inject(PropertySelectionFilterService);

  globalOfficeId: number | null = null;
  clearPinsEventName = 'rentall-clear-pins';
  form: FormGroup;
  isSubmitting: boolean = false;
  states: string[] = [];
  offices: OfficeResponse[] = [];
  regions: RegionResponse[] = [];
  areas: AreaResponse[] = [];
  buildings: BuildingResponse[] = [];
  allRegionsByOrg: RegionResponse[] = [];
  allAreasByOrg: AreaResponse[] = [];
  allBuildingsByOrg: BuildingResponse[] = [];
  propertyStatuses: { value: number; label: string }[] = [];
  propertyLeaseTypes: { value: number; label: string }[] = getPropertyLeaseTypes();
  propertyTypes: { value: number; label: string }[] = getPropertyTypes();
  preloadedSelection: PropertySelectionResponse | null = null;
  returnSource: 'reservation-board' | 'property-list' | 'reservation-list' | 'maintenance-list' = 'reservation-board';
  partnersBoardMode = false;
  reservationListReturnPath: string | null = null;
  formFilterTrackingSetup = false;
  selectionSticky = false;

  onClearPins = (): void => {
    this.selectionSticky = false;
  };

  isServiceError: boolean = false;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['selection', 'lookups']));
  destroy$ = new Subject<void>();

  constructor() {
    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(officeId => {
      this.globalOfficeId = officeId;
    });
  }

  //#region Property-Selection
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });

    window.addEventListener(this.clearPinsEventName, this.onClearPins);
    this.buildForm();
    this.applyStickySelectionFromStorage();
    this.propertySelectionFilterService.setDateRange(null, null);
    this.initializePropertyStatuses();
    this.loadStates();

    const state = history.state || {};
    const source = state['source'] as 'reservation-board' | 'property-list' | 'reservation-list' | 'maintenance-list' | undefined;
    if (source === 'property-list') this.returnSource = 'property-list';
    else if (source === 'reservation-list') {
      this.returnSource = 'reservation-list';
      const path = state['listReturnPath'] as string | undefined;
      this.reservationListReturnPath = path?.trim() || null;
    } else if (source === 'maintenance-list') this.returnSource = 'maintenance-list';
    else this.returnSource = 'reservation-board';

    this.partnersBoardMode = state['partnersBoard'] === true
      || this.globalSelectionService.getPartnersBoardSelection() === true;

    this.loadDropDownLookups();

    this.globalSelectionService.getSelectedOfficeId$().pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.applyOfficeFilterToLookups();
    });

    this.itemsToLoad$.pipe(map((s) => s.size),filter((n) => n === 0),take(1),takeUntil(this.destroy$) ).subscribe(() => {
      this.setupFormFilterTrackingOnce();
    });

    const preloaded = (state['selection'] as PropertySelectionResponse) || null;
    if (preloaded) {
      this.preloadedSelection = preloaded;
      this.patchFormFromResponse(preloaded);
      this.propertySelectionFilterService.setFromResponse(preloaded);
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'selection');
    } else {
      this.loadPropertySelection();
    }
  }

  loadPropertySelection(): void {
    const userId = this.authService.getUser()?.userId || '';
    if (!userId) {
      this.isServiceError = true;
      this.toastr.error('Your session has ended. Please log in and try again.', CommonMessage.Unauthorized);
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'selection');
      return;
    }

    this.propertyService.getPropertySelection(userId).pipe(take(1), finalize(() => this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'selection'))).subscribe({
      next: (response: PropertySelectionResponse | null) => {
        this.preloadedSelection = response;
        this.patchFormFromResponse(response);
        this.propertySelectionFilterService.setFromResponse(response);
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 404) {
          this.patchFormFromResponse(null);
          this.propertySelectionFilterService.setFromResponse(null);
        } else {
          this.isServiceError = true;
        }
      }
    });
  }
  
  savePropertySelections(): void {
    if (!this.form) return;

    const request = this.buildRequestFromForm();
    if (!request) {
      this.toastr.error('Your session has ended. Please log in and try again.', CommonMessage.Unauthorized);
      return;
    }

    this.isSubmitting = true;

    this.propertyService.putPropertySelection(request).pipe(take(1), finalize(() => (this.isSubmitting = false))).subscribe({
      next: (response: PropertySelectionResponse) => {
        this.preloadedSelection = response;
        this.propertySelectionFilterService.setFromResponse(response);
        this.propertySelectionFilterService.setDateRange(null, null);
        this.toastr.success('Selection saved successfully', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
        this.goBack();
      },
      error: () => {
        this.isServiceError = true;
      }
    });
  }
  //#endregion

  //#region Data Load Methods
  loadStates(): void {
    const cachedStates = this.commonService.getStatesValue();
    if (cachedStates && cachedStates.length > 0) {
      this.states = [...cachedStates];
      return;
    }

    // Subscribe to observable (states are loaded by app.component)
    this.commonService.getStates().pipe(
      filter(states => states && states.length > 0),
      take(1)
    ).subscribe({
      next: (states) => {
        this.states = [...states];
      },
      error: () => {}
    });
  }

  loadDropDownLookups(): void {
    if (this.partnersBoardMode) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'lookups');
      return;
    }

    const orgId = (this.authService.getUser()?.organizationId || '').trim();
    if (!orgId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'lookups');
      return;
    }

    forkJoin({
      offices: this.officeService.ensureOfficesLoaded(orgId).pipe(take(1)),
      regions: this.regionService.ensureRegionsLoaded().pipe(take(1)),
      areas: this.areaService.ensureAreasLoaded().pipe(take(1)),
      buildings: this.buildingService.ensureBuildingsLoaded().pipe(take(1)),
    }).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'lookups'); })).subscribe({
      next: () => {
        // Live: picks up offices, regions, areas and buildings added or edited while this screen is open.
        combineLatest({
          offices: this.officeService.getAllOffices(),
          regions: this.regionService.getAllRegions(),
          areas: this.areaService.getAllAreas(),
          buildings: this.buildingService.getAllBuildings()
        }).pipe(takeUntil(this.destroy$)).subscribe(({ offices, regions, areas, buildings }) => {
          this.offices = (offices || []).filter(f => f.organizationId === orgId && f.isActive);
          this.allRegionsByOrg = (regions || []).filter(r => r.organizationId === orgId && r.isActive);
          this.allAreasByOrg = (areas || []).filter(a => a.organizationId === orgId && a.isActive);
          this.allBuildingsByOrg = (buildings || []).filter(b => b.organizationId === orgId && b.isActive);
          this.applyOfficeFilterToLookups();
          this.markViewForCheck();
        });

        // If selection is already loaded, update location fields in form
        if (this.form && this.preloadedSelection) {
          const officeId = this.getCodeToId(this.preloadedSelection.officeCode, this.offices, 'officeCode');
          this.form.patchValue({
            officeId: officeId ?? '',
            buildingCodes: this.preloadedSelection.buildingCodes ?? [],
            regionCodes: this.preloadedSelection.regionCodes ?? [],
            areaCodes: this.preloadedSelection.areaCodes ?? [],
          });
        }
      },
      error: () => {
        this.offices = [];
        this.allRegionsByOrg = [];
        this.allAreasByOrg = [];
        this.allBuildingsByOrg = [];
        this.regions = [];
        this.areas = [];
        this.buildings = [];
      }
    });
  }

  applyOfficeFilterToLookups(): void {
    const officeId = this.globalOfficeId;
    if (officeId == null) {
      this.regions = [...this.allRegionsByOrg];
      this.areas = [...this.allAreasByOrg];
      this.buildings = [...this.allBuildingsByOrg];
    } else {
      this.regions = this.allRegionsByOrg.filter(r => r.officeId === officeId);
      this.areas = this.allAreasByOrg.filter(a => Number(a.officeId) === officeId);
      this.buildings = this.allBuildingsByOrg.filter(b => Number(b.officeId) === officeId);
    }
  }

  initializePropertyStatuses(): void {
    this.propertyStatuses = Object.keys(PropertyStatus)
      .filter(key => !isNaN(Number((PropertyStatus as any)[key])))
      .map(key => ({ value: Number((PropertyStatus as any)[key]), label: this.formatEnumLabel(key) }));
  }

  formatEnumLabel(enumKey: string): string {
    return enumKey
      .replace(/([A-Z])/g, ' $1')
      .trim()
      .replace(/^./, str => str.toUpperCase());
  }
  //#endregion
  
  //#region Form Methods
  buildForm(): void {
    this.form = this.fb.group({
      // Use '' to match other dropdowns (e.g. Office) where All is selected by default
      propertyStatusId: new FormControl<number | ''>(''),
      fromUnitLevel: new FormControl<number | null>(null),
      toUnitLevel: new FormControl<number | null>(null),
      fromBeds: new FormControl<number | null>(null),
      toBeds: new FormControl<number | null>(null),
      accommodates: new FormControl<number | null>(null),
      propertyCode: new FormControl<string>(''),
      propertyLeaseTypeId: new FormControl<number | ''>(''),
      propertyTypeId: new FormControl<number | ''>(''),
      city: new FormControl<string>(''),
      state: new FormControl<string>(''),
      maxRent: new FormControl<number | null>(null),
      cable: new FormControl<boolean>(false),
      streaming: new FormControl<boolean>(false),
      pool: new FormControl<boolean>(false),
      jacuzzi: new FormControl<boolean>(false),
      security: new FormControl<boolean>(false),
      parking: new FormControl<boolean>(false),
      pets: new FormControl<boolean>(false),
      dogsOkay: new FormControl<boolean>(false),
      catsOkay: new FormControl<boolean>(false),
      smoking: new FormControl<boolean>(false),
      highSpeedInternet: new FormControl<boolean>(false),
      officeId: new FormControl<number | ''>(''),
      buildingCodes: new FormControl<string[]>([]),
      regionCodes: new FormControl<string[]>([]),
      areaCodes: new FormControl<string[]>([]),
    });
  }

  patchFormFromResponse(response: PropertySelectionResponse | null): void {
    if (!this.form) return;

    const officeId = this.offices.length > 0 && response?.officeCode
      ? (this.getCodeToId(response.officeCode, this.offices, 'officeCode') ?? '')
      : '';

    this.form.patchValue({
      fromUnitLevel: response?.fromUnitLevel ?? null,
      toUnitLevel: response?.toUnitLevel ?? null,
      fromBeds: response?.fromBeds ?? null,
      toBeds: response?.toBeds ?? null,
      accommodates: response?.accommodates ?? null,
      maxRent: response?.maxRent ?? null,
      propertyCode: response?.propertyCode ?? '',
      propertyLeaseTypeId: response?.propertyLeaseTypeId === 0 ? '' : (response?.propertyLeaseTypeId ?? ''),
      propertyTypeId: response?.propertyTypeId === 0 ? '' : (response?.propertyTypeId ?? ''),
      city: response?.city ?? '',
      state: response?.state ?? '',

      cable: response?.cable ?? false,
      streaming: response?.streaming ?? false,
      pool: response?.pool ?? false,
      jacuzzi: response?.jacuzzi ?? false,
      security: response?.security ?? false,
      parking: response?.parking ?? false,
      pets: response?.pets ?? false,
      dogsOkay: response?.dogsOkay ?? false,
      catsOkay: response?.catsOkay ?? false,
      smoking: response?.smoking ?? false,
      highSpeedInternet: response?.highSpeedInternet ?? false,

      propertyStatusId: response?.propertyStatusId === 0 ? '' : (response?.propertyStatusId ?? ''),
      officeId: officeId as number | '',
      buildingCodes: response?.buildingCodes ?? [],
      regionCodes: response?.regionCodes ?? [],
      areaCodes: response?.areaCodes ?? [],
    });
  }

  setupFormFilterTrackingOnce(): void {
    if (this.formFilterTrackingSetup || !this.form) return;
    this.formFilterTrackingSetup = true;
    this.form.valueChanges.pipe(debounceTime(250), takeUntil(this.destroy$)).subscribe(() => {
      this.propertySelectionFilterService.setFromResponse(this.buildSyntheticResponseFromForm());
    });
  }

  buildSyntheticResponseFromForm(): PropertySelectionResponse {
    const req = this.buildRequestFromForm();
    if (!req) {
      return {
        userId: '',
        fromUnitLevel: 0,
        toUnitLevel: 0,
        fromBeds: 0,
        toBeds: 0,
        accommodates: 0,
        maxRent: 0,
        propertyCode: null,
        propertyLeaseTypeId: 0,
        propertyTypeId: 0,
        city: null,
        state: null,
        cable: false,
        streaming: false,
        pool: false,
        jacuzzi: false,
        security: false,
        parking: false,
        pets: false,
        dogsOkay: false,
        catsOkay: false,
        smoking: false,
        highSpeedInternet: false,
        propertyStatusId: 0,
        officeCode: null,
        buildingCodes: [],
        regionCodes: [],
        areaCodes: []
      };
    }
    return { ...req } as PropertySelectionResponse;
  }

  resetForm(): void {
    if (!this.form) return;

    this.form.reset({
      propertyStatusId: '',
      fromUnitLevel: null,
      toUnitLevel: null,
      fromBeds: null,
      toBeds: null,
      accommodates: null,
      propertyCode: '',
      propertyLeaseTypeId: '',
      propertyTypeId: '',
      city: '',
      state: '',
      maxRent: null,
      cable: false,
      streaming: false,
      pool: false,
      jacuzzi: false,
      security: false,
      parking: false,
      pets: false,
      dogsOkay: false,
      catsOkay: false,
      smoking: false,
      highSpeedInternet: false,
      officeId: '',
      buildingCodes: [],
      regionCodes: [],
      areaCodes: []
    });

    this.form.markAsUntouched();
    this.form.markAsPristine();

    const request = this.buildRequestFromForm();
    if (!request) {
      this.toastr.error('Your session has ended. Please log in and try again.', CommonMessage.Unauthorized);
      return;
    }

    this.isSubmitting = true;
    this.propertyService.putPropertySelection(request).pipe(take(1), finalize(() => (this.isSubmitting = false))).subscribe({
      next: (response: PropertySelectionResponse) => {
        this.preloadedSelection = response;
        this.propertySelectionFilterService.setFromResponse(response);
        this.propertySelectionFilterService.setDateRange(null, null);
        this.toastr.success('Property filters cleared.', CommonMessage.Success, { timeOut: CommonTimeouts.Success });
      },
      error: () => {
        this.isServiceError = true;
        this.loadPropertySelection();
      }
    });
  }

  buildRequestFromForm(): PropertySelectionRequest | null {
    if (!this.form) return null;
    const userId = this.authService.getUser()?.userId || '';
    if (!userId) return null;
    const v = this.form.getRawValue() as any;
    return {
      userId,
      fromUnitLevel: this.toNumber(v.fromUnitLevel, 0),
      toUnitLevel: this.toNumber(v.toUnitLevel, 0),
      fromBeds: this.toNumber(v.fromBeds, 0),
      toBeds: this.toNumber(v.toBeds, 0),
      accommodates: this.toNumber(v.accommodates, 0),
      maxRent: this.toNumber(v.maxRent, 0),
      propertyCode: this.toStringOrNull(v.propertyCode),
      propertyLeaseTypeId: this.toNumber(v.propertyLeaseTypeId, 0),
      propertyTypeId: this.toNumber(v.propertyTypeId, 0),
      city: this.toStringOrNull(v.city),
      state: this.toStringOrNull(v.state),
      cable: !!v.cable,
      streaming: !!v.streaming,
      pool: !!v.pool,
      jacuzzi: !!v.jacuzzi,
      security: !!v.security,
      parking: !!v.parking,
      pets: !!v.pets,
      dogsOkay: !!v.dogsOkay,
      catsOkay: !!v.catsOkay,
      smoking: !!v.smoking,
      highSpeedInternet: !!v.highSpeedInternet,
      propertyStatusId: this.toNumber(v.propertyStatusId, 0),
      officeCode: this.getIdToCode(v.officeId, this.offices, 'officeCode'),
      buildingCodes: Array.isArray(v.buildingCodes) ? v.buildingCodes : [],
      regionCodes: Array.isArray(v.regionCodes) ? v.regionCodes : [],
      areaCodes: Array.isArray(v.areaCodes) ? v.areaCodes : []
    };
  }
  //#endregion

  //#region Sticky Selection
  applyStickySelectionFromStorage(): void {
    const userId = this.authService.getUser()?.userId;
    this.selectionSticky = this.propertySelectionFilterService.isSelectionSticky(userId);
  }

  onStickySelectionToggle(): void {
    const userId = this.authService.getUser()?.userId;
    if (!userId) {
      this.toastr.error('Your session has ended. Please log in and try again.', CommonMessage.Unauthorized);
      return;
    }

    this.selectionSticky = !this.selectionSticky;
    this.propertySelectionFilterService.setSelectionSticky(userId, this.selectionSticky);
  }
  //#endregion

  //#region Conversion Methods
  toStringOrNull(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;
    const s = value.toString().trim();
    return s.length > 0 ? s : null;
  }

  toNumber(value: unknown, defaultValue: number = 0): number {
    if (value === null || value === undefined || value === '') return defaultValue;
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : defaultValue;
  }

  getIdToCode(id: number | null | string | '', list: any[], codeField: string): string | null {
    if (id === null || id === undefined || id === '' || id === 0) {
      return null;
    }
    const numericId = typeof id === 'number' ? id : Number(id);
    if (!Number.isFinite(numericId) || numericId === 0) {
      return null;
    }
    const idField = codeField.replace('Code', 'Id');
    const item = list.find(item => item[idField] === numericId);
    return item?.[codeField] || null;
  }

  getCodeToId(code: string | null | undefined, list: any[], codeField: string): number | null {
    if (!code || code.trim() === '') {
      return null;
    }
    const idField = codeField.replace('Code', 'Id');
    const item = list.find(item => item[codeField] === code);
    return item?.[idField] || null;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  numbersOnly(event: KeyboardEvent): void {
    const allowedKeys = [
      'Backspace',
      'Tab',
      'Enter',
      'Escape',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
      'Delete',
    ];

    if (allowedKeys.includes(event.key)) return;

    // Allow copy/paste/select-all shortcuts
    if ((event.ctrlKey || event.metaKey) && ['a', 'c', 'v', 'x'].includes(event.key.toLowerCase())) {
      return;
    }

    // Digits only (prevents e/E/+/-/.)
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  }
  
  navigateBackFromSelection(): void {
    if (this.returnSource === 'property-list') {
      this.router.navigateByUrl(RouterUrl.PropertyList);
      return;
    }
    if (this.returnSource === 'reservation-list') {
      const path = this.reservationListReturnPath || RouterUrl.ReservationList;
      this.router.navigateByUrl(path.startsWith('/') ? path : `/${path}`);
      return;
    }
    if (this.returnSource === 'maintenance-list') {
      this.router.navigateByUrl(RouterUrl.MaintenanceList);
      return;
    }
    this.router.navigateByUrl(RouterUrl.ReservationBoard);
  }

  goBack(): void {
    const userId = this.authService.getUser()?.userId?.trim() ?? '';
    if (!this.form?.dirty || !userId) {
      this.navigateBackFromSelection();
      return;
    }
    this.propertyService
      .getPropertySelection(userId)
      .pipe(
        take(1),
        catchError((err: unknown) =>
          err instanceof HttpErrorResponse && err.status === 404 ? of(null) : of(this.preloadedSelection)
        )
      )
      .subscribe((s) => {
        this.propertySelectionFilterService.setFromResponse(s);
        this.navigateBackFromSelection();
      });
  }

  ngOnDestroy(): void {
    window.removeEventListener(this.clearPinsEventName, this.onClearPins);
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
