//#region OrganizationType
export enum OrganizationType {
  Unknown = 0,
  PropertyManagement = 1,
  PropertyProvider = 2,
  Partner = 3
}

export function getOrganizationType(organizationTypeId: number | undefined | null): string {
  if (organizationTypeId === undefined || organizationTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [OrganizationType.Unknown]: 'Unknown',
    [OrganizationType.PropertyManagement]: 'Property Management',
    [OrganizationType.PropertyProvider]: 'Property Provider',
    [OrganizationType.Partner]: 'Partner'
  };

  return typeMap[organizationTypeId] || '';
}

export function getOrganizationTypes(): { value: number; label: string }[] {
  return Object.keys(OrganizationType)
    .filter(key => isNaN(Number(key)))
    .map(key => ({
      value: OrganizationType[key as keyof typeof OrganizationType],
      label: getOrganizationType(OrganizationType[key as keyof typeof OrganizationType])
    }))
    .filter(item => item.value !== OrganizationType.Unknown);
}
//#endregion

//#region FeatureType
export enum FeatureType {
  MainProgram = 0,
  Ticketing = 1,
  DocuSign = 2,
  QuickBooks = 3,
  Accounting = 4,
  Leads = 5,
  Owners = 6,
  Management = 7,
  PartnerIntegration = 8,
  Leasing = 9,
  PaymentIntegration = 10
}

/** The order features are listed on the Pricing page and the Organization feature toggles; any feature not listed here comes last. */
export const FEATURE_TYPE_ORDER: FeatureType[] = [FeatureType.MainProgram, FeatureType.Accounting, FeatureType.Management, FeatureType.Leasing, FeatureType.Owners, FeatureType.Leads, FeatureType.Ticketing, FeatureType.PartnerIntegration, FeatureType.PaymentIntegration, FeatureType.DocuSign, FeatureType.QuickBooks];

export function getFeatureTypeRank(featureTypeId: number): number {
  const rank = FEATURE_TYPE_ORDER.indexOf(featureTypeId);
  return rank === -1 ? FEATURE_TYPE_ORDER.length : rank;
}

export function getFeatureType(featureTypeId: number | undefined | null): string {
  if (featureTypeId === undefined || featureTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [FeatureType.MainProgram]: 'Main Program',
    [FeatureType.Ticketing]: 'Ticketing',
    [FeatureType.DocuSign]: 'DocuSign',
    [FeatureType.QuickBooks]: 'QuickBooks',
    [FeatureType.Accounting]: 'Accounting',
    [FeatureType.Leads]: 'Leads',
    [FeatureType.Owners]: 'Owners',
    [FeatureType.Management]: 'Inspections/Maintenance',
    [FeatureType.PartnerIntegration]: 'Partner Integration',
    [FeatureType.Leasing]: 'Leasing',
    [FeatureType.PaymentIntegration]: 'Payment Integration'
  };

  return typeMap[featureTypeId] || '';
}

export function getFeatureTypeCode(featureTypeId: number | undefined | null): string {
  if (featureTypeId === undefined || featureTypeId === null) {
    return '';
  }

  const codeMap: { [key: number]: string } = {
    [FeatureType.MainProgram]: 'MAIN',
    [FeatureType.Ticketing]: 'TIK',
    [FeatureType.DocuSign]: 'DOC',
    [FeatureType.QuickBooks]: 'QB',
    [FeatureType.Accounting]: 'ACT',
    [FeatureType.Leads]: 'LEAD',
    [FeatureType.Owners]: 'OWN',
    [FeatureType.Management]: 'PM',
    [FeatureType.PartnerIntegration]: 'PART',
    [FeatureType.Leasing]: 'LEASE',
    [FeatureType.PaymentIntegration]: 'PAY'
  };

  return codeMap[featureTypeId] || '';
}

