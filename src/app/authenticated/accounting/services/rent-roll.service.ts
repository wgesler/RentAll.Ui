import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { UtilityService } from '../../../services/utility.service';
import { MaintenanceListSearchRequest } from '../../maintenance/models/maintenance-search.model';
import { RECEIPT_COMPANY_PROPERTY_ID, ReceiptResponse, isReceiptCompanyPropertyId } from '../../maintenance/models/receipt.model';
import { PropertyAgreementLineRequest, PropertyAgreementRequest } from '../../properties/models/property-agreement.model';
import { PropertyAgreementService } from '../../properties/services/property-agreement.service';
import { ManagementFeeType, OwnerPaymentType } from '../../properties/models/property-enums';
import { ReceiptType } from '../../maintenance/models/maintenance-enums';
import { Currency } from '../models/accounting-enum';
import { RentRollBillMatch, RentRollBillMatches, RentRollCreateBillRequest, RentRollEditLineDialogData, RentRollEditLineDialogResult, RentRollPropertyAgreement, RentRollRow, RentRollSearchDateRange } from '../models/rent-roll.model';

/**
 * Shared rent roll rules: which agreements apply, the bill search for a date range, and matching rent roll lines to bills already created.
 * Same rules as the desktop Rent Roll screen (which still has its own copy); used by mobile Rent Roll.
 */
@Injectable({
  providedIn: 'root'
})
export class RentRollService {
  private utilityService = inject(UtilityService);
  private propertyAgreementService = inject(PropertyAgreementService);

  filterPropertyAgreementsByOffice(propertyAgreements: RentRollPropertyAgreement[], officeId: number | null): RentRollPropertyAgreement[] {
    if (officeId == null) {
      return propertyAgreements;
    }
    return propertyAgreements.filter(propertyAgreement => propertyAgreement.officeId === officeId);
  }

  buildBillSearchRequest(officeId: number | null, propertyAgreements: RentRollPropertyAgreement[], searchDateRange: RentRollSearchDateRange): MaintenanceListSearchRequest | null {
    const officeIds = this.resolveOfficeIdsForBillSearch(officeId, propertyAgreements);
    if (officeIds.length === 0) {
      return null;
    }
    return {
      officeIds,
      startDate: searchDateRange.startDate ?? null,
      endDate: searchDateRange.endDate ?? null,
      // Bills and card charges both settle a rent roll line, so search all receipts (no receiptKind).
      includeInactive: false
    };
  }

  resolveOfficeIdsForBillSearch(officeId: number | null, propertyAgreements: RentRollPropertyAgreement[]): number[] {
    const explicitOfficeId = Number(officeId || 0);
    if (Number.isFinite(explicitOfficeId) && explicitOfficeId > 0) {
      return [explicitOfficeId];
    }
    const officeIds = new Set<number>();
    (propertyAgreements || []).forEach(agreement => {
      const agreementOfficeId = Number(agreement.officeId || 0);
      if (Number.isFinite(agreementOfficeId) && agreementOfficeId > 0) {
        officeIds.add(agreementOfficeId);
      }
    });
    return Array.from(officeIds.values());
  }

  buildExistingBillMatches(receipts: ReceiptResponse[]): RentRollBillMatches {
    return {
      byMatchKey: this.buildExistingBillMatchKeys(receipts),
      byAgreementLinePeriodKey: this.buildExistingBillByAgreementLinePeriodKeys(receipts)
    };
  }

