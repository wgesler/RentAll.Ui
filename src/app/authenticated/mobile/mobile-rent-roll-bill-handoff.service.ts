import { Injectable } from '@angular/core';
import { RentRollCreateBillEditorState } from '../accounting/services/rent-roll-bill.service';

/** Hands the pre-filled bill from mobile Rent Roll to the mobile receipt screen (same pattern as MobileCaptureReceiptDraftService). */
@Injectable({
  providedIn: 'root'
})
export class MobileRentRollBillHandoffService {
  private editor: RentRollCreateBillEditorState | null = null;

  setEditor(editor: RentRollCreateBillEditorState): void {
    this.editor = editor;
  }

  consumeEditor(): RentRollCreateBillEditorState | null {
    const current = this.editor;
    this.editor = null;
    return current;
  }
}