export function getFeatureTypes(): { value: number; label: string }[] {
  return Object.keys(FeatureType)
    .filter(key => isNaN(Number(key)))
    .map(key => ({
      value: FeatureType[key as keyof typeof FeatureType],
      label: getFeatureType(FeatureType[key as keyof typeof FeatureType])
    }))
    .sort((left, right) => getFeatureTypeRank(left.value) - getFeatureTypeRank(right.value) || left.value - right.value);
}

export function getFeatureTypeLabel(featureTypeId: number, featureTypes?: { value: number; label: string }[]): string {
  if (featureTypes && featureTypes.length > 0) {
    const found = featureTypes.find(t => t.value === featureTypeId);
    return found?.label || getFeatureType(featureTypeId);
  }
  return getFeatureType(featureTypeId) || 'Unknown';
}
//#endregion

//#region IRSMethodType
export enum IRSMethodType {
  IrsNetMethod = 0,
  IrsGrossMethod = 1
}

export function getIRSMethodType(irsMethodTypeId: number | undefined | null): string {
  if (irsMethodTypeId === undefined || irsMethodTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [IRSMethodType.IrsNetMethod]: 'IRS Net Method',
    [IRSMethodType.IrsGrossMethod]: 'IRS Gross Method'
  };

  return typeMap[irsMethodTypeId] || '';
}

export function getIRSMethodTypes(): { value: number; label: string }[] {
  return Object.keys(IRSMethodType)
    .filter(key => isNaN(Number(key)))
    .map(key => ({
      value: IRSMethodType[key as keyof typeof IRSMethodType],
      label: getIRSMethodType(IRSMethodType[key as keyof typeof IRSMethodType])
    }));
}
//#endregion

//#region BankAccountType
export enum BankAccountType {
  Unknown = 0,
  PersonalChecking = 1,
  PersonalSavings = 2,
  BusinessChecking = 3,
  BusinessSavings = 4
}

export function getBankAccountTypes(): { value: number; label: string }[] {
  return [
    { value: BankAccountType.PersonalChecking, label: 'Personal checking' },
    { value: BankAccountType.PersonalSavings, label: 'Personal savings' },
    { value: BankAccountType.BusinessChecking, label: 'Business checking' },
    { value: BankAccountType.BusinessSavings, label: 'Business savings' }
  ];
}
//#endregion

//#region CardType
export enum CardType {
  Visa = 0,
  MasterCard = 1,
  Discover = 2,
  AmericanExpress = 3,
  Diners = 4
}

export function getCardTypes(): { value: number; label: string }[] {
  return [
    { value: CardType.Visa, label: 'Visa' },
    { value: CardType.MasterCard, label: 'MasterCard' },
    { value: CardType.Discover, label: 'Discover' },
    { value: CardType.AmericanExpress, label: 'AmericanExpress' },
    { value: CardType.Diners, label: 'Diners' }
  ];
}
//#endregion

//#region QbNameType
export enum QbNameType {
  Unselected = 0,
  CorporationCodeName = 1,
  CodeBoardName = 2
}

export function getQbNameType(qbNameTypeId: number | undefined | null): string {
  if (qbNameTypeId === undefined || qbNameTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [QbNameType.Unselected]: 'Unselected',
    [QbNameType.CorporationCodeName]: 'CorporationCodeName',
    [QbNameType.CodeBoardName]: 'CodeBoardName'
  };

  return typeMap[qbNameTypeId] || '';
}

export function getQbNameTypes(): { value: number; label: string }[] {
  return Object.keys(QbNameType)
    .filter(key => isNaN(Number(key)))
    .map(key => ({
      value: QbNameType[key as keyof typeof QbNameType],
      label: getQbNameType(QbNameType[key as keyof typeof QbNameType])
    }));
}

export function getQbNameTypeLabel(qbNameTypeId: number, qbNameTypes?: { value: number; label: string }[]): string {
  if (qbNameTypes && qbNameTypes.length > 0) {
    const found = qbNameTypes.find(t => t.value === qbNameTypeId);
    return found?.label || getQbNameType(qbNameTypeId);
  }
  return getQbNameType(qbNameTypeId) || 'Unknown';
}
//#endregion

