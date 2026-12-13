import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../material.module';
import { EmailTemplateDialogData, EmailTemplateDialogResult } from '../models/email-html.model';

@Component({
  standalone: true,
  selector: 'app-email-template-dialog',
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './email-template-dialog.component.html',
  styleUrl: './email-template-dialog.component.scss'
})
export class EmailTemplateDialogComponent {
  protected data = inject<EmailTemplateDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<EmailTemplateDialogComponent, EmailTemplateDialogResult | undefined>>(MatDialogRef);

  subject = this.data.subject || '';
  body = this.data.body || '';

  //#region Form Response Methods
  onCancel(): void {
    this.dialogRef.close(undefined);
  }

  onSave(): void {
    if (!this.canSave) {
      return;
    }
    this.dialogRef.close({
      subject: this.subject,
      body: this.body
    });
  }
  //#endregion

  //#region Get Methods
  get canSave(): boolean {
    return !!this.body.trim() && (!this.data.hasSubject || !!this.subject.trim());
  }
  //#endregion

}
