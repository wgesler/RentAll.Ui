import { FileDetails } from '../../documents/models/document.model';

export interface LeaseAgreementRequest {
  leaseAgreementPath?: string | null;
  leaseAgreementFileDetails?: FileDetails | null;
}

export interface LeaseAgreementResponse {
  reservationId: string;
  leaseAgreementPath?: string | null;
  leaseAgreementFileDetails?: FileDetails | null;
}
