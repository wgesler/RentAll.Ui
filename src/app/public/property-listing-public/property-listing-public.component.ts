import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, finalize, takeUntil, timeout } from 'rxjs';
import { take } from 'rxjs/operators';
import { PropertyPhotoResponse } from '../../authenticated/properties/models/property-photo.model';
import { PropertyResponse } from '../../authenticated/properties/models/property.model';
import { PropertyListingComponent } from '../../authenticated/properties/property-listing/property-listing.component';
import { PropertyListingShareService } from '../../authenticated/properties/services/property-listing-share.service';
import { MaterialModule } from '../../material.module';
import { UtilityService } from '../../services/utility.service';

@Component({
  standalone: true,
  selector: 'app-property-listing-public',
  imports: [CommonModule, MaterialModule, PropertyListingComponent],
  templateUrl: './property-listing-public.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PropertyListingPublicComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private propertyListingShareService = inject(PropertyListingShareService);
  private cdr = inject(ChangeDetectorRef);
  private utilityService = inject(UtilityService);

  property: PropertyResponse | null = null;
  photos: PropertyPhotoResponse[] = [];
  errorMessage = '';
  loadingWatchdog?: ReturnType<typeof setTimeout>;
  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['listing']));
  destroy$ = new Subject<void>();

  //#region Property Listing Public
  ngOnInit(): void {
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.loadingWatchdog = setTimeout(() => {
      if (!this.isPageReady) {
        this.property = null;
        this.photos = [];
        this.errorMessage = 'The listing took too long to load. Please try again.';
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'listing');
        this.markViewForCheck();
      }
    }, 20000);

    const token = (this.route.snapshot.paramMap.get('token') || '').trim();
    if (!token) {
      if (this.loadingWatchdog) {
        clearTimeout(this.loadingWatchdog);
      }
      this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'listing');
      return;
    }

    this.propertyListingShareService.getPublicPropertyListingByToken(token).pipe(
      take(1),
      timeout(15000),
      finalize(() => {
        if (this.loadingWatchdog) {
          clearTimeout(this.loadingWatchdog);
        }
        this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'listing');
        this.markViewForCheck();
      })
    ).subscribe({
      next: (response) => {
        this.property = response.property;
        this.photos = response.photos || [];
        this.errorMessage = '';
        this.markViewForCheck();
      },
      error: () => {
        this.property = null;
        this.photos = [];
        this.errorMessage = 'This listing is not available, or the link has expired. Please ask for a new link.';
        this.markViewForCheck();
      }
    });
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
