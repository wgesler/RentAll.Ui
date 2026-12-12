import { ReservationListDisplay } from './reservation-model';

export interface ReservationHistoryRateRow extends ReservationListDisplay {
  historyRowId: string;
  rentHistoryId: number | null;
  rateStart: string;
  rateEnd: string;
  rate: string;
}
