import { CommonModule } from '@angular/common';
import { AfterViewChecked, AfterViewInit, ChangeDetectorRef, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, inject } from '@angular/core';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { getPropertyType } from '../models/property-enums';
import { ListingAmenityIconItem, ListingHighlightItem, ListingPhotoItem } from '../models/property-listing.model';
import { PropertyPhotoRequest, PropertyPhotoResponse } from '../models/property-photo.model';
import { PropertyResponse } from '../models/property.model';
import { PropertyListingShareService } from '../services/property-listing-share.service';
import { PropertyPhotoService } from '../services/property-photo.service';
import { PartnerService } from '../../partners/services/partner.service';
import { PropertyService } from '../services/property.service';
import { MaterialModule } from '../../../material.module';
import { FormatterService } from '../../../services/formatter-service';
import { FileDetails } from '../../../shared/models/fileDetails';
import { BehaviorSubject, Subject, firstValueFrom } from 'rxjs';
import { catchError, finalize, take, takeUntil } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { CommonMessage } from '../../../enums/common-message-enum';
import { UtilityService, ImageOptimizationFailedError } from '../../../services/utility.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { ImageViewDialogComponent } from '../../shared/modals/image-view-dialog/image-view-dialog.component';

@Component({
  standalone: true,
  selector: 'app-property-listing',
  imports: [CommonModule, MaterialModule, DragDropModule],
  templateUrl: './property-listing.component.html',
  styleUrl: './property-listing.component.scss'
})
export class PropertyListingComponent implements OnInit, OnChanges, OnDestroy, AfterViewChecked, AfterViewInit {

  @Input() propertyId: string | null = null;
  @Input() officeId: number | null = null;
  @Input() propertyCode: string | null = null;
  @Input() property: PropertyResponse | null = null;
  @Input() isReadOnly = false;
  @Input() showCopyListingLink = false;
  @Input() disablePhotoApiLoad = false;
  @Input() initialPhotos: PropertyPhotoResponse[] | null = null;
  @Input() hideRateCard = false;
  @ViewChild('photoUploadInput') photoUploadInput?: ElementRef<HTMLInputElement>;
  @ViewChild('descriptionContent') descriptionContent?: ElementRef<HTMLElement>;