  buildExistingBillMatchKeys(receipts: ReceiptResponse[]): Map<string, RentRollBillMatch> {
    const keys = new Map<string, RentRollBillMatch>();
    (receipts || []).forEach(receipt => {
      const vendorId = (receipt.vendorId || '').trim().toLowerCase();
      const propertyIds = (receipt.propertyIds || []).map(propertyId => (propertyId || '').trim()).filter(id => !!id);
      if (!vendorId || propertyIds.length === 0) {
        return;
      }

      (receipt.splits || []).forEach(split => {
        const chartOfAccountId = Number(split.chartOfAccountId || 0);
        const amountCents = Math.round(Number(split.amount || 0) * 100);
        const billPeriod = this.resolveBillMatchPeriod(receipt.receiptDate);
        if (!Number.isFinite(chartOfAccountId) || chartOfAccountId <= 0 || !Number.isFinite(amountCents) || amountCents <= 0) {
          return;
        }
        if (!billPeriod) {
          return;
        }
        propertyIds.forEach(propertyId => {
          const key = this.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
          if (!keys.has(key)) {
            keys.set(key, {
              billDate: receipt.receiptDate ?? null,
              dueDate: receipt.dueDate ?? null,
              receiptId: receipt.receiptId ?? null,
              officeId: receipt.officeId ?? null,
              propertyId: propertyId ?? null
            });
          }
        });
      });
    });
    return keys;
  }

  buildExistingBillByAgreementLinePeriodKeys(receipts: ReceiptResponse[]): Map<string, RentRollBillMatch> {
    const keys = new Map<string, RentRollBillMatch>();
    (receipts || []).forEach(receipt => {
      // The bill's own agreement line, plus each split's (Group Items bills link every row through its split).
      const agreementLineIds = [...new Set([receipt.agreementLineId, ...(receipt.splits || []).map(split => split.agreementLineId)]
        .map(id => this.toAgreementLineIdNumber(id))
        .filter((id): id is number => !!id))];
      const billPeriod = this.resolveBillMatchPeriod(receipt.receiptDate);
      const propertyIds = (receipt.propertyIds || []).map(propertyId => (propertyId || '').trim()).filter(id => !!id);
      if (agreementLineIds.length === 0 || !billPeriod || propertyIds.length === 0) {
        return;
      }

      agreementLineIds.forEach(agreementLineId => propertyIds.forEach(propertyId => {
        const key = this.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
        if (!keys.has(key)) {
          keys.set(key, {
            billDate: receipt.receiptDate ?? null,
            dueDate: receipt.dueDate ?? null,
            receiptId: receipt.receiptId ?? null,
            officeId: receipt.officeId ?? null,
            propertyId: propertyId ?? null
          });
        }
      }));
    });
    return keys;
  }

