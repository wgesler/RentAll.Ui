/** Card and ACH payments through the office's payment gateway (api/payment-gateway). */

/** PaymentMethodsOnFileResponseDto: whether the payer has a card and a bank account saved with the gateway. */
export interface PaymentMethodsOnFileResponse {
  hasCardOnFile: boolean;
  hasBankOnFile: boolean;
}

/** PaymentLinkResponseDto: the pay-request page link sent in the payment email. */
export interface PaymentLinkResponse {
  paymentUrl: string;
}

/** Charge one of the payer's saved cards (ChargeCardOnFileRequestDto). */
export interface ChargeCardOnFileRequest {
  amount: number;
  contactCardId?: number | null;
  /** The invoices staff picked to pay (oldest first). Empty: all of the payer's unpaid invoices. */
  invoiceIds?: string[] | null;
}

/** ChargeCardOnFileOptionsResponseDto: the tenant's cards (default first) and what's owed before surcharge. */
export interface ChargeCardOnFileOptions {
  cards: ChargeCardOption[];
  balanceDue: number;
  invoices: ChargeCardInvoiceDue[];
}

/** One of the payer's unpaid invoices and what it owes before surcharge. */
export interface ChargeCardInvoiceDue {
  invoiceId: string;
  invoiceCode: string;
  balanceDue: number;
}

export interface ChargeCardOption {
  contactCardId: number;
  label: string;
  cardTypeId: number;
  expirationDate?: string | null;
  surchargePercent: number;
  isDefault: boolean;
}

/** ChargeCardOnFileResponseDto. */
export interface ChargeCardOnFileResponse {
  status: string;
  approved: boolean;
  transactionId: number;
  requestedAmount: number;
  approvedAmount: number;
  isPartialApproval: boolean;
  paymentId?: string | null;
  paymentCode?: string | null;
  cardLabel?: string | null;
  chargeAmount?: number;
  surchargePercent?: number;
  surchargeAmount?: number;
  numberCode: number;
  numberError?: string | null;
  numberResponse?: string | null;
  txnCode?: string | null;
  avsResult?: string | null;
  cvvResult?: string | null;
  codeMeaning?: string | null;
  suggestedAction?: string | null;
  message?: string | null;
}

export interface ChargeCardDialogData {
  reservationId: string;
  reservationCode: string;
  suggestedAmount: number;
  invoiceId?: string | null;
  isAch?: boolean;
  /** Tenant Incidentals tenant paying their own invoices (their cards, their invoices' balance). */
  contactId?: string | null;
}

export interface ChargeCardDialogResult {
  amount: number;
  contactCardId?: number | null;
  /** The invoices picked to pay. */
  invoiceIds: string[];
}

export interface ChargeCardResultDialogData {
  reservationCode: string;
  /** The invoice charged, when one invoice was charged on its own (Process Payment). */
  invoiceCode?: string | null;
  /** Number's answer, when the charge reached Number. */
  response?: ChargeCardOnFileResponse | null;
  /** RentAll's reason, when the charge never reached Number (no card on file, no unpaid invoices, network...). */
  errorMessage?: string | null;
  /** ACH Debit of the saved bank account instead of a card charge. */
  isAch?: boolean;
}

/** How a Charge Card on File / ACH Debit came out, as the receipt shows it. */
export type ChargeResultKind = 'approved' | 'partial' | 'declined' | 'error';
