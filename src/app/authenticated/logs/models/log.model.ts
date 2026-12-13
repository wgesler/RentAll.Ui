export interface AccountingErrorLogResponse {
  accountingErrorId: string;
  organizationId: string;
  officeId: number | null;
  trigger: string;
  sourceTypeId: number | null;
  sourceType?: string;
  sourceId: string | null;
  documentCode: string | null;
  accountingPeriod: string | null;
  amount: number | null;
  message: string;
  request: string | null;
  response: string | null;
  createdOn: string;
  createdBy: string;
}

export interface AccountingLogResponse {
  id: number;
  organizationId: string;
  officeId: number | null;
  propertyId: string | null;
  invoiceId: string | null;
  originalAmount: number | null;
  rentalLine: string | null;
  split: boolean;
  firstPeriod: string | null;
  secondPeriod: string | null;
  firstAmount: number | null;
  secondAmount: number | null;
  message: string | null;
  createdOn: string;
}

export interface ApplicationLogResponse {
  id: number;
  level: string;
  category: string;
  eventId: number | null;
  organizationId: string | null;
  officeId: number | null;
  traceId: string | null;
  message: string;
  exception: string | null;
  properties: string | null;
  createdOn: string;
}

export interface DatabaseErrorLogResponse {
  id: number;
  organizationId: string | null;
  officeId: number | null;
  tableName: string | null;
  message: string;
  exception: string | null;
  createdOn: string;
}

export interface GeneralErrorLogResponse {
  id: number;
  organizationId: string | null;
  officeId: number | null;
  reservationId: string | null;
  propertyId: string | null;
  invoiceId: string | null;
  receiptId: string | null;
  journalEntryId: string | null;
  message: string;
  exception: string | null;
  createdOn: string;
}

export interface NumberMessageLogResponse {
  id: number;
  organizationId: string | null;
  officeId: number | null;
  action: string;
  method: string;
  url: string;
  statusCode: number | null;
  elapsedMs: number | null;
  request: string | null;
  response: string | null;
  createdOn: string;
}

export interface PropertyUploadLogResponse {
  id: number;
  organizationId: string;
  officeId: number | null;
  vendorId: string | null;
  propertyId: string | null;
  propertyCode: string | null;
  eventType: string;
  status: string;
  importId: string | null;
  photoId: number | null;
  url: string | null;
  message: string;
  createdOn: string;
}

/** A JSON body stored in the log row's Properties (e.g. an Number request or response), shown formatted. */
export interface LogJsonBlock {
  label: string;
  text: string;
  copied: boolean;
}

export interface NumberLogViewDialogData {
  title: string;
  text: string;
}