  getExistingBillMatchForRow(row: RentRollRow, matches: RentRollBillMatches, searchDateRange: RentRollSearchDateRange): RentRollBillMatch | null {
    const agreementLineMatch = this.getExistingBillByAgreementLineMatchForRow(row, matches, searchDateRange);
    if (agreementLineMatch) {
      return agreementLineMatch;
    }

    const propertyId = (row.propertyId || '').trim();
    const vendorId = (row.vendorId || '').trim().toLowerCase();
    const chartOfAccountId = Number(row.chartOfAccountId || 0);
    const amountCents = Math.round(Number(row.totalAmount || 0) * 100);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDate(searchDateRange));
    if (!propertyId || !vendorId || chartOfAccountId <= 0 || amountCents <= 0 || !billPeriod) {
      return null;
    }
    const key = this.buildBillMatchKey(propertyId, vendorId, chartOfAccountId, amountCents, billPeriod);
    return matches.byMatchKey.get(key) || null;
  }

  getExistingBillByAgreementLineMatchForRow(row: RentRollRow, matches: RentRollBillMatches, searchDateRange: RentRollSearchDateRange): RentRollBillMatch | null {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = this.toAgreementLineIdNumber(row.agreementLineId);
    const billPeriod = this.resolveBillMatchPeriod(row.billDate) || this.resolveBillMatchPeriod(this.resolveDefaultBillDate(searchDateRange));
    if (!propertyId || !agreementLineId || !billPeriod) {
      return null;
    }
    const key = this.buildAgreementLinePeriodKey(propertyId, agreementLineId, billPeriod);
    return matches.byAgreementLinePeriodKey.get(key) || null;
  }

  /** Bill date: the existing bill's date, else the line's bill date, else the search range default. */
  getBillDateForRow(row: RentRollRow, match: RentRollBillMatch | null, searchDateRange: RentRollSearchDateRange): string | null {
    return match?.billDate ?? row.billDate ?? this.resolveDefaultBillDate(searchDateRange);
  }

  /** Due date: the existing bill's due date, else worked out from the line. */
  getDueDateForRow(row: RentRollRow, match: RentRollBillMatch | null, searchDateRange: RentRollSearchDateRange): string | null {
    return match?.dueDate ?? this.resolveDueDateForRow(row, searchDateRange);
  }

  buildBillMatchKey(propertyId: string, vendorId: string, chartOfAccountId: number, amountCents: number, billPeriod: string): string {
    return `${propertyId.trim().toLowerCase()}|${vendorId.trim().toLowerCase()}|${chartOfAccountId}|${amountCents}|${billPeriod.trim()}`;
  }

  buildAgreementLinePeriodKey(propertyId: string, agreementLineId: number, billPeriod: string): string {
    return `${propertyId.trim().toLowerCase()}|${agreementLineId}|${billPeriod.trim()}`;
  }

  resolveDefaultBillDate(searchDateRange: RentRollSearchDateRange): string | null {
    return searchDateRange.endDate || searchDateRange.startDate || this.utilityService.formatDateOnlyForApi(new Date());
  }

  resolveDueDateForRow(row: RentRollRow, searchDateRange: RentRollSearchDateRange): string | null {
    const billDate = this.normalizeDateOnlyString(row.billDate) || this.normalizeDateOnlyString(this.resolveDefaultBillDate(searchDateRange));
    if (!billDate) {
      return null;
    }
    if (row.isRent) {
      const billDateValue = this.utilityService.parseDateOnlyStringToDate(billDate);
      if (!billDateValue) {
        return billDate;
      }
      const startDate = this.utilityService.parseDateOnlyStringToDate(row.startDate);
      const isMoveInMonth = !!startDate
        && startDate.getFullYear() === billDateValue.getFullYear()
        && startDate.getMonth() === billDateValue.getMonth();
      if (isMoveInMonth && startDate.getDate() > 1) {
        return billDate;
      }
      const firstOfMonth = new Date(billDateValue.getFullYear(), billDateValue.getMonth(), 1);
      return this.utilityService.formatDateOnlyForApi(firstOfMonth) || billDate;
    }
    const netDays = this.resolveNetDaysFromTerms(row.terms);
    if (netDays <= 0) {
      return billDate;
    }
    const billDateValue = this.utilityService.parseDateOnlyStringToDate(billDate);
    if (!billDateValue) {
      return billDate;
    }
    const dueDateValue = this.utilityService.addCalendarDaysToDate(billDateValue, netDays);
    return this.utilityService.formatDateOnlyForApi(dueDateValue || billDateValue) || billDate;
  }

  resolveNetDaysFromTerms(terms: string | null | undefined): number {
    const normalizedTerms = String(terms || '').trim();
    if (!normalizedTerms) {
      return 0;
    }
    const netMatch = /\bnet\s*-?\s*(\d+)\b/i.exec(normalizedTerms);
    if (!netMatch) {
      return 0;
    }
    const days = Number(netMatch[1]);
    if (!Number.isFinite(days) || days <= 0) {
      return 0;
    }
    return Math.trunc(days);
  }

  normalizeDateOnlyString(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    const parsed = this.utilityService.parseDateOnlyStringToDate(value);
    if (!parsed) {
      return null;
    }
    return this.utilityService.formatDateOnlyForApi(parsed);
  }

  toAgreementLineIdNumber(value: string | number | null | undefined): number | null {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return Math.trunc(parsed);
  }

  resolveBillMatchPeriod(value: string | null | undefined): string | null {
    const normalizedDate = this.normalizeDateOnlyString(value);
    if (!normalizedDate) {
      return null;
    }
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(normalizedDate);
    if (!match) {
      return null;
    }
    return `${match[1]}-${match[2]}`;
  }

  buildCreateBillRequest(row: RentRollRow, searchDateRange: RentRollSearchDateRange, amountOverride?: number): RentRollCreateBillRequest {
    const description = (row.vendorName || '').trim() || `Rent Roll - ${row.propertyCode}`;
    const dueDate = this.resolveDueDateForRow(row, searchDateRange);
    const amount = Number(amountOverride ?? row.totalAmount ?? 0);
    return {
      propertyId: row.propertyId,
      officeId: row.officeId,
      agreementLineId: row.agreementLineId,
      notes: row.notes || null,
      billDate: row.billDate,
      dueDate,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      bankCardId: row.bankCardId ?? null,
      chartOfAccountId: row.chartOfAccountId,
      receiptTypeId: row.receiptTypeId,
      terms: row.terms,
      description,
      amount: Number.isFinite(amount) ? amount : Number(row.totalAmount || 0),
      currencyId: row.currencyId ?? Currency.Usd
    };
  }

  buildEditLineDialogData(row: RentRollRow): RentRollEditLineDialogData {
    return {
      isEdit: true,
      propertyCode: row.propertyCode,
      officeId: row.officeId,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      bankCardId: row.bankCardId,
      terms: row.terms,
      chartOfAccountId: row.chartOfAccountId,
      startDate: row.startDate,
      endDate: row.endDate,
      depositAmount: row.depositAmount,
      oneTimeAmount: row.oneTimeAmount,
      monthlyAmount: row.monthlyAmount,
      dailyAmount: row.dailyAmount,
      currencyId: row.currencyId ?? Currency.Usd,
      isRent: row.isRent,
      receiptTypeId: row.receiptTypeId,
      notes: row.notes
    };
  }

  buildAgreementLineUpdates(row: RentRollRow, result: RentRollEditLineDialogResult): PropertyAgreementLineRequest {
    return {
      officeId: result.officeId ?? row.officeId ?? null,
      vendorId: result.vendorId,
      vendorName: result.vendorName,
      bankCardId: result.bankCardId,
      chartOfAccountId: result.chartOfAccountId,
      startDate: result.startDate,
      endDate: result.endDate,
      deposit: result.deposit,
      oneTime: result.oneTime,
      monthly: result.monthly,
      daily: result.daily,
      currencyId: result.currencyId,
      isRent: result.isRent,
      receiptTypeId: result.receiptTypeId,
      notes: result.notes,
      title: null
    };
  }

  /** Saves an edited agreement line. Emits true when saved, false when the agreement or line was not found. */
  saveAgreementLine(row: RentRollRow, updates: PropertyAgreementLineRequest): Observable<boolean> {
    const propertyId = (row.propertyId || '').trim();
    const agreementLineId = row.agreementLineId;
    if (!propertyId || !agreementLineId) {
      return of(false);
    }

    if (isReceiptCompanyPropertyId(propertyId)) {
      const payload: PropertyAgreementLineRequest & { agreementLineId: string } = {
        agreementLineId,
        propertyId: RECEIPT_COMPANY_PROPERTY_ID,
        ...updates
      };
      return this.propertyAgreementService.updateRentRollAgreementLine(payload).pipe(map(() => true));
    }

    return this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(
      switchMap(agreement => {
        if (!agreement) {
          return of(false);
        }
        const lines = [...(agreement.agreementLines || [])];
        const lineIndex = lines.findIndex(line => (line.agreementLineId || null) === agreementLineId);
        if (lineIndex < 0) {
          return of(false);
        }
        lines[lineIndex] = {
          ...lines[lineIndex],
          ...updates
        };
        const payload: PropertyAgreementRequest = {
          ...agreement,
          agreementLines: lines
        };
        return this.propertyAgreementService.updatePropertyAgreement(payload).pipe(map(() => true));
      })
    );
  }

  /** Add Line dialog: the top bar's office first; a row's office only when the top bar is on All Offices. */
  buildAddLineDialogData(row: RentRollRow | null, officeId: number | null): RentRollEditLineDialogData {
    return {
      propertyId: row?.propertyId ?? null,
      propertyCode: row?.propertyCode || '',
      allowPropertySelection: true,
      officeId: officeId ?? row?.officeId ?? null,
      vendorId: null,
      vendorName: '',
      bankCardId: null,
      terms: 'Due on receipt',
      chartOfAccountId: null,
      startDate: null,
      endDate: null,
      depositAmount: 0,
      oneTimeAmount: 0,
      monthlyAmount: 0,
      dailyAmount: 0,
      currencyId: Currency.Usd,
      isRent: false,
      receiptTypeId: ReceiptType.Company,
      notes: ''
    };
  }

  /** Adds an agreement line (creating the property agreement when there is none). Errors carry the message to show. */
  addAgreementLine(result: RentRollEditLineDialogResult): Observable<void> {
    const propertyId = (result.propertyId || '').trim();
    if (!propertyId) {
      return throwError(() => new Error('The agreement line could not be added because it has no property.'));
    }
    if (!result.officeId) {
      return throwError(() => new Error('The agreement line could not be added because it has no office.'));
    }

    const newLine: PropertyAgreementLineRequest = {
      agreementLineId: null,
      propertyId: isReceiptCompanyPropertyId(propertyId) ? RECEIPT_COMPANY_PROPERTY_ID : propertyId,
      officeId: result.officeId ?? null,
      title: null,
      vendorId: result.vendorId ?? null,
      vendorName: result.vendorName || null,
      bankCardId: result.bankCardId ?? null,
      chartOfAccountId: result.chartOfAccountId ?? null,
      startDate: result.startDate ?? null,
      endDate: result.endDate ?? null,
      deposit: result.deposit ?? 0,
      oneTime: result.oneTime ?? 0,
      monthly: result.monthly ?? 0,
      daily: result.daily ?? 0,
      currencyId: result.currencyId ?? Currency.Usd,
      isRent: !!result.isRent,
      receiptTypeId: result.receiptTypeId,
      notes: (result.notes || '').trim() || null
    };

    if (isReceiptCompanyPropertyId(propertyId)) {
      return this.propertyAgreementService.createRentRollAgreementLine(newLine).pipe(
        map(() => undefined),
        catchError(() => throwError(() => new Error('The company agreement line could not be added. Please try again later, or contact your administrator.')))
      );
    }

    return this.propertyAgreementService.getPropertyAgreement(propertyId).pipe(
      catchError(() => throwError(() => new Error('The property agreement could not be loaded. Please try again later, or contact your administrator.'))),
      switchMap(agreement => {
        if (!agreement) {
          const createPayload: PropertyAgreementRequest = {
            propertyId,
            managementFeeTypeId: ManagementFeeType.FlatRate,
            flatRateAmount: 0,
            ownerPaymentTypeId: OwnerPaymentType.Ach,
            agreementLines: [newLine]
          };
          return this.propertyAgreementService.createPropertyAgreement(createPayload).pipe(
            map(() => undefined),
            catchError(() => throwError(() => new Error('The property agreement could not be created. Please try again later, or contact your administrator.')))
          );
        }
        const updatePayload: PropertyAgreementRequest = {
          ...agreement,
          agreementLines: [...(agreement.agreementLines || []), newLine]
        };
        return this.propertyAgreementService.updatePropertyAgreement(updatePayload).pipe(
          map(() => undefined),
          catchError(() => throwError(() => new Error('The agreement line could not be added. Please try again later, or contact your administrator.')))
        );
      })
    );
  }
}
