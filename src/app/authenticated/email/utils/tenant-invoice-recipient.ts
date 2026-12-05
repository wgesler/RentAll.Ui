import { InvoiceResponse } from '../../accounting/models/invoice.model';
import { ReservationType } from '../../reservations/models/reservation-enum';
import { ReservationResponse } from '../../reservations/models/reservation-model';

/**
 * Tenant Incidentals: the tenant's contact id when the invoice is a tenant invoice, meaning a Corporate reservation's
 * invoice addressed to someone other than the company. Null for company invoices. Same rule as the API's IsTenantInvoice.
 */
export function getTenantInvoiceContactId(invoice: Pick<InvoiceResponse, 'contactId'> | null | undefined, reservation: Pick<ReservationResponse, 'companyId' | 'reservationTypeId'> | null | undefined): string | null {
  const contactId = (invoice?.contactId || '').trim();
  const companyId = (reservation?.companyId || '').trim();
  if (!contactId || !companyId || reservation?.reservationTypeId !== ReservationType.Corporate) {
    return null;
  }
  return contactId !== companyId ? contactId : null;
}
