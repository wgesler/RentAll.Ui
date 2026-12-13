import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../material.module';
import { PropertyCodeDialogResult } from '../models/property.model';

@Component({
  standalone: true,
  selector: 'app-property-code-dialog',
  imports: [MaterialModule, FormsModule],
  templateUrl: './property-code-dialog.component.html',
  styleUrl: './property-code-dialog.component.scss'
})
export class PropertyCodeDialogComponent {
  private dialogRef = inject<MatDialogRef<PropertyCodeDialogComponent, PropertyCodeDialogResult | undefined>>(MatDialogRef);

  code = '';

  //#region Form Response Methods
  onConfirm(): void {
    if (!this.canConfirm) {
      return;
    }
    this.dialogRef.close({ code: this.code.trim().toUpperCase() });
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onEnterKey(event: Event): void {
    if (!this.canConfirm) {
      return;
    }
    event.preventDefault();
    this.onConfirm();
  }
  //#endregion

  //#region Get Methods
  get canConfirm(): boolean {
    return this.code.trim().length > 0;
  }
  //#endregion

}