//#region QbClassType
export enum QbClassType {
  Unselected = 0,
  CityProperty = 1,
  OfficeProperty = 2,
  Property = 3
}

export function getQbClassType(qbClassTypeId: number | undefined | null): string {
  if (qbClassTypeId === undefined || qbClassTypeId === null) {
    return '';
  }

  const typeMap: { [key: number]: string } = {
    [QbClassType.Unselected]: 'Unselected',
    [QbClassType.CityProperty]: 'CityProperty',
    [QbClassType.OfficeProperty]: 'OfficeProperty',
    [QbClassType.Property]: 'Property'
  };

  return typeMap[qbClassTypeId] || '';
}

export function getQbClassTypes(): { value: number; label: string }[] {
  return Object.keys(QbClassType)
    .filter(key => isNaN(Number(key)))
    .map(key => ({
      value: QbClassType[key as keyof typeof QbClassType],
      label: getQbClassType(QbClassType[key as keyof typeof QbClassType])
    }));
}

export function getQbClassTypeLabel(qbClassTypeId: number, qbClassTypes?: { value: number; label: string }[]): string {
  if (qbClassTypes && qbClassTypes.length > 0) {
    const found = qbClassTypes.find(t => t.value === qbClassTypeId);
    return found?.label || getQbClassType(qbClassTypeId);
  }
  return getQbClassType(qbClassTypeId) || 'Unknown';
}
//#endregion

//#region TrackerContextType
export enum TrackerContextType {
  Unknown = 0,
  ReservationArrival = 1,
  ReservationDeparture = 2,
  PropertyOnline = 3,
  PropertyOffline = 4,
  PropertyThirdPartyOnline = 5,
  PropertyThirdPartyOffline = 6,
  PropertyDirectOnline = 7,
  PropertyDirectOffline = 8
}

export function toTrackerContextType(value: number | string | null | undefined): TrackerContextType {
  const normalized = typeof value === 'string' ? Number(value) : value;
  switch (normalized) {
    case TrackerContextType.ReservationArrival:
      return TrackerContextType.ReservationArrival;
    case TrackerContextType.ReservationDeparture:
      return TrackerContextType.ReservationDeparture;
    case TrackerContextType.PropertyOnline:
      return TrackerContextType.PropertyOnline;
    case TrackerContextType.PropertyOffline:
      return TrackerContextType.PropertyOffline;
    case TrackerContextType.PropertyThirdPartyOnline:
      return TrackerContextType.PropertyThirdPartyOnline;
    case TrackerContextType.PropertyThirdPartyOffline:
      return TrackerContextType.PropertyThirdPartyOffline;
    case TrackerContextType.PropertyDirectOnline:
      return TrackerContextType.PropertyDirectOnline;
    case TrackerContextType.PropertyDirectOffline:
      return TrackerContextType.PropertyDirectOffline;
    default:
      return TrackerContextType.Unknown;
  }
}

export function getTrackerContextType(trackerContextId: number | undefined): string {
  if (trackerContextId === undefined || trackerContextId === null) return '';

  const contextType = toTrackerContextType(trackerContextId);
  const contextMap: { [key: number]: string } = {
    [TrackerContextType.ReservationArrival]: 'Reservation Arrival',
    [TrackerContextType.ReservationDeparture]: 'Reservation Departure',
    [TrackerContextType.PropertyOnline]: 'PM Online',
    [TrackerContextType.PropertyOffline]: 'PM Offline',
    [TrackerContextType.PropertyThirdPartyOnline]: '3rd Party Online',
    [TrackerContextType.PropertyThirdPartyOffline]: '3rd Party Offline',
    [TrackerContextType.PropertyDirectOnline]: 'Direct Online',
    [TrackerContextType.PropertyDirectOffline]: 'Direct Offline'
  };

  return contextMap[contextType] || '';
}

