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
  /** The tenant has a card / bank account saved with Number. */
  hasNumberCardOnFile?: boolean;
  hasNumberBankOnFile?: boolean;
}
