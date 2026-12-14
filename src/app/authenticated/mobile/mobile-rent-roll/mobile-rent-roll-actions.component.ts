import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MaterialModule } from '../../../material.module';
import { MobileRentRollAction, MobileRentRollActionSheetData } from '../../accounting/models/rent-roll.model';

@Component({
  standalone: true,
  selector: 'app-mobile-rent-roll-actions',
  imports: [MaterialModule],
  templateUrl: './mobile-rent-roll-actions.component.html',
  styleUrl: './mobile-rent-roll-actions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileRentRollActionsComponent {
  private sheetRef = inject<MatBottomSheetRef<MobileRentRollActionsComponent, MobileRentRollAction>>(MatBottomSheetRef);

  data = inject<MobileRentRollActionSheetData>(MAT_BOTTOM_SHEET_DATA);

  //#region Mobile-Rent-Roll-Actions
  choose(action: MobileRentRollAction): void {
    this.sheetRef.dismiss(action);
  }
  //#endregion
}
