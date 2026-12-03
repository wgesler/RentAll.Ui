export interface TenantIncidentalsRequest {
  tenantContactId: string;
  billingMethodId: number;
  billingTypeId: number;
  billingRate: number;
  invoiceMethodId: number;
}

export interface TenantIncidentalsResponse extends TenantIncidentalsRequest {
  tenantIncidentalsId: string;
  reservationId: string;
  tenantContactName?: string | null;
}
