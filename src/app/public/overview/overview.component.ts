import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaterialModule } from '../../material.module';
import { PublicHeaderComponent } from '../public-header/public-header.component';

export interface OverviewFeature {
  icon: string;
  title: string;
  description: string;
}

@Component({
  standalone: true,
  selector: 'app-overview',
  imports: [MaterialModule, RouterLink, PublicHeaderComponent],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OverviewComponent {
  logoUrl = '/assets/images/login-backdrop-rentall-exchange.png';

  features: OverviewFeature[] = [
    { icon: 'home_work', title: 'Properties', description: 'Availability, rental rates, amenities, owners and the financial arrangements for every property, across multiple offices.' },
    { icon: 'person_search', title: 'Leads and Quotes', description: 'Record what prospective tenants need, find suitable properties and send rental quotes.' },
    { icon: 'event_available', title: 'Reservations and Leasing', description: 'Book furnished and unfurnished rentals, set billing and fees, and prepare lease documents for signature.' },
    { icon: 'build', title: 'Maintenance', description: 'Cleanings, inspections, work orders and tenant requests, scheduled around arrivals and departures.' },
    { icon: 'account_balance', title: 'Accounting', description: 'Invoicing, payments, the rent roll of monthly payments, deposits, bank reconciliation and the general ledger.' },
    { icon: 'groups', title: 'Owners', description: 'Owner income and expenses, statements, available funds and distributions throughout the management relationship.' }
  ];
}
