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
  logoUrl = '/assets/images/rentall-exchange-logo-cropped.png';

  features: OverviewFeature[] = [
    { icon: 'home', title: 'Properties', description: 'Manage your entire property portfolio, including availability, rental rates, amenities, ownership, and management agreements across multiple offices.' },
    { icon: 'group', title: 'Leads & Quotes', description: 'Capture inquiries, manage prospective clients, identify suitable properties, and create professional rental quotes.' },
    { icon: 'event_available', title: 'Reservations & Leasing', description: 'Manage the complete reservation lifecycle, including rental agreements, flexible billing arrangements, electronic signatures, and tenant communications.' },
    { icon: 'build', title: 'Property Operations', description: 'Coordinate arrivals, departures, housekeeping, inspections, preventive maintenance, tenant requests, and work orders.' },
    { icon: 'account_balance', title: 'Integrated Accounting', description: 'Manage invoicing, payment processing, accounts receivable and payable, escrow accounting, bank reconciliation, financial reporting, and a fully integrated general ledger.' },
    { icon: 'handshake', title: 'Owner Management', description: 'Manage owner relationships, property management agreements, rental proceeds, expenses, owner statements, and financial distributions.' }
  ];

  flowSteps: string[] = ['Reservations', 'Invoicing', 'Payments', 'Accounting'];

  highlights: string[] = [
    'Multi-office management',
    'Integrated general ledger',
    'Owner and escrow accounting',
    'Electronic payment processing',
    'Configurable business workflows',
    'Role-based access and permissions'
  ];
}
