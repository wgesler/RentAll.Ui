import { Injectable, inject } from '@angular/core';
import { DocumentHtmlService } from '../../../services/document-html.service';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { ContactResponse } from '../../contacts/models/contact.model';
import { AccountingOfficeResponse } from '../../organizations/models/accounting-office.model';
import { BillingMethod, ReservationType, getBillingMethod, isCreditCardBillingMethod } from '../../reservations/models/reservation-enum';
import { Currency, LedgerLineUnit, TransactionType, getCurrency } from '../models/accounting-enum';
import { InvoiceResponse, LedgerLineResponse } from '../models/invoice.model';
import { InvoicePrintContext } from '../models/invoice-print-context.model';

@Injectable({
  providedIn: 'root'
})
export class InvoiceHtmlBuilderService {
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);
  private documentHtmlService = inject(DocumentHtmlService);


  private readonly chargesTableLayoutStyles = `
    .charges-table {
      table-layout: fixed;
    }

    .charges-table .col-date {
      width: 11ch;
    }

    .charges-table .col-amount {
      width: 12ch;
    }

    .charges-table th.amount-col,
    .charges-table td.amount-col {
      width: 12ch;
      min-width: 12ch;
      max-width: 12ch;
      padding: 8px 8px 8px 4px;
      text-align: right;
      box-sizing: border-box;
      white-space: nowrap;
    }

    .charges-table .ledger-line-row td.amount-col {
      padding-right: 10px;
    }

    .charges-table .subtotal-row td.invoice-summary-cell {
      text-align: right;
      padding: 8px;
    }
  `;

  buildProcessedPreview(templateHtml: string, ctx: InvoicePrintContext): { processedHtml: string; extractedStyles: string } {
    const processedHtml = this.replacePlaceholders(templateHtml, ctx);
    const normalized = this.normalizeInvoiceLayoutHtml(processedHtml);
    const { processedHtml: html, extractedStyles } = this.documentHtmlService.processHtml(normalized, true);
    return {
      processedHtml: html,
      extractedStyles: this.ensureChargesTableStyles(extractedStyles)
    };
  }

  resolveInvoiceTemplateHtml(propertyInvoiceHtml: string | null | undefined, canonicalInvoiceHtml: string): string {
    const property = String(propertyInvoiceHtml || '').trim();
    const canonical = String(canonicalInvoiceHtml || '').trim();

    return property || canonical;
  }

  replacePlaceholders(html: string, sourceCtx: InvoicePrintContext): string {
    const ctx = this.getForeignCurrencyDisplayContext(sourceCtx);
    let result = this.collapsePaymentRemitAddress(html);

    if (ctx.invoice) {
      const totals = this.getInvoiceDisplayTotals(ctx.invoice, ctx);
      result = result.replace(/\{\{invoiceName\}\}/g, ctx.invoice.invoiceCode || '');
      result = result.replace(/\{\{invoiceDate\}\}/g, this.formatterService.formatDateString(ctx.invoice.invoiceDate) || '');
      result = result.replace(/\{\{startDate\}\}/g, ctx.invoice.startDate ? this.formatterService.formatDateString(ctx.invoice.startDate) : '');
      result = result.replace(/\{\{endDate\}\}/g, ctx.invoice.endDate ? this.formatterService.formatDateString(ctx.invoice.endDate) : '');
      result = result.replace(/\{\{totalAmount\}\}/g, this.formatterService.currencyWithSymbol(totals.totalCharges, ctx.reservation?.currencyId));
      result = result.replace(/\{\{paidAmount\}\}/g, this.formatterService.currencyWithSymbol(totals.totalPayments, ctx.reservation?.currencyId));
      result = result.replace(/\{\{totalDue\}\}/g, this.formatterService.currencyWithSymbol(totals.totalDue, ctx.reservation?.currencyId));
    }

    if (ctx.reservation) {
      result = result.replace(/\{\{responsiblePartiesBlock\}\}/g, this.getResponsiblePartiesBlock(ctx) || '');
    }

    if (ctx.property) {
      result = result.replace(/\{\{propertySideBlock\}\}/g, this.getPropertySideBlock(ctx) || '');
    }

    if (ctx.selectedOffice) {
      result = result.replace(/\{\{officeName\}\}/g, ctx.selectedOffice.name || '');
    }

    const preferredLogoDataUrl = ctx.accountingOfficeLogo || ctx.orgLogo;
    if (preferredLogoDataUrl) {
      result = result.replace(/\{\{officeLogoBase64\}\}/g, preferredLogoDataUrl);
    }

    if (ctx.orgLogo) {
      result = result.replace(/\{\{orgLogoBase64\}\}/g, ctx.orgLogo);
    }

    if (!preferredLogoDataUrl && !ctx.orgLogo) {
      result = result.replace(/<img[^>]*\{\{officeLogoBase64\}\}[^>]*\s*\/?>/gi, '');
      result = result.replace(/<img[^>]*\{\{orgLogoBase64\}\}[^>]*\s*\/?>/gi, '');
    }

    if (ctx.selectedAccountingOffice) {
      result = result.replace(/\{\{companyName\}\}/g, ctx.organization?.name || '');
      result = result.replace(/\{\{accountingOfficeName\}\}/g, ctx.selectedAccountingOffice.name || '');
      result = result.replace(/\{\{accountingOfficeAddress\}\}/g, this.getAccountingOfficeAddress(ctx) || '');
      result = result.replace(/\{\{accountingOfficeAddressSingleLine\}\}/g, this.getAccountingOfficeAddressSingleLine(ctx) || '');
      result = result.replace(/\{\{accountingOfficeCityStateZip\}\}/g, ctx.selectedAccountingOffice.city + ', ' + ctx.selectedAccountingOffice.state + ' ' + ctx.selectedAccountingOffice.zip || '');
      result = result.replace(/\{\{accountingOfficeEmail\}\}/g, ctx.selectedAccountingOffice.email || '');
      result = result.replace(/\{\{accountingOfficePhone\}\}/g, this.formatterService.phoneNumber(ctx.selectedAccountingOffice.phone) || '');
      result = result.replace(/\{\{accountingOfficeWebsite\}\}/g, ctx.selectedAccountingOffice.website || '');
      const invoiceBank = (ctx.selectedAccountingOffice.banks || []).find(bank => bank.useOnInvoices);
      result = result.replace(/\{\{accountingOfficeBank\}\}/g, invoiceBank?.bankName || ctx.selectedAccountingOffice.bankName || '');
      result = result.replace(/\{\{accountingOfficeBankRouting\}\}/g, invoiceBank?.bankRouting || ctx.selectedAccountingOffice.bankRouting || '');
      const clearBankAccountNo = (ctx.clearBankAccountNo || '').trim();
      const bankAccountNo = clearBankAccountNo && !clearBankAccountNo.includes('*')
        ? clearBankAccountNo
        : this.displayBankAccount(invoiceBank?.accountNo, invoiceBank?.accountNoLastFour, ctx.selectedAccountingOffice.accountNo, ctx.selectedAccountingOffice.accountNoLastFour);
      result = result.replace(/\{\{accountingOfficeBankAccount\}\}/g, bankAccountNo);
      result = result.replace(/\{\{accountingOfficeSwithCode\}\}/g, invoiceBank?.bankSwiftCode || ctx.selectedAccountingOffice.bankSwiftCode || '');
      result = result.replace(/\{\{accountingOfficeBankAddress\}\}/g, invoiceBank?.bankAddress || ctx.selectedAccountingOffice.bankAddress || '');
      result = result.replace(/\{\{accountingOfficeBankPhone\}\}/g, this.formatterService.phoneNumber(invoiceBank?.bankPhone || ctx.selectedAccountingOffice.bankPhone) || '');
    }

    result = this.applyInvoiceLedgerSectionPlaceholders(result, ctx);
    result = this.applyAutomaticPaymentNote(result, this.getAutomaticPaymentBillingMethodId(ctx));
    result = this.applyCurrencyConversionTable(result, sourceCtx, ctx);

    result = result.replace(/\{\{[^}]+\}\}/g, '');

    return result;
  }

  /** Converted invoices are saved in USD with each line's original amount; they print in the reservation's currency. */
  isForeignCurrencyInvoice(invoice: InvoiceResponse | null | undefined): boolean {
    return !!invoice && (invoice.currencyId ?? Currency.Usd) !== Currency.Usd && Number(invoice.exchangeRate || 0) > 0;
  }

  getForeignCurrencyDisplayContext(ctx: InvoicePrintContext): InvoicePrintContext {
    const invoice = ctx.invoice;
    if (!this.isForeignCurrencyInvoice(invoice)) {
      return ctx;
    }
    const exchangeRate = Number(invoice.exchangeRate);
    const toForeign = (usd: number | null | undefined): number => Math.round((Number(usd || 0) / exchangeRate) * 100) / 100;
    const ledgerLines = (invoice.ledgerLines || []).map(line => ({
      ...line,
      amount: line.foreignAmount ?? toForeign(line.amount),
      rate: line.rate == null ? line.rate : (line.foreignRate ?? toForeign(line.rate))
    }));
    return {
      ...ctx,
      invoice: { ...invoice, ledgerLines, totalAmount: toForeign(invoice.totalAmount), paidAmount: toForeign(invoice.paidAmount) },
      reservation: ctx.reservation ? { ...ctx.reservation, currencyId: invoice.currencyId ?? ctx.reservation.currencyId } : ctx.reservation
    };
  }

  /** The conversion table under the Payment Information heading, on the right: balance in the invoice currency, rate, and USD due. */
  applyCurrencyConversionTable(html: string, sourceCtx: InvoicePrintContext, displayCtx: InvoicePrintContext): string {
    const invoice = sourceCtx.invoice;
    if (!this.isForeignCurrencyInvoice(invoice) || html.includes('rentall-currency-conversion')) {
      return html;
    }
    const currencyCode = getCurrency(invoice.currencyId).substring(0, 3);
    const foreignDue = this.getInvoiceDisplayTotals(displayCtx.invoice, displayCtx).totalDue;
    const usdDue = Number(invoice.totalAmount || 0) - Number(invoice.paidAmount || 0);
    const rateDate = this.formatConversionRateDate(invoice.exchangeRateDate);
    const cell = 'padding: 2px 8px;';
    const table = `<div class="rentall-currency-conversion" style="text-align: right; margin: 0 15px 0 12px;"><table style="display: inline-table; width: auto !important; max-width: 300px; margin-left: auto; border-collapse: collapse; font-size: 11px; border: 1px solid #ccc; text-align: left;">`
      + `<tr><td style="${cell} background: #f2f2f2; font-weight: bold;">${currencyCode} to USD:</td><td style="${cell} background: #f2f2f2; font-weight: bold; text-align: right;">${rateDate}</td></tr>`
      + `<tr><td style="${cell}">Balance Due</td><td style="${cell} text-align: right;">${this.formatterService.currencyWithSymbol(foreignDue, invoice.currencyId)}</td></tr>`
      + `<tr><td style="${cell}">Rate</td><td style="${cell} text-align: right;">1 ${currencyCode} = ${this.formatExchangeRate(Number(invoice.exchangeRate))} USD</td></tr>`
      + `<tr><td style="${cell} border-top: 1px solid #ccc; font-weight: bold;">Amount Due (USD)</td><td style="${cell} border-top: 1px solid #ccc; text-align: right; font-weight: bold;">${this.formatterService.currencyWithSymbol(usdDue, Currency.Usd)}</td></tr>`
      + `</table></div>`;
    // "Please remit payments to:" sits beside the box, level with its bottom row; the address follows below.
    const remitPattern = /<p([^>]*)>\s*Please remit payments to:\s*<\/p>/i;
    const remitMatch = html.match(remitPattern);
    if (!remitMatch) {
      return html.replace(/(<h3[^>]*>\s*Payment Information\s*<\/h3>)/i, `$1${table}`);
    }
    const remitRow = `<div style="display: flex; justify-content: space-between; align-items: flex-end;"><p${remitMatch[1]} style="margin-bottom: 0;">Please remit payments to:</p>${table}</div>`;
    return html.replace(remitPattern, '').replace(/(<h3[^>]*>\s*Payment Information\s*<\/h3>)/i, `$1${remitRow}`);
  }

  /** "December 9, 2026": month spelled out, so it reads the same in every country. */
  formatConversionRateDate(dateString: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateString || '').trim());
    if (!match) {
      return '';
    }
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }

  formatExchangeRate(rate: number): string {
    return rate >= 1 ? rate.toFixed(4) : String(Number(rate.toPrecision(4)));
  }

  collapsePaymentRemitAddress(html: string): string {
    return html.replace(
      /\{\{companyName\}\}(\s*)\{\{accountingOfficeName\}\}\s*<br\s*\/?>\s*(?:\{\{accountingOfficeAddressSingleLine\}\}|\{\{accountingOfficeAddress\}\}(?:\s*<br\s*\/?>\s*\{\{accountingOfficeCityStateZip\}\})?)/gi,
      '{{companyName}}$1{{accountingOfficeName}} {{accountingOfficeAddressSingleLine}}'
    );
  }

  /**
   * The billing method behind the "automatically processed" note. Company invoices: the reservation's. Tenant invoices: the
   * Tenant Billing Method, and only once nothing is due (the tenant's card / bank account was charged).
   */
  getAutomaticPaymentBillingMethodId(ctx: InvoicePrintContext): number | null | undefined {
    if (!this.isTenantInvoice(ctx)) {
      return ctx.reservation?.billingMethodId;
    }
    if (!ctx.invoice || this.getInvoiceDisplayTotals(ctx.invoice, ctx).totalDue > 0.005) {
      return null;
    }
    return ctx.tenantBillingMethodId ?? null;
  }

  applyAutomaticPaymentNote(html: string, billingMethodId: number | null | undefined): string {
    const isAch = billingMethodId === BillingMethod.AchDebit;
    const isCard = isCreditCardBillingMethod(billingMethodId);
    if (!isAch && !isCard) {
      return html;
    }

    const paymentLabel = isAch ? 'An ACH debit has' : 'A credit card payment has';
    const note = `<div class="border" style="margin-left: 0; margin-right: 0;"><p><strong>Important:</strong><br>${paymentLabel} been automatically processed for the full amount of the invoice due. No additional payment is required at this time. The transaction will be reflected in your account once processing is complete.</p></div>`;
    const tableBounds = this.findBankPaymentTableBounds(html);
    if (!tableBounds) {
      return html;
    }

    return html.substring(0, tableBounds.start) + note + html.substring(tableBounds.end);
  }

  findBankPaymentTableBounds(html: string): { start: number; end: number } | null {
    const lower = html.toLowerCase();
    const bankNameIndex = lower.indexOf('bank name:');
    if (bankNameIndex < 0) {
      return null;
    }

    let searchEnd = bankNameIndex;
    while (searchEnd > 0) {
      const tableStart = lower.lastIndexOf('<table', searchEnd - 1);
      if (tableStart < 0) {
        return null;
      }

      const tableEnd = this.findTableEnd(html, tableStart);
      if (tableEnd !== null && tableEnd > bankNameIndex && /routing\s*(?:#|no)\s*:/i.test(html.substring(tableStart, tableEnd))) {
        const openEnd = html.indexOf('>', tableStart);
        const inner = openEnd >= 0 ? html.substring(openEnd + 1, tableEnd - 8) : '';
        if (!/<table\b/i.test(inner)) {
          return { start: tableStart, end: tableEnd };
        }
      }

      searchEnd = tableStart;
    }

    return null;
  }

  findTableEnd(html: string, tableStart: number): number | null {
    const lower = html.toLowerCase();
    const openEnd = html.indexOf('>', tableStart);
    if (openEnd < 0) {
      return null;
    }

    let depth = 1;
    let pos = openEnd + 1;
    while (pos < html.length && depth > 0) {
      const nextOpen = lower.indexOf('<table', pos);
      const nextClose = lower.indexOf('</table>', pos);
      if (nextClose === -1) {
        return null;
      }

      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        pos = nextOpen + 6;
        continue;
      }

      depth--;
      if (depth === 0) {
        return nextClose + 8;
      }
      pos = nextClose + 8;
    }

    return null;
  }

  displayBankAccount(account?: string | null, lastFour?: string | null, officeAccount?: string | null, officeLastFour?: string | null): string {
    const clearAccount = (account || '').trim();
    if (clearAccount && !clearAccount.includes('*')) {
      return clearAccount;
    }
    const clearOfficeAccount = (officeAccount || '').trim();
    if (clearOfficeAccount && !clearOfficeAccount.includes('*')) {
      return clearOfficeAccount;
    }
    const suffix = (lastFour || officeLastFour || '').replace(/\D/g, '').slice(-4);
    return suffix ? `${'*'.repeat(8)}${suffix}` : '';
  }

  applyInvoiceLedgerSectionPlaceholders(html: string, ctx: InvoicePrintContext): string {
    let result = html;
    const invoice = ctx.invoice;
    const emptyRows = '';
    const zeroMoney = this.formatterService.currencyWithSymbol(0, ctx.reservation?.currencyId);

    if (!invoice?.ledgerLines?.length) {
      result = result.replace(/\{\{chargeLedgerLineRows\}\}/g, emptyRows);
      result = result.replace(/\{\{paymentLedgerLineRows\}\}/g, emptyRows);
      result = result.replace(/\{\{totalCharges\}\}/g, zeroMoney);
      result = result.replace(/\{\{totalPayments\}\}/g, zeroMoney);
      const apiBalanceDue = invoice
        ? (invoice.totalAmount || 0) - (invoice.paidAmount || 0)
        : 0;
      result = result.replace(/\{\{invoiceLedgerBalanceDue\}\}/g, this.formatterService.currencyWithSymbol(apiBalanceDue, ctx.reservation?.currencyId));
      result = result.replace(/\{\{totalChargesRowStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{balanceDueAfterChargesRowStyle\}\}/g, '');
      result = result.replace(/\{\{paymentsSectionStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{paymentsTotalRowStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{balanceDueBottomSectionStyle\}\}/g, 'display: none;');
      return this.applyInvoiceLayoutClass(result, 0);
    }

    const paymentLines = invoice.ledgerLines.filter(l => this.isPaymentLedgerLine(l, ctx));
    const chargeLines = invoice.ledgerLines.filter(l => !this.isPaymentLedgerLine(l, ctx));
    const displayChargeLines = this.collapseChargeLinesForDisplay(chargeLines, ctx);
    const totalLedgerLines = displayChargeLines.length + paymentLines.length;
    const hasPayments = paymentLines.length > 0;
    // Collapsed charges show one combined amount, so per-line quantity and rate would not add up: leave them off.
    const showTerms = displayChargeLines === chargeLines;
    const clientWantsAllTerms = this.shouldIncludeTermsOnInvoiceLines(ctx);

    const chargeRows = displayChargeLines.map(l => this.formatInvoiceLedgerRowHtml(l, ctx, showTerms, clientWantsAllTerms)).join('\n');
    const paymentRows = paymentLines.map(l => this.formatInvoiceLedgerRowHtml(l, ctx)).join('\n');

    const totalChargesAmount = chargeLines.reduce((sum, l) => sum + (l.amount || 0), 0);
    const totalPaymentsAmount = paymentLines.reduce((sum, l) => sum + (l.amount || 0), 0);
    const balanceDueFromLedger = totalChargesAmount - totalPaymentsAmount;

    result = result.replace(/\{\{chargeLedgerLineRows\}\}/g, chargeRows);
    // When any charge line shows its terms, the charges table's Description heading gets a "Qty / Rate" sub-heading over them.
    const anyChargeTerms = showTerms && clientWantsAllTerms && displayChargeLines.some(l =>
      this.shouldShowLineTerms(l, ctx, true) && !!this.getLineTermsParts(l, this.getPrintedLedgerDescription(l.description), ctx.reservation?.currencyId).terms);
    if (anyChargeTerms) {
      result = result.replace(
        /(<table class="charges-table">[\s\S]*?<thead>[\s\S]*?)<th>Description<\/th>/i,
        `$1<th><span style="display: inline-block; width: ${this.termsColumnStart}; vertical-align: top;">Description</span><span style="display: inline-block; width: ${this.termsColumnWidth}; vertical-align: top;">Qty / Rate</span></th>`
      );
    }
    result = result.replace(/\{\{paymentLedgerLineRows\}\}/g, paymentRows);
    result = result.replace(/\{\{totalCharges\}\}/g, this.formatterService.currencyWithSymbol(totalChargesAmount, ctx.reservation?.currencyId));
    result = result.replace(/\{\{totalPayments\}\}/g, this.formatterService.currencyWithSymbol(totalPaymentsAmount, ctx.reservation?.currencyId));
    result = result.replace(/\{\{invoiceLedgerBalanceDue\}\}/g, this.formatterService.currencyWithSymbol(balanceDueFromLedger, ctx.reservation?.currencyId));

    if (hasPayments) {
      result = result.replace(/\{\{totalChargesRowStyle\}\}/g, '');
      result = result.replace(/\{\{balanceDueAfterChargesRowStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{paymentsSectionStyle\}\}/g, '');
      result = result.replace(/\{\{paymentsTotalRowStyle\}\}/g, '');
      result = result.replace(/\{\{balanceDueBottomSectionStyle\}\}/g, '');
    } else {
      result = result.replace(/\{\{totalChargesRowStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{balanceDueAfterChargesRowStyle\}\}/g, '');
      result = result.replace(/\{\{paymentsSectionStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{paymentsTotalRowStyle\}\}/g, 'display: none;');
      result = result.replace(/\{\{balanceDueBottomSectionStyle\}\}/g, 'display: none;');
    }

    return this.applyInvoiceLayoutClass(result, totalLedgerLines);
  }

  applyInvoiceLayoutClass(html: string, totalLedgerLines: number): string {
    const layoutClasses: string[] = [];
    if (totalLedgerLines > 2) {
      layoutClasses.push('rentall-ledger-lines-many');
    }
    if (totalLedgerLines >= 5) {
      layoutClasses.push('rentall-ledger-lines-dense');
    }
    return html.replace(/<div class="page([^"]*)">/i, (_match, extraClasses: string) => {
      const cleaned = extraClasses
        .replace(/\s*rentall-ledger-lines-(?:sparse|many|dense)\s*/g, ' ')
        .trim();
      const classes = ['page', cleaned, ...layoutClasses].filter(part => part.length > 0).join(' ');
      return `<div class="${classes}">`;
    });
  }

  formatInvoiceLedgerRowHtml(line: LedgerLineResponse, ctx: InvoicePrintContext, showTerms = false, clientWantsAllTerms = false): string {
    const date = this.formatterService.formatDateString(line.ledgerLineDate || ctx.invoice.invoiceDate) || '';
    const printedDescription = this.getPrintedLedgerDescription(line.description);
    const parts = showTerms && this.shouldShowLineTerms(line, ctx, clientWantsAllTerms)
      ? this.getLineTermsParts(line, printedDescription, ctx.reservation?.currencyId)
      : { description: printedDescription, terms: '' };
    const description = this.escapeHtml(parts.description);
    // With the preference: terms in a left-justified "Qty / Rate" sub-column of the description cell (no template change).
    // Without it: terms follow the description on the same line, with no heading.
    const descriptionCell = !parts.terms
      ? description
      : !clientWantsAllTerms
        ? `${description} ${this.escapeHtml(parts.terms)}`
        : `<span style="display: inline-block; width: ${this.termsColumnStart}; vertical-align: top;">${description}</span><span style="display: inline-block; width: ${this.termsColumnWidth}; vertical-align: top; white-space: nowrap;">${this.escapeHtml(parts.terms)}</span>`;
    const amount = this.formatterService.currencyWithSymbol(line.amount || 0, ctx.reservation?.currencyId);
    return `              <tr class="ledger-line-row">
                <td>${date}</td>
                <td>${descriptionCell}</td>
                <td class="amount-col">${amount}</td>
              </tr>`;
  }

  /** Where the Qty / Rate sub-column starts inside the Description cell (heading and lines use the same split). */
  readonly termsColumnStart = '62%';
  readonly termsColumnWidth = '38%';

  /** The client's "Include Terms on Invoice Lines": the reservation's company when it has one, otherwise the tenant. */
  shouldIncludeTermsOnInvoiceLines(ctx: InvoicePrintContext): boolean {
    const companyId = (ctx.reservation?.companyId || '').trim();
    const company = companyId ? ctx.contacts.find(contact => contact.contactId === companyId) : undefined;
    const client = company ?? ctx.contact ?? undefined;
    return !!client?.includeTermsOnInvoiceLines;
  }

  /**
   * Which charge lines print their quantity and rate:
   * - Clients with "Include Terms on Invoice Lines": every line with a term, and flat lines with a quantity over 1, in the
   *   "Qty / Rate" sub-column.
   * - Everyone else: no Qty / Rate column and never on rent (or the waiver / protection fee prorated with it). Maid service
   *   always shows its visits; other extras with a term show when the quantity is over 1, on the same line after the description.
   */
  shouldShowLineTerms(line: LedgerLineResponse, ctx: InvoicePrintContext, clientWantsAllTerms: boolean): boolean {
    const quantity = Number(line.quantity ?? 1);
    const unitId = Number(line.unitId ?? LedgerLineUnit.None);
    const hasTerm = unitId !== LedgerLineUnit.None;
    if (clientWantsAllTerms) {
      return hasTerm || quantity > 1;
    }
    if (!hasTerm || this.isRentOrRentProratedLine(line, ctx)) {
      return false;
    }
    return unitId === LedgerLineUnit.Visit || quantity > 1;
  }

  /** Rent, and the Security Deposit Waiver / Property Protection Fee that are prorated with it. */
  isRentOrRentProratedLine(line: LedgerLineResponse, ctx: InvoicePrintContext): boolean {
    return this.isRentChargeLedgerLine(line, ctx)
      || /^(Security Deposit Waiver|Property Protection Fee)/i.test(line.description || '');
  }

  /**
   * "3 nights @ $203.00/night": the line's quantity, term and rate. Nightly lines print through the checkout morning
   * (the stored description is not changed). Returns no terms when the line has no rate.
   */
  getLineTermsParts(line: LedgerLineResponse, description: string, currencyId: number | null | undefined): { description: string; terms: string } {
    const quantity = Number(line.quantity ?? 1);
    const unitId = Number(line.unitId ?? LedgerLineUnit.None);
    const rate = line.rate == null ? null : Number(line.rate);
    if (rate == null || !Number.isFinite(rate) || !Number.isFinite(quantity) || quantity <= 0) {
      return { description, terms: '' };
    }

    const qty = Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2);
    const money = this.formatterService.currencyWithSymbol(rate, currencyId);
    let printedDescription = description;
    let terms: string;
    switch (unitId) {
      case LedgerLineUnit.None:
        if (quantity <= 1) {
          return { description, terms: '' };
        }
        terms = `${qty} @ ${money}`;
        break;
      case LedgerLineUnit.Night:
        printedDescription = this.extendRangeThroughCheckout(description, line);
        terms = `${qty} ${quantity === 1 ? 'night' : 'nights'} @ ${money}/night`;
        break;
      case LedgerLineUnit.ProratedDay:
        terms = `${qty}/30 days @ ${money}/month`;
        break;
      case LedgerLineUnit.EveryOtherWeek:
        terms = `${qty} × every other week @ ${money}`;
        break;
      default: {
        const unit = this.getLineUnitName(unitId);
        terms = `${qty} ${quantity === 1 ? unit : unit + 's'} @ ${money}/${unit}`;
        break;
      }
    }
    return { description: printedDescription, terms };
  }

  getLineUnitName(unitId: number): string {
    switch (unitId) {
      case LedgerLineUnit.Day: return 'day';
      case LedgerLineUnit.Week: return 'week';
      case LedgerLineUnit.Month: return 'month';
      case LedgerLineUnit.Quarter: return 'quarter';
      case LedgerLineUnit.HalfYear: return 'half year';
      case LedgerLineUnit.Year: return 'year';
      case LedgerLineUnit.Visit: return 'visit';
      default: return 'unit';
    }
  }

  /** "(12/14-12/16)" on a nightly line prints as "(12/14-12/17)": the last night ends the next morning. */
  extendRangeThroughCheckout(description: string, line: LedgerLineResponse): string {
    const match = /\((\d{2})\/(\d{2})-(\d{2})\/(\d{2})\)/.exec(description);
    if (!match) {
      return description;
    }
    const year = Number(String(line.ledgerLineDate || '').slice(0, 4)) || new Date().getFullYear();
    const startMonth = Number(match[1]);
    const endMonth = Number(match[3]);
    const endYear = endMonth < startMonth ? year + 1 : year;
    const checkout = new Date(endYear, endMonth - 1, Number(match[4]) + 1);
    const mm = String(checkout.getMonth() + 1).padStart(2, '0');
    const dd = String(checkout.getDate()).padStart(2, '0');
    return description.replace(match[0], `(${match[1]}/${match[2]}-${mm}/${dd})`);
  }

  // Number payment lines (older ones say "EasyPay") keep the TxID in the system for tracing; the invoice sent to the tenant shows only the card or bank.
  getPrintedLedgerDescription(description: string | null | undefined): string {
    const text = (description || '').trim();
    const card = text.match(/^(?:EasyPay|Number) card on file charge\s*(.*?)\s*\(TxID[^)]*\)$/i);
    if (card) {
      return `Credit Card ${card[1]}`.trim();
    }
    const ach = text.match(/^(?:EasyPay|Number) ACH debit\s*(.*?)\s*\(TxID[^)]*\)$/i);
    if (ach) {
      return `ACH Debit ${ach[1]}`.trim();
    }
    return text;
  }

  isPaymentLedgerLine(line: LedgerLineResponse, ctx: InvoicePrintContext): boolean {
    const costCodeId = Number(line.costCodeId);
    if (Number.isFinite(costCodeId) && ctx.paymentCostCodeIds.has(costCodeId))
      return true;

    return line.transactionTypeId === TransactionType.Payment;
  }

  isRentChargeLedgerLine(line: LedgerLineResponse, ctx: InvoicePrintContext): boolean {
    const costCodeId = Number(line.costCodeId);
    if (Number.isFinite(costCodeId) && this.getRentChargeCostCodeIds(ctx).has(costCodeId))
      return true;

    return /^Rental Fee/i.test(line.description || '');
  }

  getRentChargeCostCodeIds(ctx: InvoicePrintContext): Set<number> {
    const ids = new Set<number>();
    const office = ctx.selectedOffice;
    if (office?.furnishedRentChargeCcId != null)
      ids.add(Number(office.furnishedRentChargeCcId));
    if (office?.unfurnishedRentChargeCcId != null)
      ids.add(Number(office.unfurnishedRentChargeCcId));
    return ids;
  }

  collapseChargeLinesForDisplay(chargeLines: LedgerLineResponse[], ctx: InvoicePrintContext): LedgerLineResponse[] {
    if (!ctx.reservation?.collapseCharges || chargeLines.length <= 1)
      return chargeLines;

    const rentLine = chargeLines.find(line => this.isRentChargeLedgerLine(line, ctx));
    if (!rentLine)
      return chargeLines;

    const totalAmount = chargeLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    return [{ ...rentLine, amount: totalAmount }];
  }

  getInvoiceDisplayTotals(invoice: InvoiceResponse, ctx: InvoicePrintContext): { totalCharges: number; totalPayments: number; totalDue: number } {
    if (!invoice?.ledgerLines?.length) {
      const totalCharges = Number(invoice?.totalAmount || 0);
      const totalPayments = Number(invoice?.paidAmount || 0);
      return {
        totalCharges,
        totalPayments,
        totalDue: totalCharges - totalPayments
      };
    }

    const paymentLines = invoice.ledgerLines.filter(line => this.isPaymentLedgerLine(line, ctx));
    const chargeLines = invoice.ledgerLines.filter(line => !this.isPaymentLedgerLine(line, ctx));
    const totalCharges = chargeLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    const totalPayments = paymentLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    return {
      totalCharges,
      totalPayments,
      totalDue: totalCharges - totalPayments
    };
  }

  /** Tenant Incidentals: on a Corporate reservation, an invoice addressed to anyone but the company is the tenant's. */
  isTenantInvoice(ctx: InvoicePrintContext): boolean {
    const contactId = (ctx.invoice?.contactId || '').trim().toLowerCase();
    const companyId = (ctx.reservation?.companyId || '').trim().toLowerCase();
    return Number(ctx.reservation?.reservationTypeId) === ReservationType.Corporate && !!contactId && !!companyId && contactId !== companyId;
  }

  /** The tenant's invoice: Client is the tenant contact (name and address), not the company. */
  getTenantResponsiblePartyBlock(ctx: InvoicePrintContext): string {
    const contactId = (ctx.invoice?.contactId || '').trim().toLowerCase();
    const tenant = ctx.contacts.find(c => (c.contactId || '').toLowerCase() === contactId) ?? null;
    const tenantName = this.escapeHtml(
      (tenant ? this.utilityService.getContactLegalName(tenant) : '')
      || ctx.invoice?.contactName
      || ctx.invoice?.responsibleParty
      || '');
    const address1Raw = this.utilityService.getResponsiblePartyAddress1(tenant);
    const address2Raw = this.utilityService.getResponsiblePartyAddress2(tenant);
    const address1 = this.escapeHtml(address1Raw);
    const address2 = this.escapeHtml(address2Raw);
    const addressSingleLine = [address1, address2].filter(part => part).join(', ');
    const occupant = this.escapeHtml(ctx.reservation.tenantName);
    const refNo = this.escapeHtml(ctx.reservation.referenceNo);
    const useSingleAddressLine = this.utilityService.isAddressSingleLine('Address:', address1Raw, address2Raw);
    return [
      `<span style="font-weight: bold">Client:</span> ${tenantName}`,
      useSingleAddressLine
        ? `<span style="font-weight: bold">Address:</span> ${addressSingleLine}`
        : `<span style="font-weight: bold">Address:</span> ${address1}`,
      ...(!useSingleAddressLine && address2 ? [`&nbsp;&nbsp;&nbsp;&nbsp;${address2}`] : []),
      `<span style="font-weight: bold">Occupant:</span> ${occupant}`,
      ...(refNo ? [`<span style="font-weight: bold">Ref No:</span> ${refNo}`] : [])
    ].join('<br>');
  }

  getResponsiblePartiesBlock(ctx: InvoicePrintContext): string {
    if (this.isTenantInvoice(ctx)) {
      return this.getTenantResponsiblePartyBlock(ctx);
    }
    const contacts = this.getResponsibleContacts(ctx);
    if (contacts.length === 0) {
      return '';
    }

    const blocks = contacts.map(contact => {
      const pContact = ctx.contacts.find(c => c.contactId === ctx.reservation.companyId) ?? contact;
      const responsibleParty = this.escapeHtml(this.utilityService.getResponsibleParty(ctx.reservation, pContact));
      const responsiblePartyAddress1Raw = this.utilityService.getResponsiblePartyAddress1(pContact);
      const responsiblePartyAddress2Raw = this.utilityService.getResponsiblePartyAddress2(pContact);
      const responsiblePartyAddress1 = this.escapeHtml(responsiblePartyAddress1Raw);
      const responsiblePartyAddress2 = this.escapeHtml(responsiblePartyAddress2Raw);
      const responsiblePartyAddressSingleLine = [responsiblePartyAddress1, responsiblePartyAddress2].filter(part => part).join(', ');
      const responsiblePartyOccupant = this.escapeHtml(ctx.reservation.tenantName);
      const responsiblePartyRefNo = this.escapeHtml(ctx.reservation.referenceNo);
      const useSingleAddressLine = this.utilityService.isAddressSingleLine('Address:', responsiblePartyAddress1Raw, responsiblePartyAddress2Raw);

      const lines = [
        `<span style="font-weight: bold">Client:</span> ${responsibleParty}`,
        useSingleAddressLine
          ? `<span style="font-weight: bold">Address:</span> ${responsiblePartyAddressSingleLine}`
          : `<span style="font-weight: bold">Address:</span> ${responsiblePartyAddress1}`,
        ...(!useSingleAddressLine && responsiblePartyAddress2 ? [`&nbsp;&nbsp;&nbsp;&nbsp;${responsiblePartyAddress2}`] : []),
        `<span style="font-weight: bold">Occupant:</span> ${responsiblePartyOccupant}`,
        ...(responsiblePartyRefNo ? [`<span style="font-weight: bold">Ref No:</span> ${responsiblePartyRefNo}`] : [])
      ];
      return lines.join('<br>');
    });
    return Array.from(new Set(blocks)).join('<br>');
  }

  getPropertySideBlock(ctx: InvoicePrintContext, includeBillingType = true): string {
    if (!ctx.property)
      return '';

    const propertyAddress1Raw = this.getPropertyAddress1(ctx);
    const propertyAddress2Raw = this.getPropertyAddress2(ctx);
    const propertyAddress1 = this.escapeHtml(propertyAddress1Raw);
    const propertyAddress2 = this.escapeHtml(propertyAddress2Raw);
    const propertyAddressSingleLine = [propertyAddress1, propertyAddress2].filter(part => part).join(', ');
    const propertyCode = this.escapeHtml(ctx.property.propertyCode || '');
    const useSingleAddressLine = this.utilityService.isAddressSingleLine('Property Address:', propertyAddress1Raw, propertyAddress2Raw);

    const lines = [
      `<span style="font-weight: bold">Property Code:</span> ${propertyCode}`,
      useSingleAddressLine
        ? `<span style="font-weight: bold">Property Address:</span> ${propertyAddressSingleLine}`
        : `<span style="font-weight: bold">Property Address:</span> ${propertyAddress1}`,
      ...(!useSingleAddressLine ? [`&nbsp;&nbsp;&nbsp;&nbsp;${propertyAddress2}`] : [])
    ];

    if (includeBillingType) {
      const billingType = this.escapeHtml(getBillingMethod(ctx.reservation?.billingMethodId));
      lines.push(`<span style="font-weight: bold">Billing Type:</span> ${billingType}`);
    }

    return lines.join('<br>');
  }

  getPropertyAddress1(ctx: InvoicePrintContext): string {
    if (!ctx.property) {
      return '';
    }
    return [ctx.property.address1, ctx.property.suite]
      .map(part => String(part ?? '').trim())
      .filter(part => part.length > 0)
      .join(' ');
  }

  getPropertyAddress2(ctx: InvoicePrintContext): string {
    if (!ctx.property) {
      return '';
    }
    const city = String(ctx.property.city ?? '').trim();
    const state = String(ctx.property.state ?? '').trim();
    const zip = String(ctx.property.zip ?? '').trim();
    const stateZip = [state, zip].filter(part => part.length > 0).join(' ');
    return [city, stateZip].filter(part => part.length > 0).join(', ');
  }

  getResponsibleContacts(ctx: InvoicePrintContext): ContactResponse[] {
    const selectedContactIds = ctx.reservation?.contactIds || [];
    const uniqueContactIds = new Set<string>();
    const contacts: ContactResponse[] = [];

    selectedContactIds.forEach(contactId => {
      const normalizedContactId = String(contactId || '').trim();
      if (!normalizedContactId || uniqueContactIds.has(normalizedContactId)) {
        return;
      }
      const reservationContact = ctx.contacts.find(c => c.contactId === normalizedContactId);
      if (reservationContact) {
        uniqueContactIds.add(normalizedContactId);
        contacts.push(reservationContact);
      }
    });

    if (contacts.length === 0 && ctx.contact) {
      contacts.push(ctx.contact);
    }

    return contacts;
  }

  escapeHtml(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  getAccountingOfficeAddress(ctx: InvoicePrintContext): string {
    if (!ctx.selectedAccountingOffice) return '';
    return this.getAccountingOfficeStreetLine(ctx.selectedAccountingOffice);
  }

  getAccountingOfficeAddressSingleLine(ctx: InvoicePrintContext): string {
    if (!ctx.selectedAccountingOffice) return '';
    const street = this.getAccountingOfficeStreetLine(ctx.selectedAccountingOffice);
    const cityStateZip = this.getAccountingOfficeCityStateZip(ctx.selectedAccountingOffice);
    return [street, cityStateZip].filter(part => part.length > 0).join(', ');
  }

  getAccountingOfficeStreetLine(office: AccountingOfficeResponse): string {
    return [office.address1, office.suite, office.address2]
      .map(part => String(part || '').trim())
      .filter(part => part.length > 0)
      .join(' ');
  }

  getAccountingOfficeCityStateZip(office: AccountingOfficeResponse): string {
    const city = String(office.city || '').trim();
    const state = String(office.state || '').trim();
    const zip = String(office.zip || '').trim();
    if (city && state) {
      return `${city}, ${state}${zip ? ` ${zip}` : ''}`;
    }
    return [city, state, zip].filter(part => part.length > 0).join(' ');
  }

  normalizeInvoiceLayoutHtml(html: string): string {
    const result = this.tagInvoiceFooterDiagnostics(this.tagInvoiceHeaderDiagnostics(html));

    if (/rentall-row-client/i.test(result)) {
      return this.normalizeChargesTableHtml(result);
    }

    const containerBounds = this.findContainerTableBounds(result);
    if (!containerBounds) {
      return this.normalizeChargesTableHtml(result);
    }

    const containerHtml = result.substring(containerBounds.start, containerBounds.end);
    const tbodyMatch = containerHtml.match(/<tbody[^>]*>([\s\S]*)<\/tbody>/i);
    if (!tbodyMatch) {
      return this.normalizeChargesTableHtml(result);
    }

    const rows = this.extractDirectTbodyRows(tbodyMatch[1]).filter((row) => !/rentall-section-gap/i.test(row));
    if (rows.length > 0) {
      rows[0] = this.tagInvoiceRow(rows[0], 'rentall-row-client');
      rows[0] = this.tagInvoiceZone(rows[0], 'rentall-zone-client', 0);
      rows[0] = this.tagInvoiceZone(rows[0], 'rentall-zone-property', 1);
    }
    if (rows.length > 1) {
      rows[1] = this.tagInvoiceRow(rows[1], 'rentall-row-charges');
      rows[1] = this.tagInvoiceSubzone(rows[1], 'invoice-payments-section', 'rentall-zone-payments');
      rows[1] = this.tagInvoiceSubzone(rows[1], 'invoice-balance-due-bottom', 'rentall-zone-balance');
      rows[1] = this.tagInvoiceZone(rows[1], 'rentall-zone-charges', 0);
    }
    if (rows.length > 2) {
      rows[2] = this.tagInvoiceRow(rows[2], 'rentall-row-payment');
      rows[2] = this.tagInvoiceZone(rows[2], 'rentall-zone-payment', 0);
      rows[2] = this.tagInvoicePaymentBankZones(rows[2]);
      rows[2] = rows[2].replace(
        /<h3([^>]*style=["'][^"']*padding-left:\s*15px[^"']*["'][^>]*)>/i,
        '<h3 class="rentall-payment-indent">'
      );
      rows[2] = rows[2].replace(
        /<p([^>]*style=["']padding-left:\s*15px[^"']*["'][^>]*)>\s*(?!Thank you)/gi,
        '<p class="rentall-payment-indent">'
      );
      rows[2] = rows[2].replace(
        /<p(?![^>]*rentall-thank-you)([^>]*)>\s*Thank you/i,
        '<p class="rentall-payment-indent rentall-thank-you">Thank you'
      );
    }

    const rebuiltContainer = containerHtml.replace(
      /<tbody[^>]*>[\s\S]*<\/tbody>/i,
      `<tbody>${rows.join('')}</tbody>`
    );
    return this.normalizeChargesTableHtml(
      result.substring(0, containerBounds.start) + rebuiltContainer + result.substring(containerBounds.end)
    );
  }

  normalizeChargesTableHtml(html: string): string {
    if (!html) {
      return html;
    }

    let result = html;

    result = result.replace(
      /<tr class="subtotal-row([^"]*)"([^>]*)>\s*<td colspan="2" class="text-right">([\s\S]*?)<\/td>\s*<td class="text-right">([\s\S]*?)<\/td>\s*<\/tr>/gi,
      '<tr class="subtotal-row$1"$2><td></td><td class="invoice-summary-cell">$3</td><td class="amount-col">$4</td></tr>'
    );

    if (/<table class="charges-table">[\s\S]*?<colgroup>/i.test(result)) {
      return result;
    }

    result = result.replace(
      /<table class="charges-table">\s*<thead>/gi,
      `<table class="charges-table">
              <colgroup>
                <col class="col-date">
                <col class="col-description">
                <col class="col-amount">
              </colgroup>
              <thead>`
    );

    result = result.replace(
      /<table class="charges-table">(\s*)<tbody>/gi,
      `<table class="charges-table">$1<colgroup>
                <col class="col-date">
                <col class="col-description">
                <col class="col-amount">
              </colgroup>$1<tbody>`
    );

    result = result.replace(
      /<th class="text-right">Amount<\/th>/gi,
      '<th class="text-right amount-col">Amount</th>'
    );

    return result;
  }

  ensureChargesTableStyles(styles: string): string {
    if (/\.charges-table\s+th\.amount-col/i.test(styles)) {
      return styles;
    }

    return `${styles}\n\n${this.chargesTableLayoutStyles}`;
  }

  tagInvoiceHeaderDiagnostics(html: string): string {
    let result = html;

    result = result.replace(
      /<div class="header-row([^"]*)">/i,
      (match) => /rentall-header-row/i.test(match) ? match : match.replace('header-row', 'header-row rentall-header-row')
    );
    result = result.replace(
      /<div class="logo-container([^"]*)">/i,
      (match) => /rentall-zone-header-left/i.test(match) ? match : match.replace('logo-container', 'logo-container rentall-zone-header-left')
    );
    result = result.replace(
      /<div class="accounting-office-container([^"]*)">/i,
      (match) => /rentall-zone-office/i.test(match) ? match : match.replace('accounting-office-container', 'accounting-office-container rentall-zone-office')
    );
    result = result.replace(
      /class="accounting-office-logo-cell([^"]*)"/i,
      (match) => /rentall-zone-logo/i.test(match) ? match : match.replace('accounting-office-logo-cell', 'accounting-office-logo-cell rentall-zone-logo')
    );
    if (!/accounting-office-logo-wrap/i.test(result)) {
      result = result.replace(
        /(<td class="accounting-office-logo-cell[^"]*">)\s*(<img\b[^>]*>)/i,
        '$1<div class="accounting-office-logo-wrap">$2</div>'
      );
    }
    result = result.replace(
      /class="accounting-office-info-cell([^"]*)"/i,
      (match) => /rentall-zone-office-info/i.test(match) ? match : match.replace('accounting-office-info-cell', 'accounting-office-info-cell rentall-zone-office-info')
    );
    result = result.replace(
      /<div class="invoice-info-header([^"]*)">/i,
      (match) => /rentall-zone-header-right/i.test(match) ? match : match.replace('invoice-info-header', 'invoice-info-header rentall-zone-header-right')
    );

    if (!/rentall-invoice-title-block/i.test(result)) {
      result = result.replace(
        /<\/div>\s*(?:<!-- =+ MAIN CONTENT =+ -->)?\s*<h3([^>]*text-align:\s*center[^>]*)>\s*<span class="label">Client Invoice #:<\/span>/i,
        '</div>\n\n  <!-- ===================== MAIN CONTENT ===================== -->\n  <div class="rentall-invoice-title-block">\n    <h3$1><span class="label">Client Invoice #:</span>'
      );
      result = result.replace(
        /(<div class="rentall-invoice-title-block">\s*<h3[^>]*>[\s\S]*?<\/h3>)(?!\s*<\/div>)/i,
        '$1\n  </div>'
      );
    }

    return result;
  }

  tagInvoiceFooterDiagnostics(html: string): string {
    let result = html;

    result = result.replace(
      /<table([^>]*\bid=["']footer["'])([^>]*)>/i,
      (match, idPart: string, rest: string) => /rentall-footer/i.test(match) ? match : `<table${idPart} class="rentall-footer"${rest}>`
    );
    result = result.replace(
      /(<table[^>]*\bid=["']footer["'][^>]*>[\s\S]*?<tbody>[\s\S]*?<tr)([^>]*)(>)/i,
      (match, prefix: string, trAttrs: string, suffix: string) => /rentall-footer-row/i.test(match) ? match : `${prefix}${trAttrs} class="rentall-footer-row"${suffix}`
    );
    result = result.replace(
      /(<table[^>]*\bid=["']footer["'][^>]*>[\s\S]*?<tr[^>]*>[\s\S]*?<td)([^>]*)(>)/i,
      (match, prefix: string, tdAttrs: string, suffix: string) => /rentall-zone-footer/i.test(match) ? match : `${prefix}${tdAttrs} class="rentall-zone-footer"${suffix}`
    );

    return result;
  }

  findContainerTableBounds(html: string): { start: number; end: number } | null {
    const startMatch = html.match(/<table[^>]*\bid=["']container["'][^>]*>/i);
    if (!startMatch || startMatch.index === undefined) {
      return null;
    }

    const start = startMatch.index;
    let depth = 1;
    let pos = start + startMatch[0].length;
    const lower = html.toLowerCase();

    while (pos < html.length && depth > 0) {
      const nextOpen = lower.indexOf('<table', pos);
      const nextClose = lower.indexOf('</table>', pos);
      if (nextClose === -1) {
        return null;
      }

      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        pos = nextOpen + 6;
        continue;
      }

      depth--;
      if (depth === 0) {
        return { start, end: nextClose + 8 };
      }
      pos = nextClose + 8;
    }

    return null;
  }

  extractDirectTbodyRows(tbodyHtml: string): string[] {
    const rows: string[] = [];
    let pos = 0;

    while (pos < tbodyHtml.length) {
      const trStart = tbodyHtml.toLowerCase().indexOf('<tr', pos);
      if (trStart === -1) {
        break;
      }

      const before = tbodyHtml.substring(0, trStart);
      const openTables = (before.match(/<table\b/gi) ?? []).length;
      const closeTables = (before.match(/<\/table>/gi) ?? []).length;
      if (openTables > closeTables) {
        pos = trStart + 3;
        continue;
      }

      let depth = 1;
      let scan = trStart + 3;
      let trEnd = -1;
      const lower = tbodyHtml.toLowerCase();

      while (scan < tbodyHtml.length) {
        const nextOpen = lower.indexOf('<tr', scan);
        const nextClose = lower.indexOf('</tr>', scan);
        if (nextClose === -1) {
          break;
        }

        if (nextOpen !== -1 && nextOpen < nextClose) {
          depth++;
          scan = nextOpen + 3;
          continue;
        }

        depth--;
        if (depth === 0) {
          trEnd = nextClose + 5;
          break;
        }

        scan = nextClose + 5;
      }

      if (trEnd === -1) {
        break;
      }

      rows.push(tbodyHtml.substring(trStart, trEnd));
      pos = trEnd;
    }

    return rows;
  }

  tagInvoiceRow(rowHtml: string, classNames: string): string {
    if (/class=["']/i.test(rowHtml)) {
      return rowHtml.replace(/<tr([^>]*?)class=["']([^"']*)["']/i, (match, prefix: string, existing: string) => {
        const additions = classNames.split(/\s+/).filter((name) => name && !existing.includes(name));
        if (additions.length === 0) {
          return match;
        }
        return `<tr${prefix}class="${existing} ${additions.join(' ')}"`;
      });
    }
    return rowHtml.replace(/<tr/i, `<tr class="${classNames}"`);
  }

  addClassToElementTag(tagHtml: string, className: string): string {
    if (new RegExp(`\\b${className}\\b`).test(tagHtml)) {
      return tagHtml;
    }
    if (/class=["']/i.test(tagHtml)) {
      return tagHtml.replace(/class=["']([^"']*)["']/i, (_match, existing: string) => `class="${existing} ${className}"`);
    }
    return tagHtml.replace(/<(\w+)/i, `<$1 class="${className}"`);
  }

  tagInvoiceZone(rowHtml: string, zoneClass: string, zoneIndex: number): string {
    const pattern = /<div class="[^"]*\bborder\b[^"]*"/gi;
    let matchIndex = 0;
    return rowHtml.replace(pattern, (match) => {
      if (matchIndex !== zoneIndex) {
        matchIndex++;
        return match;
      }
      matchIndex++;
      return this.addClassToElementTag(match, zoneClass);
    });
  }

  tagInvoiceSubzone(rowHtml: string, subzoneClass: string, rentallClass: string): string {
    const pattern = new RegExp(`<div class="([^"]*\\b${subzoneClass}\\b[^"]*)"`, 'i');
    return rowHtml.replace(pattern, (match) => this.addClassToElementTag(match, rentallClass));
  }

  tagInvoicePaymentBankZones(rowHtml: string): string {
    const pattern = /<div class="[^"]*\bborder\b[^"]*"/gi;
    let bankIndex = 0;
    return rowHtml.replace(pattern, (match) => {
      if (/rentall-zone-payment/i.test(match)) {
        return match;
      }
      const zoneClass = bankIndex === 0 ? 'rentall-zone-bank-left' : 'rentall-zone-bank-right';
      bankIndex++;
      return this.addClassToElementTag(match, zoneClass);
    });
  }
}
