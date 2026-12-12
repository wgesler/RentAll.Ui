import { Injectable, inject } from '@angular/core';
import { FormatterService } from '../../../services/formatter-service';
import { UtilityService } from '../../../services/utility.service';
import { RentHistoryResponse } from '../models/rent-history.model';
import { ReservationListDisplay } from '../models/reservation-model';
import { ReservationHistoryRateRow } from '../models/reservation-history-rate-row.model';

@Injectable({
  providedIn: 'root'
})
export class ReservationHistoryDisplayService {
  private formatterService = inject(FormatterService);
  private utilityService = inject(UtilityService);

  buildRateHistoryRows(
    reservations: ReservationListDisplay[],
    rentHistoriesByReservationId: Map<string, RentHistoryResponse[]>
  ): ReservationHistoryRateRow[] {
    return [...(reservations || [])]
      .sort((left, right) => this.compareDepartureDateDesc(left.departureDate, right.departureDate))
      .flatMap(reservation => this.buildRateHistoryRowsForReservation(reservation, rentHistoriesByReservationId));
  }

  buildRateHistoryRowsForReservation(
    reservation: ReservationListDisplay,
    rentHistoriesByReservationId: Map<string, RentHistoryResponse[]>
  ): ReservationHistoryRateRow[] {
    const reservationId = String(reservation.reservationId || '').trim();
    const rentHistories = [...(rentHistoriesByReservationId.get(reservationId) ?? [])].sort(
      (left, right) => this.compareRentHistoryStartDateAsc(left.startDate, right.startDate)
    );

    if (rentHistories.length === 0) {
      return [this.toRateHistoryRow(reservation, null, Number(reservation.billingRate || 0))];
    }

    return rentHistories.map(rentHistory =>
      this.toRateHistoryRow(reservation, rentHistory, Number(rentHistory.amount || 0))
    );
  }

  toRateHistoryRow(
    reservation: ReservationListDisplay,
    rentHistory: RentHistoryResponse | null,
    rateAmount: number
  ): ReservationHistoryRateRow {
    const reservationId = String(reservation.reservationId || '').trim();
    const rentHistoryId = rentHistory?.rentHistoryId ?? null;
    const historyRowId = rentHistoryId != null
      ? `${reservationId}-${rentHistoryId}`
      : `${reservationId}-billing`;

    return {
      ...reservation,
      historyRowId,
      rentHistoryId,
      rateStart: rentHistory?.startDate
        ? this.formatterService.formatDateString(rentHistory.startDate)
        : String(reservation.arrivalDate || ''),
      rateEnd: rentHistory?.endDate
        ? this.formatterService.formatDateString(rentHistory.endDate)
        : String(reservation.departureDate || ''),
      rate: this.formatterService.currencyUsd(rateAmount)
    };
  }

  compareRentHistoryStartDateAsc(left: unknown, right: unknown): number {
    const leftDate = this.utilityService.parseCalendarDateInput(left as string);
    const rightDate = this.utilityService.parseCalendarDateInput(right as string);
    const leftTime = leftDate?.getTime() ?? 0;
    const rightTime = rightDate?.getTime() ?? 0;
    return leftTime - rightTime;
  }

  compareDepartureDateDesc(left: unknown, right: unknown): number {
    const leftDate = this.utilityService.parseCalendarDateInput(left as string);
    const rightDate = this.utilityService.parseCalendarDateInput(right as string);
    const leftTime = leftDate?.getTime() ?? 0;
    const rightTime = rightDate?.getTime() ?? 0;
    return rightTime - leftTime;
  }
}
