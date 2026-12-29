import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { MaterialModule } from '../../../material.module';
import { CommonMessage } from '../../../enums/common-message-enum';
import { GeneralLeadFormClosed } from '../../leads/models/lead-general.model';
import { OwnerLeadFormClosed } from '../../leads/models/lead-owner.model';
import { PartnerLeadFormClosed } from '../../leads/models/lead-partner.model';
import { RentalLeadFormClosed } from '../../leads/models/lead-rental.model';
import { MobileLeadGeneralComponent } from '../mobile-lead-general/mobile-lead-general.component';
import { MobileLeadOwnerComponent } from '../mobile-lead-owner/mobile-lead-owner.component';
import { MobileLeadPartnerComponent } from '../mobile-lead-partner/mobile-lead-partner.component';
import { MobileLeadRentalComponent } from '../mobile-lead-rental/mobile-lead-rental.component';

@Component({
  standalone: true,
  selector: 'app-mobile-lead-detail',
  imports: [
    MaterialModule,
    MobileLeadRentalComponent,
    MobileLeadOwnerComponent,
    MobileLeadGeneralComponent,
    MobileLeadPartnerComponent
  ],
  templateUrl: './mobile-lead-detail.component.html',
  styleUrl: './mobile-lead-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MobileLeadDetailComponent implements OnChanges {
  @Input() tabPath = 'rentals';
  @Input() leadId = '';
  @Input() officeId: number | null = null;
  @Output() closed = new EventEmitter<void>();

  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  shellLeadId: string | null = null;

  //#region Mobile Lead Detail
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['leadId']) {
      this.shellLeadId = this.leadId.trim() || null;
      this.markViewForCheck();
    }
  }
  //#endregion

  //#region Form Response Methods
  onRentalClosed(event: RentalLeadFormClosed): void {
    if (event.saved) {
      this.closed.emit();
    }
  }

  onOwnerClosed(event: OwnerLeadFormClosed): void {
    if (event.saved) {
      this.closed.emit();
    }
  }

  onGeneralClosed(event: GeneralLeadFormClosed): void {
    if (event.saved) {
      this.closed.emit();
    }
  }

  onPartnerClosed(event: PartnerLeadFormClosed): void {
    if (event.saved) {
      this.closed.emit();
    }
  }

  onOfficeSelectionRequired(): void {
    this.toastr.error('Please select a specific office before saving.', CommonMessage.Error);
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  //#endregion

}
