import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../material.module';
import { ConfirmCheckNumberDialogData, ConfirmCheckNumberDialogResult } from '../../models/confirm-check-number-dialog.model';

@Component({
  standalone: true,
  selector: 'app-confirm-check-number-dialog',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './confirm-check-number-dialog.component.html',
  styleUrl: './confirm-check-number-dialog.component.scss'
})
export class ConfirmCheckNumberDialogComponent {
  protected data = inject<ConfirmCheckNumberDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<ConfirmCheckNumberDialogComponent, ConfirmCheckNumberDialogResult | undefined>>(MatDialogRef);
  private fb = inject(FormBuilder);

  form = this.fb.group({
    startingCheckNumber: [this.data.startingCheckNumber, [Validators.required, Validators.min(1)]]
  });

  //#region Form Response Methods
  onCancel(): void {
    this.dialogRef.close(undefined);
  }

  onConfirm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.dialogRef.close({
      startingCheckNumber: Number(this.form.get('startingCheckNumber')?.value)
    });
  }
  //#endregion

  //#region Get Methods
  get endingCheckNumber(): number {
    const starting = Number(this.form.get('startingCheckNumber')?.value || 0);
    if (!Number.isFinite(starting) || starting < 1 || this.data.checkCount < 1) {
      return starting;
    }
    return starting + this.data.checkCount - 1;
  }
  //#endregion

}
