import { Clipboard } from '@angular/cdk/clipboard';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { PropertyCalendarUrlDialogData } from '../models/property-calendar';

@Component({
  standalone: true,
  selector: 'app-property-calendar-url-dialog',
  imports: [CommonModule, MaterialModule],
  templateUrl: './property-calendar-url-dialog.component.html',
  styleUrl: './property-calendar-url-dialog.component.scss'
})
export class PropertyCalendarUrlDialogComponent {
  protected data = inject<PropertyCalendarUrlDialogData>(MAT_DIALOG_DATA);
  private clipboard = inject(Clipboard);
  private toastr = inject(ToastrService);

  //#region Property Calendar Url Dialog
  copyUrl(): void {
    const wasCopied = this.clipboard.copy(this.resolvedSubscriptionUrl);
    if (wasCopied) {
      this.toastr.success('Calendar URL copied to clipboard.', CommonMessage.Success);
    } else {
      this.toastr.error('The calendar link could not be copied. Please try again.', CommonMessage.Error);
    }
  }
  //#endregion

  //#region Get Methods
  get resolvedSubscriptionUrl(): string {
    return this.extractSubscriptionUrl(this.data.subscriptionUrl);
  }

  get responseKeyValuePairs(): Array<{ key: string; value: string }
> {
    const response = this.data.calendarLinkResponse;
    if (!response || typeof response !== 'object') {
      return [];
    }

    return Object.entries(response).map(([key, value]) => ({
      key,
      value: this.formatResponseValue(value)
    }));
  }
  //#endregion

  //#region Helper Methods
  extractSubscriptionUrl(value: PropertyCalendarUrlDialogData['subscriptionUrl']): string {
    if (typeof value === 'string') {
      return value;
    }

    if (value && typeof value === 'object' && typeof value.subscriptionUrl === 'string') {
      return value.subscriptionUrl;
    }

    return '';
  }

  formatResponseLabel(key: string): string {
    if (key === 'externalCalendar' || key === 'externalCalendars') {
      return 'External Calendar';
    }

    return key;
  }

  formatResponseValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }

    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  //#endregion
}