export function getTrackerContextCode(trackerContextId: number | undefined): string {
  const contextType = toTrackerContextType(trackerContextId);
  const codeMap: { [key: number]: string } = {
    [TrackerContextType.ReservationArrival]: 'ReservationArrival',
    [TrackerContextType.ReservationDeparture]: 'ReservationDeparture',
    [TrackerContextType.PropertyOnline]: 'PropertyOnline',
    [TrackerContextType.PropertyOffline]: 'PropertyOffline',
    [TrackerContextType.PropertyThirdPartyOnline]: 'PropertyThirdPartyOnline',
    [TrackerContextType.PropertyThirdPartyOffline]: 'PropertyThirdPartyOffline',
    [TrackerContextType.PropertyDirectOnline]: 'PropertyDirectOnline',
    [TrackerContextType.PropertyDirectOffline]: 'PropertyDirectOffline'
  };

  return codeMap[contextType] || '';
}

export function getTrackerContextTypes(): { value: number; label: string }[] {
  return [
    { value: TrackerContextType.ReservationArrival, label: getTrackerContextType(TrackerContextType.ReservationArrival) },
    { value: TrackerContextType.ReservationDeparture, label: getTrackerContextType(TrackerContextType.ReservationDeparture) },
    { value: TrackerContextType.PropertyOnline, label: getTrackerContextType(TrackerContextType.PropertyOnline) },
    { value: TrackerContextType.PropertyOffline, label: getTrackerContextType(TrackerContextType.PropertyOffline) },
    { value: TrackerContextType.PropertyThirdPartyOnline, label: getTrackerContextType(TrackerContextType.PropertyThirdPartyOnline) },
    { value: TrackerContextType.PropertyThirdPartyOffline, label: getTrackerContextType(TrackerContextType.PropertyThirdPartyOffline) },
    { value: TrackerContextType.PropertyDirectOnline, label: getTrackerContextType(TrackerContextType.PropertyDirectOnline) },
    { value: TrackerContextType.PropertyDirectOffline, label: getTrackerContextType(TrackerContextType.PropertyDirectOffline) }
  ];
}
//#endregion

//#region FeatureTypeDescription
/** What each feature gives an organization, as shown on the public Get Started form. */
export function getFeatureTypeDescription(featureTypeId: number): string {
  const descriptionMap: { [key: number]: string } = {
    [FeatureType.MainProgram]: 'Properties, reservations, boards, contacts, documents and email. Included with every subscription.',
    [FeatureType.Accounting]: 'Invoicing, payments, deposits, escrow, bank reconciliation, financial reports and a full general ledger.',
    [FeatureType.Management]: 'Inspections, maintenance, housekeeping, work orders, inventory and trackers for the properties you manage.',
    [FeatureType.Leasing]: 'Reservation lease information, lease agreements and lease documents.',
    [FeatureType.Owners]: 'Owner relationships, management agreements, owner statements and state forms.',
    [FeatureType.Leads]: 'Rental, owner and partner leads, from first inquiry to booking.',
    [FeatureType.Ticketing]: 'Tickets for tenant requests and staff work, with assignments and alerts.',
    [FeatureType.PartnerIntegration]: 'Share properties with partner organizations.',
    [FeatureType.PaymentIntegration]: 'Take tenant card and ACH payments through your payment provider.',
    [FeatureType.DocuSign]: 'Send leases and agreements for electronic signature.',
    [FeatureType.QuickBooks]: 'Export invoices to QuickBooks.'
  };

  return descriptionMap[featureTypeId] || '';
}
//#endregion

//#region ClientRequestStatus
export enum ClientRequestStatus {
  New = 0,
  Converted = 1,
  Declined = 2
}

export function getClientRequestStatus(clientRequestStatusId: number | undefined | null): string {
  if (clientRequestStatusId === undefined || clientRequestStatusId === null) {
    return '';
  }

  const statusMap: { [key: number]: string } = {
    [ClientRequestStatus.New]: 'New',
    [ClientRequestStatus.Converted]: 'Converted',
    [ClientRequestStatus.Declined]: 'Declined'
  };

  return statusMap[clientRequestStatusId] || '';
}
//#endregion
