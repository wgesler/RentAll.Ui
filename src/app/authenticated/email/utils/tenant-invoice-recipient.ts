import { InvoiceKind } from '../../accounting/models/accounting-enum';
import { InvoiceResponse } from '../../accounting/models/invoice.model';

/**
 * Tenant Incidentals: the tenant's contact id when the invoice is a tenant invoice (InvoiceKind.TenantIncidentals), its
 * own contact. Null for every other invoice. Same rule as the API's IsTenantInvoice.
 */
export function getTenantInvoiceContactId(invoice: Pick<InvoiceResponse, 'contactId' | 'invoiceKindId'> | null | undefined): string | null {
  if (invoice?.invoiceKindId !== InvoiceKind.TenantIncidentals) {
    return null;
  }
  return (invoice.contactId || '').trim() || null;
}
