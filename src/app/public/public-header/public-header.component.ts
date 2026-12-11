import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MaterialModule } from '../../material.module';

@Component({
  standalone: true,
  selector: 'app-public-header',
  imports: [MaterialModule, RouterLink, RouterLinkActive],
  templateUrl: './public-header.component.html',
  styleUrl: './public-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PublicHeaderComponent {
  headerLogoUrl = '/assets/images/RentAll_TwoHouses_NoCardinal_Transparent.png';
}