  private formatter = inject(FormatterService);
  private propertyPhotoService = inject(PropertyPhotoService);
  private propertyService = inject(PropertyService);
  private partnerService = inject(PartnerService);
  private propertyListingShareService = inject(PropertyListingShareService);
  private toastr = inject(ToastrService);
  private utilityService = inject(UtilityService);
  private sanitizer = inject(DomSanitizer);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);

  loadedProperty: PropertyResponse | null = null;
  listingPhotos: ListingPhotoItem[] = [];
  isReorderingPhotos = false;
  isPhotoOrderSavePending = false;
  isDraggingPhoto = false;
  draggingPhotoId: string | null = null;
  suppressNextPhotoClick = false;
  listingDescriptionExpanded = false;
  descriptionHasOverflow = false;
  listingDescriptionHtmlValue = '';
  listingContentSafeHtml: SafeHtml = '';
  listingAmenitiesHtmlValue = '';
  pendingDescriptionOverflowCheck = false;
  descriptionOverflowCheckScheduled = false;
  photosLoadedForPropertyId: string | null = null;
  photoUploadConcurrency = 3;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['property']));
  destroy$ = new Subject<void>();

  //#region Property Listing
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      const wasPageReady = this.isPageReady;
      this.isPageReady = items.size === 0;
      if (!wasPageReady && this.isPageReady && this.listingProperty) {
        this.queueDescriptionOverflowCheck();
      }
      this.markViewForCheck();
    });
    
    this.syncListingFromInputs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['property']) {
      this.loadedProperty = null;
      this.syncListingFromInputs();
    }

    if (changes['propertyId']) {
      this.photosLoadedForPropertyId = null;
      this.loadedProperty = null;
      this.syncListingFromInputs();
    }

    if (changes['initialPhotos'] && !changes['initialPhotos'].firstChange) {
      this.loadListingPhotos();
    }
  }

  get listingProperty(): PropertyResponse | null {
    return this.property ?? this.loadedProperty;
  }

  getActivePropertyId(): string | null {
    const id = this.listingProperty?.propertyId || this.propertyId;
    return id ? String(id).trim() : null;
  }

  syncListingFromInputs(): void {
    this.resolvePropertyLoad();
    const activePropertyId = this.getActivePropertyId();
    if (!activePropertyId) {
      this.loadListingPhotos();
      return;
    }

    if (this.hasPendingPhotoUploads()) {
      return;
    }

    if (this.photosLoadedForPropertyId !== activePropertyId || this.listingPhotos.length === 0) {
      this.loadListingPhotos();
    }
  }

  hasPendingPhotoUploads(): boolean {
    return this.listingPhotos.some(photo => photo.isPending || photo.id.startsWith('temp-'));
  }

  resolvePropertyLoad(): void {
    const activePropertyId = this.getActivePropertyId();
    if (!activePropertyId) {
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      return;
    }

    if (this.property) {
      this.loadedProperty = null;
      this.applyPropertyListingState(this.property);
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      return;
    }

    if (this.loadedProperty?.propertyId === activePropertyId) {
      this.applyPropertyListingState(this.loadedProperty);
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      return;
    }

    this.loadPropertyById(activePropertyId);
  }

  loadPropertyById(propertyId: string): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'property');
    this.propertyService.getPropertyByGuid(propertyId).pipe(take(1), catchError(() => this.partnerService.getPropertyById(propertyId)), finalize(() => this.cdr.markForCheck())).subscribe({
      next: (response: PropertyResponse | null) => {
        if (!response) {
          this.loadedProperty = null;
          this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
          return;
        }
        this.loadedProperty = response;
        this.applyPropertyListingState(response);
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      },
      error: () => {
        this.loadedProperty = null;
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'property');
      }
    });
  }

  applyPropertyListingState(property: PropertyResponse): void {
    this.listingDescriptionExpanded = false;
    this.descriptionHasOverflow = false;
    this.pendingDescriptionOverflowCheck = true;
    this.refreshListingDescriptionHtml(property);
    this.refreshListingAmenitiesHtml(property);
    this.queueDescriptionOverflowCheck();
  }

  loadListingPhotos(): void {
    const activePropertyId = this.getActivePropertyId();
    if (!activePropertyId) {
      this.listingPhotos = [];
      this.photosLoadedForPropertyId = null;
      return;
    }

    if (this.disablePhotoApiLoad) {
      if ((this.initialPhotos?.length ?? 0) > 0) {
        this.applyInitialPhotos();
        this.photosLoadedForPropertyId = activePropertyId;
        return;
      }

      this.loadPartnerListingPhotos(activePropertyId);
      return;
    }

    this.propertyPhotoService.getPropertyPhotosByPropertyId(activePropertyId).pipe(take(1),finalize(() => this.cdr.markForCheck())).subscribe({
      next: (photos) => {
        this.photosLoadedForPropertyId = activePropertyId;
        this.listingPhotos = (photos || [])
          .slice()
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
          .map(photo => ({
            id: String(photo.photoId),
            order: Number(photo.order ?? 0),
            fileDetails: photo.fileDetails ?? null,
            photoPath: photo.photoPath
          }));
        this.normalizeInMemoryPhotoOrder();
        this.cdr.markForCheck();
      },
      error: () => {
        this.listingPhotos = [];
        this.photosLoadedForPropertyId = activePropertyId;
        this.cdr.markForCheck();
      }
    });
  }

  ngAfterViewInit(): void {
    this.queueDescriptionOverflowCheck();
  }

  ngAfterViewChecked(): void {
    if (!this.pendingDescriptionOverflowCheck || this.listingDescriptionExpanded || this.descriptionOverflowCheckScheduled) {
      return;
    }

    this.descriptionOverflowCheckScheduled = true;
    setTimeout(() => {
      this.descriptionOverflowCheckScheduled = false;
      this.updateDescriptionOverflow();
    });
  }
  //#endregion

  //#region Get Methods
  get listingHeaderTitle(): string {
    return this.propertyCode || this.listingProperty?.propertyCode || 'Property Listing';
  }

  get listingAddressLine(): string {
    if (!this.listingProperty) return '';
    const line1 = [this.listingProperty.address1, this.listingProperty.address2].map(v => (v || '').trim()).filter(Boolean).join(', ');
    const line2 = [this.listingProperty.city, this.listingProperty.state, this.listingProperty.zip].map(v => (v || '').trim()).filter(Boolean).join(', ');
    return [line1, line2].filter(Boolean).join(' | ');
  }

  get listingDescriptionText(): string {
    if (this.listingProperty?.description?.trim()) {
      return this.listingProperty.description.trim();
    }

    const type = this.listingPropertyType || 'home';
    const neighborhood = this.listingProperty?.neighborhood?.trim();
    const city = this.listingProperty?.city?.trim();
    const addressRef = this.listingProperty?.address1?.trim();
    const parts = [
      `This ${type.toLowerCase()} offers a comfortable stay`,
      neighborhood ? `in ${neighborhood}` : '',
      city ? `in ${city}` : '',
      addressRef ? `near ${addressRef}` : ''
    ].filter(Boolean);
    return `${parts.join(' ')}.`;
  }

  get listingContentHtmlDisplay(): SafeHtml {
    return this.listingContentSafeHtml;
  }

  get shouldShowDescriptionToggle(): boolean {
    return this.descriptionHasOverflow;
  }

  get listingPropertyType(): string {
    return getPropertyType(this.listingProperty?.propertyTypeId);
  }

  get highlightColumnOne(): ListingHighlightItem[] {
    if (!this.listingProperty) return [];

    return [
      { icon: 'hotel', label: 'Bedrooms', value: String(this.listingProperty.bedrooms ?? '-') },
      { icon: 'bathtub', label: 'Bathrooms', value: String(this.listingProperty.bathrooms ?? '-') },
      { icon: 'straighten', label: 'Square Feet', value: String(this.listingProperty.squareFeet ?? '-') },
      { icon: 'apartment', label: 'Property Type', value: this.listingPropertyType || '-' }
    ];
  }

  get highlightColumnTwo(): ListingHighlightItem[] {
    if (!this.listingProperty) return [];

    return [
      { icon: 'night_shelter', label: 'Minimum Stay', value: `${this.listingProperty.minStay || 0} Day(s)` },
      { icon: 'stairs', label: 'Entry Floor', value: String(this.listingProperty.unitLevel ?? '-') },
      { icon: 'pets', label: 'Pets', value: this.listingProperty.petsAllowed ? 'Yes' : 'No' },
      { icon: 'smoke_free', label: 'Smoking', value: this.listingProperty.smoking ? 'Yes' : 'No' },
      { icon: 'local_parking', label: 'Parking', value: this.listingProperty.parking ? 'Yes' : 'No' }
    ];
  }

  get hasAmenitiesText(): boolean {
    return !!this.listingAmenitiesHtmlValue.trim();
  }

  get listingAmenityIconItems(): ListingAmenityIconItem[] {
    if (!this.listingProperty) {
      return [];
    }

    const washerDryerLabel = this.listingProperty.washerDryerInUnit
      ? 'Washer/Dryer In Unit'
      : (this.listingProperty.washerDryerInBldg ? 'Washer/Dryer In Building' : '');

    return [
      { icon: 'local_laundry_service', label: washerDryerLabel, enabled: !!washerDryerLabel },
      { icon: 'fitness_center', label: 'Gym', enabled: this.listingProperty.gym },
      { icon: 'spa', label: 'Sauna', enabled: this.listingProperty.sauna },
      { icon: 'hot_tub', label: 'Jacuzzi', enabled: this.listingProperty.jacuzzi },
      { icon: 'pool', label: 'Private Pool', enabled: this.listingProperty.privatePool },
      { icon: 'pool', label: 'Common Pool', enabled: this.listingProperty.commonPool },
      { icon: 'deck', label: 'Deck', enabled: this.listingProperty.deck },
      { icon: 'table_restaurant', label: 'Patio', enabled: this.listingProperty.patio },
      { icon: 'grass', label: 'Yard', enabled: this.listingProperty.yard },
      { icon: 'local_florist', label: 'Garden', enabled: this.listingProperty.garden }
    ].filter(item => item.enabled).map(item => ({ icon: item.icon, label: item.label }));
  }

  get hasAmenitiesContent(): boolean {
    return this.listingAmenityIconItems.length > 0;
  }

  get listingViews(): string[] {
    if (!this.listingProperty) return [];
    return this.splitList(this.listingProperty.view);
  }

  get listingPrimaryRate(): string {
    const primaryAmount = this.isMonthlyRateZero
      ? Number(this.listingProperty?.dailyRate || 0)
      : Number(this.listingProperty?.monthlyRate || 0);
    return `$${this.formatter.currency(primaryAmount)}`;
  }

  get listingDailyRate(): string {
    return `$${this.formatter.currency(Number(this.listingProperty?.dailyRate || 0))}`;
  }

  get listingPrimaryRateLabel(): string {
    return this.isMonthlyRateZero ? 'Daily Rate:' : 'Monthly';
  }

  get showSecondaryDailyRate(): boolean {
    return !this.isMonthlyRateZero;
  }

  get isMonthlyRateZero(): boolean {
    return Number(this.listingProperty?.monthlyRate || 0) === 0;
  }
  //#endregion

  //#region Expandable Description
  toggleDescriptionExpanded(): void {
    this.listingDescriptionExpanded = !this.listingDescriptionExpanded;
    this.queueDescriptionOverflowCheck();
  }

  queueDescriptionOverflowCheck(): void {
    this.pendingDescriptionOverflowCheck = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.updateDescriptionOverflow();
      });
    });
  }

  updateDescriptionOverflow(): void {
    const content = this.descriptionContent?.nativeElement;
    if (!content || !this.isPageReady || !this.listingProperty) {
      this.pendingDescriptionOverflowCheck = true;
      return;
    }

    if (this.listingDescriptionExpanded) {
      this.pendingDescriptionOverflowCheck = false;
      return;
    }

    if (content.offsetParent === null || content.clientHeight === 0) {
      this.pendingDescriptionOverflowCheck = true;
      return;
    }

    const clampedHeight = content.clientHeight;
    const wasCollapsed = content.classList.contains('listing-description__content--collapsed');
    if (wasCollapsed) {
      content.classList.remove('listing-description__content--collapsed');
    }
    const fullHeight = content.scrollHeight;
    if (wasCollapsed) {
      content.classList.add('listing-description__content--collapsed');
    }

    const nextHasOverflow = fullHeight - clampedHeight > 1;
    if (this.descriptionHasOverflow !== nextHasOverflow) {
      this.descriptionHasOverflow = nextHasOverflow;
      this.markViewForCheck();
    }
    this.pendingDescriptionOverflowCheck = false;
  }

  splitList(raw: string | null | undefined): string[] {
    if (!raw) {
      return [];
    }
    return raw
      .split(/\r?\n|,|;/)
      .map(v => v.trim())
      .filter(Boolean);
  }

  refreshListingDescriptionHtml(property: PropertyResponse = this.listingProperty!): void {
    this.listingDescriptionHtmlValue = property?.description?.trim() || '';
    this.rebuildListingContentHtml();
  }

  refreshListingAmenitiesHtml(property: PropertyResponse = this.listingProperty!): void {
    this.listingAmenitiesHtmlValue = property?.amenities?.trim() || '';
    this.rebuildListingContentHtml();
  }

  rebuildListingContentHtml(): void {
    const hasDescriptionHtml = /<[^>]+>/.test(this.listingDescriptionHtmlValue);
    const descriptionHtml = hasDescriptionHtml
      ? this.listingDescriptionHtmlValue
      : this.escapeHtml(this.listingDescriptionText).replace(/\r?\n/g, '<br>');
    const amenitiesSection = this.hasAmenitiesText
      ? `<div class="listing-amenities-heading"><strong>Amenities</strong></div>${this.listingAmenitiesHtmlValue}`
      : '';
    const combined = [descriptionHtml, amenitiesSection].filter(Boolean).join('<div class="listing-content-separator"></div>');
    this.listingContentSafeHtml = this.sanitizer.bypassSecurityTrustHtml(combined);
  }

  escapeHtml(value: string): string {
    return (value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  //#endregion

  //#region Photo Support
  openPhotoPicker(): void {
    if (this.isReadOnly) {
      return;
    }

    this.photoUploadInput?.nativeElement.click();
  }

  async onPhotosSelected(event: Event): Promise<void> {
    if (this.isReadOnly) {
      return;
    }

    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (files.length === 0) {
      return;
    }

    const activePropertyId = this.listingProperty?.propertyId || this.propertyId;
    if (!activePropertyId) {
      input.value = '';
      return;
    }

    try {
      const sortedFiles = this.sortPhotoFilesByNamePrefix(files);
      await this.uploadPhotosInParallel(sortedFiles, activePropertyId);
    } finally {
      input.value = '';
      this.cdr.markForCheck();
    }
  }

  sortPhotoFilesByNamePrefix(files: File[]): File[] {
    return [...files].sort((left, right) => this.comparePhotoFileNames(left.name, right.name));
  }

  comparePhotoFileNames(leftName: string, rightName: string): number {
    const leftPrefix = this.getPhotoFileNameNumericPrefix(leftName);
    const rightPrefix = this.getPhotoFileNameNumericPrefix(rightName);
    if (leftPrefix !== null && rightPrefix !== null && leftPrefix !== rightPrefix) {
      return leftPrefix - rightPrefix;
    }
    if (leftPrefix !== null && rightPrefix === null) {
      return -1;
    }
    if (leftPrefix === null && rightPrefix !== null) {
      return 1;
    }
    return leftName.localeCompare(rightName, undefined, { numeric: true, sensitivity: 'base' });
  }

  getPhotoFileNameNumericPrefix(fileName: string): number | null {
    const baseName = fileName.replace(/\.[^.]+$/i, '');
    const match = /^(\d+)/.exec(baseName);
    if (!match) {
      return null;
    }
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  async uploadPhotosInParallel(files: File[], propertyId: string): Promise<void> {
    const baseOrder = this.listingPhotos.length;
    const batch = files.map((file, index) => ({
      file,
      tempId: `temp-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
      targetOrder: baseOrder + index,
      previewUrl: URL.createObjectURL(file)
    }));

    this.listingPhotos = [
      ...this.listingPhotos,
      ...batch.map(item => ({
        id: item.tempId,
        order: item.targetOrder,
        fileDetails: {
          contentType: item.file.type || 'image/jpeg',
          fileName: item.file.name,
          file: '',
          dataUrl: item.previewUrl
        },
        isPending: true
      }))
    ];
    this.cdr.markForCheck();

    const queue = [...batch];
    const workerCount = Math.min(this.photoUploadConcurrency, queue.length);

    const runWorker = async (): Promise<void> => {
      const item = queue.shift();
      if (!item) {
        return;
      }

      await this.uploadSinglePhoto(item.file, propertyId, item.tempId, item.targetOrder, item.previewUrl);
      await runWorker();
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    this.listingPhotos = [...this.listingPhotos].sort((left, right) => left.order - right.order);
    this.normalizeInMemoryPhotoOrder();
    this.photosLoadedForPropertyId = propertyId;
  }

  async uploadSinglePhoto(file: File, propertyId: string, tempId: string, targetOrder: number, previewUrl: string): Promise<void> {
    try {
      const fileDetails = await this.createOptimizedPhotoDetails(file);
      this.listingPhotos = this.listingPhotos.map(photo =>
        photo.id === tempId ? { ...photo, fileDetails, isPending: true } : photo
      );
      this.cdr.markForCheck();

      const request: PropertyPhotoRequest = {
        order: targetOrder,
        fileDetails
      };

      let response: PropertyPhotoResponse | null = null;
      try {
        response = await firstValueFrom(this.propertyPhotoService.addPropertyPhoto(propertyId, request));
      } catch {
        response = null;
      }

      if (!response?.photoId) {
        this.listingPhotos = this.listingPhotos.filter(photo => photo.id !== tempId);
        this.toastr.error(`${file.name} could not be uploaded. Please try again later, or contact your administrator.`, CommonMessage.Error);
        return;
      }

      this.listingPhotos = this.listingPhotos.map(photo =>
        photo.id === tempId
          ? {
            ...photo,
            id: String(response.photoId),
            order: response.order ?? targetOrder,
            fileDetails: response.fileDetails ?? fileDetails,
            photoPath: response.photoPath,
            isPending: false
          }
          : photo
      );
    } catch (error) {
      this.listingPhotos = this.listingPhotos.filter(photo => photo.id !== tempId);
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
      } else {
        this.toastr.error(`${file.name} could not be uploaded. Please try again later, or contact your administrator.`, CommonMessage.Error);
      }
    } finally {
      URL.revokeObjectURL(previewUrl);
      this.cdr.markForCheck();
    }
  }

  removePhoto(photoId: string): void {
    if (this.isReadOnly) {
      return;
    }

    const parsedPhotoId = this.parsePersistedPhotoId(photoId);
    if (parsedPhotoId === null) {
      this.listingPhotos = this.listingPhotos.filter(p => p.id !== photoId);
      this.normalizeInMemoryPhotoOrder();
      return;
    }

    this.propertyPhotoService.deletePropertyPhotoById(parsedPhotoId).pipe(take(1)).subscribe({
      next: () => {
        this.listingPhotos = this.listingPhotos.filter(p => p.id !== photoId);
        this.normalizeInMemoryPhotoOrder();
      },
      error: () => {
        this.toastr.error('The photo could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }

  onPhotoDrop(event: CdkDragDrop<ListingPhotoItem[]>): void {
    if (this.isReadOnly || event.previousIndex === event.currentIndex) {
      return;
    }
    moveItemInArray(this.listingPhotos, event.previousIndex, event.currentIndex);
    this.normalizeInMemoryPhotoOrder();
    this.markViewForCheck();
    this.savePhotoOrder();
  }

  // Saves the whole order in one request; drops made while a save is running are saved right after it, so dragging never waits.
  savePhotoOrder(): void {
    if (this.isReorderingPhotos) {
      this.isPhotoOrderSavePending = true;
      return;
    }
    const propertyId = this.listingProperty?.propertyId || this.propertyId;
    const photoIds = this.listingPhotos.map(photo => this.parsePersistedPhotoId(photo.id)).filter((photoId): photoId is number => photoId !== null);
    if (!propertyId || photoIds.length === 0) {
      return;
    }
    this.isReorderingPhotos = true;
    this.propertyPhotoService.reorderPropertyPhotos({ propertyId, photoIds }).pipe(take(1), finalize(() => { this.isReorderingPhotos = false; if (this.isPhotoOrderSavePending) { this.isPhotoOrderSavePending = false; this.savePhotoOrder(); } })).subscribe({
      error: () => { this.toastr.error('The photo order could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error); }
    });
  }

  onPhotoDragStarted(photoId: string): void {
    this.isDraggingPhoto = true;
    this.draggingPhotoId = photoId;
    this.suppressNextPhotoClick = false;
  }

  onPhotoDragEnded(): void {
    this.suppressNextPhotoClick = true;
    this.isDraggingPhoto = false;
    this.draggingPhotoId = null;
    // Click fires after pointerup; keep suppress long enough to swallow the post-drag click.
    setTimeout(() => {
      this.suppressNextPhotoClick = false;
    }, 200);
  }

  isPhotoBeingDragged(photoId: string): boolean {
    return this.isDraggingPhoto && this.draggingPhotoId === photoId;
  }

  async copyListingLink(): Promise<void> {
    const activePropertyId = this.listingProperty?.propertyId || this.propertyId;
    if (!activePropertyId) {
      return;
    }

    try {
      const shareRequest$ = this.showCopyListingLink
        ? this.partnerService.createPropertyShareLink(activePropertyId)
        : this.propertyListingShareService.createPropertyShareLink(activePropertyId);
      const copied = await this.propertyListingShareService.copyPublicListingUrl(shareRequest$);
      if (copied) {
        this.toastr.success('Listing link copied to clipboard.', CommonMessage.Success);
      } else {
        this.toastr.error('The listing link could not be copied. Please try again.', CommonMessage.Error);
      }
    } catch {
      this.toastr.error('The listing link could not be created. Please try again later, or contact your administrator.', CommonMessage.Error);
    }
  }

  getPhotoDisplayUrl(photo: ListingPhotoItem): string {
    if (photo.fileDetails?.dataUrl) {
      return photo.fileDetails.dataUrl;
    }

    if (photo.fileDetails?.file && photo.fileDetails.contentType) {
      return `data:${photo.fileDetails.contentType};base64,${photo.fileDetails.file}`;
    }

    return photo.photoPath || '';
  }

  openPhotoDialog(selectedPhotoId: string): void {
    if (this.suppressNextPhotoClick || this.isDraggingPhoto) {
      return;
    }

    const activePhotos = this.listingPhotos
      .map(photo => ({ id: photo.id, source: this.getPhotoDisplayUrl(photo) }))
      .filter(photo => !!photo.source);
    if (activePhotos.length === 0) {
      return;
    }

    const selectedPhotoIndex = activePhotos.findIndex(photo => photo.id === selectedPhotoId);
    const initialIndex = selectedPhotoIndex >= 0 ? selectedPhotoIndex : 0;
    const imageSources = activePhotos.map(photo => photo.source);

    this.dialog.open(ImageViewDialogComponent, {
      width: '92vw',
      maxWidth: '1200px',
      maxHeight: '92vh',
      autoFocus: true,
      restoreFocus: true,
      data: {
        imageSrc: imageSources[initialIndex] || imageSources[0],
        imageSources,
        initialIndex,
        title: this.listingHeaderTitle
      }
    });
  }

  loadPartnerListingPhotos(propertyId: string): void {
    this.partnerService.getPropertyPhotosByPropertyId(propertyId).pipe(take(1), finalize(() => this.cdr.markForCheck())).subscribe({
      next: (photos) => {
        this.photosLoadedForPropertyId = propertyId;
        this.listingPhotos = (photos || [])
          .slice()
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
          .map(photo => ({
            id: String(photo.photoId),
            order: Number(photo.order ?? 0),
            fileDetails: photo.fileDetails ?? null,
            photoPath: photo.photoPath
          }));
        this.normalizeInMemoryPhotoOrder();
        this.cdr.markForCheck();
      },
      error: () => {
        this.listingPhotos = [];
        this.photosLoadedForPropertyId = propertyId;
        this.cdr.markForCheck();
      }
    });
  }

  applyInitialPhotos(): void {
    this.listingPhotos = (this.initialPhotos || [])
      .slice()
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
      .map(photo => ({
      id: String(photo.photoId),
      order: Number(photo.order ?? 0),
      fileDetails: photo.fileDetails ?? null,
      photoPath: photo.photoPath
    }));
    this.normalizeInMemoryPhotoOrder();
  }

  normalizeInMemoryPhotoOrder(): void {
    this.listingPhotos = this.listingPhotos.map((photo, index) => ({
      ...photo,
      order: index
    }));
  }

  parsePersistedPhotoId(photoId: string | number | null | undefined): number | null {
    const parsed = Number(photoId);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  async createOptimizedPhotoDetails(file: File): Promise<FileDetails> {
    const payload = await this.utilityService.buildOptimizedUploadPayload(file);
    return payload.fileDetails;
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
