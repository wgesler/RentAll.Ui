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
