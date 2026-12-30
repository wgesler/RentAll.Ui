import { Injectable, inject } from '@angular/core';
import { AccountType, Class, JournalEntryKind, SourceType, SourceTypeLabels, TransactionType, getAccountTypeLabel, getPerspectiveLabel, getSourceTypeLabel, getTransactionType, isCreditNormalAccountType, isJournalEntrySourceNavigable, isManualJournalEntry } from '../authenticated/accounting/models/accounting-enum';
import { ArAgingBucketDefinition, ArAgingBucketId, ArAgingCustomerGroupContext, ArAgingCustomerRow, ArAgingDetailReportResult, ArAgingDetailRow, ArAgingInvoiceDetail, ArAgingJeDetailBuildRequest, ArAgingReportBuildRequest, ArAgingReportResult, ArAgingReservationRow, buildArAgingBucketDefinitions, buildArAgingCompanySortKey, buildArAgingContactSortKey, buildArAgingCustomerGroupKey, compareArAgingCustomerSortKeys, compareArAgingInvoiceSortKeys, createEmptyArAgingBucketAmounts, isArAgingCompanyCustomer, resolveArAgingBucketId, resolveArAgingCompanyName, sortArAgingCustomerRows } from '../authenticated/accounting/models/ar-aging-report.model';
import { ApAgingBillDetail, ApAgingBucketDefinition, ApAgingBucketId, ApAgingDetailBuildRequest, ApAgingDetailReportResult, ApAgingDetailRow, ApAgingOfficeRow, ApAgingPropertyRow, ApAgingReportBuildRequest, ApAgingReportResult, ApAgingSortBy, ApAgingVendorRow, OwnerApAgingReportBuildRequest, buildApAgingBucketDefinitions, compareApAgingBillSortKeys, compareApAgingVendorSortKeys, createEmptyApAgingBucketAmounts, resolveApAgingBucketId, sortApAgingVendorRows } from '../authenticated/accounting/models/ap-aging-report.model';
import { FINANCIAL_REPORT_TOTAL_COLUMN_ID, FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID, FinancialReportBuildRequest, FinancialReportColumn, FinancialReportColumnContext, FinancialReportDrillDownContext, FinancialReportDrillDownSpec, FinancialReportKind, FinancialReportResult, FinancialReportTreeNode } from '../authenticated/accounting/models/financial-report.model';
import { ChartOfAccountListDisplay, ChartOfAccountRequest, ChartOfAccountResponse } from '../authenticated/accounting/models/chart-of-accounts.model';
import { CostCodesListDisplay, CostCodesRequest, CostCodesResponse } from '../authenticated/accounting/models/cost-codes.model';
import { InvoiceRequest, InvoiceResponse, LedgerLineListDisplay, LedgerLineResponse } from '../authenticated/accounting/models/invoice.model';
import { JournalEntryLineDetailDisplay, JournalEntryLineListDisplay, JournalEntryLineResponse, JournalEntryLineSearchResponse, JournalEntryRecapRowDisplay, JournalEntryResponse, RecapReportResponse, TransferReportResponse, TransferReportRowDisplay } from '../authenticated/accounting/models/journal-entry.model';
import { PricingFeatureResponse } from '../authenticated/accounting/models/pricing.model';
import { PrintableReportDocument, PrintableReportRow, PrintableReportRowKind } from '../authenticated/accounting/models/printable-report.model';
import { ReconcileAccountReportBuildRequest, ReconcileAccountReportResult, ReconcileAccountReportRow, ReconcileAccountReportView } from '../authenticated/accounting/models/reconcile-account-report.model';
import { ReconcileLineDisplay } from '../authenticated/accounting/models/reconcile.model';
import { OwnerInvoiceOutstandingResponse, OwnerPaymentsRequest, OwnerStatementListDisplay, OwnerStatementMonthLineListDisplay, OwnerStatementMonthLineResponse, OwnerStatementMonthLineSearchRequest, OwnerStatementOfficeGroup, OwnerStatementPropertyActivityLineDisplay, OwnerStatementPropertyActivityLineResponse, OwnerStatementPropertyActivityLineSearchRequest, OwnerStatementPropertyRow, OwnerStatementResponse, OwnerStatementSearchRequest, OwnerStatementSearchResponse } from '../authenticated/accounting/models/owner-statement.model';
import { OwnerAccrualReportResponse, OwnerAccrualReportRowResponse, OwnerCashReportResponse, OwnerCashReportRowResponse, OwnerReportsBundleResponse } from '../authenticated/accounting/models/owner-report.model';
import { EscrowOfficeBalance, EscrowReportResult, EscrowReportRow } from '../authenticated/accounting/models/escrow-report.model';
import { SecurityDepositDetailLineResponse, SecurityDepositDetailResponse, SecurityDepositDetailReturnLineResponse } from '../authenticated/accounting/models/security-deposit-report.model';
import { RentRollMobileLine, RentRollPropertyAgreement, RentRollRow } from '../authenticated/accounting/models/rent-roll.model';
import { CreditReportLineDisplay, CreditReportLineResponse, CreditReportResponse } from '../authenticated/accounting/vendors/credit-report/credit-report.model';
import { EntityType, getEntityType, getPaymentTermDays, getTermType, getTermTypes } from '../authenticated/contacts/models/contact-enum';
import { ContactCardResponse, ContactListDisplay, ContactRequest, ContactResponse } from '../authenticated/contacts/models/contact.model';
import { DocumentType, getDocumentTypeLabel } from '../authenticated/documents/models/document-enum';
import { DocumentListDisplay, DocumentResponse } from '../authenticated/documents/models/document.model';
import { AlertListDisplay, AlertResponse } from '../authenticated/email/models/alert.model';
import { EmailListDisplay, EmailResponse, EmailAddress } from '../authenticated/email/models/email.model';
import { getEmailType } from '../authenticated/email/models/email-enum';
import { EmailHtmlResponse } from '../authenticated/email/models/email-html.model';
import { isReceiptCompanyPropertyId, RECEIPT_COMPANY_PROPERTY_ID } from '../authenticated/maintenance/models/receipt.model';
import { MaintenanceListResponse } from '../authenticated/maintenance/models/maintenance.model';
import { MaintenanceListSearchRequest } from '../authenticated/maintenance/models/maintenance-search.model';
import { InspectionResponse } from '../authenticated/maintenance/models/inspection.model';
import { ReceiptDraftRequest, ReceiptDraftResponse } from '../authenticated/maintenance/models/receipt-draft.model';
import { ReceiptDraftSourceFlags } from '../authenticated/maintenance/models/maintenance-enums';
import { ReceiptDisplayList, ReceiptPrefill, ReceiptRequest, ReceiptResponse, ReceiptSplitDetailLineDisplay, Split } from '../authenticated/maintenance/models/receipt.model';
import { DepositDisplayList, DepositRequest, DepositResponse, DepositSplit } from '../authenticated/accounting/models/deposit.model';
import { CreatePaymentWithInvoiceAllocationsRequest, OwnerOwedAllocationOption, PaymentBillAllocation, PaymentDisplayList, PaymentLedgerLine, PaymentOwnerAllocation, PaymentResponse, UpdatePaymentBillRequest, UpdatePaymentInvoiceRequest } from '../authenticated/accounting/models/payment.model';
import { Currency, InvoiceKind, PaymentKind, getCurrency, getInvoiceMethods, getPaymentKind, getPaymentTypeLabel } from '../authenticated/accounting/models/accounting-enum';
import { TransferDisplayList, TransferFlatReportAccountIds, TransferFlatReportRowDisplay, TransferReportLineAllocationResponse, TransferRequest, TransferResponse, TransferSplit } from '../authenticated/accounting/models/transfer.model';
import { getReceiptType, getWorkOrderType, ReceiptType } from '../authenticated/maintenance/models/maintenance-enums';
import { WorkOrderDisplayList, WorkOrderRequest, WorkOrderResponse } from '../authenticated/maintenance/models/work-order.model';
import { AccountingOfficeListDisplay, AccountingOfficeResponse } from '../authenticated/organizations/models/accounting-office.model';
import { AgentListDisplay, AgentResponse, agentDropdownLabel, filterAgentsByOffice, normalizeAgentOffices } from '../authenticated/organizations/models/agent.model';
import { AreaListDisplay, AreaResponse } from '../authenticated/organizations/models/area.model';
import { BuildingListDisplay, BuildingResponse } from '../authenticated/organizations/models/building.model';
import { ColorListDisplay, ColorResponse } from '../authenticated/organizations/models/color.model';
import { OfficeListDisplay, OfficeResponse } from '../authenticated/organizations/models/office.model';
import { FEATURE_TYPE_ORDER, FeatureType, getClientRequestStatus, getFeatureType, getFeatureTypeDescription, getFeatureTypeRank, getOrganizationType, getTrackerContextCode, getTrackerContextType } from '../authenticated/organizations/models/organization-enum';
import { ClientRequestListDisplay, ClientRequestResponse } from '../authenticated/organizations/models/client-request.model';
import { NewClientFeatureOption } from '../public/models/client-request.model';
import { OrganizationListDisplay, OrganizationResponse } from '../authenticated/organizations/models/organization.model';
import { BankCardResponse } from '../authenticated/organizations/models/bank.model';
import { RegionListDisplay, RegionResponse } from '../authenticated/organizations/models/region.model';
import { TerminologyListDisplay, TerminologyResponse } from '../authenticated/organizations/models/terminology.model';
import { StateFormListDisplay, StateFormResponse } from '../authenticated/organizations/models/state-form.model';
import { TrackerConfigurationDefinitionResponse, TrackerDefinitionListDisplay, TrackerDefinitionResponse } from '../authenticated/organizations/models/tracker.model';
import { ManagementFeeType, PropertyLeaseType, PropertyType, TrashDays, effectiveBedTypeIdForPropertySlot, getBedSizeType, getBedSizeTypes, getCheckInTimes, getCheckOutTimes, getPropertyLeaseType, getPropertyLeaseTypes, getPropertyStatus, getPropertyStatusLetter, getPropertyStatuses, getPropertyStyles, getPropertyType, getPropertyTypes, getTrashPickupDay } from '../authenticated/properties/models/property-enums';
import { PropertyAgreementLineResponse } from '../authenticated/properties/models/property-agreement.model';
import { OrganizationListService } from '../authenticated/organizations/services/organization-list.service';
import { PropertySortService } from '../authenticated/properties/services/property-sort.service';
import { PropertyBedDropdownCell, PropertyListDisplay, PropertyListResponse, PropertyRequest, PropertyResponse } from '../authenticated/properties/models/property.model';
import { BoardProperty, CalendarDay, PropertyHoverFieldGroups } from '../authenticated/reservations/models/reservation-board-model';
import { getBillingMethod, getBillingMethods, getBillingTypes, getDepositTypes, getFrequencies, getFrequency, getNoticeStatusTypes, getProrateTypes, getReservationNotices, getReservationStatus, getReservationStatuses, getReservationTypes, NoticeStatusType, ReservationStatus, ReservationType } from '../authenticated/reservations/models/reservation-enum';
import { ExternalCalendarImportEvent } from '../authenticated/reservations/models/external-calendar-import.model';
import { AccountingErrorLogResponse, NumberMessageLogResponse } from '../authenticated/logs/models/log.model';
import { ExtraFeeLineRequest, ExtraFeeLineResponse, ReservationCodeResponse, ReservationDepartureResponse, ReservationListDisplay, ReservationListResponse, ReservationRequest, ReservationResponse, UnreturnedSecurityDepositsResponse, UnreturnedSecurityDepositDisplay } from '../authenticated/reservations/models/reservation-model';
import { LeadGeneralListDisplay, LeadGeneralResponse, LeadGeneralUpdateRequest } from '../authenticated/leads/models/lead-general.model';
import { LeadPartnerListDisplay, LeadPartnerRequest, LeadPartnerResponse, LeadPartnerUpdateRequest } from '../authenticated/leads/models/lead-partner.model';
import { LeadOwnerRequest, LeadOwnerListDisplay, LeadOwnerResponse, LeadOwnerUpdateRequest } from '../authenticated/leads/models/lead-owner.model';
import { UnifiedLeadRow } from '../authenticated/leads/models/lead-reports.model';
import { LeadRentalListDisplay, LeadRentalRequest, LeadRentalResponse } from '../authenticated/leads/models/lead-rental.model';
import { formatLeadStateLabel } from '../authenticated/leads/models/lead-enums';
import { getTicketStateType, getTicketStateTypes } from '../authenticated/tickets/models/ticket-enum';
import { TicketListDisplay, TicketNoteRequest, TicketRequest, TicketResponse, TicketStateDropdownCell } from '../authenticated/tickets/models/ticket-models';
import { canBeAssignedTicket, hasCompanyRole } from '../authenticated/shared/access/role-access';
import { MobileListField, MobileListFieldOption, MobileListRow, MobileTicketNoteDisplay } from '../authenticated/mobile/mobile-list-table/mobile-list.model';
import { ReservationHistoryRateRow } from '../authenticated/reservations/models/reservation-history-rate-row.model';
import { MaintenanceListDisplay, PropertyMaintenance } from '../authenticated/shared/models/mixed-models';
import { WorkOrderAmountService } from '../authenticated/maintenance/services/work-order-amount.service';
import { TerminologyService } from '../authenticated/organizations/services/terminology.service';
import { NumberAchReturnStatusLegend, NumberSettlementStatusLegend, PaymentGatewaySettlementReportDisplayRow, PaymentGatewaySettlementReportRowResponse, PaymentGatewayTransactionReportDisplayRow, PaymentGatewayTransactionReportRowResponse, getNumberTransactionStatusColor } from '../authenticated/accounting/models/payment-gateway-report.model';
import { FormatterService } from './formatter-service';
import { UtilityService } from './utility.service';

@Injectable({
    providedIn: 'root'
})

export class MappingService {
  private formatter = inject(FormatterService);
  private terminologyService = inject(TerminologyService);
  private utility = inject(UtilityService);
  private workOrderAmountService = inject(WorkOrderAmountService);
  private propertySortService = inject(PropertySortService);
  private organizationListService = inject(OrganizationListService);

  
  //#region Organization Mapping
  mapAgents(agents: AgentResponse[], offices: OfficeResponse[] = []): AgentListDisplay[] {
    const officeNameById = new Map(
      (offices || []).map(office => [Number(office.officeId), office.name])
    );
    return agents.map<AgentListDisplay>((o: AgentResponse) => {
      const agentOffices = normalizeAgentOffices(o.offices, o.officeId);
      const officeNames = agentOffices
        .map(officeId => officeNameById.get(officeId) || `Office ${officeId}`)
        .join(', ');
      return {
        agentId: o.agentId,
        agentCode: o.agentCode,
        officeId: o.officeId,
        officeName: officeNames || o.officeName,
        offices: agentOffices,
        name: o.name,
        isActive: o.isActive
      };
    });
  }

  mapAreas(areas: AreaResponse[]): AreaListDisplay[] {
    return areas.map<AreaListDisplay>((o: AreaResponse) => {
      return {
        areaId: o.areaId,
        areaCode: o.areaCode,
        officeId: o.officeId,
        officeName: o.officeName,
        name: o.name,
        description: o.description,
        isActive: o.isActive
      };
    });
  }

  mapBuildings(buildings: BuildingResponse[]): BuildingListDisplay[] {
    return (buildings || []).map(o => ({ ...o }));
  }

  mapBuildingAmenitiesToPropertyFormPatch(building: BuildingResponse): Record<string, unknown> {
    return {
      heating: building.heating ?? false,
      ac: building.ac ?? false,
      elevator: building.elevator ?? false,
      security: building.security ?? false,
      gated: building.gated ?? false,
      petsAllowed: building.petsAllowed ?? false,
      dogsOkay: building.dogsOkay ?? false,
      catsOkay: building.catsOkay ?? false,
      poundLimit: building.poundLimit ?? '',
      trashPickupId: building.trashPickupId ?? TrashDays.None,
      trashRemoval: building.trashRemoval ?? '',
      washerDryerInBldg: building.washerDryerInBldg ?? false,
      deck: building.deck ?? false,
      patio: building.patio ?? false,
      yard: building.yard ?? false,
      garden: building.garden ?? false,
      commonPool: building.commonPool ?? false,
      privatePool: building.privatePool ?? false,
      jacuzzi: building.jacuzzi ?? false,
      sauna: building.sauna ?? false,
      gym: building.gym ?? false
    };
  }

  mapColors(colors: ColorResponse[]): ColorListDisplay[] {
    return (colors || [])
      .filter(o => o.noticeDays === null || o.noticeDays === undefined)
      .map<ColorListDisplay>((o: ColorResponse) => ({
        colorId: o.colorId,
        reservationStatusId: o.reservationStatusId,
        reservationStatus: getReservationStatus(o.reservationStatusId),
        noticeDays: null,
        sortOrder: o.reservationStatusId,
        color: o.color,
        statusEnabled: o.statusEnabled !== false
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  mapStateForms(stateForms: StateFormResponse[]): StateFormListDisplay[] {
    return (stateForms || []).map<StateFormListDisplay>((o: StateFormResponse) => ({
      stateFormId: o.stateFormId,
      stateCode: o.stateCode,
      formName: o.formName,
      path: o.path,
      hasDocument: o.path ? 'Yes' : 'No',
      hasHtml: o.formAsHtml ? 'Yes' : 'No'
    }));
  }
    
  mapOffices(offices: OfficeResponse[]): OfficeListDisplay[] {
    return offices.map<OfficeListDisplay>((o: OfficeResponse) => {
      const isInternational = o.isInternational || false;
      const cityValue = isInternational ? o.address2 : o.city;
      const addressValue = cityValue && o.state ? cityValue + ',  ' + o.state : (cityValue || o.state || '');
      return {
        officeId: o.officeId,
        officeCode: o.officeCode,
        name: o.name,
        address: addressValue,
        address1: o.address1,
        address2: o.address2,
        suite: o.suite,
        city: cityValue,
        state: o.state,
        zip: o.zip,
        phone: this.formatter.phoneNumber(o.phone),
        fax: this.formatter.phoneNumber(o.fax),
        website: o.website,
        isInternational: isInternational,
        isActive: o.isActive,
        // Configuration display fields
        maintenanceEmail: o.maintenanceEmail,
        afterHoursPhone: this.formatter.phoneNumber(o.afterHoursPhone),
        defaultDeposit: o.defaultDeposit || 0,
        defaultSdw: o.defaultSdw || 0,
        quotePreface: o.quotePreface ?? null,
        quoteSuffix: o.quoteSuffix ?? null,
        quoteDisclaimer: o.quoteDisclaimer ?? null
      };
    });
  }

  /** The features in Pricing page order, with the same names as the Organization feature toggles. */
  mapPricingFeatures(features: PricingFeatureResponse[]): PricingFeatureResponse[] {
    return features
      .map(feature => ({ ...feature, featureTypeDescription: getFeatureType(feature.featureTypeId) || feature.featureTypeDescription }))
      .sort((left, right) => getFeatureTypeRank(left.featureTypeId) - getFeatureTypeRank(right.featureTypeId) || left.featureTypeId - right.featureTypeId);
  }

  mapOfficesToDropdown(offices: OfficeResponse[]): { value: number, name: string }[] {
    return offices
      .filter(office => office.isActive)
      .map(office => ({
        value: office.officeId,
        name: office.name
      }));
  }

  /** The Get Started form's feature rows, in Pricing order; the Main Program is always included. */
  mapNewClientFeatureOptions(): NewClientFeatureOption[] {
    return FEATURE_TYPE_ORDER.map(featureTypeId => ({
      featureTypeId,
      label: getFeatureType(featureTypeId),
      description: getFeatureTypeDescription(featureTypeId),
      isIncluded: featureTypeId === FeatureType.MainProgram
    }));
  }

  mapClientRequests(clientRequests: ClientRequestResponse[]): ClientRequestListDisplay[] {
    return clientRequests.map<ClientRequestListDisplay>(clientRequest => ({
      clientRequestId: clientRequest.clientRequestId,
      createdOn: this.formatter.formatDateString(clientRequest.createdOn),
      status: getClientRequestStatus(clientRequest.clientRequestStatusId),
      name: clientRequest.name,
      organizationType: getOrganizationType(clientRequest.organizationTypeId),
      contactName: `${clientRequest.contactFirstName || ''} ${clientRequest.contactLastName || ''}`.trim(),
      contactEmail: clientRequest.contactEmail,
      phone: this.formatter.phoneNumber(clientRequest.phone),
      propertyCount: clientRequest.propertyCount,
      officeCount: clientRequest.officeCount,
      features: this.mapClientRequestFeatureLabels(clientRequest.featureTypeIds).join(', ')
    }));
  }

  mapClientRequestFeatureLabels(featureTypeIds: number[]): string[] {
    return [...(featureTypeIds || [])]
      .sort((left, right) => getFeatureTypeRank(left) - getFeatureTypeRank(right))
      .map(featureTypeId => getFeatureType(featureTypeId));
  }

  mapOrganizations(organizations: OrganizationResponse[]): OrganizationListDisplay[] {
    return organizations.map<OrganizationListDisplay>((org: OrganizationResponse) => {
      const isInternational = org.isInternational || false;
      return {
        organizationId: org.organizationId,
        organizationCode: org.organizationCode,
        name: org.name,
        displayName: org.displayName,
        organizationTypeId: org.organizationTypeId,
        organizationType: getOrganizationType(org.organizationTypeId),
        address1: org.address1,
        address2: org.address2,
        suite: org.suite,
        city: isInternational ? org.address2 : org.city,
        state: org.state,
        zip: org.zip,
        phone: this.formatter.phoneNumber(org.phone),
        website: org.website,
        isInternational: isInternational,
        isActive: org.isActive,
        isDemo: org.isDemo
      };
    });
  }

  mapRegions(regions: RegionResponse[]): RegionListDisplay[] {
    return regions.map<RegionListDisplay>((o: RegionResponse) => {
      return {
        regionId: o.regionId,
        regionCode: o.regionCode,
        officeId: o.officeId,
        officeName: o.officeName,
        name: o.name,
        description: o.description,
        isActive: o.isActive
      };
    });
  }

  mapTerminologies(terminologies: TerminologyResponse[]): TerminologyListDisplay[] {
    return (terminologies || []).map(terminology => ({
      termId: terminology.termId,
      officeId: terminology.officeId,
      term: terminology.term,
      replacement: terminology.replacement
    }));
  }

  mapTrackerDefinitions(trackers: (TrackerDefinitionResponse | TrackerConfigurationDefinitionResponse)[]): TrackerDefinitionListDisplay[] {
    return (trackers || []).map<TrackerDefinitionListDisplay>((t: TrackerDefinitionResponse | TrackerConfigurationDefinitionResponse) => ({
      trackerDefinitionId: t.trackerDefinitionId,
      organizationId: t.organizationId,
      officeId: t.officeId,
      officeName: t.officeName,
      trackerContextId: t.trackerContextId,
      trackerContextCode: t.trackerContextCode || getTrackerContextCode(t.trackerContextId),
      trackerContextLabel: getTrackerContextType(t.trackerContextId),
      displayName: t.displayName,
      description: t.description,
      sortOrder: t.sortOrder,
      isActive: t.isActive,
      options: (t as TrackerConfigurationDefinitionResponse).options || []
    }));
  }

  createColorMap(colors: ColorResponse[]): Map<number, string> {
    const colorMap = new Map<number, string>();
    colors.forEach(color => {
      if (color.noticeDays === null || color.noticeDays === undefined) {
        colorMap.set(color.reservationStatusId, color.color);
      }
    });
    return colorMap;
  }

  //#endregion

  //#region Contact Mapping
  mapContactResponse(raw: Record<string, unknown>): ContactResponse {
    const officeAccess = this.normalizeOfficeAccessNumbers(raw['officeAccess']);
    const rawOfficeId = raw['officeId'] ?? raw['defaultOfficeId'];
    const parsedOfficeId = Number(rawOfficeId);
    const officeId = Number.isFinite(parsedOfficeId) && parsedOfficeId > 0
      ? parsedOfficeId
      : (officeAccess[0] ?? 0);
    const base = raw as unknown as ContactResponse;
    const rawOwnerTypeId = raw['ownerTypeId'];
    const rawVendorTypeId = raw['vendorTypeId'];
    const ownerTypeId = Number.isFinite(Number(rawOwnerTypeId)) ? Number(rawOwnerTypeId) : 0;
    const vendorTypeId = Number.isFinite(Number(rawVendorTypeId)) ? Number(rawVendorTypeId) : 0;
    const rawPaymentTermsId = raw['paymentTermsId'] ?? raw['PaymentTermsId'];
    const paymentTermsId =
      rawPaymentTermsId === undefined || rawPaymentTermsId === null || rawPaymentTermsId === ''
        ? null
        : (Number.isFinite(Number(rawPaymentTermsId)) ? Number(rawPaymentTermsId) : null);
    const rawProrateTypeId = raw['prorateTypeId'] ?? raw['ProrateTypeId'];
    const prorateTypeId =
      rawProrateTypeId === undefined || rawProrateTypeId === null || rawProrateTypeId === ''
        ? null
        : (Number.isFinite(Number(rawProrateTypeId)) ? Number(rawProrateTypeId) : null);
    const rawInvoiceMethodTypeId = raw['invoiceMethodTypeId'] ?? raw['InvoiceMethodTypeId'];
    const invoiceMethodTypeId =
      rawInvoiceMethodTypeId === undefined || rawInvoiceMethodTypeId === null || rawInvoiceMethodTypeId === ''
        ? 0
        : (Number.isFinite(Number(rawInvoiceMethodTypeId)) ? Number(rawInvoiceMethodTypeId) : 0);

    return {
      ...base,
      organizationId: String(raw['organizationId'] ?? raw['OrganizationId'] ?? base.organizationId ?? '').trim(),
      displayName: String(raw['displayName'] ?? raw['DisplayName'] ?? base.displayName ?? '').trim() || null,
      officeAccess,
      officeId,
      ownerTypeId,
      vendorTypeId,
      paymentTermsId,
      prorateTypeId,
      invoiceMethodTypeId,
      includeTermsOnInvoiceLines: (raw['includeTermsOnInvoiceLines'] ?? raw['IncludeTermsOnInvoiceLines']) === true,
      chargeGroupingId: Number(raw['chargeGroupingId'] ?? raw['ChargeGroupingId'] ?? 0) || 0,
      contactCardId: Number.isFinite(Number(raw['contactCardId'])) && Number(raw['contactCardId']) > 0 ? Number(raw['contactCardId']) : (base.contactCardId ?? null),
      contactCard: this.mapContactCardFromResponse(raw['contactCard'] ?? base.contactCard),
      externalRefNo: String(raw['externalRefNo'] ?? raw['ExternalRefNo'] ?? base.externalRefNo ?? '').trim() || null
    };
  }

  mapContactCardFromResponse(raw: unknown): ContactCardResponse | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }

    const mapped = this.mapBankCardsFromResponse([{ ...(raw as ContactCardResponse), bankCardId: Number((raw as Record<string, unknown>)['contactCardId'] ?? (raw as ContactCardResponse).contactCardId ?? 0) } as unknown as BankCardResponse]);
    const card = mapped[0];
    if (!card) {
      return null;
    }

    return {
      contactCardId: Number((raw as Record<string, unknown>)['contactCardId'] ?? card.bankCardId ?? 0),
      organizationId: card.organizationId,
      officeId: card.officeId,
      cardTypeId: card.cardTypeId,
      cardName: card.cardName,
      displayName: card.displayName,
      cardNumber: card.cardNumber,
      rawCardNumber: card.rawCardNumber,
      lastFour: card.lastFour,
      expirationDate: String((raw as Record<string, unknown>)['expirationDate'] ?? '').trim() || null,
      hasNumberConsent: (raw as Record<string, unknown>)['hasNumberConsent'] === true,
      isExternallyStored: (raw as Record<string, unknown>)['isExternallyStored'] === true
    };
  }

  /** Full contact PUT body from API response — use for inline saves so optional fields are not cleared. */
  mapContactResponseToUpdateRequest(
    contact: ContactResponse,
    overrides: Partial<ContactRequest> = {}
  ): ContactRequest {
    const requestBase = { ...contact };
    delete (requestBase as Partial<ContactResponse>).fullName;
    delete (requestBase as Partial<ContactResponse>).officeName;
    delete (requestBase as Partial<ContactResponse>).contactBank;
    const officeAccess = this.normalizeOfficeAccessNumbers(contact.officeAccess);
    const resolvedOfficeAccess = officeAccess.length > 0
      ? officeAccess
      : (Number.isFinite(Number(contact.officeId)) && Number(contact.officeId) > 0 ? [Number(contact.officeId)] : []);
    const isActive =
      typeof contact.isActive === 'number' ? contact.isActive === 1 : !!contact.isActive;

    return {
      ...requestBase,
      contactId: contact.contactId,
      organizationId: contact.organizationId,
      officeId: contact.officeId,
      officeAccess: resolvedOfficeAccess,
      entityTypeId: contact.entityTypeId,
      ownerTypeId: contact.ownerTypeId ?? 0,
      vendorTypeId: contact.vendorTypeId ?? 0,
      properties: contact.properties ?? [],
      paymentTermsId: contact.paymentTermsId ?? null,
      contactCardId: contact.contactCardId ?? null,
      contactBank: undefined,
      markup: contact.markup ?? null,
      isActive,
      ...overrides
    };
  }

  mapPublicOwnerContact(form: unknown): ContactResponse | null {
    if (!form || typeof form !== 'object') {
      return null;
    }
    const source = form as Record<string, unknown>;
    const firstName = String(source['firstName'] || '').trim();
    const lastName = String(source['lastName'] || '').trim();
    const fullName = `${firstName} ${lastName}`.trim();
    return {
      firstName,
      lastName,
      fullName,
      email: String(source['email'] || '').trim(),
      address1: String(source['address'] || '').trim(),
      address2: '',
      city: String(source['city'] || '').trim(),
      state: String(source['state'] || '').trim(),
      zip: String(source['zip'] || '').trim()
    } as ContactResponse;
  }

  mapContacts(contacts: ContactResponse[]): ContactListDisplay[] {
    return contacts.map<ContactListDisplay>((o: ContactResponse) => {
      const combinedName = `${o.firstName ?? ''} ${o.lastName ?? ''}`.trim();
      const displayName = (o.fullName ?? o.displayName ?? '').trim() || combinedName || o.companyName || '';
      const officeAccess = this.normalizeOfficeAccessNumbers(o.officeAccess);
      const officeName = (o.officeName || '').trim();
      const rawCodes = (o.properties ?? []) as string[] | string;
      const codesArray = Array.isArray(rawCodes) ? rawCodes : (typeof rawCodes === 'string' && rawCodes ? rawCodes.split(',').map(c => c.trim()).filter(c => c) : []);
      const propertyCodesDisplay = codesArray.length ? codesArray.join(', ') : undefined;
      return {
        contactId: o.contactId,
        ownerLeadId: o.ownerLeadId ?? null,
        contactCode: o.contactCode,
        externalRefNo: (o.externalRefNo || '').trim(),
        officeId: Number.isFinite(Number(o.officeId)) ? Number(o.officeId) : 0,
        officeName,
        officeAccess,
        fullName: displayName,
        contactType: getEntityType(o.entityTypeId),
        entityTypeId: o.entityTypeId,
        ownerTypeId: o.ownerTypeId ?? 0,
        vendorTypeId: o.vendorTypeId ?? 0,
        properties: codesArray,
        companyName: o.companyName ?? null,
        companyEmail: o.companyEmail ?? null,
        phone: this.formatter.phoneNumber(o.phone),
        email: this.utility.getDisplayContactEmail(o.email),
        rating: o.rating ?? 0,
        ratingStars: (() => { const r = Math.min(5, Math.max(0, Math.round(o.rating ?? 0))); return '★'.repeat(r) + '☆'.repeat(5 - r); })(),
        isOwnerReady: typeof o.isOwnerReady === 'number' ? o.isOwnerReady === 1 : o.isOwnerReady === true,
        isInternational: o.isInternational || false,
        isActive: typeof o.isActive === 'number' ? o.isActive === 1 : Boolean(o.isActive),
        propertyCodesDisplay
      };
    });
  }
  
  normalizeOfficeAccessNumbers(value: unknown): number[] {
    if (value == null || value === '') {
      return [];
    }
    if (Array.isArray(value)) {
      return Array.from(new Set(
        value
          .map(id => (typeof id === 'string' ? parseInt(id, 10) : Number(id)))
          .filter(id => Number.isFinite(id) && !Number.isNaN(id) && id > 0)
      ));
    }
    if (typeof value === 'string') {
      const s = value.trim();
      if (!s) {
        return [];
      }
      if (s.startsWith('[')) {
        try {
          return this.normalizeOfficeAccessNumbers(JSON.parse(s) as unknown);
        } catch {
          return [];
        }
      }
      return Array.from(new Set(
        s.split(',')
          .map(part => parseInt(part.trim(), 10))
          .filter(id => Number.isFinite(id) && !Number.isNaN(id) && id > 0)
      ));
    }
    return [];
  }
  //#endregion

  //#region Accounting Mapping
  mapAccountingOffices(offices: AccountingOfficeResponse[], officeList?: OfficeResponse[]): AccountingOfficeListDisplay[] {
    return offices.map<AccountingOfficeListDisplay>((o: AccountingOfficeResponse) => {
      // Find office name by officeId
      const office = officeList?.find(off => off.officeId === o.officeId);
      const officeName = office?.name || '';
      return {
        officeId: o.officeId,
        officeName: officeName,
        name: o.name,
        address: o.city + ', ' + o.state,
        phone: this.formatter.phoneNumber(o.phone),
        fax: this.formatter.phoneNumber(o.fax),
        bankName: o.bankName,
        email: o.email,
        isActive: o.isActive
      };
    });
  }

  mapBankCardsFromResponse(cards?: BankCardResponse[] | null): BankCardResponse[] {
    if (!cards || cards.length === 0) return [];
    return cards.map(card => {
      const normalizedLastFour = this.normalizeBankCardLastFour(card.lastFour, null);
      const isPersisted = (card.bankCardId || 0) > 0;
      return {
        bankCardId: card.bankCardId,
        organizationId: card.organizationId,
        officeId: card.officeId,
        cardTypeId: Number(card.cardTypeId) || 0,
        cardName: card.cardName || '',
        displayName: (card.displayName || '').trim(),
        cardNumber: isPersisted
          ? this.formatBankCardMaskedPan(normalizedLastFour)
          : this.formatBankCardNumberForDisplay(card.cardNumber, normalizedLastFour, false),
        rawCardNumber: isPersisted ? '' : this.formatter.stripCreditCardFormatting(card.cardNumber || ''),
        lastFour: normalizedLastFour,
        chartOfAccountId: this.normalizeBankCardChartOfAccountId(card.chartOfAccountId)
      };
    });
  }

  normalizeBankCardChartOfAccountId(value: unknown): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  normalizeBankCardLastFour(lastFour?: string | null, cardNumber?: string | null): string {
    const raw = (lastFour || '').replace(/\D/g, '');
    if (raw.length >= 4) {
      return raw.slice(-4);
    }
    const source = (cardNumber || '').replace(/\D/g, '');
    return source.length >= 4 ? source.slice(-4) : '';
  }

  mapBankCardDisplay(card: BankCardResponse): string {
    return (card?.displayName || '').trim();
  }

  formatBankCardMaskedPan(lastFour?: string | null): string {
    const normalizedLastFour = this.normalizeBankCardLastFour(lastFour, null);
    if (!normalizedLastFour) {
      return '';
    }

    const masked = `${'*'.repeat(12)}${normalizedLastFour}`;
    return this.groupCardNumber(masked);
  }

formatBankCardNumberForDisplay(cardNumber?: string | null, lastFour?: string | null, isPersisted: boolean = true): string {
    const raw = (cardNumber || '').replace(/\s+/g, '');
    if (!raw) {
      return '';
    }

    if (!isPersisted) {
      const editableDigits = raw.replace(/\D/g, '');
      return this.groupCardNumber(editableDigits);
    }

    const normalizedLastFour = this.normalizeBankCardLastFour(lastFour, cardNumber);
    let masked: string;
    if (raw.includes('*')) {
      masked = raw.replace(/[^*\d]/g, '');
    } else {
      const digits = raw.replace(/\D/g, '');
      if (!digits) {
        return '';
      }
      const suffix = normalizedLastFour || digits.slice(-4);
      const defaultTotalLength = 16;
      const starCount = digits.length > suffix.length
        ? digits.length - suffix.length
        : Math.max(0, defaultTotalLength - suffix.length);
      masked = `${'*'.repeat(starCount)}${suffix}`;
    }

    return this.groupCardNumber(masked);
  }

groupCardNumber(value: string): string {
    return (value.match(/.{1,4}/g) || []).join(' ');
  }
  
  mapCostCodes(
    costCodes: CostCodesResponse[],
    offices?: OfficeResponse[],
    chartOfAccounts?: ChartOfAccountResponse[]
  ): CostCodesListDisplay[] {
    const chartOfAccountLookup = this.buildChartOfAccountLookupByOfficeAndAccountNo(chartOfAccounts);

    return costCodes.map<CostCodesListDisplay>((costCode: CostCodesResponse) => {
      const office = offices?.find(o => o.officeId === costCode.officeId);
      const officeName = office?.name || '';
      const rowColor = costCode.transactionTypeId === TransactionType.Payment ? 'var(--color-success-surface)' : undefined;
      const matchedChartOfAccount = chartOfAccountLookup.get(`${costCode.officeId}|${this.normalizeAccountCodeForMatch(costCode.costCode)}`);

      return {
        costCodeId: costCode.costCodeId,
        officeId: costCode.officeId,
        officeName: officeName,
        costCode: costCode.costCode || '',
        transactionTypeId: costCode.transactionTypeId,
        transactionType: this.terminologyService.applyDepositTerms(getTransactionType(costCode.transactionTypeId), costCode.officeId ?? null),
        description: costCode.description || '',
        chartOfAccountDisplay: matchedChartOfAccount ? this.formatChartOfAccountListLabel(matchedChartOfAccount) : '',
        isActive: costCode.isActive ?? true,
        rowColor: rowColor
      };
    });
  }

buildChartOfAccountLookupByOfficeAndAccountNo(chartOfAccounts?: ChartOfAccountResponse[]): Map<string, ChartOfAccountResponse> {
    const lookup = new Map<string, ChartOfAccountResponse>();
    for (const account of chartOfAccounts ?? []) {
      const normalizedAccountNo = this.normalizeAccountCodeForMatch(account.accountNo);
      if (!normalizedAccountNo) {
        continue;
      }
      lookup.set(`${account.officeId}|${normalizedAccountNo}`, account);
    }
    return lookup;
  }

normalizeAccountCodeForMatch(value: string | null | undefined): string {
    return String(value ?? '')
      .split(/\s+/)
      .filter(part => part.length > 0)
      .join(' ')
      .trim()
      .toLowerCase();
  }

isBankAccountNumber(accountNo: string | null | undefined): boolean {
    const match = String(accountNo ?? '').trim().match(/^(\d+)/);
    if (!match) {
      return false;
    }

    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed < 4000;
  }

  formatChartOfAccountListLabel(account: ChartOfAccountResponse): string {
    return `${account.accountNo} - ${account.name}`;
  }

  mapCostCodeUpdateRequest(costCode: CostCodesResponse, isActive: boolean): CostCodesRequest {
    return {
      costCodeId: costCode.costCodeId,
      organizationId: costCode.organizationId,
      officeId: costCode.officeId,
      costCode: costCode.costCode || '',
      transactionTypeId: costCode.transactionTypeId,
      description: costCode.description || '',
      isActive
    };
  }

  mapChartOfAccountSubaccountParentUpdate(account: ChartOfAccountResponse, parentAccountId: number | null): ChartOfAccountRequest {
    const isSubaccount = parentAccountId != null && parentAccountId > 0;
    return {
      accountId: account.accountId,
      organizationId: account.organizationId,
      officeId: account.officeId,
      accountNo: account.accountNo || '',
      accountTypeId: account.accountTypeId,
      name: account.name || '',
      isSubaccount,
      subAccountId: isSubaccount ? parentAccountId : null,
      description: account.description ?? null,
      endingBalance: this.isBankAccountNumber(account.accountNo) ? account.endingBalance ?? null : null,
      statementDate: this.isBankAccountNumber(account.accountNo) ? account.statementDate ?? null : null,
      note: account.note ?? null
    };
  }

  mapChartOfAccounts(
    accounts: ChartOfAccountResponse[],
    offices?: { officeId: number; name?: string }[],
    accountTypes?: { value: number; label: string }[]
  ): ChartOfAccountListDisplay[] {
    return accounts.map<ChartOfAccountListDisplay>(account => {
      const office = offices?.find(o => o.officeId === account.officeId);
      return {
        organizationId: account.organizationId,
        officeId: account.officeId,
        officeName: office?.name || '',
        accountId: account.accountId,
        accountNo: account.accountNo || '',
        accountTypeId: account.accountTypeId,
        accountType: getAccountTypeLabel(account.accountTypeId, accountTypes),
        name: account.name || '',
        isSubaccount: account.isSubaccount === true,
        isSubaccountDisplay: account.isSubaccount ? 'Yes' : 'No',
        subAccountId: account.subAccountId ?? null,
        description: account.description || '',
        endingBalanceDisplay: this.isBankAccountNumber(account.accountNo) && account.endingBalance != null
          ? this.formatter.currencyUsd(account.endingBalance)
          : '',
        statementDateDisplay: this.isBankAccountNumber(account.accountNo) && account.statementDate
          ? this.formatter.formatDateString(account.statementDate)
          : '',
        note: account.note || ''
      };
    });
  }

  mapJournalEntryLineSearchResponse(raw: Record<string, unknown>): JournalEntryLineSearchResponse {
    const base = raw as unknown as JournalEntryLineSearchResponse;
    const paymentTypeRaw = raw['paymentTypeId'] ?? raw['PaymentTypeId'] ?? base.paymentTypeId;
    const paymentTypeNumber = paymentTypeRaw == null || paymentTypeRaw === '' ? null : Number(paymentTypeRaw);
    return {
      ...base,
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? base.journalEntryCode ?? ''),
      sourceCode: String(raw['sourceCode'] ?? raw['SourceCode'] ?? base.sourceCode ?? '').trim() || null,
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? base.propertyCode ?? '').trim() || null,
      reservationCode: String(raw['reservationCode'] ?? raw['ReservationCode'] ?? base.reservationCode ?? '').trim() || null,
      contactName: String(raw['contactName'] ?? raw['ContactName'] ?? base.contactName ?? '').trim() || null,
      checkNumber: String(raw['checkNumber'] ?? raw['CheckNumber'] ?? base.checkNumber ?? '').trim() || null,
      paymentTypeId: paymentTypeNumber != null && Number.isFinite(paymentTypeNumber) ? paymentTypeNumber : null,
      transactionDate: this.utility.coerceCalendarDateStringFromApi(raw['transactionDate'] ?? raw['TransactionDate'] ?? base.transactionDate) ?? base.transactionDate ?? '',
      accountingPeriod: this.utility.coerceCalendarDateStringFromApi(raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? raw['postingDate'] ?? raw['PostingDate'] ?? base.accountingPeriod) ?? base.accountingPeriod ?? '',
      postingStatusId: Number(raw['postingStatusId'] ?? raw['PostingStatusId'] ?? base.postingStatusId ?? 0),
      journalEntryKindId: Number(raw['journalEntryKindId'] ?? raw['JournalEntryKindId'] ?? base.journalEntryKindId ?? JournalEntryKind.Manual),
      journalEntryMemo: String(raw['journalEntryMemo'] ?? raw['JournalEntryMemo'] ?? base.journalEntryMemo ?? '').trim() || null,
      paymentId: String(raw['paymentId'] ?? raw['PaymentId'] ?? base.paymentId ?? '').trim() || null,
      paymentCode: String(raw['paymentCode'] ?? raw['PaymentCode'] ?? base.paymentCode ?? '').trim() || null,
      depositId: String(raw['depositId'] ?? raw['DepositId'] ?? base.depositId ?? '').trim() || null,
      depositCode: String(raw['depositCode'] ?? raw['DepositCode'] ?? base.depositCode ?? '').trim() || null,
      transferId: String(raw['transferId'] ?? raw['TransferId'] ?? base.transferId ?? '').trim() || null,
      transferCode: String(raw['transferCode'] ?? raw['TransferCode'] ?? base.transferCode ?? '').trim() || null,
      perspectiveId: Number(raw['perspectiveId'] ?? raw['PerspectiveId'] ?? base.perspectiveId ?? 2),
      clearedOn: this.utility.coerceCalendarDateStringFromApi(raw['clearedOn'] ?? raw['ClearedOn'] ?? base.clearedOn) ?? base.clearedOn ?? null,
      journalEntryCreatedOn: String(raw['journalEntryCreatedOn'] ?? raw['JournalEntryCreatedOn'] ?? base.journalEntryCreatedOn),
      createdOn: String(raw['createdOn'] ?? raw['CreatedOn'] ?? base.createdOn),
      // IsCleared is the reconcile check mark. Do not derive it from ClearedOn.
      isCleared: this.resolveIsClearedFlag(raw['isCleared'] ?? raw['IsCleared'] ?? base.isCleared)
    };
  }

  mapReconcileLineDisplays(lines: JournalEntryLineSearchResponse[], side: 'debit' | 'credit'): ReconcileLineDisplay[] {
    const filteredLines = (lines ?? []).filter(line => side === 'debit' ? Number(line.debit || 0) > 0 : Number(line.credit || 0) > 0);
    const sortedLines = [...filteredLines].sort((left, right) =>
      this.compareJournalEntryLinesForListDisplay(left, right, false)
    );

    return sortedLines.map(line => {
      const amountValue = side === 'debit' ? Number(line.debit || 0) : Number(line.credit || 0);
      const transactionDateSortValue = String(line.transactionDate || '').trim();
      return {
        journalEntryLineId: line.journalEntryLineId,
        transactionDate: this.formatter.formatDateString(transactionDateSortValue),
        transactionDateSortValue,
        type: getSourceTypeLabel(line.sourceTypeId, SourceTypeLabels),
        checkRef: this.resolveJournalEntryLineSourceDisplay(line),
        payee: (line.contactName || '').trim(),
        memo: (line.memo || line.journalEntryMemo || '').trim(),
        amountValue,
        isCleared: this.resolveIsClearedFlag(line.isCleared)
      };
    });
  }

  mapJournalEntryResponse(raw: Record<string, unknown>): JournalEntryResponse {
    const base = raw as unknown as JournalEntryResponse;
    const rawLines = (raw['journalEntryLines'] ?? raw['JournalEntryLines'] ?? base.journalEntryLines ?? []) as Record<string, unknown>[];
    const rawIsCashOnly = raw['isCashOnly'] ?? raw['IsCashOnly'] ?? base.isCashOnly;
    return {
      ...base,
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? base.officeId ?? 0),
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? base.journalEntryCode ?? ''),
      sourceCode: String(raw['sourceCode'] ?? raw['SourceCode'] ?? base.sourceCode ?? '').trim() || null,
      sourceTypeId: Number(raw['sourceTypeId'] ?? raw['SourceTypeId'] ?? base.sourceTypeId ?? SourceType.Journal),
      transactionDate: this.utility.coerceCalendarDateStringFromApi(raw['transactionDate'] ?? raw['TransactionDate'] ?? base.transactionDate) ?? base.transactionDate ?? '',
      accountingPeriod: this.utility.coerceCalendarDateStringFromApi(raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? raw['postingDate'] ?? raw['PostingDate'] ?? base.accountingPeriod) ?? base.accountingPeriod ?? '',
      postingStatusId: Number(raw['postingStatusId'] ?? raw['PostingStatusId'] ?? base.postingStatusId ?? 0),
      journalEntryKindId: Number(raw['journalEntryKindId'] ?? raw['JournalEntryKindId'] ?? base.journalEntryKindId ?? JournalEntryKind.Manual),
      isCashOnly: rawIsCashOnly === true || rawIsCashOnly === 1 || rawIsCashOnly === '1',
      paymentId: String(raw['paymentId'] ?? raw['PaymentId'] ?? base.paymentId ?? '').trim() || null,
      paymentCode: String(raw['paymentCode'] ?? raw['PaymentCode'] ?? base.paymentCode ?? '').trim() || null,
      depositId: String(raw['depositId'] ?? raw['DepositId'] ?? base.depositId ?? '').trim() || null,
      depositCode: String(raw['depositCode'] ?? raw['DepositCode'] ?? base.depositCode ?? '').trim() || null,
      transferId: String(raw['transferId'] ?? raw['TransferId'] ?? base.transferId ?? '').trim() || null,
      transferCode: String(raw['transferCode'] ?? raw['TransferCode'] ?? base.transferCode ?? '').trim() || null,
      memo: String(raw['memo'] ?? raw['Memo'] ?? base.memo ?? ''),
      journalEntryLines: rawLines.map(line => this.mapJournalEntryLineResponse(line))
    };
  }

  mapJournalEntryLineResponse(raw: Record<string, unknown>): JournalEntryLineResponse {
    const base = raw as unknown as JournalEntryLineResponse;
    return {
      ...base,
      journalEntryLineId: String(raw['journalEntryLineId'] ?? raw['JournalEntryLineId'] ?? base.journalEntryLineId ?? ''),
      chartOfAccountId: Number(raw['chartOfAccountId'] ?? raw['ChartOfAccountId'] ?? base.chartOfAccountId ?? 0),
      debit: Number(raw['debit'] ?? raw['Debit'] ?? base.debit ?? 0),
      credit: Number(raw['credit'] ?? raw['Credit'] ?? base.credit ?? 0),
      memo: String(raw['memo'] ?? raw['Memo'] ?? base.memo ?? ''),
      perspectiveId: Number(raw['perspectiveId'] ?? raw['PerspectiveId'] ?? base.perspectiveId ?? 2),
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? base.propertyCode ?? '').trim() || null,
      reservationCode: String(raw['reservationCode'] ?? raw['ReservationCode'] ?? base.reservationCode ?? '').trim() || null,
      contactName: String(raw['contactName'] ?? raw['ContactName'] ?? base.contactName ?? '').trim() || null
    };
  }

  mapRecapReportResponse(raw: Record<string, unknown>): RecapReportResponse {
    const rowsRaw = raw['rows'] ?? raw['Rows'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapRecapReportRow(row as Record<string, unknown>))
      : [];

    return {
      rows,
      rentalIncomeParentAccountNo: String(
        raw['rentalIncomeParentAccountNo'] ?? raw['RentalIncomeParentAccountNo'] ?? ''
      ).trim()
    };
  }

  mapRecapReportRow(raw: Record<string, unknown>): JournalEntryRecapRowDisplay {
    const sourceTypeRaw = raw['sourceTypeId'] ?? raw['SourceTypeId'];
    const parsedSourceTypeId = sourceTypeRaw == null || sourceTypeRaw === '' ? null : Number(sourceTypeRaw);
    const sourceTypeId = parsedSourceTypeId != null && Number.isFinite(parsedSourceTypeId) ? parsedSourceTypeId : null;
    const ownerPaymentValue = Math.max(0, Number(raw['ownerPaymentValue'] ?? raw['OwnerPaymentValue'] ?? 0));
    const ownerRentActualValue = Number(raw['ownerRentActualValue'] ?? raw['OwnerRentActualValue'] ?? 0);

    return {
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? ''),
      reservationCode: String(raw['reservationCode'] ?? raw['ReservationCode'] ?? ''),
      accountingPeriod: String(raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? ''),
      source: String(raw['source'] ?? raw['Source'] ?? ''),
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? ''),
      sourceTypeId,
      sourceId: String(raw['sourceId'] ?? raw['SourceId'] ?? '').trim() || null,
      sourceLinkable: Boolean(raw['sourceLinkable'] ?? raw['SourceLinkable'] ?? false),
      activityType: String(raw['activityType'] ?? raw['ActivityType'] ?? ''),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0) || null,
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim() || null,
      reservationId: String(raw['reservationId'] ?? raw['ReservationId'] ?? '').trim() || null,
      transactionDate: String(raw['transactionDate'] ?? raw['TransactionDate'] ?? ''),
      expectedIncome: String(raw['expectedIncome'] ?? raw['ExpectedIncome'] ?? ''),
      rentPlus4000: String(raw['rentPlus4000'] ?? raw['RentPlus4000'] ?? ''),
      ownerRent: String(raw['ownerRent'] ?? raw['OwnerRent'] ?? ''),
      ownerRentActual: this.formatter.currencyUsd(ownerRentActualValue),
      securityDeposit: String(raw['securityDeposit'] ?? raw['SecurityDeposit'] ?? ''),
      sdw: String(raw['sdw'] ?? raw['Sdw'] ?? raw['SDW'] ?? ''),
      fee: String(raw['fee'] ?? raw['Fee'] ?? ''),
      payment: String(raw['payment'] ?? raw['Payment'] ?? ''),
      prePayment: String(raw['prePayment'] ?? raw['PrePayment'] ?? ''),
      unPaid: String(raw['unPaid'] ?? raw['UnPaid'] ?? ''),
      ownerUnrec: String(raw['ownerUnrec'] ?? raw['OwnerUnrec'] ?? ''),
      ownerExpense: String(raw['ownerExpense'] ?? raw['OwnerExpense'] ?? ''),
      ownerPayment: this.formatter.currencyUsd(ownerPaymentValue),
      expectedIncomeValue: Number(raw['expectedIncomeValue'] ?? raw['ExpectedIncomeValue'] ?? 0),
      rentPlus4000Value: Number(raw['rentPlus4000Value'] ?? raw['RentPlus4000Value'] ?? 0),
      ownerRentValue: Number(raw['ownerRentValue'] ?? raw['OwnerRentValue'] ?? 0),
      ownerRentActualValue,
      securityDepositValue: Number(raw['securityDepositValue'] ?? raw['SecurityDepositValue'] ?? 0),
      sdwValue: Number(raw['sdwValue'] ?? raw['SdwValue'] ?? raw['SDWValue'] ?? 0),
      feeValue: Number(raw['feeValue'] ?? raw['FeeValue'] ?? 0),
      paymentValue: Number(raw['paymentValue'] ?? raw['PaymentValue'] ?? 0),
      prePaymentValue: Number(raw['prePaymentValue'] ?? raw['PrePaymentValue'] ?? 0),
      unPaidValue: Number(raw['unPaidValue'] ?? raw['UnPaidValue'] ?? 0),
      ownerUnrecValue: Number(raw['ownerUnrecValue'] ?? raw['OwnerUnrecValue'] ?? 0),
      ownerExpenseValue: Number(raw['ownerExpenseValue'] ?? raw['OwnerExpenseValue'] ?? 0),
      ownerPaymentValue,
      sortDateValue: Number(raw['sortDateValue'] ?? raw['SortDateValue'] ?? 0),
      journalEntryId: String(raw['journalEntryId'] ?? raw['JournalEntryId'] ?? '').trim() || undefined,
      journalEntryLineId: String(raw['journalEntryLineId'] ?? raw['JournalEntryLineId'] ?? '').trim() || undefined
    };
  }

  mapTransferReportResponse(raw: Record<string, unknown>): TransferReportResponse {
    const rowsRaw = raw['rows'] ?? raw['Rows'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapTransferReportRow(row as Record<string, unknown>))
      : [];

    return { rows };
  }

  mapTransferReportRow(raw: Record<string, unknown>): TransferReportRowDisplay {
    const sourceTypeRaw = raw['sourceTypeId'] ?? raw['SourceTypeId'];
    const parsedSourceTypeId = sourceTypeRaw == null || sourceTypeRaw === '' ? null : Number(sourceTypeRaw);
    const sourceTypeId = parsedSourceTypeId != null && Number.isFinite(parsedSourceTypeId) ? parsedSourceTypeId : null;
    const ownerRentValue = Number(raw['ownerRentValue'] ?? raw['OwnerRentValue'] ?? 0);
    const ownerRentActualValue = Number(raw['ownerRentActualValue'] ?? raw['OwnerRentActualValue'] ?? 0);
    const businessValue = Number(raw['businessValue'] ?? raw['BusinessValue'] ?? (
      Number(raw['expectedIncomeValue'] ?? raw['ExpectedIncomeValue'] ?? 0)
      - ownerRentActualValue
      - Number(raw['securityDepositValue'] ?? raw['SecurityDepositValue'] ?? 0)
      - Number(raw['sdwValue'] ?? raw['SdwValue'] ?? raw['SDWValue'] ?? 0)
    ));
    const expectedIncomeValue = Number(raw['expectedIncomeValue'] ?? raw['ExpectedIncomeValue'] ?? 0);
    const securityDepositValue = Number(raw['securityDepositValue'] ?? raw['SecurityDepositValue'] ?? 0);
    const sdwValue = Number(raw['sdwValue'] ?? raw['SdwValue'] ?? raw['SDWValue'] ?? 0);
    const balanceValue = Math.round((
      expectedIncomeValue - ownerRentActualValue - securityDepositValue - sdwValue - businessValue
      + Number.EPSILON
    ) * 100) / 100;

    return {
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? ''),
      reservationCode: String(raw['reservationCode'] ?? raw['ReservationCode'] ?? ''),
      accountingPeriod: String(raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? ''),
      source: String(raw['source'] ?? raw['Source'] ?? ''),
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? ''),
      sourceTypeId,
      sourceId: String(raw['sourceId'] ?? raw['SourceId'] ?? '').trim() || null,
      sourceLinkable: Boolean(raw['sourceLinkable'] ?? raw['SourceLinkable'] ?? false),
      activityType: String(raw['activityType'] ?? raw['ActivityType'] ?? ''),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0) || null,
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim() || null,
      reservationId: String(raw['reservationId'] ?? raw['ReservationId'] ?? '').trim() || null,
      transactionDate: String(raw['transactionDate'] ?? raw['TransactionDate'] ?? ''),
      expectedIncome: String(raw['expectedIncome'] ?? raw['ExpectedIncome'] ?? ''),
      rentPlus4000: String(raw['rentPlus4000'] ?? raw['RentPlus4000'] ?? ''),
      ownerRent: String(raw['ownerRent'] ?? raw['OwnerRent'] ?? ''),
      ownerRentActual: String(raw['ownerRentActual'] ?? raw['OwnerRentActual'] ?? this.formatter.currencyUsd(ownerRentActualValue)),
      business: String(raw['business'] ?? raw['Business'] ?? this.formatter.currencyUsd(businessValue)),
      securityDeposit: String(raw['securityDeposit'] ?? raw['SecurityDeposit'] ?? ''),
      sdw: String(raw['sdw'] ?? raw['Sdw'] ?? raw['SDW'] ?? ''),
      fee: String(raw['fee'] ?? raw['Fee'] ?? ''),
      balance: this.formatter.currencyUsd(balanceValue),
      balanceIsAlert: balanceValue !== 0,
      expectedIncomeValue,
      rentPlus4000Value: Number(raw['rentPlus4000Value'] ?? raw['RentPlus4000Value'] ?? 0),
      ownerRentValue,
      ownerRentActualValue,
      businessValue,
      securityDepositValue,
      sdwValue,
      feeValue: Number(raw['feeValue'] ?? raw['FeeValue'] ?? 0),
      balanceValue,
      sortDateValue: Number(raw['sortDateValue'] ?? raw['SortDateValue'] ?? 0),
      journalEntryId: String(raw['journalEntryId'] ?? raw['JournalEntryId'] ?? '').trim() || undefined,
      journalEntryLineId: String(raw['journalEntryLineId'] ?? raw['JournalEntryLineId'] ?? '').trim() || undefined
    };
  }

resolveJournalEntryLineSourceDisplay(
    line: JournalEntryLineSearchResponse,
    sourceTypes?: { value: number; label: string }[]
  ): string {
    if (line.sourceTypeId === SourceType.InvoicePayment) {
      const invoiceCodeFromMemo = this.tryParseInvoiceCodeFromJournalEntryLineMemo(line.memo);
      if (invoiceCodeFromMemo) {
        return invoiceCodeFromMemo;
      }
    }

    const sourceCode = (line.sourceCode || '').trim();
    if (sourceCode) {
      return sourceCode;
    }

    if (line.sourceTypeId === SourceType.Reservation) {
      const reservationCode = (line.reservationCode || '').trim();
      if (reservationCode) {
        return reservationCode;
      }
    }

    return getSourceTypeLabel(line.sourceTypeId, sourceTypes);
  }

  private tryParseInvoiceCodeFromJournalEntryLineMemo(memo: string | null | undefined): string | null {
    const normalized = (memo || '').trim();
    if (!normalized) {
      return null;
    }

    const match = normalized.match(/^(R-\d+(?:-\d+)*):/i);
    return match?.[1]?.trim() || null;
  }

  mapJournalEntryLineListDisplay(
    lines: JournalEntryLineSearchResponse[],
    chartOfAccounts?: ChartOfAccountResponse[],
    sourceTypes?: { value: number; label: string }[],
    displayNewestFirst = false,
    preserveSourceOrder = false
  ): JournalEntryLineListDisplay[] {
    const sourceLines = lines ?? [];

    if (preserveSourceOrder) {
      return sourceLines.map(line => this.buildJournalEntryLineListDisplayItem(
        line,
        chartOfAccounts,
        sourceTypes,
        0,
        false
      ));
    }

    const chronologicalLines = [...sourceLines].sort((left, right) =>
      this.compareJournalEntryLinesForListDisplay(left, right, false)
    );

    let runningBalance = 0;
    const mappedByLineId = new Map<string, JournalEntryLineListDisplay>();

    chronologicalLines.forEach(line => {
      runningBalance += (Number(line.debit) || 0) - (Number(line.credit) || 0);
      mappedByLineId.set(
        line.journalEntryLineId,
        this.buildJournalEntryLineListDisplayItem(line, chartOfAccounts, sourceTypes, runningBalance, true)
      );
    });

    const displayLines = [...sourceLines].sort((left, right) =>
      this.compareJournalEntryLinesForListDisplay(left, right, displayNewestFirst)
    );

    return displayLines
      .map(line => mappedByLineId.get(line.journalEntryLineId))
      .filter((line): line is JournalEntryLineListDisplay => !!line);
  }

  chartOfAccountOwnName(
    account: ChartOfAccountResponse | undefined,
    chartOfAccounts?: ChartOfAccountResponse[]
  ): string {
    const name = (account?.name || '').trim();
    if (!account?.isSubaccount || !account.subAccountId) {
      return name;
    }

    const parent = chartOfAccounts?.find(item =>
      item.accountId === account.subAccountId &&
      item.officeId === account.officeId
    );
    const parentName = (parent?.name || '').trim();
    const parentPrefix = parentName ? `${parentName}:` : '';
    if (parentPrefix && name.toLowerCase().startsWith(parentPrefix.toLowerCase())) {
      return name.slice(parentPrefix.length).trim();
    }

    return name;
  }

  buildJournalEntryLineListDisplayItem(
    line: JournalEntryLineSearchResponse,
    chartOfAccounts: ChartOfAccountResponse[] | undefined,
    sourceTypes: { value: number; label: string }[] | undefined,
    runningBalance: number,
    includeRunningBalance: boolean
  ): JournalEntryLineListDisplay {
    const rawTransactionDate = (line.transactionDate || '').trim();
    const lineMemo = (line.memo || '').trim();
    const journalEntryMemo = (line.journalEntryMemo || '').trim();
    const description = lineMemo || journalEntryMemo;
    const debitValue = Number(line.debit) || 0;
    const creditValue = Number(line.credit) || 0;
    const account = chartOfAccounts?.find(item =>
      item.accountId === line.chartOfAccountId &&
      item.officeId === line.officeId
    );
    const accountNo = (account?.accountNo || '').trim();
    const accountName = this.chartOfAccountOwnName(account, chartOfAccounts);
    const accountLabel = accountNo && accountName
      ? `${accountNo} ${accountName}`
      : accountNo || accountName || String(line.chartOfAccountId);

    return {
      journalEntryLineId: line.journalEntryLineId,
      journalEntryId: line.journalEntryId,
      officeId: line.officeId,
      transactionDate: this.formatter.formatDateString(rawTransactionDate),
      journalEntryCode: (line.journalEntryCode || '').trim(),
      checkNumber: (line.checkNumber || '').trim() || undefined,
      source: this.resolveJournalEntryLineSourceDisplay(line, sourceTypes),
      sourceTypeId: line.sourceTypeId ?? null,
      sourceId: line.sourceId ?? null,
      sourceLinkable: isJournalEntrySourceNavigable(line.sourceTypeId) && !!(line.sourceId || '').trim(),
      propertyId: line.propertyId ?? null,
      propertyCode: (line.propertyCode || '').trim(),
      reservationId: line.reservationId ?? null,
      reservationCode: (line.reservationCode || '').trim(),
      contactId: line.contactId ?? null,
      contactName: (line.contactName || '').trim(),
      chartOfAccountId: Number(line.chartOfAccountId) || 0,
      account: accountLabel,
      description,
      journalEntryMemo,
      debit: debitValue ? this.formatter.currency(debitValue) : '',
      credit: creditValue ? this.formatter.currency(creditValue) : '',
      balance: includeRunningBalance ? this.formatter.currency(runningBalance) : '',
      debitValue,
      creditValue,
      balanceValue: includeRunningBalance ? runningBalance : 0,
      postingStatusId: Number(line.postingStatusId ?? 0),
      journalEntryKindId: Number(line.journalEntryKindId ?? 0),
      perspectiveId: Number(line.perspectiveId ?? 2),
      perspective: getPerspectiveLabel(line.perspectiveId),
      depositId: line.depositId ?? null,
      paymentCode: line.paymentCode ?? null,
      depositCode: line.depositCode ?? null,
      transferCode: line.transferCode ?? null,
      isCleared: this.resolveIsClearedFlag(line.isCleared),
      clearedOn: line.clearedOn ?? null,
      isManual: isManualJournalEntry(line.sourceTypeId, line.journalEntryKindId),
      sortDateValue: Date.parse(line.journalEntryCreatedOn),
      transactionDateSortKey: rawTransactionDate,
      journalEntryCreatedOnSortKey: (line.journalEntryCreatedOn || '').trim(),
      lineCreatedOnSortKey: (line.createdOn || '').trim()
    };
  }

  compareJournalEntryLinesForListDisplay(
    left: JournalEntryLineSearchResponse,
    right: JournalEntryLineSearchResponse,
    newestFirst: boolean
  ): number {
    const direction = newestFirst ? -1 : 1;

    const transactionDateCompare = (left.transactionDate || '').trim().localeCompare((right.transactionDate || '').trim());
    if (transactionDateCompare !== 0) {
      return transactionDateCompare * direction;
    }

    const entryCreatedCompare = left.journalEntryCreatedOn.localeCompare(right.journalEntryCreatedOn);
    if (entryCreatedCompare !== 0) {
      return entryCreatedCompare * direction;
    }

    if (left.journalEntryId !== right.journalEntryId) {
      return left.journalEntryId.localeCompare(right.journalEntryId) * direction;
    }

    const lineCreatedCompare = left.createdOn.localeCompare(right.createdOn);
    if (lineCreatedCompare !== 0) {
      return lineCreatedCompare * direction;
    }

    return left.journalEntryLineId.localeCompare(right.journalEntryLineId) * direction;
  }

  mapJournalEntryLineDetailDisplay(
    lines: JournalEntryLineResponse[],
    chartOfAccounts?: ChartOfAccountResponse[],
    officeId?: number | null
  ): JournalEntryLineDetailDisplay[] {
    return (lines ?? []).map((line, index) => {
      const account = chartOfAccounts?.find(item =>
        item.accountId === line.chartOfAccountId &&
        (officeId == null || item.officeId === officeId)
      );
      const debitValue = Number(line.debit) || 0;
      const creditValue = Number(line.credit) || 0;

      const accountNo = (account?.accountNo || '').trim();
      const accountName = (account?.name || '').trim();
      const accountLabel = accountNo && accountName
        ? `${accountNo}:${accountName}`
        : accountNo || accountName || String(line.chartOfAccountId);

      return {
        lineNo: index + 1,
        journalEntryLineId: line.journalEntryLineId,
        chartOfAccountId: line.chartOfAccountId,
        account: accountLabel,
        perspective: getPerspectiveLabel(line.perspectiveId),
        propertyCode: (line.propertyCode || '').trim(),
        reservationCode: (line.reservationCode || '').trim(),
        contactName: (line.contactName || '').trim(),
        memo: line.memo || '',
        debit: debitValue ? this.formatter.currency(debitValue) : '',
        credit: creditValue ? this.formatter.currency(creditValue) : '',
        debitValue,
        creditValue
      };
    });
  }

  mapInvoiceResponse(raw: Record<string, unknown>): InvoiceResponse {
    const base = raw as unknown as InvoiceResponse;
    const invoiceDate =
      this.utility.coerceCalendarDateStringFromApi(raw['invoiceDate'] ?? raw['InvoiceDate'] ?? base.invoiceDate) ??
      base.invoiceDate ??
      '';
    const dueDate =
      this.utility.coerceCalendarDateStringFromApi(raw['dueDate'] ?? raw['DueDate'] ?? base.dueDate) ??
      invoiceDate;
    const accountingPeriod =
      this.utility.coerceCalendarDateStringFromApi(
        raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? base.accountingPeriod
      ) ?? this.firstDayOfMonthCalendarDate(invoiceDate);
    const createdOn =
      this.utility.coerceDateTimeOffsetStringFromApi(raw['createdOn'] ?? raw['CreatedOn'] ?? base.createdOn) ??
      base.createdOn ??
      '';
    const modifiedOn =
      this.utility.coerceDateTimeOffsetStringFromApi(raw['modifiedOn'] ?? raw['ModifiedOn'] ?? base.modifiedOn) ??
      base.modifiedOn ??
      '';
    const invoicePeriod = String(raw['invoicePeriod'] ?? raw['InvoicePeriod'] ?? base.invoicePeriod ?? '');
    const journalEntryIdRaw = raw['journalEntryId'] ?? raw['JournalEntryId'] ?? base.journalEntryId;
    const journalEntryId = journalEntryIdRaw == null || String(journalEntryIdRaw).trim().length === 0
      ? null
      : String(journalEntryIdRaw).trim();
    const { startDate, endDate } = this.utility.invoicePeriodStartEnd(
      invoicePeriod,
      base.startDate,
      base.endDate
    );

    const rawLedgerLines = raw['ledgerLines'] ?? raw['LedgerLines'] ?? base.ledgerLines;
    const ledgerLines = (Array.isArray(rawLedgerLines) ? rawLedgerLines : [])
      .map(line => this.normalizeLedgerLineResponse(line));

    return {
      ...base,
      invoiceDate,
      dueDate,
      accountingPeriod,
      invoicePeriod: invoicePeriod || base.invoicePeriod,
      journalEntryId,
      postingStatusId: this.mapOptionalPostingStatusId(raw, base.postingStatusId),
      startDate,
      endDate,
      createdOn,
      modifiedOn,
      ledgerLines,
      tenantName: String(raw['tenantName'] ?? raw['TenantName'] ?? base.tenantName ?? '').trim() || null,
      billedId: (raw['billedId'] ?? raw['BilledId'] ?? base.billedId) as number | null | undefined,
      billedIgnore: (raw['billedIgnore'] ?? raw['BilledIgnore'] ?? base.billedIgnore) as boolean | null | undefined,
      billedDaysStayed: (raw['billedDaysStayed'] ?? raw['BilledDaysStayed'] ?? base.billedDaysStayed) as number | null | undefined,
      billedDaysBilled: (raw['billedDaysBilled'] ?? raw['BilledDaysBilled'] ?? base.billedDaysBilled) as number | null | undefined,
      billedMonthStart:
        this.utility.coerceCalendarDateStringFromApi(raw['billedMonthStart'] ?? raw['BilledMonthStart']) ??
        base.billedMonthStart ??
        null,
      billedMonthEnd:
        this.utility.coerceCalendarDateStringFromApi(raw['billedMonthEnd'] ?? raw['BilledMonthEnd']) ??
        base.billedMonthEnd ??
        null,
      billedPeriodStart:
        this.utility.coerceCalendarDateStringFromApi(raw['billedPeriodStart'] ?? raw['BilledPeriodStart']) ??
        base.billedPeriodStart ??
        null,
      billedPeriodEnd:
        this.utility.coerceCalendarDateStringFromApi(raw['billedPeriodEnd'] ?? raw['BilledPeriodEnd']) ??
        base.billedPeriodEnd ??
        null,
      billedStartDate:
        this.utility.coerceCalendarDateStringFromApi(raw['billedStartDate'] ?? raw['BilledStartDate']) ??
        base.billedStartDate ??
        null,
      billedEndDate:
        this.utility.coerceCalendarDateStringFromApi(raw['billedEndDate'] ?? raw['BilledEndDate']) ??
        base.billedEndDate ??
        null,
      billedRentalFeeLines: (raw['billedRentalFeeLines'] ?? raw['BilledRentalFeeLines'] ?? base.billedRentalFeeLines) as string | null | undefined,
      referralBillCreated: raw['referralBillCreated'] === true || raw['ReferralBillCreated'] === true,
      referralVendorCreated: raw['referralVendorCreated'] === true || raw['ReferralVendorCreated'] === true
    };
  }

  mapPreBillingInvoiceToCreateRequest(invoice: InvoiceResponse, organizationId: string): InvoiceRequest {
    const ledgerLines = (invoice.ledgerLines ?? []).map((line, index) => ({
      lineNumber: line.lineNumber > 0 ? line.lineNumber : index + 1,
      reservationId: line.reservationId ?? invoice.reservationId ?? null,
      costCodeId: line.costCodeId,
      transactionTypeId: line.transactionTypeId,
      amount: Number(line.amount) || 0,
      description: line.description || '',
      quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 1,
      unitId: line.unitId ?? 0,
      rate: line.rate ?? null,
      ledgerLineDate: line.ledgerLineDate || invoice.invoiceDate
    }));

    return {
      organizationId,
      officeId: invoice.officeId,
      officeName: invoice.officeName,
      invoiceCode: invoice.invoiceCode,
      reservationId: invoice.reservationId ?? null,
      reservationCode: invoice.reservationCode ?? null,
      propertyId: invoice.propertyId ?? null,
      propertyCode: invoice.propertyCode ?? null,
      contactId: invoice.contactId ?? null,
      contactName: invoice.contactName ?? null,
      responsibleParty: invoice.responsibleParty ?? invoice.contactName ?? null,
      startDate: invoice.startDate,
      endDate: invoice.endDate,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      accountingPeriod: invoice.accountingPeriod,
      invoicePeriod: invoice.invoicePeriod,
      totalAmount: Number(invoice.totalAmount) || 0,
      paidAmount: 0,
      notes: invoice.notes ?? null,
      invoiceKindId: invoice.invoiceKindId ?? InvoiceKind.Standard,
      isActive: true,
      ledgerLines
    };
  }

normalizeLedgerLineResponse(line: unknown): LedgerLineResponse {
    const raw = (line ?? {}) as Record<string, unknown>;
    const costCodeId = Number(raw['costCodeId'] ?? raw['CostCodeId'] ?? 0);
    const transactionTypeId = Number(raw['transactionTypeId'] ?? raw['TransactionTypeId'] ?? 0);
    return {
      ledgerLineId: String(raw['ledgerLineId'] ?? raw['LedgerLineId'] ?? ''),
      invoiceId: String(raw['invoiceId'] ?? raw['InvoiceId'] ?? ''),
      lineNumber: Number(raw['lineNumber'] ?? raw['LineNumber'] ?? 0),
      reservationId: (raw['reservationId'] ?? raw['ReservationId'] ?? null) as string | null,
      costCodeId: Number.isFinite(costCodeId) ? costCodeId : 0,
      transactionTypeId: Number.isFinite(transactionTypeId) ? transactionTypeId : 0,
      amount: Number(raw['amount'] ?? raw['Amount'] ?? 0),
      foreignAmount: (raw['foreignAmount'] ?? raw['ForeignAmount']) == null ? null : Number(raw['foreignAmount'] ?? raw['ForeignAmount']),
      description: String(raw['description'] ?? raw['Description'] ?? ''),
      quantity: Number(raw['quantity'] ?? raw['Quantity'] ?? 1) || 1,
      unitId: Number(raw['unitId'] ?? raw['UnitId'] ?? 0) || 0,
      rate: (raw['rate'] ?? raw['Rate']) == null ? null : Number(raw['rate'] ?? raw['Rate']),
      foreignRate: (raw['foreignRate'] ?? raw['ForeignRate']) == null ? null : Number(raw['foreignRate'] ?? raw['ForeignRate']),
      ledgerLineDate: this.utility.coerceCalendarDateStringFromApi(
        raw['ledgerLineDate'] ?? raw['LedgerLineDate']
      ) ?? String(raw['ledgerLineDate'] ?? raw['LedgerLineDate'] ?? ''),
      paymentId: String(raw['paymentId'] ?? raw['PaymentId'] ?? '').trim() || null
    };
  }

  /** First calendar day of the month for `YYYY-MM-DD` (or `YYYY-MM` prefix). */
firstDayOfMonthCalendarDate(calendarDate: string): string {
    const match = /^(\d{4})-(\d{2})/.exec(calendarDate.trim());
    if (!match) {
      return calendarDate;
    }
    return `${match[1]}-${match[2]}-01`;
  }

mapOptionalJournalEntryId(raw: Record<string, unknown>, base?: string | null): string | null {
    const rawVal = raw['journalEntryId'] ?? raw['JournalEntryId'] ?? base;
    if (rawVal == null || String(rawVal).trim().length === 0) {
      return null;
    }
    return String(rawVal).trim();
  }

mapOptionalPostingStatusId(raw: Record<string, unknown>, base?: number | null): number | null {
    const rawVal = raw['postingStatusId'] ?? raw['PostingStatusId'] ?? base;
    if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') {
      return null;
    }
    const parsed = Number(rawVal);
    return Number.isFinite(parsed) ? parsed : null;
  }

  mapLedgerLines(ledgerLines: LedgerLineResponse[], costCodes?: CostCodesResponse[]): LedgerLineListDisplay[] {
    return ledgerLines.map<LedgerLineListDisplay>((line: LedgerLineResponse) => {
      const costCodeId = line.costCodeId ?? null;
      let matchingCostCode: CostCodesResponse | undefined = undefined;
      // Type comes from cost code; API join returns the same value when loaded from Invoice_Get.
      let transactionTypeId: number | undefined = line.transactionTypeId;
      
      if (costCodeId !== null && costCodes && costCodes.length > 0) {
        matchingCostCode = costCodes.find(c => c.costCodeId === costCodeId);
        
        if (matchingCostCode) {
          transactionTypeId = matchingCostCode.transactionTypeId;
        }
      }
      
      const transactionTypeLabel = transactionTypeId !== undefined && transactionTypeId !== null
        ? this.terminologyService.applyDepositTerms(getTransactionType(transactionTypeId), matchingCostCode?.officeId ?? null)
        : '';
      
      const rowColor = transactionTypeId !== undefined && transactionTypeId !== null && transactionTypeId === TransactionType.Payment ? 'var(--color-success-surface)' : undefined;
      
      return {
        ledgerLineId: line.ledgerLineId,
        lineNumber: line.lineNumber,
        costCodeId: costCodeId,
        costCode: matchingCostCode
          ? this.utility.getCostCodeDropdownLabel(matchingCostCode)
          : this.utility.getCostCodeDropdownLabel(null, costCodeId ?? undefined),
        transactionTypeId,
        transactionType: transactionTypeLabel,
        description: line.description || '',
        amount: line.amount,
        quantity: line.quantity ?? 1,
        unitId: line.unitId ?? 0,
        rate: line.rate ?? null,
        foreignAmount: line.foreignAmount ?? null,
        foreignRate: line.foreignRate ?? null,
        ledgerLineDate: line.ledgerLineDate,
        paymentId: line.paymentId ?? null,
        isNew: false,
        rowColor: rowColor
      };
    });
  }
  //#endregion

  //#region Document and Email Mapping
  mapDocuments(documents: DocumentResponse[]): DocumentListDisplay[] {
    return documents.map<DocumentListDisplay>((doc: DocumentResponse) => {
      // Convert documentTypeId (number) to DocumentType enum, then get the user-friendly label
      const documentType = doc.documentTypeId as DocumentType;
      const documentTypeName = getDocumentTypeLabel(documentType);
      const formattedCreatedOn = this.formatter.formatDateTimeString(doc.createdOn);
      const canView = this.isViewableInBrowser(doc.contentType, doc.fileExtension);
      
      return {
        ...doc,
        documentTypeName: documentTypeName,
        createdOn: formattedCreatedOn,
        canView: canView,
       };
    });
  }

  mapEmailHtml(emailHtml: Partial<EmailHtmlResponse> | null | undefined): EmailHtmlResponse {
    return {
      organizationId: emailHtml?.organizationId ?? '',
      officeId: emailHtml?.officeId ?? null,
      welcomeLetter: emailHtml?.welcomeLetter ?? '',
      departureLetter: emailHtml?.departureLetter ?? '',
      corporateLetter: emailHtml?.corporateLetter ?? '',
      lease: emailHtml?.lease ?? '',
      corporateLease: emailHtml?.corporateLease ?? '',
      invoice: emailHtml?.invoice ?? '',
      corporateInvoice: emailHtml?.corporateInvoice ?? '',
      tenantInvoice: emailHtml?.tenantInvoice ?? '',
      ownerStatement: emailHtml?.ownerStatement ?? '',
      schedules: emailHtml?.schedules ?? '',
      missingReceipts: emailHtml?.missingReceipts ?? '',
      billReport: emailHtml?.billReport ?? '',
      billing: emailHtml?.billing ?? '',
      letterSubject: emailHtml?.letterSubject ?? '',
      departureSubject: emailHtml?.departureSubject ?? '',
      leaseSubject: emailHtml?.leaseSubject ?? '',
      invoiceSubject: emailHtml?.invoiceSubject ?? '',
      ownerStatementSubject: emailHtml?.ownerStatementSubject ?? '',
      scheduleSubject: emailHtml?.scheduleSubject ?? '',
      missingReceiptsSubject: emailHtml?.missingReceiptsSubject ?? '',
      billReportSubject: emailHtml?.billReportSubject ?? '',
      createdOn: emailHtml?.createdOn ?? '',
      modifiedOn: emailHtml?.modifiedOn
    };
  }

  mapEmailListDisplays(emails: EmailResponse | EmailResponse[] | null | undefined): EmailListDisplay[] {
    if (!emails) {
      return [];
    }

    const emailArray = Array.isArray(emails) ? emails : [emails];
    return emailArray.map<EmailListDisplay>((email: EmailResponse) => ({
      // Treat attachmentPath as the linked document identifier/path.
      // Rows without attachments cannot open a document preview.
      emailId: email?.emailId ?? '',
      officeId: String(email?.officeId ?? ''),
      propertyId: email?.propertyId ?? undefined,
      propertyCode: email?.propertyCode ?? '',
      reservationId: email?.reservationId ?? undefined,
      reservationCode: email?.reservationCode ?? '',
      officeName: email?.officeName ?? '',
      emailTypeName: getEmailType(Number(email?.emailTypeId ?? 0)),
      toEmail: this.getPrimaryRecipientEmail(email?.toRecipients, email?.toEmail),
      toName: this.getPrimaryRecipientName(email?.toRecipients, email?.toName),
      fromEmail: email?.fromRecipient?.email ?? email?.fromEmail ?? '',
      fromName: email?.fromRecipient?.name ?? email?.fromName ?? '',
      subject: email?.subject ?? '',
      attachmentName: email?.attachmentName ?? '',
      attachmentPath: email?.attachmentPath || email?.documentId || email?.attachmentDocumentId || '',
      documentId: email?.documentId ?? email?.attachmentDocumentId ?? undefined,
      emailTypeId: Number(email?.emailTypeId ?? 0),
      documentTypeId:
        email?.documentTypeId !== undefined && email?.documentTypeId !== null
          ? Number(email.documentTypeId)
          : undefined,
      // Eye/View opens the sent email record (not the attachment). Always allow when we have an id.
      canView: !!String(email?.emailId ?? '').trim(),
      createdOn: this.formatter.formatDateTimeString(email?.createdOn) || (email?.createdOn ?? '')
    }));
  }

  getPrimaryRecipientEmail(recipients: EmailAddress[] | null | undefined, fallback: string = ''): string {
    if (Array.isArray(recipients) && recipients.length > 0) {
      const first = recipients[0];
      return first?.email ?? fallback ?? '';
    }

    return fallback ?? '';
  }

  getPrimaryRecipientName(recipients: EmailAddress[] | null | undefined, fallback: string = ''): string {
    if (Array.isArray(recipients) && recipients.length > 0) {
      const first = recipients[0];
      return first?.name ?? fallback ?? '';
    }

    return fallback ?? '';
  }

  mapEmailOfficeNames(emails: EmailListDisplay[], offices: OfficeResponse[]): EmailListDisplay[] {
    if (!emails || emails.length === 0 || !offices || offices.length === 0) {
      return emails || [];
    }

    const officeNameById = new Map<string, string>(
      offices.map(office => [office.officeId.toString(), office.name])
    );

    return emails.map(email => ({
      ...email,
      officeName: officeNameById.get(email.officeId) || email.officeName || ''
    }));
  }

  mapAlertListDisplays(alerts: AlertResponse | AlertResponse[] | null | undefined): AlertListDisplay[] {
    if (!alerts) {
      return [];
    }
    const alertArray = Array.isArray(alerts) ? alerts : [alerts];
    return alertArray.map<AlertListDisplay>((alert: AlertResponse) => ({
      alertId: alert?.alertId ?? '',
      officeId: String(alert?.officeId ?? ''),
      propertyId: alert?.propertyId ?? undefined,
      propertyCode: alert?.propertyCode ?? '',
      reservationId: alert?.reservationId ?? undefined,
      reservationCode: alert?.reservationCode ?? '',
      ticketId: alert?.ticketId ?? undefined,
      officeName: alert?.officeName ?? '',
      toEmail: this.getPrimaryRecipientEmail(alert?.toRecipients, alert?.toEmail),
      toName: this.getPrimaryRecipientName(alert?.toRecipients, alert?.toName),
      fromEmail: alert?.fromRecipient?.email ?? alert?.fromEmail ?? '',
      fromName: alert?.fromRecipient?.name ?? alert?.fromName ?? '',
      subject: alert?.subject ?? '',
      emailTypeId: Number(alert?.emailTypeId ?? 0),
      startDate: this.formatter.formatDateString(alert?.startDate) || (alert?.startDate ?? ''),
      endDate: this.formatter.formatDateString(alert?.endDate) || (alert?.endDate ?? ''),
      nextAlertDate: this.formatter.formatDateString(alert?.nextAlertDate) || (alert?.nextAlertDate ?? ''),
      frequencyId: Number(alert?.frequencyId ?? 0),
      frequencyLabel: getFrequency(Number(alert?.frequencyId ?? 0)),
      lastNotifiedDate: this.formatter.formatDateString(alert?.sentOn) || (alert?.sentOn ?? ''),
      isActive: alert?.isActive !== false,
      createdOn: this.formatter.formatDateString(alert?.createdOn) || (alert?.createdOn ?? '')
    }));
  }

  mapAlertOfficeNames(alerts: AlertListDisplay[], offices: OfficeResponse[]): AlertListDisplay[] {
    if (!alerts || alerts.length === 0 || !offices || offices.length === 0) {
      return alerts || [];
    }
    const officeNameById = new Map<string, string>(
      offices.map(office => [office.officeId.toString(), office.name])
    );
    return alerts.map(alert => ({
      ...alert,
      officeName: officeNameById.get(alert.officeId) || alert.officeName || ''
    }));
  }

  //#endregion

  //#region Ticket Mapping
  mapTicketToDisplay(ticket: TicketResponse, ticketStateTypeOptions: string[]): TicketListDisplay {
    return {
      ...ticket,
      ticketCode: ticket.ticketCode || '',
      created: this.formatter.formatDateString(ticket.createdOn) || '',
      modified: this.formatter.formatDateString(ticket.modifiedOn) || '',
      propertyCode: ticket.propertyCode || '',
      reservationCode: ticket.reservationCode || '',
      assigneeName: ticket.assigneeName || ticket.assignee || '',
      agentName: ticket.agentName || ticket.agent || '',
      title: ticket.title || '',
      propertyId: ticket.propertyId || '',
      reservationId: ticket.reservationId || '',
      description: ticket.description || '',
      stepsToReproduce: ticket.stepsToReproduce ?? null,
      isActive: ticket.isActive,
      ticketStateTypeText: this.mapTicketStateDropdownCell(getTicketStateType(ticket.ticketStateTypeId), ticketStateTypeOptions)
    } as TicketListDisplay;
  }

  mapTicketStateDropdownCell(label: string, ticketStateTypeOptions: string[]): TicketStateDropdownCell {
    const normalizedLabel = label || '';
    return {
      value: normalizedLabel,
      isOverridable: true,
      options: ticketStateTypeOptions,
      panelClass: ['datatable-dropdown-panel', 'datatable-dropdown-panel-open-left'],
      toString: () => normalizedLabel
    };
  }

  /** Mobile RentAll tickets have no assignee, so Super Admins and the default admin login are left out unless the ticket already has one. */
  mapMobileTicketAssigneeOptions(users: { userId?: string | null; firstName?: string | null; lastName?: string | null; email?: string | null; isActive?: boolean; userGroups?: string[]; officeAccess?: number[] }[], officeId: number | null, currentAssigneeId: string | null = null): MobileListFieldOption[] {
    const scopedOfficeId = officeId && officeId > 0 ? officeId : null;
    const options = (users || []).filter(user => {
      if (!user.isActive) {
        return false;
      }
      if (!canBeAssignedTicket(user, false) && user.userId !== currentAssigneeId) {
        return false;
      }
      if (scopedOfficeId == null) {
        return true;
      }
      return (user.officeAccess || []).map(accessId => Number(accessId)).filter(accessId => !isNaN(accessId)).includes(scopedOfficeId);
    }).map(user => ({
      value: String(user.userId || '').trim(),
      label: `${user.firstName || ''} ${user.lastName || ''}`.trim() || String(user.email || '').trim(),
      isStaff: !hasCompanyRole(user.userGroups)
    })).filter(option => !!option.value && !!option.label).sort((a, b) => Number(a.isStaff) - Number(b.isStaff) || a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
      .map((option, index, sorted) => ({ value: option.value, label: option.label, startsGroup: option.isStaff && index > 0 && !sorted[index - 1].isStaff }));
    return [{ value: '', label: 'Unassigned' }, ...options];
  }

  mapMobileTicketAgentOptions(agents: AgentResponse[], officeId: number | null): MobileListFieldOption[] {
    const options = this.mapMobileReservationAgentOptions(filterAgentsByOffice(agents, officeId, { activeOnly: true }));
    return [{ value: '', label: this.terminologyService.replaceAgent('Select Agent', officeId) }, ...options];
  }

  mapMobileTicketOfficeOptions(offices: { officeId: number; name?: string | null }[]): MobileListFieldOption[] {
    return (offices || [])
      .map(office => ({ value: String(office.officeId), label: String(office.name || '').trim() }))
      .filter(option => !!option.value && !!option.label)
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }));
  }

  mapMobileTicketPropertyOptions(properties: { propertyId: string; propertyCode?: string | null }[]): MobileListFieldOption[] {
    return [{ value: RECEIPT_COMPANY_PROPERTY_ID, label: 'Company' }, ...(properties || [])
      .filter(property => !isReceiptCompanyPropertyId(property.propertyId))
      .map(property => ({ value: property.propertyId, label: String(property.propertyCode || property.propertyId).trim() }))
      .filter(option => !!option.value && !!option.label)
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }))];
  }

  mapMobileTicketReservationOptions(
    reservations: ReservationCodeResponse[],
    contacts: ContactResponse[] = []
  ): MobileListFieldOption[] {
    return [{ value: '', label: 'None' }, ...(reservations || [])
      .map(reservation => ({
        value: String(reservation.reservationId || '').trim(),
        label: this.utility.getReservationDropdownLabel(
          reservation,
          contacts.find(contact => contact.contactId === reservation.contactId) ?? null
        )
      }))
      .filter(option => !!option.value && !!option.label)
      .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }))];
  }

  mapMobileTicketNoteDisplays(notes: TicketResponse['notes']): MobileTicketNoteDisplay[] {
    return (notes || []).filter(note => !!String(note.note || '').trim()).map(note => ({
      author: String(note.createdByName || note.modifiedByName || note.createdBy || note.modifiedBy || '').trim() || 'Unknown',
      createdOn: this.formatter.formatDateTimeString(note.createdOn) || '',
      createdOnRaw: String(note.createdOn || ''),
      note: String(note.note || '').trim()
    })).sort((a, b) => (Date.parse(b.createdOnRaw) || 0) - (Date.parse(a.createdOnRaw) || 0)).map(({ createdOnRaw, ...display }) => display);
  }

  mapMobileTicketDetailFields(ticket: TicketResponse, lookups: {
    assignees?: MobileListFieldOption[];
    agents?: MobileListFieldOption[];
    offices?: MobileListFieldOption[];
    properties?: MobileListFieldOption[];
    reservations?: MobileListFieldOption[];
  } = {}): MobileListField[] {
    const fields: MobileListField[] = [];
    const yesNo = this.mapMobileYesNoOptions();
    const assigneeOptions = this.mergeMobileIdOption(lookups.assignees || [{ value: '', label: 'Unassigned' }], ticket.assigneeId, ticket.assigneeName || ticket.assignee);
    const agentLabel = this.terminologyService.labelFor('Agent', ticket.officeId ?? null);
    const agentOptions = this.mergeMobileIdOption(lookups.agents || [{ value: '', label: this.terminologyService.replaceAgent('Select Agent', ticket.officeId ?? null) }], ticket.agentId, ticket.agentName || ticket.agent);
    const officeOptions = this.mergeMobileIdOption(lookups.offices || [], String(ticket.officeId || ''), ticket.officeName);
    const propertyOptions = this.mergeMobileIdOption(
      lookups.properties || [{ value: RECEIPT_COMPANY_PROPERTY_ID, label: 'Company' }],
      ticket.propertyId,
      isReceiptCompanyPropertyId(ticket.propertyId) ? 'Company' : ticket.propertyCode
    );
    const reservationOptions = this.mergeMobileIdOption(lookups.reservations || [{ value: '', label: 'None' }], ticket.reservationId, ticket.reservationCode);
    this.addMobileDetailField(fields, 'ticketCode', 'Ticket Code', ticket.ticketCode, undefined, false, true);
    this.addMobileDetailField(fields, 'officeId', 'Office', String(ticket.officeId || ''), officeOptions);
    this.addMobileDetailField(fields, 'propertyId', 'Property', ticket.propertyId, propertyOptions);
    this.addMobileDetailField(fields, 'reservationId', 'Reservation', ticket.reservationId, reservationOptions);
    this.addMobileDetailField(fields, 'modifiedOn', 'Last Modified', this.formatter.formatDateString(ticket.modifiedOn || ''), undefined, false, true);
    this.addMobileDetailField(fields, 'ticketStateTypeId', 'Ticket Status', String(ticket.ticketStateTypeId ?? ''), this.mapNumberLabelOptions(getTicketStateTypes()));
    this.addMobileDetailField(fields, 'assigneeId', 'Assignee', ticket.assigneeId, assigneeOptions);
    this.addMobileDetailField(fields, 'agentId', agentLabel, ticket.agentId, agentOptions);
    this.addMobileDetailField(fields, 'isActive', 'Is Active', ticket.isActive ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'isForRentAll', 'For RentAll', ticket.isForRentAll ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'needPermissionToEnter', 'Need Permission to Enter', ticket.needPermissionToEnter ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'permissionGranted', 'Permission Granted', ticket.permissionGranted ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'ownerContacted', 'Owner Contacted', ticket.ownerContacted ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'confirmedWithTenant', 'Confirmed with Tenant', ticket.confirmedWithTenant ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'followedUpWithOwner', 'Followed Up with Owner', ticket.followedUpWithOwner ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'workOrderCompleted', 'Work Order Completed', ticket.workOrderCompleted ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'title', 'Title', ticket.title);
    this.addMobileDetailField(fields, 'description', 'Description', ticket.description);
    return fields;
  }

  mapMobileTicketDetailOverrides(ticket: TicketResponse, fields: MobileListField[], newNoteText = ''): Partial<TicketRequest> {
    const values = new Map(fields.map(field => [field.key, field.value]));
    const text = (key: string): string => String(values.get(key) ?? '').trim();
    const bool = (key: string, fallback: boolean): boolean => this.parseMobileDetailBool(text(key), fallback);
    const newNote = String(newNoteText || '').trim();
    const existingNotes: TicketNoteRequest[] = (ticket.notes || []).map(note => ({
      ticketNoteId: note.ticketNoteId,
      ticketId: note.ticketId,
      note: note.note
    }));
    const notes = newNote ? [...existingNotes, { ticketId: ticket.ticketId, note: newNote }] : existingNotes;
    const officeIdValue = Number(text('officeId'));
    return {
      officeId: Number.isFinite(officeIdValue) && officeIdValue > 0 ? officeIdValue : ticket.officeId,
      propertyId: text('propertyId') || null,
      reservationId: text('reservationId') || null,
      title: text('title') || ticket.title,
      description: text('description') || ticket.description,
      ticketStateTypeId: this.resolveLabeledId(text('ticketStateTypeId'), getTicketStateTypes(), ticket.ticketStateTypeId) ?? ticket.ticketStateTypeId,
      assigneeId: text('assigneeId') || null,
      agentId: text('agentId') || null,
      isActive: bool('isActive', !!ticket.isActive),
      isForRentAll: bool('isForRentAll', !!ticket.isForRentAll),
      needPermissionToEnter: bool('needPermissionToEnter', !!ticket.needPermissionToEnter),
      permissionGranted: bool('permissionGranted', !!ticket.permissionGranted),
      ownerContacted: bool('ownerContacted', !!ticket.ownerContacted),
      confirmedWithTenant: bool('confirmedWithTenant', !!ticket.confirmedWithTenant),
      followedUpWithOwner: bool('followedUpWithOwner', !!ticket.followedUpWithOwner),
      workOrderCompleted: bool('workOrderCompleted', !!ticket.workOrderCompleted),
      notes: notes.length > 0 ? notes : null
    };
  }

  getPropertyLeaseTypeListLabel(propertyLeaseTypeId: number): string {
    if (Number(propertyLeaseTypeId) === PropertyLeaseType.PropertyManagement) {
      return 'Management';
    }
    return getPropertyLeaseType(propertyLeaseTypeId);
  }

  mapMobilePropertyListRowDisplay(property: PropertyListDisplay & { propertyStatusText: string }): MobileListRow {
    return {
      id: property.propertyId || '',
      property: property.propertyCode || '',
      externalRefNo: property.externalRefNo || '',
      contact: property.contactName || '',
      status: property.propertyStatusText || '',
      beds: String(property.bedrooms ?? ''),
      baths: String(property.bathrooms ?? ''),
      accom: String(property.accommodates ?? ''),
      level: String(property.unitLevel ?? ''),
      sqft: String(property.squareFeet ?? ''),
      lease: this.getPropertyLeaseTypeListLabel(property.propertyLeaseTypeId),
      type: property.propertyType || '',
      rate: property.rateDisplay || ''
    };
  }

  /** Rent roll on mobile: one row per line; receiptId (not shown) is the existing bill a tap opens. */
  mapMobileRentRollDisplays(lines: RentRollMobileLine[]): MobileListRow[] {
    return lines.map((line, index) => ({
      id: String(index + 1),
      receiptId: line.receiptId || '',
      property: line.row.propertyCode || '',
      vendor: line.row.vendorName || '—',
      type: getReceiptType(line.row.receiptTypeId),
      billDate: this.formatter.formatDateString(line.billDate ?? undefined) || '—',
      dueDate: this.formatter.formatDateString(line.dueDate ?? undefined) || '—',
      monthly: this.mapMobileRentRollAmount(line.row.monthlyAmount, line.row.currencyId),
      total: this.mapMobileRentRollAmount(line.row.totalAmount, line.row.currencyId),
      billed: line.receiptId ? 'Billed' : ''
    }));
  }

  mapMobileRentRollAmount(value: number, currencyId: number | null | undefined): string {
    const numericValue = Number(value || 0);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      return '—';
    }
    return this.formatter.currencyWithSymbol(numericValue, Number(currencyId ?? Currency.Usd));
  }

  /** Property history on mobile: one row per reservation, newest arrival first. */
  mapMobilePropertyHistoryDisplays(reservations: ReservationListResponse[]): MobileListRow[] {
    return [...reservations]
      .sort((a, b) => String(b.arrivalDate || '').localeCompare(String(a.arrivalDate || '')))
      .map(reservation => ({
        id: reservation.reservationId || '',
        reservation: reservation.reservationCode || '',
        occupant: String(reservation.tenantName || reservation.contactName || '').trim(),
        company: String(reservation.companyName || '').trim(),
        arrival: this.formatter.formatDateString(reservation.arrivalDate),
        departure: this.formatter.formatDateString(reservation.departureDate),
        rate: this.formatter.currencyWithSymbol(Number(reservation.billingRate ?? 0), reservation.currencyId)
      }));
  }

  mapMobileReservationListDisplay(reservation: { reservationId?: string; propertyCode?: string | null; tenantName?: string | null; contactName?: string | null; companyName?: string | null; billingMethodId?: number | null; arrivalDate?: string | null; departureDate?: string | null }): MobileListRow {
    return {
      id: reservation.reservationId || '',
      property: reservation.propertyCode || '',
      occupant: String(reservation.tenantName || reservation.contactName || '').trim(),
      company: String(reservation.companyName || '').trim(),
      billing: getBillingMethod(reservation.billingMethodId ?? undefined),
      arrival: reservation.arrivalDate || '',
      departure: reservation.departureDate || ''
    };
  }

  mapMobileReservationCodeDisplays(reservations: ReservationCodeResponse[], officeId: number | null): MobileListRow[] {
    return reservations
      .filter(reservation => reservation.isActive !== false && this.matchesMobileOfficeScope(reservation.officeId, officeId))
      .map(reservation => this.mapMobileReservationListDisplay({ ...reservation, arrivalDate: this.formatter.formatDateString(reservation.arrivalDate), departureDate: this.formatter.formatDateString(reservation.departureDate) }));
  }

  mapMobileOwnerPropertyListDisplay(property: PropertyListResponse): MobileListRow {
    return {
      id: property.propertyId || '',
      office: property.officeName || '',
      property: property.propertyCode || '',
      address: property.shortAddress || '',
      beds: String(property.bedrooms ?? ''),
      baths: String(property.bathrooms ?? ''),
      accom: String(property.accommodates ?? ''),
      monthlyRate: this.formatter.currencyUsd(Number(property.monthlyRate) || 0),
      dailyRate: this.formatter.currencyUsd(Number(property.dailyRate) || 0)
    };
  }

  mapMobileOwnerReservationListDisplay(reservation: ReservationListDisplay, billingType: string, billingRate: string, ownerRate: string): MobileListRow {
    return {
      id: reservation.reservationId || '',
      office: reservation.officeName || '',
      reservation: reservation.reservationCode || '',
      property: reservation.propertyCode || '',
      arrival: this.formatter.formatDateString(reservation.arrivalDate) || '',
      departure: this.formatter.formatDateString(reservation.departureDate) || '',
      billingType,
      billingRate,
      ownerRate
    };
  }

  mapMobileOwnerReservationHistoryDisplay(row: ReservationHistoryRateRow, rate: string): MobileListRow {
    return {
      id: row.historyRowId || '',
      office: row.officeName || row.office || '',
      reservation: row.reservationCode || '',
      property: row.propertyCode || '',
      arrival: this.formatter.formatDateString(row.arrivalDate) || '',
      departure: this.formatter.formatDateString(row.departureDate) || '',
      rateStart: row.rateStart || '',
      rateEnd: row.rateEnd || '',
      rate
    };
  }

  mapMobileContactListDisplay(contact: { contactId?: string; fullName?: string | null; companyName?: string | null; propertyCodesDisplay?: string; properties?: string[] }): MobileListRow {
    const name = (contact.fullName || contact.companyName || '').trim();
    const property = (contact.propertyCodesDisplay || (contact.properties || []).join(', ') || '').trim();
    return {
      id: contact.contactId || '',
      property,
      contact: name,
      company: (contact.companyName || '').trim()
    };
  }

  mapMobileContactDetailFields(contact: ContactResponse, lookups: { states?: string[]; propertyCodes?: MobileListFieldOption[] } = {}): MobileListField[] {
    const fields: MobileListField[] = [];
    const entityTypeId = contact.entityTypeId ?? 0;
    const stateOptions = (lookups.states || []).map(state => ({ value: state, label: state }));
    const propertyOptions = this.mergeMobileContactPropertyOptions(lookups.propertyCodes || [], contact.properties || []);
    this.addMobileDetailField(fields, 'contactCode', 'Code', contact.contactCode);
    if (entityTypeId === EntityType.Company || entityTypeId === EntityType.Vendor || entityTypeId === EntityType.Owner) {
      this.addMobileDetailField(fields, 'companyName', 'Company Name', contact.companyName);
    }
    if (entityTypeId === EntityType.Company || entityTypeId === EntityType.Vendor) {
      this.addMobileDetailField(fields, 'displayName', 'Display Name', contact.displayName);
      this.addMobileDetailField(fields, 'companyEmail', 'Accounting Email', contact.companyEmail);
      this.addMobileDetailField(fields, 'paymentTermsId', 'Payment Terms', contact.paymentTermsId == null ? '' : String(contact.paymentTermsId), this.mapNumberLabelOptions(getTermTypes()));
    }
    if (entityTypeId === EntityType.Company) {
      this.addMobileDetailField(fields, 'prorateTypeId', 'Prorate Type', contact.prorateTypeId == null ? '' : String(contact.prorateTypeId), this.mapNumberLabelOptions(getProrateTypes()));
      this.addMobileDetailField(fields, 'invoiceMethodTypeId', 'Invoice Method', contact.invoiceMethodTypeId == null ? '' : String(contact.invoiceMethodTypeId), this.mapNumberLabelOptions(getInvoiceMethods()));
    }
    this.addMobileDetailField(fields, 'firstName', 'First Name', contact.firstName);
    this.addMobileDetailField(fields, 'lastName', 'Last Name', contact.lastName);
    this.addMobileDetailField(fields, 'preferredName', 'Preferred Name', contact.preferredName);
    this.addMobileDetailField(fields, 'phone', 'Phone', this.formatter.phoneNumber(contact.phone));
    this.addMobileDetailField(fields, 'extension', 'Extension', contact.extension);
    this.addMobileDetailField(fields, 'email', 'Email', this.utility.getDisplayContactEmail(contact.email));
    this.addMobileDetailField(fields, 'address1', 'Address 1', contact.address1);
    this.addMobileDetailField(fields, 'address2', 'Address 2', contact.address2);
    if (!contact.isInternational) {
      this.addMobileDetailField(fields, 'city', 'City', contact.city);
      this.addMobileDetailField(fields, 'state', 'State', contact.state, stateOptions);
      this.addMobileDetailField(fields, 'zip', 'Zip Code', contact.zip);
    }
    if (entityTypeId === EntityType.Owner) {
      this.addMobileDetailField(fields, 'properties', 'Properties', (contact.properties || []).join(', '), propertyOptions, true);
    }
    this.addMobileDetailField(fields, 'notes', 'Notes', contact.notes);
    return fields;
  }

  addMobileDetailField(fields: MobileListField[], key: string, label: string, value: string | null | undefined, options?: MobileListFieldOption[], multiple = false, readonly = false): void {
    fields.push({
      key,
      label,
      value: String(value ?? '').trim(),
      control: options ? 'select' : 'text',
      multiple: options ? multiple : false,
      readonly: readonly || key === 'contactCode',
      options
    });
  }

  mapNumberLabelOptions(options: { value: number; label: string }[]): MobileListFieldOption[] {
    return options.map(option => ({ value: String(option.value), label: option.label }));
  }

  mapMobileContactPropertyOptions(properties: { propertyCode?: string | null }[]): MobileListFieldOption[] {
    return (properties || []).map(property => ({ value: property.propertyCode || '', label: property.propertyCode || '' })).filter(option => !!option.value);
  }

  mergeMobileContactPropertyOptions(propertyCodes: MobileListFieldOption[], selectedCodes: string[]): MobileListFieldOption[] {
    const options = [...propertyCodes];
    const seen = new Set(options.map(option => option.value.toUpperCase()));
    for (const code of selectedCodes) {
      const trimmed = String(code || '').trim();
      if (!trimmed || seen.has(trimmed.toUpperCase())) {
        continue;
      }
      options.push({ value: trimmed, label: trimmed });
      seen.add(trimmed.toUpperCase());
    }
    return options;
  }

  mapMobileContactDetailOverrides(contact: ContactResponse, fields: MobileListField[]): Partial<ContactRequest> {
    const values = new Map(fields.map(field => [field.key, field.value]));
    const text = (key: string): string => String(values.get(key) ?? '').trim();
    const overrides: Partial<ContactRequest> = {};
    if (values.has('contactCode')) {
      overrides.contactCode = text('contactCode') || contact.contactCode;
    }
    if (values.has('companyName')) {
      overrides.companyName = text('companyName') || null;
    }
    if (values.has('displayName')) {
      const displayName = text('displayName');
      overrides.displayName = displayName ? displayName.slice(0, 10) : null;
    }
    if (values.has('companyEmail')) {
      overrides.companyEmail = text('companyEmail') || null;
    }
    if (values.has('paymentTermsId')) {
      overrides.paymentTermsId = this.resolveLabeledId(text('paymentTermsId'), getTermTypes(), contact.paymentTermsId ?? null);
    }
    if (values.has('prorateTypeId')) {
      overrides.prorateTypeId = this.resolveLabeledId(text('prorateTypeId'), getProrateTypes(), contact.prorateTypeId ?? null);
    }
    if (values.has('invoiceMethodTypeId')) {
      overrides.invoiceMethodTypeId = this.resolveLabeledId(text('invoiceMethodTypeId'), getInvoiceMethods(), contact.invoiceMethodTypeId ?? 0);
    }
    if (values.has('firstName')) {
      overrides.firstName = text('firstName') || null;
    }
    if (values.has('lastName')) {
      overrides.lastName = text('lastName') || null;
    }
    if (values.has('preferredName')) {
      overrides.preferredName = text('preferredName') || null;
    }
    if (values.has('phone')) {
      const phone = this.formatter.stripPhoneFormatting(text('phone'));
      overrides.phone = phone || null;
    }
    if (values.has('extension')) {
      overrides.extension = text('extension') || null;
    }
    if (values.has('email')) {
      overrides.email = text('email') || contact.email;
    }
    if (values.has('address1')) {
      overrides.address1 = text('address1');
    }
    if (values.has('address2')) {
      overrides.address2 = text('address2');
    }
    if (values.has('city')) {
      overrides.city = text('city');
    }
    if (values.has('state')) {
      overrides.state = text('state');
    }
    if (values.has('zip')) {
      overrides.zip = text('zip');
    }
    if (values.has('properties')) {
      overrides.properties = text('properties').split(',').map(code => code.trim()).filter(code => !!code);
    }
    if (values.has('notes')) {
      overrides.notes = text('notes');
    }
    return overrides;
  }

  resolveLabeledId(value: string, options: { value: number; label: string }[], fallback: number | null): number | null {
    if (!value) {
      return fallback;
    }
    const match = options.find(option => option.label.toLowerCase() === value.toLowerCase() || String(option.value) === value);
    return match ? match.value : fallback;
  }

  mapMobileYesNoOptions(): MobileListFieldOption[] {
    return [
      { value: 'false', label: 'No' },
      { value: 'true', label: 'Yes' }
    ];
  }

  mapMobileReservationAgentOptions(agents: { agentId?: string | null; agentCode?: string | null; name?: string | null }[]): MobileListFieldOption[] {
    return (agents || []).map(agent => ({
      value: String(agent.agentId || '').trim(),
      label: agentDropdownLabel(agent)
    })).filter(option => !!option.value && !!option.label);
  }

  mapMobileReservationContactOptions(contacts: { contactId?: string | null; fullName?: string | null; firstName?: string | null; lastName?: string | null; companyName?: string | null }[]): MobileListFieldOption[] {
    return (contacts || []).map(contact => {
      const name = String(contact.fullName || `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || contact.companyName || '').trim();
      return { value: String(contact.contactId || '').trim(), label: name };
    }).filter(option => !!option.value && !!option.label);
  }

  mapMobileReservationDetailFields(reservation: ReservationResponse, lookups: {
    agents?: MobileListFieldOption[];
    contacts?: MobileListFieldOption[];
    officeName?: string;
    propertyCode?: string;
    propertyAddress?: string;
    contactPhone?: string;
    contactEmail?: string;
    reservationStatuses?: { value: number, label: string }[];
  } = {}): MobileListField[] {
    const fields: MobileListField[] = [];
    const contactId = (reservation.contactIds || []).find(id => !!String(id || '').trim()) || '';
    const yesNo = this.mapMobileYesNoOptions();
    const petCountOptions = [1, 2, 3, 4].map(count => ({ value: String(count), label: String(count) }));
    if ((reservation.numberOfPets ?? 0) === 0) {
      petCountOptions.unshift({ value: '0', label: '0' });
    }
    this.addMobileDetailField(fields, 'reservationCode', 'Reservation', reservation.reservationCode, undefined, false, true);
    this.addMobileDetailField(fields, 'officeName', 'Office', lookups.officeName || reservation.officeName, undefined, false, true);
    this.addMobileDetailField(fields, 'propertyCode', 'Property Code', lookups.propertyCode, undefined, false, true);
    this.addMobileDetailField(fields, 'propertyAddress', 'Property Address', lookups.propertyAddress, undefined, false, true);
    this.addMobileDetailField(fields, 'reservationTypeId', 'Reservation Type', reservation.reservationTypeId == null ? '' : String(reservation.reservationTypeId), this.mapNumberLabelOptions(getReservationTypes()));
    const reservationStatuses = lookups.reservationStatuses || getReservationStatuses();
    this.addMobileDetailField(fields, 'reservationStatusId', 'Reservation Status', reservation.reservationStatusId == null ? '' : String(reservation.reservationStatusId), this.mapNumberLabelOptions(reservationStatuses));
    this.addMobileDetailField(fields, 'reservationNoticeId', 'Reservation Notice', reservation.reservationNoticeId == null ? '' : String(reservation.reservationNoticeId), this.mapNumberLabelOptions(getReservationNotices()));
    this.addMobileDetailField(fields, 'agentId', this.terminologyService.labelFor('Agent', reservation.officeId ?? null), reservation.agentId, lookups.agents || []);
    this.addMobileDetailField(fields, 'contactId', 'Contact Name', contactId, lookups.contacts || []);
    this.addMobileDetailField(fields, 'contactPhone', 'Contact Phone', this.formatter.phoneNumber(lookups.contactPhone), undefined, false, true);
    this.addMobileDetailField(fields, 'contactEmail', 'Contact Email', this.utility.getDisplayContactEmail(lookups.contactEmail || ''), undefined, false, true);
    if (reservation.reservationTypeId === ReservationType.Corporate) {
      this.addMobileDetailField(fields, 'companyName', 'Company Name', reservation.companyName);
    }
    this.addMobileDetailField(fields, 'numberOfPeople', 'Number of People', reservation.numberOfPeople == null ? '' : String(reservation.numberOfPeople));
    this.addMobileDetailField(fields, 'tenantName', 'Tenant Name(s)', reservation.tenantName);
    this.addMobileDetailField(fields, 'referenceNo', 'Reference No', reservation.referenceNo);
    this.addMobileDetailField(fields, 'arrivalDate', 'Arrival Date', this.formatter.formatDateString(reservation.arrivalDate));
    this.addMobileDetailField(fields, 'departureDate', 'Departure Date', this.formatter.formatDateString(reservation.departureDate));
    this.addMobileDetailField(fields, 'billingStartDate', 'Billing Start', this.formatter.formatDateString(reservation.billingStartDate || ''));
    this.addMobileDetailField(fields, 'billingEndDate', 'Billing End', this.formatter.formatDateString(reservation.billingEndDate || ''));
    this.addMobileDetailField(fields, 'checkInTimeId', 'Check-In Time', reservation.checkInTimeId == null ? '' : String(reservation.checkInTimeId), this.mapNumberLabelOptions(getCheckInTimes()));
    this.addMobileDetailField(fields, 'checkOutTimeId', 'Check-Out Time', reservation.checkOutTimeId == null ? '' : String(reservation.checkOutTimeId), this.mapNumberLabelOptions(getCheckOutTimes()));
    this.addMobileDetailField(fields, 'lockBoxCode', 'Lock Box Code', reservation.lockBoxCode);
    this.addMobileDetailField(fields, 'unitTenantCode', 'Unit Tenant Code', reservation.unitTenantCode);
    this.addMobileDetailField(fields, 'garageCode', 'Garage Code', reservation.garageCode);
    this.addMobileDetailField(fields, 'billingTypeId', 'Billing Type', reservation.billingTypeId == null ? '' : String(reservation.billingTypeId), this.mapNumberLabelOptions(getBillingTypes()));
    this.addMobileDetailField(fields, 'billingRate', 'Billing Rate', this.formatMobileDetailDecimal(reservation.billingRate));
    this.addMobileDetailField(fields, 'depositTypeId', 'Deposit Type', reservation.depositTypeId == null ? '' : String(reservation.depositTypeId), this.mapNumberLabelOptions(getDepositTypes()).map(option => ({ ...option, label: this.terminologyService.applyDepositTerms(option.label, reservation.officeId ?? null) })));
    this.addMobileDetailField(fields, 'deposit', 'Deposit', this.formatMobileDetailDecimal(reservation.deposit));
    this.addMobileDetailField(fields, 'billingMethodId', 'Client Billing Method', reservation.billingMethodId == null ? '' : String(reservation.billingMethodId), this.mapNumberLabelOptions(getBillingMethods()));
    this.addMobileDetailField(fields, 'prorateTypeId', 'Client Prorate Month', reservation.prorateTypeId == null ? '' : String(reservation.prorateTypeId), this.mapNumberLabelOptions(getProrateTypes()));
    this.addMobileDetailField(fields, 'departureFee', 'Departure Fee', this.formatMobileDetailDecimal(reservation.departureFee));
    this.addMobileDetailField(fields, 'taxes', 'Taxes', this.formatMobileDetailDecimal(reservation.taxes));
    this.addMobileDetailField(fields, 'hasPets', 'Pets', reservation.hasPets ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'petFee', 'Pet Fee', this.formatMobileDetailDecimal(reservation.petFee));
    this.addMobileDetailField(fields, 'numberOfPets', 'Number of Pets', reservation.numberOfPets == null ? '' : String(reservation.numberOfPets), petCountOptions);
    this.addMobileDetailField(fields, 'petDescription', 'Pet(s) Description', reservation.petDescription);
    this.addMobileDetailField(fields, 'maidService', 'Maid Service', reservation.maidService ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'maidServiceFee', 'Maid Fee', this.formatMobileDetailDecimal(reservation.maidServiceFee));
    this.addMobileDetailField(fields, 'frequencyId', 'Frequency', reservation.frequencyId == null ? '' : String(reservation.frequencyId), this.mapNumberLabelOptions(getFrequencies()));
    this.addMobileDetailField(fields, 'invoiceMethodId', 'Invoice Method', reservation.invoiceMethodId == null ? '' : String(reservation.invoiceMethodId), this.mapNumberLabelOptions(getInvoiceMethods()));
    this.addMobileDetailField(fields, 'notes', 'Notes', reservation.notes);
    return fields;
  }

  formatMobileDetailDecimal(value: number | null | undefined): string {
    const amount = Number(value ?? 0);
    return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  }

  parseMobileDetailDecimal(value: string, fallback: number): number {
    const amount = Number(String(value || '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(amount) ? amount : fallback;
  }

  parseMobileDetailInteger(value: string, fallback: number): number {
    const amount = Number.parseInt(String(value || '').replace(/[^0-9-]/g, ''), 10);
    return Number.isFinite(amount) ? amount : fallback;
  }

  parseMobileDetailDate(value: string, fallback: ReservationRequest['arrivalDate']): ReservationRequest['arrivalDate'] {
    const parsed = this.utility.parseCalendarDateInput(value);
    return this.utility.formatDateOnlyForApi(parsed) || fallback;
  }

  parseMobileDetailBool(value: string, fallback: boolean): boolean {
    const normalized = String(value || '').trim().toLowerCase();
    if (normalized === 'true' || normalized === 'yes') {
      return true;
    }
    if (normalized === 'false' || normalized === 'no') {
      return false;
    }
    return fallback;
  }

  mapMobileReservationDetailOverrides(reservation: ReservationResponse, fields: MobileListField[]): Partial<ReservationRequest> {
    const values = new Map(fields.map(field => [field.key, field.value]));
    const text = (key: string): string => String(values.get(key) ?? '').trim();
    const overrides: Partial<ReservationRequest> = {};
    if (values.has('reservationTypeId')) {
      overrides.reservationTypeId = this.resolveLabeledId(text('reservationTypeId'), getReservationTypes(), reservation.reservationTypeId) ?? reservation.reservationTypeId;
    }
    if (values.has('reservationStatusId')) {
      const reservationStatusOptions = fields.find(field => field.key === 'reservationStatusId')?.options?.map(option => ({ value: Number(option.value), label: option.label })) || getReservationStatuses();
      overrides.reservationStatusId = this.resolveLabeledId(text('reservationStatusId'), reservationStatusOptions, reservation.reservationStatusId) ?? reservation.reservationStatusId;
    }
    if (values.has('reservationNoticeId')) {
      overrides.reservationNoticeId = this.resolveLabeledId(text('reservationNoticeId'), getReservationNotices(), reservation.reservationNoticeId ?? 0) ?? reservation.reservationNoticeId ?? 0;
    }
    if (values.has('agentId')) {
      overrides.agentId = text('agentId') || null;
    }
    if (values.has('contactId')) {
      const selected = text('contactId');
      const existing = (reservation.contactIds || []).filter(id => !!String(id || '').trim());
      overrides.contactIds = selected ? [selected, ...existing.filter(id => id !== selected)] : existing;
    }
    if (values.has('companyName')) {
      overrides.companyName = text('companyName') || null;
    }
    if (values.has('numberOfPeople')) {
      overrides.numberOfPeople = this.parseMobileDetailInteger(text('numberOfPeople'), reservation.numberOfPeople ?? 1);
    }
    if (values.has('tenantName')) {
      overrides.tenantName = text('tenantName') || reservation.tenantName;
    }
    if (values.has('referenceNo')) {
      overrides.referenceNo = text('referenceNo');
    }
    if (values.has('arrivalDate')) {
      overrides.arrivalDate = this.parseMobileDetailDate(text('arrivalDate'), reservation.arrivalDate);
    }
    if (values.has('departureDate')) {
      overrides.departureDate = this.parseMobileDetailDate(text('departureDate'), reservation.departureDate);
    }
    if (values.has('billingStartDate')) {
      overrides.billingStartDate = text('billingStartDate') ? this.parseMobileDetailDate(text('billingStartDate'), reservation.billingStartDate || reservation.arrivalDate) : null;
    }
    if (values.has('billingEndDate')) {
      overrides.billingEndDate = text('billingEndDate') ? this.parseMobileDetailDate(text('billingEndDate'), reservation.billingEndDate || reservation.departureDate) : null;
    }
    if (values.has('checkInTimeId')) {
      overrides.checkInTimeId = this.resolveLabeledId(text('checkInTimeId'), getCheckInTimes(), reservation.checkInTimeId) ?? reservation.checkInTimeId;
    }
    if (values.has('checkOutTimeId')) {
      overrides.checkOutTimeId = this.resolveLabeledId(text('checkOutTimeId'), getCheckOutTimes(), reservation.checkOutTimeId) ?? reservation.checkOutTimeId;
    }
    if (values.has('lockBoxCode')) {
      overrides.lockBoxCode = text('lockBoxCode') || null;
    }
    if (values.has('unitTenantCode')) {
      overrides.unitTenantCode = text('unitTenantCode') || null;
    }
    if (values.has('garageCode')) {
      overrides.garageCode = text('garageCode') || null;
    }
    if (values.has('billingTypeId')) {
      overrides.billingTypeId = this.resolveLabeledId(text('billingTypeId'), getBillingTypes(), reservation.billingTypeId) ?? reservation.billingTypeId;
    }
    if (values.has('billingRate')) {
      overrides.billingRate = this.parseMobileDetailDecimal(text('billingRate'), reservation.billingRate ?? 0);
    }
    if (values.has('depositTypeId')) {
      overrides.depositTypeId = this.resolveLabeledId(text('depositTypeId'), getDepositTypes(), reservation.depositTypeId ?? 0) ?? reservation.depositTypeId ?? 0;
    }
    if (values.has('deposit')) {
      overrides.deposit = this.parseMobileDetailDecimal(text('deposit'), reservation.deposit ?? 0);
    }
    if (values.has('billingMethodId')) {
      overrides.billingMethodId = this.resolveLabeledId(text('billingMethodId'), getBillingMethods(), reservation.billingMethodId) ?? reservation.billingMethodId;
    }
    if (values.has('prorateTypeId')) {
      overrides.prorateTypeId = this.resolveLabeledId(text('prorateTypeId'), getProrateTypes(), reservation.prorateTypeId ?? 0) ?? reservation.prorateTypeId ?? 0;
    }
    if (values.has('departureFee')) {
      overrides.departureFee = this.parseMobileDetailDecimal(text('departureFee'), reservation.departureFee ?? 0);
    }
    if (values.has('taxes')) {
      overrides.taxes = this.parseMobileDetailDecimal(text('taxes'), reservation.taxes ?? 0);
    }
    if (values.has('hasPets')) {
      overrides.hasPets = this.parseMobileDetailBool(text('hasPets'), reservation.hasPets ?? false);
    }
    if (values.has('petFee')) {
      overrides.petFee = this.parseMobileDetailDecimal(text('petFee'), reservation.petFee ?? 0);
    }
    if (values.has('numberOfPets')) {
      overrides.numberOfPets = this.parseMobileDetailInteger(text('numberOfPets'), reservation.numberOfPets ?? 0);
    }
    if (values.has('petDescription')) {
      overrides.petDescription = text('petDescription') || null;
    }
    if (values.has('maidService')) {
      overrides.maidService = this.parseMobileDetailBool(text('maidService'), reservation.maidService ?? false);
    }
    if (values.has('maidServiceFee')) {
      overrides.maidServiceFee = this.parseMobileDetailDecimal(text('maidServiceFee'), reservation.maidServiceFee ?? 0);
    }
    if (values.has('frequencyId')) {
      overrides.frequencyId = this.resolveLabeledId(text('frequencyId'), getFrequencies(), reservation.frequencyId ?? 0) ?? reservation.frequencyId ?? 0;
    }
    if (values.has('invoiceMethodId')) {
      overrides.invoiceMethodId = this.resolveLabeledId(text('invoiceMethodId'), getInvoiceMethods(), reservation.invoiceMethodId) ?? reservation.invoiceMethodId;
    }
    if (values.has('notes')) {
      overrides.notes = text('notes') || null;
    }
    return overrides;
  }

  mapMobileTrashPickupOptions(): MobileListFieldOption[] {
    return [0, 1, 2, 3, 4, 5, 6, 7].map(day => ({ value: String(day), label: getTrashPickupDay(day) || 'None' }));
  }

  mapMobilePropertyContactOptions(contacts: { contactId?: string | null; fullName?: string | null; firstName?: string | null; lastName?: string | null; companyName?: string | null }[]): MobileListFieldOption[] {
    return this.mapMobileReservationContactOptions(contacts);
  }

  mergeMobileIdOption(options: MobileListFieldOption[], value: string | null | undefined, label?: string | null): MobileListFieldOption[] {
    const id = String(value || '').trim();
    if (!id || options.some(option => option.value === id)) {
      return options;
    }
    return [...options, { value: id, label: String(label || id).trim() || id }];
  }

  mapMobilePropertyDetailFields(property: PropertyResponse, lookups: {
    states?: string[];
    owners?: MobileListFieldOption[];
    vendors?: MobileListFieldOption[];
  } = {}): MobileListField[] {
    const fields: MobileListField[] = [];
    const yesNo = this.mapMobileYesNoOptions();
    const stateOptions = (lookups.states || []).map(state => ({ value: state, label: state }));
    const ownerOptions = this.mergeMobileIdOption(this.mergeMobileIdOption(this.mergeMobileIdOption(lookups.owners || [], property.owner1Id), property.owner2Id), property.owner3Id);
    const vendorOptions = this.mergeMobileIdOption(lookups.vendors || [], property.vendorId);
    const bedOptions = this.mapNumberLabelOptions(getBedSizeTypes());
    this.addMobileDetailField(fields, 'propertyCode', 'Property Code', property.propertyCode);
    this.addMobileDetailField(fields, 'officeName', 'Office', property.officeName, undefined, false, true);
    this.addMobileDetailField(fields, 'propertyLeaseTypeId', 'Property Lease Type', String(property.propertyLeaseTypeId ?? ''), this.mapNumberLabelOptions(getPropertyLeaseTypes()));
    this.addMobileDetailField(fields, 'isActive', 'Is Active', property.isActive ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'owner1Id', 'Owner 1', property.owner1Id, ownerOptions);
    this.addMobileDetailField(fields, 'owner2Id', 'Owner 2', property.owner2Id, ownerOptions);
    this.addMobileDetailField(fields, 'owner3Id', 'Owner 3', property.owner3Id, ownerOptions);
    this.addMobileDetailField(fields, 'vendorId', 'Vendor', property.vendorId, vendorOptions);
    this.addMobileDetailField(fields, 'availableFrom', 'Avail-From', this.formatter.formatDateString(property.availableFrom || ''));
    this.addMobileDetailField(fields, 'availableUntil', 'Avail-Until', this.formatter.formatDateString(property.availableUntil || ''));
    this.addMobileDetailField(fields, 'confirmationNo', 'Confirmation No', property.confirmationNo);
    this.addMobileDetailField(fields, 'checkInTimeId', 'Check-In Time', String(property.checkInTimeId ?? ''), this.mapNumberLabelOptions(getCheckInTimes()));
    this.addMobileDetailField(fields, 'checkOutTimeId', 'Check-Out Time', String(property.checkOutTimeId ?? ''), this.mapNumberLabelOptions(getCheckOutTimes()));
    this.addMobileDetailField(fields, 'minStay', 'Min-Stay', property.minStay == null ? '' : String(property.minStay));
    this.addMobileDetailField(fields, 'maxStay', 'Max-Stay', property.maxStay == null ? '' : String(property.maxStay));
    this.addMobileDetailField(fields, 'propertyStyleId', 'Property Style', String(property.propertyStyleId ?? ''), this.mapNumberLabelOptions(getPropertyStyles()));
    this.addMobileDetailField(fields, 'propertyTypeId', 'Property Type', String(property.propertyTypeId ?? ''), this.mapNumberLabelOptions(getPropertyTypes()));
    this.addMobileDetailField(fields, 'propertyStatusId', 'Property Status', String(property.propertyStatusId ?? ''), this.mapNumberLabelOptions(getPropertyStatuses()));
    this.addMobileDetailField(fields, 'noticeStatusId', 'Notice Status', String(property.noticeStatusId ?? ''), this.mapNumberLabelOptions(getNoticeStatusTypes()));
    this.addMobileDetailField(fields, 'monthlyRate', 'Monthly Rate', this.formatMobileDetailDecimal(property.monthlyRate));
    this.addMobileDetailField(fields, 'dailyRate', 'Daily Rate', this.formatMobileDetailDecimal(property.dailyRate));
    this.addMobileDetailField(fields, 'departureFee', 'Departure Fee', this.formatMobileDetailDecimal(property.departureFee));
    this.addMobileDetailField(fields, 'maidServiceFee', 'Maid Fee', this.formatMobileDetailDecimal(property.maidServiceFee));
    this.addMobileDetailField(fields, 'petFee', 'Pet Fee', this.formatMobileDetailDecimal(property.petFee));
    this.addMobileDetailField(fields, 'monthlyUtilityAllowance', 'Monthly Utility Allowance', this.formatMobileDetailDecimal(property.monthlyUtilityAllowance));
    this.addMobileDetailField(fields, 'unitLevel', 'Unit Level', property.unitLevel == null ? '' : String(property.unitLevel));
    this.addMobileDetailField(fields, 'bldgNo', 'Bldg No', property.bldgNo);
    this.addMobileDetailField(fields, 'mailbox', 'Mailbox', property.mailbox);
    this.addMobileDetailField(fields, 'address1', 'Address 1', property.address1);
    this.addMobileDetailField(fields, 'address2', 'Address 2', property.address2);
    this.addMobileDetailField(fields, 'suite', 'Suite', property.suite);
    this.addMobileDetailField(fields, 'city', 'City', property.city);
    this.addMobileDetailField(fields, 'state', 'State', property.state, stateOptions);
    this.addMobileDetailField(fields, 'zip', 'Zip', property.zip);
    this.addMobileDetailField(fields, 'phone', 'Phone', this.formatter.phoneNumber(property.phone));
    this.addMobileDetailField(fields, 'communityAddress', 'Community Address', property.communityAddress);
    this.addMobileDetailField(fields, 'neighborhood', 'Neighborhood', property.neighborhood);
    this.addMobileDetailField(fields, 'crossStreet', 'Cross Street', property.crossStreet);
    this.addMobileDetailField(fields, 'view', 'View', property.view);
    this.addMobileDetailField(fields, 'bedrooms', 'Beds', property.bedrooms == null ? '' : String(property.bedrooms));
    this.addMobileDetailField(fields, 'bathrooms', 'Baths', property.bathrooms == null ? '' : String(property.bathrooms));
    this.addMobileDetailField(fields, 'accommodates', 'Accom', property.accommodates == null ? '' : String(property.accommodates));
    this.addMobileDetailField(fields, 'squareFeet', 'Sq Ft', property.squareFeet == null ? '' : String(property.squareFeet));
    this.addMobileDetailField(fields, 'bedroomId1', 'Bedroom 1', String(property.bedroomId1 ?? ''), bedOptions);
    this.addMobileDetailField(fields, 'bedroomId2', 'Bedroom 2', String(property.bedroomId2 ?? ''), bedOptions);
    this.addMobileDetailField(fields, 'bedroomId3', 'Bedroom 3', String(property.bedroomId3 ?? ''), bedOptions);
    this.addMobileDetailField(fields, 'bedroomId4', 'Bedroom 4', String(property.bedroomId4 ?? ''), bedOptions);
    this.addMobileDetailField(fields, 'sofabed', 'Sofabed', property.sofabed == null ? '' : String(property.sofabed));
    this.addMobileDetailField(fields, 'latitude', 'Latitude', property.latitude == null ? '' : String(property.latitude));
    this.addMobileDetailField(fields, 'longitude', 'Longitude', property.longitude == null ? '' : String(property.longitude));
    this.addMobileDetailField(fields, 'externalCalendars', 'External Calendar', this.formatPropertyICalUrls(property.externalCalendars));
    this.addMobileDetailField(fields, 'unfurnished', 'Unfurnished', property.unfurnished ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'heating', 'Heating', property.heating ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'ac', 'A/C', property.ac ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'elevator', 'Elevator', property.elevator ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'security', 'Security', property.security ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'gated', 'Gated', property.gated ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'petsAllowed', 'Pets Allowed', property.petsAllowed ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'dogsOkay', 'Dogs Okay', property.dogsOkay ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'catsOkay', 'Cats Okay', property.catsOkay ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'poundLimit', 'Pound Limit / Notes', property.poundLimit);
    this.addMobileDetailField(fields, 'smoking', 'Smoking', property.smoking ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'parking', 'Parking', property.parking ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'parkingNotes', 'Parking Notes', property.parkingNotes);
    this.addMobileDetailField(fields, 'alarmCode', 'Alarm Code', property.alarmCode);
    this.addMobileDetailField(fields, 'unitMstrCode', 'Unit Master Code', property.unitMstrCode);
    this.addMobileDetailField(fields, 'bldgMstrCode', 'Bldg Master Code', property.bldgMstrCode);
    this.addMobileDetailField(fields, 'bldgTenantCode', 'Bldg Tenant Code', property.bldgTenantCode);
    this.addMobileDetailField(fields, 'mailRoomCode', 'Mail Room Code', property.mailRoomCode);
    this.addMobileDetailField(fields, 'gateCode', 'Gate Code', property.gateCode);
    this.addMobileDetailField(fields, 'trashCode', 'Trash Code', property.trashCode);
    this.addMobileDetailField(fields, 'storageCode', 'Storage Code', property.storageCode);
    this.addMobileDetailField(fields, 'kitchen', 'Kitchen', property.kitchen ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'oven', 'Oven', property.oven ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'refrigerator', 'Refrigerator', property.refrigerator ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'microwave', 'Microwave', property.microwave ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'dishwasher', 'Dishwasher', property.dishwasher ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'bathtub', 'Bathtub', property.bathtub ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'washerDryerInUnit', 'Washer/Dryer In Unit', property.washerDryerInUnit ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'washerDryerInBldg', 'Washer/Dryer In Bldg', property.washerDryerInBldg ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'tv', 'TV', property.tv ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'cable', 'Cable', property.cable ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'dvd', 'DVD', property.dvd ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'streaming', 'Streaming', property.streaming ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'fastInternet', 'Fast Internet', property.fastInternet ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'internetNetwork', 'Internet Network', property.internetNetwork);
    this.addMobileDetailField(fields, 'internetPassword', 'Internet Password', property.internetPassword);
    this.addMobileDetailField(fields, 'deck', 'Deck', property.deck ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'patio', 'Patio', property.patio ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'yard', 'Yard', property.yard ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'garden', 'Garden', property.garden ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'commonPool', 'Common Pool', property.commonPool ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'privatePool', 'Private Pool', property.privatePool ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'jacuzzi', 'Jacuzzi', property.jacuzzi ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'sauna', 'Sauna', property.sauna ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'gym', 'Gym', property.gym ? 'true' : 'false', yesNo);
    this.addMobileDetailField(fields, 'trashPickupId', 'Trash Pickup', String(property.trashPickupId ?? ''), this.mapMobileTrashPickupOptions());
    this.addMobileDetailField(fields, 'trashRemoval', 'Trash Removal', property.trashRemoval);
    this.addMobileDetailField(fields, 'amenities', 'Amenities', property.amenities);
    this.addMobileDetailField(fields, 'description', 'Description', property.description);
    this.addMobileDetailField(fields, 'notes', 'Notes', property.notes);
    return fields;
  }

  mapMobilePropertyDetailOverrides(property: PropertyResponse, fields: MobileListField[]): Partial<PropertyRequest> {
    const values = new Map(fields.map(field => [field.key, field.value]));
    const text = (key: string): string => String(values.get(key) ?? '').trim();
    const overrides: Partial<PropertyRequest> = {};
    const assignText = (key: keyof PropertyRequest, empty: string | null = null): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = text(String(key)) || empty;
      }
    };
    const assignBool = (key: keyof PropertyRequest, fallback: boolean): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = this.parseMobileDetailBool(text(String(key)), fallback);
      }
    };
    const assignInt = (key: keyof PropertyRequest, fallback: number): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = this.parseMobileDetailInteger(text(String(key)), fallback);
      }
    };
    const assignDecimal = (key: keyof PropertyRequest, fallback: number): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = this.parseMobileDetailDecimal(text(String(key)), fallback);
      }
    };
    const assignDate = (key: keyof PropertyRequest, fallback: PropertyRequest['availableFrom']): void => {
      if (!values.has(String(key))) {
        return;
      }
      (overrides as Record<string, unknown>)[String(key)] = text(String(key)) ? this.parseMobileDetailDate(text(String(key)), fallback || '') : null;
    };
    const assignLabeled = (key: keyof PropertyRequest, options: { value: number; label: string }[], fallback: number): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = this.resolveLabeledId(text(String(key)), options, fallback) ?? fallback;
      }
    };
    const assignId = (key: keyof PropertyRequest): void => {
      if (values.has(String(key))) {
        (overrides as Record<string, unknown>)[String(key)] = text(String(key)) || null;
      }
    };
    assignText('propertyCode', property.propertyCode);
    assignLabeled('propertyLeaseTypeId', getPropertyLeaseTypes(), property.propertyLeaseTypeId);
    assignBool('isActive', !!property.isActive);
    assignId('owner1Id');
    assignId('owner2Id');
    assignId('owner3Id');
    assignId('vendorId');
    assignDate('availableFrom', property.availableFrom ?? null);
    assignDate('availableUntil', property.availableUntil ?? null);
    assignText('confirmationNo');
    assignLabeled('checkInTimeId', getCheckInTimes(), property.checkInTimeId);
    assignLabeled('checkOutTimeId', getCheckOutTimes(), property.checkOutTimeId);
    assignInt('minStay', property.minStay ?? 0);
    assignInt('maxStay', property.maxStay ?? 0);
    assignLabeled('propertyStyleId', getPropertyStyles(), property.propertyStyleId);
    assignLabeled('propertyTypeId', getPropertyTypes(), property.propertyTypeId);
    assignLabeled('propertyStatusId', getPropertyStatuses(), property.propertyStatusId);
    assignLabeled('noticeStatusId', getNoticeStatusTypes(), property.noticeStatusId ?? 0);
    assignDecimal('monthlyRate', property.monthlyRate ?? 0);
    assignDecimal('dailyRate', property.dailyRate ?? 0);
    assignDecimal('departureFee', property.departureFee ?? 0);
    assignDecimal('maidServiceFee', property.maidServiceFee ?? 0);
    assignDecimal('petFee', property.petFee ?? 0);
    assignDecimal('monthlyUtilityAllowance', property.monthlyUtilityAllowance ?? 0);
    assignInt('unitLevel', property.unitLevel ?? 1);
    assignText('bldgNo');
    assignText('mailbox');
    assignText('address1', property.address1);
    assignText('address2');
    assignText('suite');
    assignText('city', property.city);
    assignText('state', property.state);
    assignText('zip', property.zip);
    if (values.has('phone')) {
      overrides.phone = this.formatter.stripPhoneFormatting(text('phone')) || null;
    }
    assignText('communityAddress');
    assignText('neighborhood');
    assignText('crossStreet');
    assignText('view');
    assignInt('bedrooms', property.bedrooms ?? 0);
    assignDecimal('bathrooms', property.bathrooms ?? 0);
    assignInt('accommodates', property.accommodates ?? 0);
    assignInt('squareFeet', property.squareFeet ?? 0);
    assignLabeled('bedroomId1', getBedSizeTypes(), property.bedroomId1 ?? 0);
    assignLabeled('bedroomId2', getBedSizeTypes(), property.bedroomId2 ?? 0);
    assignLabeled('bedroomId3', getBedSizeTypes(), property.bedroomId3 ?? 0);
    assignLabeled('bedroomId4', getBedSizeTypes(), property.bedroomId4 ?? 0);
    assignInt('sofabed', property.sofabed ?? 0);
    assignDecimal('latitude', property.latitude ?? 0);
    assignDecimal('longitude', property.longitude ?? 0);
    if (values.has('externalCalendars')) {
      overrides.externalCalendars = text('externalCalendars').split(',').map(url => url.trim()).filter(url => url.length > 0);
    }
    assignBool('unfurnished', !!property.unfurnished);
    assignBool('heating', !!property.heating);
    assignBool('ac', !!property.ac);
    assignBool('elevator', !!property.elevator);
    assignBool('security', !!property.security);
    assignBool('gated', !!property.gated);
    assignBool('petsAllowed', !!property.petsAllowed);
    assignBool('dogsOkay', !!property.dogsOkay);
    assignBool('catsOkay', !!property.catsOkay);
    assignText('poundLimit', property.poundLimit || '');
    assignBool('smoking', !!property.smoking);
    assignBool('parking', !!property.parking);
    assignText('parkingNotes');
    assignText('alarmCode');
    assignText('unitMstrCode');
    assignText('bldgMstrCode');
    assignText('bldgTenantCode');
    assignText('mailRoomCode');
    assignText('gateCode');
    assignText('trashCode');
    assignText('storageCode');
    assignBool('kitchen', !!property.kitchen);
    assignBool('oven', !!property.oven);
    assignBool('refrigerator', !!property.refrigerator);
    assignBool('microwave', !!property.microwave);
    assignBool('dishwasher', !!property.dishwasher);
    assignBool('bathtub', !!property.bathtub);
    assignBool('washerDryerInUnit', !!property.washerDryerInUnit);
    assignBool('washerDryerInBldg', !!property.washerDryerInBldg);
    assignBool('tv', !!property.tv);
    assignBool('cable', !!property.cable);
    assignBool('dvd', !!property.dvd);
    assignBool('streaming', !!property.streaming);
    assignBool('fastInternet', !!property.fastInternet);
    assignText('internetNetwork');
    assignText('internetPassword');
    assignBool('deck', !!property.deck);
    assignBool('patio', !!property.patio);
    assignBool('yard', !!property.yard);
    assignBool('garden', !!property.garden);
    assignBool('commonPool', !!property.commonPool);
    assignBool('privatePool', !!property.privatePool);
    assignBool('jacuzzi', !!property.jacuzzi);
    assignBool('sauna', !!property.sauna);
    assignBool('gym', !!property.gym);
    if (values.has('trashPickupId')) {
      overrides.trashPickupId = this.parseMobileDetailInteger(text('trashPickupId'), property.trashPickupId ?? 0);
    }
    assignText('trashRemoval');
    assignText('amenities');
    assignText('description');
    assignText('notes');
    return overrides;
  }

  mapMobileReceiptListDisplay(receipt: { receiptId?: string; description?: string | null; descriptionDisplay?: string | null; amount?: number | null; amountDisplay?: string | null }): MobileListRow {
    return {
      id: receipt.receiptId || '',
      amount: receipt.amountDisplay || this.formatter.currencyUsd(Number(receipt.amount) || 0),
      description: (receipt.descriptionDisplay || receipt.description || '').trim()
    };
  }

  mapMobileReceiptDraftListDisplay(draft: ReceiptDraftResponse): MobileListRow {
    return {
      id: draft.receiptDraftId,
      amount: this.formatter.currencyUsd(Number(draft.amount) || 0),
      description: (draft.description || draft.draftCode || '').trim()
    };
  }

  matchesMobileOfficeScope(itemOfficeId: number | null | undefined, selectedOfficeId: number | null): boolean {
    if (selectedOfficeId == null) {
      return true;
    }
    return Number(itemOfficeId) === selectedOfficeId;
  }

  matchesMobileContactOfficeScope(contact: { officeId?: number | null; officeAccess?: number[] | null }, selectedOfficeId: number | null, skipOfficeFilter = false): boolean {
    if (skipOfficeFilter || selectedOfficeId == null) {
      return true;
    }
    const officeAccess = (contact.officeAccess || []).map(id => Number(id)).filter(id => Number.isFinite(id) && id > 0);
    if (officeAccess.length > 0) {
      return officeAccess.includes(selectedOfficeId);
    }
    return Number(contact.officeId) === selectedOfficeId;
  }

  mapMobileWorkOrderListDisplay(workOrder: { workOrderId?: string; propertyCode?: string | null; title?: string | null }): MobileListRow {
    return {
      id: workOrder.workOrderId || '',
      property: workOrder.propertyCode || '',
      title: workOrder.title || ''
    };
  }

  mapMobileMaintenanceListDisplay(row: { maintenanceId?: string; propertyId?: string; propertyCode?: string | null }): MobileListRow {
    return {
      id: row.propertyId || row.maintenanceId || '',
      property: row.propertyCode || ''
    };
  }

  mapTicketUpdateRequest(ticket: TicketResponse, updates: Partial<TicketRequest>): TicketRequest {
    return {
      ticketId: ticket.ticketId,
      organizationId: ticket.organizationId,
      officeId: ticket.officeId,
      propertyId: this.utility.normalizeIdOrNull(ticket.propertyId),
      assigneeId: this.utility.normalizeIdOrNull(ticket.assigneeId ?? null),
      agentId: this.utility.normalizeIdOrNull(ticket.agentId ?? null),
      reservationId: this.utility.normalizeIdOrNull(ticket.reservationId),
      ticketCode: ticket.ticketCode ?? null,
      title: ticket.title,
      description: ticket.description,
      stepsToReproduce: ticket.stepsToReproduce ?? null,
      ticketStateTypeId: ticket.ticketStateTypeId,
      needPermissionToEnter: ticket.needPermissionToEnter,
      permissionGranted: ticket.permissionGranted,
      ownerContacted: ticket.ownerContacted,
      confirmedWithTenant: ticket.confirmedWithTenant,
      followedUpWithOwner: ticket.followedUpWithOwner,
      workOrderCompleted: ticket.workOrderCompleted,
      isForRentAll: ticket.isForRentAll,
      notes: ticket.notes && ticket.notes.length > 0
        ? ticket.notes.map(note => ({
            ticketNoteId: note.ticketNoteId,
            ticketId: note.ticketId,
            note: note.note
          }))
        : null,
      isActive: ticket.isActive,
      ...updates
    };
  }
  //#endregion

  //#region Lead mapping
  mapLeadRentalListRow(lead: LeadRentalResponse): LeadRentalListDisplay {
    const stateLabel = formatLeadStateLabel(lead.leadStateId);
    const fullName = [lead.firstName, lead.lastName].map(part => String(part || '').trim()).filter(part => part !== '').join(' ') || '—';
    const phone = this.formatter.phoneNumber(lead.phone || '') || null;
    const createdOn = this.formatter.formatDateTimeString(lead.createdOn) || (lead.createdOn ?? '');
    const modifiedOn = this.formatter.formatDateTimeString(lead.modifiedOn) || (lead.modifiedOn ?? '');
    const modifiedByName = String(lead.modifiedByName ?? '').trim() || (lead.modifiedBy ?? '');
    return {
      ...lead,
      phone,
      createdOn,
      modifiedOn,
      modifiedByName,
      quotePath: lead.quotePath ?? null,
      fullName,
      leadAttentionDot: '',
      leadStateDropdown: {
        value: stateLabel,
        isOverridable: true,
        toString: () => stateLabel
      },
      isActive: lead.isActive !== false
    };
  }

  mapLeadGeneralListRow(lead: LeadGeneralResponse): LeadGeneralListDisplay {
    const trimmedMessage = String(lead.message ?? '').trim();
    const messagePreview =
      trimmedMessage.length === 0 ? '—' : trimmedMessage.length <= 30 ? trimmedMessage : `${trimmedMessage.slice(0, 30)}...`;
    const stateLabel = formatLeadStateLabel(lead.leadStateId);
    const fullName = [lead.firstName, lead.lastName].map(part => String(part || '').trim()).filter(part => part !== '').join(' ') || '—';
    const phone = this.formatter.phoneNumber(lead.phone || '') || null;
    const createdOn = this.formatter.formatDateTimeString(lead.createdOn) || (lead.createdOn ?? '');
    const modifiedOn = this.formatter.formatDateTimeString(lead.modifiedOn) || (lead.modifiedOn ?? '');
    const modifiedByName = String(lead.modifiedByName ?? '').trim() || (lead.modifiedBy ?? '');
    return {
      ...lead,
      phone,
      createdOn,
      modifiedOn,
      modifiedByName,
      fullName,
      leadAttentionDot: '',
      messagePreview,
      leadStateDropdown: {
        value: stateLabel,
        isOverridable: true,
        toString: () => stateLabel
      },
      isActive: lead.isActive !== false
    };
  }

  mapLeadGeneralListRowToUpdateRequest(row: LeadGeneralListDisplay, isActive: boolean): LeadGeneralUpdateRequest {
    const rest = { ...row };
    delete (rest as Partial<LeadGeneralListDisplay>).fullName;
    delete (rest as Partial<LeadGeneralListDisplay>).messagePreview;
    delete (rest as Partial<LeadGeneralListDisplay>).leadAttentionDot;
    delete (rest as Partial<LeadGeneralListDisplay>).leadStateDropdown;
    return {
      ...rest,
      isActive
    };
  }

  mapLeadPartnerListRow(lead: LeadPartnerResponse): LeadPartnerListDisplay {
    const stateLabel = formatLeadStateLabel(lead.leadStateId);
    const trimmedBusiness = String(lead.aboutYourBusiness ?? '').trim();
    const businessPreview =
      trimmedBusiness.length === 0 ? '—' : trimmedBusiness.length <= 30 ? trimmedBusiness : `${trimmedBusiness.slice(0, 30)}...`;
    const phone = this.formatter.phoneNumber(lead.phone || '') || null;
    const createdOn = this.formatter.formatDateTimeString(lead.createdOn) || (lead.createdOn ?? '');
    const modifiedOn = this.formatter.formatDateTimeString(lead.modifiedOn) || (lead.modifiedOn ?? '');
    const modifiedByName = String(lead.modifiedByName ?? '').trim() || (lead.modifiedBy ?? '');
    return {
      ...lead,
      name: String(lead.name ?? '').trim() || '—',
      companyName: String(lead.companyName ?? '').trim() || '—',
      phone,
      createdOn,
      modifiedOn,
      modifiedByName,
      businessPreview,
      leadAttentionDot: '',
      leadStateDropdown: {
        value: stateLabel,
        isOverridable: true,
        toString: () => stateLabel
      },
      isActive: lead.isActive !== false
    };
  }

  mapLeadPartnerListRowToUpdateRequest(row: LeadPartnerListDisplay, isActive: boolean): LeadPartnerUpdateRequest {
    const rest = { ...row };
    delete (rest as Partial<LeadPartnerListDisplay>).businessPreview;
    delete (rest as Partial<LeadPartnerListDisplay>).leadAttentionDot;
    delete (rest as Partial<LeadPartnerListDisplay>).leadStateDropdown;
    return {
      ...rest,
      isActive
    };
  }

  mapLeadGeneralToRentalRequest(lead: LeadGeneralListDisplay): LeadRentalRequest {
    return {
      leadStateId: lead.leadStateId,
      officeId: lead.officeId,
      agentId: null,
      firstName: this.utility.trimOrNull(lead.firstName),
      lastName: this.utility.trimOrNull(lead.lastName),
      email: this.utility.trimOrNull(lead.email),
      phone: this.utility.trimOrNull(lead.phone),
      desiredLocation: null,
      propertyRefId: null,
      estimatedArrivalDate: null,
      estimatedDepartureDate: null,
      maxMonthlyBudget: null,
      minBedrooms: null,
      numberOfOccupants: null,
      whatBringsYouToTown: null,
      howDidYouFindUs: null,
      tellUsMoreAboutHowYouFoundUs: null,
      petFriendly: null,
      decisionDate: null,
      organizationName: null,
      additionalInformation: this.utility.trimOrNull(lead.message),
      notes: null,
      quotePath: null,
      iNeedAsap: false,
      emailPhoneConsent: false,
      smsConsent: false,
      isActive: lead.isActive
    };
  }

  mapLeadGeneralToOwnerRequest(lead: LeadGeneralListDisplay): LeadOwnerRequest {
    return {
      leadStateId: lead.leadStateId,
      officeId: lead.officeId,
      agentId: null,
      firstName: this.utility.trimOrNull(lead.firstName),
      lastName: this.utility.trimOrNull(lead.lastName),
      email: this.utility.trimOrNull(lead.email),
      phone: this.utility.trimOrNull(lead.phone),
      locationOfProperty: null,
      programInterest: null,
      whatIsPromptingContact: null,
      timeFrame: null,
      targetRentReadyDate: null,
      propertyGoals: this.utility.trimOrNull(lead.message),
      tellUsMoreAboutYourGoals: null,
      yearsOfExperienceWithRentals: null,
      tellUsMoreAboutProperty: null,
      address: null,
      city: null,
      state: null,
      zip: null,
      numberOfBeds: null,
      numberOfBaths: null,
      approxSqFootage: null,
      propertyTypeId: null,
      propertyCode: null,
      propertyOffice: null,
      tellUsWhatYouLikeMostAboutYourProperty: null,
      tellUsAnyDrawbacks: null,
      preferredContactMethod: null,
      timeDateForContact: null,
      notes: null,
      emailPhoneConsent: false,
      smsConsent: false,
      isActive: lead.isActive
    };
  }

  mapLeadGeneralToPartnerRequest(lead: LeadGeneralListDisplay): LeadPartnerRequest {
    const name = [lead.firstName, lead.lastName].map(part => String(part || '').trim()).filter(part => part !== '').join(' ') || null;
    return {
      leadStateId: lead.leadStateId,
      officeId: lead.officeId,
      name: this.utility.trimOrNull(name),
      companyName: null,
      title: null,
      email: this.utility.trimOrNull(lead.email),
      phone: this.utility.trimOrNull(lead.phone),
      marketsCitiesServed: null,
      furnishedPropertiesInPortfolio: null,
      aboutYourBusiness: this.utility.trimOrNull(lead.message),
      howHearAboutUs: null,
      notes: this.utility.trimOrNull(lead.notes),
      emailPhoneConsent: false,
      smsConsent: false,
      isActive: lead.isActive
    };
  }

  mapContactToOwnerLeadRequest(contact: ContactResponse): LeadOwnerRequest {
    return {
      officeId: Number(contact.officeId),
      leadStateId: 1,
      agentId: null,
      firstName: contact.firstName ?? null,
      lastName: contact.lastName ?? null,
      email: String(contact.email ?? '').trim() || null,
      phone: contact.phone ?? null,
      locationOfProperty: null,
      programInterest: null,
      whatIsPromptingContact: null,
      timeFrame: null,
      targetRentReadyDate: null,
      propertyGoals: null,
      tellUsMoreAboutYourGoals: null,
      yearsOfExperienceWithRentals: null,
      tellUsMoreAboutProperty: null,
      address: contact.address1 ?? null,
      city: contact.city ?? null,
      state: contact.state ?? null,
      zip: contact.zip ?? null,
      numberOfBeds: null,
      numberOfBaths: null,
      approxSqFootage: null,
      propertyTypeId: null,
      propertyCode: null,
      propertyOffice: null,
      tellUsWhatYouLikeMostAboutYourProperty: null,
      tellUsAnyDrawbacks: null,
      preferredContactMethod: null,
      timeDateForContact: null,
      notes: null,
      emailPhoneConsent: false,
      smsConsent: false,
      isActive: false
    };
  }

  mapContactToOwnerLeadLinkRequest(contact: ContactResponse, ownerLeadId: number): ContactRequest {
    return this.mapContactResponseToUpdateRequest(contact, { ownerLeadId });
  }

  mapLeadOwnerListRow(lead: LeadOwnerResponse): LeadOwnerListDisplay {
    const stateLabel = formatLeadStateLabel(lead.leadStateId);
    const fullName = [lead.firstName, lead.lastName].map(part => String(part || '').trim()).filter(part => part !== '').join(' ') || '—';
    const phone = this.formatter.phoneNumber(lead.phone || '') || null;
    const createdOn = this.formatter.formatDateTimeString(lead.createdOn) || (lead.createdOn ?? '');
    const modifiedOn = this.formatter.formatDateTimeString(lead.modifiedOn) || (lead.modifiedOn ?? '');
    const modifiedByName = String(lead.modifiedByName ?? '').trim() || (lead.modifiedBy ?? '');
    return {
      ...lead,
      phone,
      createdOn,
      modifiedOn,
      modifiedByName,
      fullName,
      leadAttentionDot: '',
      leadStateDropdown: {
        value: stateLabel,
        isOverridable: true,
        toString: () => stateLabel
      },
      isActive: lead.isActive !== false
    };
  }

  mapLeadRentalListRowToUpdateRequest(row: LeadRentalListDisplay, isActive: boolean): LeadRentalRequest {
    const rest = { ...row };
    delete (rest as Partial<LeadRentalListDisplay>).fullName;
    delete (rest as Partial<LeadRentalListDisplay>).leadAttentionDot;
    delete (rest as Partial<LeadRentalListDisplay>).leadStateDropdown;
    return {
      ...rest,
      quotePath: rest.quotePath ?? null,
      isActive,
      iNeedAsap: rest.iNeedAsap ?? false,
      emailPhoneConsent: rest.emailPhoneConsent ?? false,
      smsConsent: rest.smsConsent ?? false
    };
  }

  mapLeadRentalResponseToUpdateRequest(lead: LeadRentalResponse, quotePathOverride?: string | null): LeadRentalRequest {
    return {
      rentalId: lead.rentalId,
      leadStateId: lead.leadStateId,
      officeId: lead.officeId,
      agentId: lead.agentId,
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      phone: lead.phone,
      desiredLocation: lead.desiredLocation,
      propertyRefId: lead.propertyRefId,
      estimatedArrivalDate: lead.estimatedArrivalDate,
      estimatedDepartureDate: lead.estimatedDepartureDate,
      maxMonthlyBudget: lead.maxMonthlyBudget,
      minBedrooms: lead.minBedrooms,
      numberOfOccupants: lead.numberOfOccupants,
      whatBringsYouToTown: lead.whatBringsYouToTown,
      howDidYouFindUs: lead.howDidYouFindUs,
      tellUsMoreAboutHowYouFoundUs: lead.tellUsMoreAboutHowYouFoundUs,
      petFriendly: lead.petFriendly,
      decisionDate: lead.decisionDate,
      organizationName: lead.organizationName,
      additionalInformation: lead.additionalInformation,
      notes: lead.notes,
      quotePath: quotePathOverride ?? lead.quotePath ?? null,
      iNeedAsap: lead.iNeedAsap ?? false,
      emailPhoneConsent: lead.emailPhoneConsent ?? false,
      smsConsent: lead.smsConsent ?? false,
      isActive: lead.isActive ?? false
    };
  }

  mapLeadOwnerResponseToUpdateRequest(lead: LeadOwnerResponse): LeadOwnerUpdateRequest {
    return {
      ownerId: lead.ownerId,
      officeId: lead.officeId,
      leadStateId: lead.leadStateId,
      agentId: lead.agentId,
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      phone: lead.phone,
      locationOfProperty: lead.locationOfProperty,
      programInterest: lead.programInterest,
      whatIsPromptingContact: lead.whatIsPromptingContact,
      timeFrame: lead.timeFrame,
      targetRentReadyDate: lead.targetRentReadyDate,
      propertyGoals: lead.propertyGoals,
      tellUsMoreAboutYourGoals: lead.tellUsMoreAboutYourGoals,
      yearsOfExperienceWithRentals: lead.yearsOfExperienceWithRentals,
      tellUsMoreAboutProperty: lead.tellUsMoreAboutProperty,
      address: lead.address,
      city: lead.city,
      state: lead.state,
      zip: lead.zip,
      adjustedGrossRentTarget: lead.adjustedGrossRentTarget ?? null,
      onlineFee: lead.onlineFee ?? null,
      onlineClean: lead.onlineClean ?? null,
      workingBalance: lead.workingBalance ?? null,
      annualLinenAmount: lead.annualLinenAmount ?? null,
      offlineFee: lead.offlineFee ?? null,
      purchaseKitchenItems: lead.purchaseKitchenItems ?? false,
      kitchenBudget: lead.kitchenBudget ?? null,
      furnishUnit: lead.furnishUnit ?? false,
      furnishBudget: lead.furnishBudget ?? null,
      oneBedroom: lead.oneBedroom ?? false,
      twoBedroom: lead.twoBedroom ?? false,
      threeBedroom: lead.threeBedroom ?? false,
      numberOfBeds: lead.numberOfBeds,
      numberOfBaths: lead.numberOfBaths,
      approxSqFootage: lead.approxSqFootage,
      propertyTypeId: lead.propertyTypeId,
      propertyCode: lead.propertyCode,
      propertyOffice: lead.propertyOffice,
      tellUsWhatYouLikeMostAboutYourProperty: lead.tellUsWhatYouLikeMostAboutYourProperty,
      tellUsAnyDrawbacks: lead.tellUsAnyDrawbacks,
      preferredContactMethod: lead.preferredContactMethod,
      timeDateForContact: lead.timeDateForContact,
      notes: lead.notes,
      emailPhoneConsent: lead.emailPhoneConsent ?? false,
      smsConsent: lead.smsConsent ?? false,
      isActive: lead.isActive ?? false
    };
  }

  mapLeadRentalReportRows(rows: LeadRentalResponse[]): UnifiedLeadRow[] {
    return (rows || []).map(row => {
      const source = row as unknown as Record<string, unknown>;
      return {
        leadType: 'Rental',
        officeId: Number(row.officeId || 0),
        leadStateId: Number(row.leadStateId || 0),
        agentId: row.agentId,
        agentLabel: this.resolveLeadReportAgentLabelFromPayload(source, row.agentId),
        createdOn: this.resolveLeadReportCreatedOn(source)
      };
    });
  }

  mapLeadOwnerReportRows(rows: LeadOwnerResponse[]): UnifiedLeadRow[] {
    return (rows || []).map(row => {
      const source = row as unknown as Record<string, unknown>;
      return {
        leadType: 'Owner',
        officeId: Number(row.officeId || 0),
        leadStateId: Number(row.leadStateId || 0),
        agentId: row.agentId,
        agentLabel: this.resolveLeadReportAgentLabelFromPayload(source, row.agentId),
        createdOn: this.resolveLeadReportCreatedOn(source)
      };
    });
  }

  mapLeadGeneralReportRows(rows: LeadGeneralResponse[]): UnifiedLeadRow[] {
    return (rows || []).map(row => {
      const source = row as unknown as Record<string, unknown>;
      return {
        leadType: 'General',
        officeId: Number(row.officeId || 0),
        leadStateId: Number(row.leadStateId || 0),
        agentId: null,
        agentLabel: 'N/A (General)',
        createdOn: this.resolveLeadReportCreatedOn(source)
      };
    });
  }

  mapLeadPartnerReportRows(rows: LeadPartnerResponse[]): UnifiedLeadRow[] {
    return (rows || []).map(row => {
      const source = row as unknown as Record<string, unknown>;
      return {
        leadType: 'Partner',
        officeId: Number(row.officeId || 0),
        leadStateId: Number(row.leadStateId || 0),
        agentId: null,
        agentLabel: 'N/A (Partner)',
        createdOn: this.resolveLeadReportCreatedOn(source)
      };
    });
  }

  resolveLeadReportAgentLabelFromPayload(source: Record<string, unknown>, fallbackAgentId: string | null): string {
    const agentName = String(source['agentName'] ?? '').trim();
    if (agentName) {
      return agentName;
    }
    const agentCode = String(source['agentCode'] ?? '').trim();
    if (agentCode) {
      return agentCode;
    }
    const agentId = String(fallbackAgentId || '').trim();
    return agentId || 'Unassigned';
  }

  resolveLeadReportCreatedOn(source: Record<string, unknown>): Date | null {
    const rawCreatedOn =
      source['createdOn']
      ?? source['CreatedOn']
      ?? source['createdDate']
      ?? source['CreatedDate']
      ?? source['dateCreated']
      ?? source['DateCreated']
      ?? null;
    if (!rawCreatedOn) {
      return null;
    }
    return this.utility.parseCalendarDateInput(String(rawCreatedOn));
  }
  //#endregion

  //#region Property Mapping
  mapProperties(properties: PropertyListResponse[]): PropertyListDisplay[] {
    const bedPanelClass = ['datatable-dropdown-panel', 'datatable-bed-dropdown-panel'];
    return properties.map<PropertyListDisplay>((o: PropertyListResponse) => {
      const bedroomId1 = this.readPropertyListBedroomTypeId(o, 1);
      const bedroomId2 = this.readPropertyListBedroomTypeId(o, 2);
      const bedroomId3 = this.readPropertyListBedroomTypeId(o, 3);
      const bedroomId4 = this.readPropertyListBedroomTypeId(o, 4);
      const bedrooms = o.bedrooms;
      return {
        propertyId: o.propertyId,
        propertyCode: o.propertyCode,
        externalRefNo: (o.externalRefNo || '').trim() || null,
        propertyLeaseTypeId: o.propertyLeaseTypeId,
        agentId: o.agentId ?? null,
        shortAddress: o.shortAddress,
        officeId: o.officeId,
        officeName: o.officeName,
        owner1Id: o.owner1Id,
        vendorId: o.vendorId,
        contactName: this.resolvePropertyListContactName(o),
        ownerName: this.resolvePropertyListContactName(o),
        unitLevel: o.unitLevel,
        bedrooms,
        bathrooms: o.bathrooms,
        accommodates: o.accommodates,
        squareFeet: o.squareFeet,
        monthlyRate: o.monthlyRate,
        dailyRate: o.dailyRate,
        rateDisplay: this.formatter.formatPropertyListRate(o.monthlyRate, o.dailyRate),
        propertyTypeId: o.propertyTypeId,
        propertyType: (PropertyType[o.propertyTypeId as PropertyType] as string) ?? getPropertyType(o.propertyTypeId),
        departureFee: o.departureFee,
        petFee: o.petFee,
        monthlyUtilityAllowance: o.monthlyUtilityAllowance,
        maidServiceFee: o.maidServiceFee,
        propertyStatusId: o.propertyStatusId,
        bedroomId1,
        bedroomId2,
        bedroomId3,
        bedroomId4,
        bed1Text: this.buildBedSizeListDropdownCell(
          effectiveBedTypeIdForPropertySlot(1, bedrooms, bedroomId1),
          true,
          bedPanelClass
        ),
        bed2Text: this.buildBedSizeListDropdownCell(
          effectiveBedTypeIdForPropertySlot(2, bedrooms, bedroomId2),
          true,
          bedPanelClass
        ),
        bed3Text: this.buildBedSizeListDropdownCell(
          effectiveBedTypeIdForPropertySlot(3, bedrooms, bedroomId3),
          true,
          bedPanelClass
        ),
        bed4Text: this.buildBedSizeListDropdownCell(
          effectiveBedTypeIdForPropertySlot(4, bedrooms, bedroomId4),
          true,
          bedPanelClass
        ),
        onlineChecked: o.onlineChecked === true,
        offlineChecked: o.offlineChecked === true,
        externalCalendars: this.mapPropertyICalsFromResponse(o.externalCalendars),
        isActive: o.isActive,
        unfurnished: this.toBooleanValue(o.unfurnished),
      };
    });
  }

  mapPropertyMaintenanceToPropertyListResponseForDashboard(pm: PropertyMaintenance): PropertyListResponse {
    return {
      propertyId: pm.propertyId,
      propertyCode: pm.propertyCode,
      propertyLeaseTypeId: 0,
      shortAddress: pm.shortAddress ?? '',
      officeId: pm.officeId,
      officeName: pm.officeName ?? '',
      owner1Id: null,
      vendorId: null,
      contactName: '',
      availableFrom: pm.availableFrom ?? null,
      availableUntil: pm.availableUntil ?? null,
      unitLevel: 0,
      bedrooms: pm.bedrooms,
      bathrooms: pm.bathrooms,
      accommodates: pm.accommodates,
      squareFeet: pm.squareFeet,
      propertyTypeId: 0,
      unfurnished: false,
      monthlyRate: 0,
      dailyRate: 0,
      departureFee: 0,
      petFee: 0,
      monthlyUtilityAllowance: 0,
      maidServiceFee: 0,
      propertyStatusId: pm.propertyStatusId,
      bedroomId1: pm.bedroomId1,
      bedroomId2: pm.bedroomId2,
      bedroomId3: pm.bedroomId3,
      bedroomId4: pm.bedroomId4,
      onlineChecked: pm.onlineChecked === true,
      offlineChecked: pm.offlineChecked === true,
      isActive: true
    };
  }

  buildPropertyPrimaryOwnerIdByPropertyId(properties: PropertyListResponse[]): Map<string, string> {
    const ownerIdByPropertyId = new Map<string, string>();
    (properties || []).forEach(property => {
      const propertyId = String(property.propertyId || '').trim();
      if (!propertyId) {
        return;
      }

      const leaseTypeId = Number(property.propertyLeaseTypeId);
      const isVendorLeaseType = leaseTypeId === PropertyLeaseType.Direct || leaseTypeId === PropertyLeaseType.ThirdParty;
      const ownerId = String(isVendorLeaseType ? property.vendorId : property.owner1Id || '').trim();
      if (ownerId) {
        ownerIdByPropertyId.set(propertyId, ownerId);
      }
    });
    return ownerIdByPropertyId;
  }

  resolvePropertyListContactName(property: PropertyListResponse): string {
    const contactName = String(property.contactName || '').trim();
    const leaseTypeId = Number(property.propertyLeaseTypeId);
    const isVendorLeaseType = leaseTypeId === PropertyLeaseType.Direct || leaseTypeId === PropertyLeaseType.ThirdParty;
    if (!isVendorLeaseType) {
      return contactName;
    }

    const raw = property as unknown as Record<string, unknown>;
    const vendorCompanyName = String(raw['vendorCompanyName'] ?? raw['companyName'] ?? raw['vendorName'] ?? '').trim();
    const vendorFirstName = String(raw['vendorFirstName'] ?? raw['firstName'] ?? '').trim();
    const vendorLastName = String(raw['vendorLastName'] ?? raw['lastName'] ?? '').trim();

    return this.utility.getVendorDropdownLabel({
      companyName: vendorCompanyName || contactName,
      firstName: vendorFirstName,
      lastName: vendorLastName
    });
  }

  mapPropertyListResponse(raw: Record<string, unknown> | PropertyListResponse): PropertyListResponse {
    const row = raw as Record<string, unknown>;
    return {
      ...(raw as PropertyListResponse),
      externalCalendars: this.mapPropertyICalsFromResponse(row['externalCalendars'] ?? row['ExternalCalendars'] ?? row['externalCalendar'] ?? row['ExternalCalendar'])
    };
  }

  mapPropertyICalsFromResponse(raw: unknown): string[] {
    if (typeof raw === 'string') {
      const url = raw.trim();
      return url ? [url] : [];
    }

    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.map(item => {
      if (typeof item === 'string') {
        return item.trim();
      }

      const row = item as Record<string, unknown>;
      return String(row['iCalUrl'] ?? row['ICalUrl'] ?? '').trim();
    }).filter(url => url.length > 0);
  }

  getPropertyICalUrls(property: { externalCalendars?: string[] | null } | null | undefined): string[] {
    return this.mapPropertyICalsFromResponse(property?.externalCalendars);
  }

  formatPropertyICalUrls(raw: unknown): string {
    return this.getPropertyICalUrls({ externalCalendars: this.mapPropertyICalsFromResponse(raw) }).join(', ');
  }

  mapPropertyResponse(raw: Record<string, unknown>): PropertyResponse {
    const leaseTypeId = raw['propertyLeaseTypeId'] ?? raw['propertyLeaseId'];
    const noticeStatusId = raw['noticeStatusId'] ?? raw['NoticeStatusId'];
    const noticeToVacateId = raw['noticeToVacateId'] ?? raw['NoticeToVacateId'];
    const rest = { ...(raw as Record<string, unknown>) };
    delete rest['propertyLeaseTypeId'];
    delete rest['propertyLeaseId'];
    delete rest['bldgNo'];
    const bldgNoRaw = raw['bldgNo'];
    const bldgNo = bldgNoRaw != null && String(bldgNoRaw).trim() !== '' ? String(bldgNoRaw).trim() : undefined;
    const description = raw['description'] ?? raw['Description'];
    const amenities = raw['amenities'] ?? raw['Amenities'];
    const notes = raw['notes'] ?? raw['Notes'];
    const externalCalendars = raw['externalCalendars'] ?? raw['ExternalCalendars'] ?? raw['externalCalendar'] ?? raw['ExternalCalendar'];
    const confirmationNo = raw['confirmationNo'] ?? raw['ConfirmationNo'];
    const currentReservationRaw = raw['currentReservationId'] ?? raw['CurrentReservationId'];
    const currentReservationId = String(currentReservationRaw ?? '').trim();
    const resolvedCurrentReservationId = !currentReservationId || currentReservationId === '00000000-0000-0000-0000-000000000000' ? null : currentReservationId;
    return {
      ...rest,
      currentReservationId: resolvedCurrentReservationId,
      propertyLeaseTypeId: Number(leaseTypeId ?? 0),
      noticeStatusId: Number(noticeStatusId ?? 0),
      noticeToVacateId: Number(noticeToVacateId ?? 0),
      description: description == null ? null : String(description),
      amenities: amenities == null ? null : String(amenities),
      notes: notes == null ? null : String(notes),
      externalCalendars: this.mapPropertyICalsFromResponse(externalCalendars),
      confirmationNo: confirmationNo == null ? null : String(confirmationNo),
      ...(bldgNo !== undefined ? { bldgNo } : {})
    } as unknown as PropertyResponse;
  }

  mapPropertyToHoverFieldGroups(property: PropertyResponse | null | undefined): PropertyHoverFieldGroups {
    if (!property) {
      return { title: '', subtitle: '', lead: [], beds: [], restLeft: [], restRight: [], description: null };
    }

    const text = (value: string | number | null | undefined): string => {
      const raw = value == null ? '' : String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return raw || '—';
    };
    const yesNo = (value: boolean | null | undefined): string => value === true ? 'Yes' : value === false ? 'No' : '—';
    const money = (value: number | null | undefined): string => {
      const amount = Number(value);
      return Number.isFinite(amount) ? `$${amount.toFixed(2)}` : '—';
    };
    const cityStateZip = [property.city, property.state, property.zip]
      .map(part => String(part || '').trim())
      .filter(part => part.length > 0)
      .join(' ');

    return {
      title: text(property.propertyCode),
      subtitle: text(getPropertyType(property.propertyTypeId)),
      lead: [
        { label: 'Property Code', value: text(property.propertyCode) },
        { label: 'Property Type', value: text(getPropertyType(property.propertyTypeId)) },
        { label: 'Address 1', value: text(property.address1) },
        { label: 'Address 2', value: text(property.address2) },
        { label: 'Suite', value: text(property.suite) },
        { label: 'City State Zip', value: text(cityStateZip) },
        { label: 'Phone', value: text(property.phone) },
        { label: 'Min Stay', value: text(property.minStay) },
        { label: 'Max Stay', value: text(property.maxStay) },
        { label: 'Monthly Rate', value: money(property.monthlyRate) },
        { label: 'Daily Rate', value: money(property.dailyRate) },
        { label: 'Pet Fee', value: money(property.petFee) },
        { label: 'Monthly Utility Allowance', value: money(property.monthlyUtilityAllowance) },
        { label: 'Departure Fee', value: money(property.departureFee) },
        { label: 'Maid Service Fee', value: money(property.maidServiceFee) }
      ],
      beds: [
        { label: 'Beds', value: text(property.bedrooms) },
        { label: 'Baths', value: text(property.bathrooms) },
        { label: 'Sq Feet', value: text(property.squareFeet) },
        { label: 'Accommodates', value: text(property.accommodates) },
        { label: 'Bed1', value: text(getBedSizeType(property.bedroomId1)) },
        { label: 'Bed2', value: text(getBedSizeType(property.bedroomId2)) },
        { label: 'Bed3', value: text(getBedSizeType(property.bedroomId3)) },
        { label: 'Bed4', value: text(getBedSizeType(property.bedroomId4)) },
        { label: 'Sofabed', value: text(getBedSizeType(property.sofabed)) },
        { label: 'Dogs Okay', value: yesNo(property.dogsOkay) },
        { label: 'Cats Okay', value: yesNo(property.catsOkay) },
        { label: 'Pound Limit / Notes', value: text(property.poundLimit) },
        { label: 'Parking', value: yesNo(property.parking) },
        { label: 'Parking Notes', value: text(property.parkingNotes) }
      ],
      restLeft: [
        { label: 'Heating', value: yesNo(property.heating) },
        { label: 'A/C', value: yesNo(property.ac) },
        { label: 'Elevator', value: yesNo(property.elevator) },
        { label: 'Security', value: yesNo(property.security) },
        { label: 'Gated', value: yesNo(property.gated) },
        { label: 'Smoking', value: yesNo(property.smoking) },
        { label: 'Kitchen', value: yesNo(property.kitchen) },
        { label: 'Oven', value: yesNo(property.oven) },
        { label: 'Refrigerator', value: yesNo(property.refrigerator) },
        { label: 'Microwave', value: yesNo(property.microwave) },
        { label: 'Dishwasher', value: yesNo(property.dishwasher) },
        { label: 'Bathtub', value: yesNo(property.bathtub) },
        { label: 'Wash/Dry In Unit', value: yesNo(property.washerDryerInUnit) },
        { label: 'Wash/Dry In Bldg', value: yesNo(property.washerDryerInBldg) }
      ],
      restRight: [
        { label: 'Television', value: yesNo(property.tv) },
        { label: 'Cable', value: yesNo(property.cable) },
        { label: 'Streaming', value: yesNo(property.streaming) },
        { label: 'Fast Internet', value: yesNo(property.fastInternet) },
        { label: 'Deck', value: yesNo(property.deck) },
        { label: 'Patio', value: yesNo(property.patio) },
        { label: 'Yard', value: yesNo(property.yard) },
        { label: 'Garden', value: yesNo(property.garden) },
        { label: 'Common Pool', value: yesNo(property.commonPool) },
        { label: 'Private Pool', value: yesNo(property.privatePool) },
        { label: 'Jacuzzi', value: yesNo(property.jacuzzi) },
        { label: 'Sauna', value: yesNo(property.sauna) },
        { label: 'Gym', value: yesNo(property.gym) }
      ],
      description: { label: 'Description', value: text(property.description) }
    };
  }

  mapPropertyListRows(properties: PropertyListResponse[]): Array<PropertyListDisplay & { propertyStatusText: string; propertyStatusDropdown: { value: string; isOverridable: boolean; toString: () => string } }> {
    const rows = this.mapProperties(properties || []).map(property => {
      const propertyStatusText = getPropertyStatus(property.propertyStatusId);
      return {
        ...property,
        propertyStatusText,
        propertyStatusDropdown: {
          value: propertyStatusText,
          isOverridable: true,
          toString: () => propertyStatusText
        }
      };
    });
    return this.propertySortService.sortByCode(rows, row => row.propertyCode, row => row.officeId);
  }

  mapManagementFeeTypeIdFromApi(raw: number | string | null | undefined): ManagementFeeType {
    if (raw === null || raw === undefined) {
      return ManagementFeeType.FlatRate;
    }
    if (typeof raw === 'string' && raw.toLowerCase() === 'percentage') {
      return ManagementFeeType.Percentage;
    }
    const n = Number(raw);
    if (n === ManagementFeeType.Percentage) {
      return ManagementFeeType.Percentage;
    }
    if (n === ManagementFeeType.Minimum) {
      return ManagementFeeType.Minimum;
    }
    return ManagementFeeType.FlatRate;
  }

  readPropertyListBedroomTypeId(listRow: PropertyListResponse, slot: 1 | 2 | 3 | 4): number {
    const v =
      slot === 1
        ? listRow.bedroomId1
        : slot === 2
          ? listRow.bedroomId2
          : slot === 3
            ? listRow.bedroomId3
            : listRow.bedroomId4;
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  mapPropertiesToBoardProperties(properties: PropertyListResponse[], reservations: ReservationListResponse[]): BoardProperty[] {
    void reservations;
    return (properties || []).map(p => ({
      propertyId: p.propertyId,
      officeId: p.officeId,
      propertyCode: p.propertyCode,
      noticeStatusId: p.noticeStatusId ?? 0,
      address: p.shortAddress,
      monthlyRate: p.monthlyRate,
      dailyRate: p.dailyRate,
      bedsBaths: `${p.bedrooms}/${p.bathrooms}`,
      propertyStatusId: p.propertyStatusId,
      statusLetter: getPropertyStatusLetter(p.propertyStatusId),
      availableFrom: p.availableFrom,
      availableUntil: p.availableUntil,
      isActive: p.isActive !== false
    }));
  }

  mapMobileBoardPropertyCodeClass(noticeStatusId: number | null | undefined): string {
    if (noticeStatusId === NoticeStatusType.GaveNotice) {
      return 'mobile-board-code--gave-notice';
    }
    if (noticeStatusId === NoticeStatusType.MonthToMonth) {
      return 'mobile-board-code--month-to-month';
    }
    return 'mobile-board-code--current';
  }

  mapMobileBoardCalendarDays(startDate: Date | null, endDate: Date | null): CalendarDay[] {
    const days: CalendarDay[] = [];
    const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const start = this.utility.parseCalendarDateInput(startDate) ?? new Date();
    const end = this.utility.parseCalendarDateInput(endDate) ?? new Date();
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    const currentDate = new Date(start);
    let lastMonth = -1;
    while (currentDate.getTime() <= end.getTime()) {
      const date = new Date(currentDate);
      const monthIndex = date.getMonth();
      days.push({
        date,
        dayOfWeek: dayNames[date.getDay()],
        dayNumber: date.getDate(),
        monthName: monthNames[monthIndex],
        isFirstOfMonth: monthIndex !== lastMonth
      });
      lastMonth = monthIndex;
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return days;
  }

  mapMobileBoardMonthGroups(calendarDays: CalendarDay[]): { monthName: string; days: number }[] {
    const groups: { monthName: string; days: number }[] = [];
    let currentMonth = '';
    let dayCount = 0;
    for (const day of calendarDays || []) {
      if (day.monthName !== currentMonth) {
        if (currentMonth) {
          groups.push({ monthName: currentMonth, days: dayCount });
        }
        currentMonth = day.monthName;
        dayCount = 1;
      } else {
        dayCount++;
      }
    }
    if (currentMonth) {
      groups.push({ monthName: currentMonth, days: dayCount });
    }
    return groups;
  }

  mapMobileBoardReservationsByProperty(reservations: ReservationListResponse[]): Map<string, ReservationListResponse[]> {
    const byProperty = new Map<string, ReservationListResponse[]>();
    for (const reservation of reservations || []) {
      const propertyId = reservation.propertyId || '';
      if (!propertyId) {
        continue;
      }
      const existing = byProperty.get(propertyId) || [];
      existing.push(reservation);
      byProperty.set(propertyId, existing);
    }
    return byProperty;
  }

  getMobileBoardReservationForDate(reservations: ReservationListResponse[], date: Date): ReservationListResponse | null {
    const compareDate = this.utility.parseCalendarDateInput(date);
    if (!compareDate) {
      return null;
    }
    compareDate.setHours(0, 0, 0, 0);
    const matches = (reservations || []).filter(reservation => {
      const arrival = this.utility.parseCalendarDateInput(reservation.arrivalDate);
      const departure = this.utility.parseCalendarDateInput(reservation.departureDate);
      if (!arrival || !departure) {
        return false;
      }
      arrival.setHours(0, 0, 0, 0);
      departure.setHours(0, 0, 0, 0);
      return compareDate.getTime() >= arrival.getTime() && compareDate.getTime() <= departure.getTime();
    });
    return matches[0] ?? null;
  }

  getMobileBoardCellColor(reservation: ReservationListResponse | null, date: Date, colorMap: Map<number, string>): string {
    if (!reservation) {
      return '';
    }
    const compareDate = this.utility.parseCalendarDateInput(date);
    const arrival = this.utility.parseCalendarDateInput(reservation.arrivalDate);
    const departure = this.utility.parseCalendarDateInput(reservation.departureDate);
    if (!compareDate || !arrival || !departure) {
      return colorMap.get(reservation.reservationStatusId) || '';
    }
    compareDate.setHours(0, 0, 0, 0);
    arrival.setHours(0, 0, 0, 0);
    departure.setHours(0, 0, 0, 0);
    if (compareDate.getTime() === arrival.getTime() || compareDate.getTime() === departure.getTime()) {
      return colorMap.get(ReservationStatus.ArrivalDeparture) || colorMap.get(reservation.reservationStatusId) || '';
    }
    return colorMap.get(reservation.reservationStatusId) || '';
  }

  getMobileBoardCellText(reservation: ReservationListResponse | null, date: Date, rangeStart: Date | null = null, showReservationNames: boolean = true): string {
    if (!reservation) {
      return '';
    }
    const compareDate = this.utility.parseCalendarDateInput(date);
    const arrival = this.utility.parseCalendarDateInput(reservation.arrivalDate);
    const departure = this.utility.parseCalendarDateInput(reservation.departureDate);
    if (!compareDate || !arrival || !departure) {
      return '';
    }
    compareDate.setHours(0, 0, 0, 0);
    arrival.setHours(0, 0, 0, 0);
    departure.setHours(0, 0, 0, 0);
    if (compareDate.getTime() === arrival.getTime()) {
      return 'A';
    }
    if (compareDate.getTime() === departure.getTime()) {
      return 'D';
    }
    if (reservation.reservationStatusId === ReservationStatus.OwnerBlocked) {
      return 'O';
    }
    if (reservation.reservationStatusId === ReservationStatus.Maintenance) {
      return 'M';
    }
    if (!showReservationNames) {
      return '';
    }
    const name = (this.utility.getReservationBoardLabel(reservation, null) || reservation.tenantName || reservation.contactName || reservation.reservationCode || 'R').toUpperCase().replace(/\s+/g, '');
    if (!name) {
      return 'R';
    }
    const interiorStart = new Date(arrival);
    interiorStart.setDate(interiorStart.getDate() + 1);
    const visibleStart = this.utility.parseCalendarDateInput(rangeStart);
    if (visibleStart) {
      visibleStart.setHours(0, 0, 0, 0);
    }
    const nameStart = visibleStart && visibleStart.getTime() > interiorStart.getTime() ? visibleStart : interiorStart;
    const dayIndex = Math.floor((compareDate.getTime() - nameStart.getTime()) / 86400000);
    if (dayIndex < 0) {
      return name.charAt(0);
    }
    return name.charAt(dayIndex % name.length);
  }

  getMobileBoardCellTextColor(backgroundColor: string): string {
    if (!backgroundColor) {
      return '';
    }
    const hex = backgroundColor.replace('#', '');
    if (hex.length < 6) {
      return '#1e293b';
    }
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return ((r * 299 + g * 587 + b * 114) / 1000) > 128 ? '#000000' : '#ffffff';
  }

  isMobileBoardDateBlockedByAvailability(property: BoardProperty, date: Date): boolean {
    if (!property) {
      return false;
    }

    const compareDate = this.utility.parseCalendarDateInput(date);
    if (!compareDate) {
      return false;
    }
    compareDate.setHours(0, 0, 0, 0);

    const availableFromDate = this.utility.parseCalendarDateInput(property.availableFrom);
    if (availableFromDate) {
      availableFromDate.setHours(0, 0, 0, 0);
      if (compareDate.getTime() < availableFromDate.getTime()) {
        return true;
      }
    }

    const availableUntilDate = this.utility.parseCalendarDateInput(property.availableUntil);
    if (availableUntilDate) {
      availableUntilDate.setHours(0, 0, 0, 0);
      if (compareDate.getTime() > availableUntilDate.getTime()) {
        return true;
      }
    }

    return false;
  }

  mapMobileBoardBlockedCellDisplay(colorMap: Map<number, string>): { color: string; text: string; textColor: string } {
    const color = colorMap.get(ReservationStatus.Offline) || '';
    return {
      color,
      text: 'B',
      textColor: this.getMobileBoardCellTextColor(color)
    };
  }

  mapMobileBoardCellDisplay(
    property: BoardProperty,
    reservation: ReservationListResponse | null,
    date: Date,
    colorMap: Map<number, string>,
    rangeStart: Date | null = null,
    showReservationNames: boolean = true
  ): { color: string; text: string; textColor: string } {
    if (this.isMobileBoardDateBlockedByAvailability(property, date)) {
      return this.mapMobileBoardBlockedCellDisplay(colorMap);
    }

    const color = this.getMobileBoardCellColor(reservation, date, colorMap);
    return {
      color,
      text: this.getMobileBoardCellText(reservation, date, rangeStart, showReservationNames),
      textColor: this.getMobileBoardCellTextColor(color)
    };
  }

  mapVacantPropertyLastDepartureDate(value: Date | null): string {
    if (!value) {
      return 'Never rented';
    }
    const api = this.utility.formatDateOnlyForApi(value);
    if (!api) {
      return 'Never rented';
    }
    return this.formatter.formatDateString(api) || 'Never rented';
  }

  buildPropertyRowBedDropdownCells(
    property: Pick<PropertyListDisplay, 'bedrooms' | 'bedroomId1' | 'bedroomId2' | 'bedroomId3' | 'bedroomId4'>,
    maintenanceRow: MaintenanceListResponse | null | undefined,
    dropdownReadOnly?: boolean
  ): Pick<MaintenanceListDisplay, 'bed1Text' | 'bed2Text' | 'bed3Text' | 'bed4Text'> {
    const panelClasses = ['datatable-dropdown-panel', 'datatable-bed-dropdown-panel'];
    const sourceId = (slot: 1 | 2 | 3 | 4): number => {
      const fromMaintenance =
        slot === 1
          ? maintenanceRow?.bedroomId1
          : slot === 2
            ? maintenanceRow?.bedroomId2
            : slot === 3
              ? maintenanceRow?.bedroomId3
              : maintenanceRow?.bedroomId4;
      const fromProperty =
        slot === 1
          ? property.bedroomId1
          : slot === 2
            ? property.bedroomId2
            : slot === 3
              ? property.bedroomId3
              : property.bedroomId4;
      return fromMaintenance ?? fromProperty;
    };
    return {
      bed1Text: this.buildBedSizeListDropdownCell(
        effectiveBedTypeIdForPropertySlot(1, property.bedrooms, sourceId(1)),
        true,
        panelClasses,
        dropdownReadOnly
      ),
      bed2Text: this.buildBedSizeListDropdownCell(
        effectiveBedTypeIdForPropertySlot(2, property.bedrooms, sourceId(2)),
        true,
        panelClasses,
        dropdownReadOnly
      ),
      bed3Text: this.buildBedSizeListDropdownCell(
        effectiveBedTypeIdForPropertySlot(3, property.bedrooms, sourceId(3)),
        true,
        panelClasses,
        dropdownReadOnly
      ),
      bed4Text: this.buildBedSizeListDropdownCell(
        effectiveBedTypeIdForPropertySlot(4, property.bedrooms, sourceId(4)),
        true,
        panelClasses,
        dropdownReadOnly
      )
    };
  }

  buildBedSizeListDropdownCell(
    bedroomId: number | null | undefined,
    isOverridable: boolean,
    panelClass?: string[],
    dropdownReadOnly?: boolean
  ): PropertyBedDropdownCell {
    const numeric =
      bedroomId === null || bedroomId === undefined ? undefined : Number(bedroomId);
    const key = numeric !== undefined && Number.isFinite(numeric) ? numeric : undefined;
    const value = getBedSizeType(key);
    return {
      value,
      isOverridable,
      ...(panelClass && panelClass.length > 0 ? { panelClass } : {}),
      ...(dropdownReadOnly === true ? { dropdownReadOnly: true } : {}),
      toString: () => value
    };
  }
  //#endregion

  //#region Maintenance Mapping

  mapInspection(inspection: InspectionResponse): InspectionResponse {
    const raw = inspection as unknown as Record<string, unknown>;
    const isActive = raw['isActive'] ?? raw['IsActive'];
    return {
      ...inspection,
      isActive: this.toBooleanFlag(isActive)
    };
  }
  
  mergeWorkOrderForQuickSave(
    sourceWorkOrder: WorkOrderResponse,
    cachedWorkOrder?: WorkOrderResponse | null,
    displayRow?: WorkOrderDisplayList | null
  ): WorkOrderResponse {
    return this.mapWorkOrderResponse({
      ...sourceWorkOrder,
      propertyId: sourceWorkOrder.propertyId ?? cachedWorkOrder?.propertyId ?? displayRow?.propertyId ?? null,
      reservationId: sourceWorkOrder.reservationId ?? cachedWorkOrder?.reservationId ?? displayRow?.reservationId ?? null,
      reservationCode: sourceWorkOrder.reservationCode ?? cachedWorkOrder?.reservationCode ?? displayRow?.reservationCode ?? null,
      title: this.resolveWorkOrderTitle(sourceWorkOrder, cachedWorkOrder, displayRow),
      description: String(
        sourceWorkOrder.description
        ?? cachedWorkOrder?.description
        ?? displayRow?.description
        ?? ''
      ).trim()
    });
  }

  mapWorkOrderResponse(raw: WorkOrderResponse | Record<string, unknown>): WorkOrderResponse {
    const base = raw as WorkOrderResponse;
    const rawRecord = raw as Record<string, unknown>;
    const workOrderItems = this.mapWorkOrderItemsFromApi(rawRecord, base.workOrderItems);
    const businessPrivateRaw = rawRecord['businessPrivate'] ?? rawRecord['BusinessPrivate'] ?? base.businessPrivate;
    const businessPrivate = businessPrivateRaw === true || businessPrivateRaw === 'true' || businessPrivateRaw === 1;

    return {
      ...base,
      workOrderItems,
      businessPrivate,
      journalEntryId: this.mapOptionalJournalEntryId(rawRecord, base.journalEntryId),
      postingStatusId: this.mapOptionalPostingStatusId(rawRecord, base.postingStatusId)
    };
  }

  mapWorkOrderItemsFromApi(
    raw: Record<string, unknown>,
    fallback: WorkOrderResponse['workOrderItems'] | undefined
  ): WorkOrderResponse['workOrderItems'] {
    const collection = raw['workOrderItems'] ?? raw['WorkOrderItems'];
    if (!Array.isArray(collection)) {
      return fallback ?? [];
    }

    return collection.map(item => this.mapWorkOrderItemFromApi(item as Record<string, unknown>));
  }

  mapWorkOrderItemFromApi(raw: Record<string, unknown>): WorkOrderResponse['workOrderItems'][number] {
    return {
      workOrderItemId: String(raw['workOrderItemId'] ?? raw['WorkOrderItemId'] ?? '').trim(),
      workOrderId: String(raw['workOrderId'] ?? raw['WorkOrderId'] ?? '').trim(),
      description: String(raw['description'] ?? raw['Description'] ?? '').trim(),
      receiptId: (() => {
        const value = String(raw['receiptId'] ?? raw['ReceiptId'] ?? '').trim();
        return value.length > 0 ? value : undefined;
      })(),
      laborHours: Number(raw['laborHours'] ?? raw['LaborHours'] ?? 0) || 0,
      laborCost: Number(raw['laborCost'] ?? raw['LaborCost'] ?? 0) || 0,
      itemAmount: Number(raw['itemAmount'] ?? raw['ItemAmount'] ?? 0) || 0
    };
  }

  mapWorkOrderSaveRequest(
    sourceWorkOrder: WorkOrderResponse,
    updates: Partial<Pick<WorkOrderRequest, 'isActive' | 'enteredInQb' | 'businessPrivate' | 'title' | 'description'>> = {}
  ): WorkOrderRequest {
    const hasIsActive = Object.prototype.hasOwnProperty.call(updates, 'isActive');
    const hasEnteredInQb = Object.prototype.hasOwnProperty.call(updates, 'enteredInQb');
    const hasBusinessPrivate = Object.prototype.hasOwnProperty.call(updates, 'businessPrivate');
    const hasTitle = Object.prototype.hasOwnProperty.call(updates, 'title');
    const hasDescription = Object.prototype.hasOwnProperty.call(updates, 'description');

    return {
      workOrderId: sourceWorkOrder.workOrderId,
      workOrderCode: sourceWorkOrder.workOrderCode,
      organizationId: sourceWorkOrder.organizationId,
      officeId: sourceWorkOrder.officeId,
      propertyId: sourceWorkOrder.propertyId ?? null,
      reservationId: sourceWorkOrder.reservationId ?? null,
      reservationCode: sourceWorkOrder.reservationCode ?? null,
      title: hasTitle
        ? String(updates.title ?? '').trim()
        : this.resolveWorkOrderTitle(sourceWorkOrder),
      description: hasDescription
        ? String(updates.description ?? '').trim()
        : String(sourceWorkOrder.description ?? '').trim(),
      workOrderTypeId: sourceWorkOrder.workOrderTypeId,
      applyMarkup: sourceWorkOrder.applyMarkup === true,
      workOrderDate: sourceWorkOrder.workOrderDate,
      useDepartureFee: sourceWorkOrder.useDepartureFee === true,
      workOrderItems: (sourceWorkOrder.workOrderItems || []).map(item => ({
        workOrderItemId: item.workOrderItemId,
        workOrderId: item.workOrderId,
        description: item.description ?? '',
        receiptId: item.receiptId,
        laborHours: item.laborHours ?? 0,
        laborCost: item.laborCost ?? 0,
        itemAmount: item.itemAmount ?? 0
      })),
      isActive: hasIsActive ? (updates.isActive === true) : sourceWorkOrder.isActive,
      enteredInQb: hasEnteredInQb ? (updates.enteredInQb === true) : (sourceWorkOrder.enteredInQb === true),
      businessPrivate: hasBusinessPrivate ? (updates.businessPrivate === true) : (sourceWorkOrder.businessPrivate === true)
    };
  }

  mapWorkOrderUpdateRequest(
    sourceWorkOrder: WorkOrderResponse,
    changedCheckboxColumn: 'isActive' | 'enteredInQb',
    nextValue: boolean
  ): WorkOrderRequest {
    return this.mapWorkOrderSaveRequest(
      sourceWorkOrder,
      changedCheckboxColumn === 'isActive'
        ? { isActive: nextValue }
        : { enteredInQb: nextValue }
    );
  }

resolveWorkOrderTitle(
    sourceWorkOrder: WorkOrderResponse,
    cachedWorkOrder?: WorkOrderResponse | null,
    displayRow?: WorkOrderDisplayList | null
  ): string {
    const candidates = [
      sourceWorkOrder.title,
      cachedWorkOrder?.title,
      displayRow?.title
    ];

    for (const candidate of candidates) {
      const trimmed = String(candidate ?? '').trim();
      if (trimmed) {
        return trimmed;
      }
    }

    const description = String(
      sourceWorkOrder.description
      ?? cachedWorkOrder?.description
      ?? displayRow?.description
      ?? ''
    ).trim();
    if (!description) {
      return '';
    }

    const firstSentence = description.split(/[.!?](?:\s|$)/)[0]?.trim() ?? '';
    return (firstSentence || description).slice(0, 1000);
  }

  mapWorkOrderDisplays(workOrders: WorkOrderResponse[]): WorkOrderDisplayList[] {
    return (workOrders || []).map<WorkOrderDisplayList>((workOrder: WorkOrderResponse) => {
      const amount = this.workOrderAmountService.resolveWorkOrderDisplayAmount(workOrder);
      return {
        amount,
        amountDisplay: this.formatter.currencyUsd(amount),
        workOrderId: workOrder.workOrderId,
        workOrderCode: workOrder.workOrderCode ?? '',
        officeId: workOrder.officeId,
        officeName: workOrder.officeName,
        propertyId: workOrder.propertyId,
        propertyCode: workOrder.propertyCode,
        reservationId: workOrder.reservationId ?? null,
        reservationCode: workOrder.reservationCode ?? '',
        title: this.resolveWorkOrderTitle(workOrder),
        description: workOrder.description ?? '',
        workOrderTypeId: workOrder.workOrderTypeId,
        workOrderType: getWorkOrderType(workOrder.workOrderTypeId),
        applyMarkup: workOrder.applyMarkup === true,
        workOrderDate: this.formatter.formatDateString(workOrder.workOrderDate),
        enteredInQb: workOrder.enteredInQb === true,
        businessPrivate: workOrder.businessPrivate === true,
        postingStatusId: workOrder.postingStatusId ?? null,
        isActive: workOrder.isActive,
        createdBy: workOrder.createdBy ?? workOrder.modifiedBy ?? ''
      };
    });
  }

  mapOwnerStatementDisplay(statement: OwnerStatementResponse): OwnerStatementListDisplay {
    const expectedValue = Number(statement.expected) || 0;
    const prePaidValue = Number(statement.prePaid) || 0;
    const paidIncomeValue = Number(statement.paidIncome) || 0;
    const outstandingValue = Number(statement.outstanding) || 0;
    const incomeValue = Number(statement.income) || 0;
    const expensesValue = Number(statement.expenses) || 0;
    const balanceValue = Number(statement.balance) || 0;
    const workingCapitalValue = Number(statement.workingCapital) || 0;
    const workingCapitalBalanceDueValue = Number(statement.workingCapitalBalanceDue) || 0;

    return {
      officeId: Number(statement.officeId) || 0,
      officeName: statement.officeName || '',
      ownerName: statement.ownerNameLine,
      propertyCode: statement.propertyCode || '',
      expected: this.formatter.currencyUsd(expectedValue),
      prePaid: this.formatter.currencyUsd(prePaidValue),
      paidIncome: this.formatter.currencyUsd(paidIncomeValue),
      outstanding: this.formatter.currencyUsd(outstandingValue),
      income: this.formatter.currencyUsd(incomeValue),
      expenses: this.formatter.currencyUsd(expensesValue),
      balance: this.formatter.currencyUsd(balanceValue),
      workingCapital: this.formatter.currencyUsd(workingCapitalValue),
      workingCapitalBalanceDue: this.formatter.currencyUsd(workingCapitalBalanceDueValue),
      expectedValue,
      prePaidValue,
      paidIncomeValue,
      outstandingValue,
      incomeValue,
      expensesValue,
      balanceValue,
      workingCapitalValue,
      workingCapitalBalanceDueValue
    };
  }

  mapOwnerReportSearchRequest(searchRequest?: MaintenanceListSearchRequest | null): OwnerStatementSearchRequest {
    return {
      officeIds: (searchRequest?.officeIds ?? []).filter(id => id > 0),
      propertyId: searchRequest?.propertyId ?? null,
      startDate: searchRequest?.startDate ?? null,
      endDate: searchRequest?.endDate ?? null
    };
  }

  mapOwnerOwedAllocationOptions(rows: OwnerCashReportRowResponse[]): OwnerOwedAllocationOption[] {
    return (rows ?? [])
      .map(row => {
        const ownerId = (row.ownerId || '').trim();
        const propertyId = (row.propertyId || '').trim();
        const grossOwed = Number(row.ownerPayment) || 0;
        const paidAmount = Number(row.ownerPaymentPaid) || 0;
        return {
          allocationId: `${ownerId}|${propertyId}`,
          ownerId,
          propertyId,
          officeId: row.officeId,
          ownerName: (row.ownerNameLine || row.ownerNames || '').trim(),
          propertyCode: (row.propertyCode || '').trim(),
          owedAmount: this.calculateOwnerStatementRemainingOwed(grossOwed, paidAmount),
          paidAmount
        };
      })
      .filter(option => option.ownerId.length > 0 && option.propertyId.length > 0 && option.owedAmount > 0.005);
  }

  isOwnerOwedFullyPaid(remainingOwedAmount: number, _paidAmount: number): boolean {
    return remainingOwedAmount <= 0.005;
  }

  mapOwnerOwedAllocationOptionLabel(option: OwnerOwedAllocationOption): string {
    const balanceLabel = this.formatter.currencyUsd(option.owedAmount);
    return [option.ownerName, option.propertyCode, `Owed ${balanceLabel}`].filter(part => part.length > 0).join(' — ');
  }

  mapOwnerOwedAllocationId(ownerId: string | null | undefined, propertyId: string | null | undefined): string {
    return `${(ownerId || '').trim()}|${(propertyId || '').trim()}`;
  }

  parseOwnerOwedAllocationId(allocationId: string | null | undefined): { ownerId: string; propertyId: string } | null {
    const parts = (allocationId || '').split('|');
    const ownerId = (parts[0] || '').trim();
    const propertyId = (parts[1] || '').trim();
    if (!ownerId || !propertyId) {
      return null;
    }
    return { ownerId, propertyId };
  }

  mapOwnerCashReportResponse(raw: Record<string, unknown>): OwnerCashReportResponse {
    const rowsRaw = raw['rows'] ?? raw['Rows'] ?? [];
    const activityLinesRaw = raw['propertyActivityLines'] ?? raw['PropertyActivityLines'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapOwnerCashReportRow(row as Record<string, unknown>))
      : [];
    const propertyActivityLines = Array.isArray(activityLinesRaw)
      ? activityLinesRaw.map(line => this.mapOwnerCashReportPropertyActivityLine(line as Record<string, unknown>))
      : [];

    return { rows, propertyActivityLines };
  }

  mapOwnerCashReportRow(raw: Record<string, unknown>): OwnerCashReportRowResponse {
    const companyNameRaw = raw['companyName'] ?? raw['CompanyName'];
    return {
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim(),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      officeName: String(raw['officeName'] ?? raw['OfficeName'] ?? ''),
      ownerId: String(raw['ownerId'] ?? raw['OwnerId'] ?? '').trim() || null,
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? ''),
      companyName: companyNameRaw == null || String(companyNameRaw).trim() === '' ? null : String(companyNameRaw).trim(),
      ownerNames: String(raw['ownerNames'] ?? raw['OwnerNames'] ?? ''),
      ownerNameLine: String(raw['ownerNameLine'] ?? raw['OwnerNameLine'] ?? ''),
      startingBalance: Number(raw['startingBalance'] ?? raw['StartingBalance'] ?? 0),
      receivedIncome: Number(raw['receivedIncome'] ?? raw['ReceivedIncome'] ?? 0),
      ownerExpenses: Number(raw['ownerExpenses'] ?? raw['OwnerExpenses'] ?? 0),
      ownerPayment: Number(raw['ownerPayment'] ?? raw['OwnerPayment'] ?? 0),
      ownerPaymentPaid: Number(raw['ownerPaymentPaid'] ?? raw['OwnerPaymentPaid'] ?? 0),
      endingBalance: Number(raw['endingBalance'] ?? raw['EndingBalance'] ?? 0),
      workingCapital: Number(raw['workingCapital'] ?? raw['WorkingCapital'] ?? 0)
    };
  }

  mapOwnerCashReportPropertyActivityLine(raw: Record<string, unknown>): OwnerStatementPropertyActivityLineResponse {
    return {
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim(),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      activityId: String(raw['activityId'] ?? raw['ActivityId'] ?? '').trim() || null,
      sourceId: String(raw['sourceId'] ?? raw['SourceId'] ?? '').trim() || null,
      journalEntryLineId: String(raw['journalEntryLineId'] ?? raw['JournalEntryLineId'] ?? '').trim() || null,
      journalEntryKindId: Number(raw['journalEntryKindId'] ?? raw['JournalEntryKindId'] ?? 0) || 0,
      activityType: String(raw['activityType'] ?? raw['ActivityType'] ?? ''),
      activityDate: this.utility.coerceCalendarDateStringFromApi(raw['activityDate'] ?? raw['ActivityDate']) ?? '',
      accountingPeriod: String(raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? '').trim(),
      documentCode: String(raw['documentCode'] ?? raw['DocumentCode'] ?? ''),
      sourceDocumentCode: String(raw['sourceDocumentCode'] ?? raw['SourceDocumentCode'] ?? ''),
      description: String(raw['description'] ?? raw['Description'] ?? ''),
      expectedIncome: Number(raw['expectedIncome'] ?? raw['ExpectedIncome'] ?? 0),
      receivedIncome: Number(raw['receivedIncome'] ?? raw['ReceivedIncome'] ?? 0),
      prepaidIncome: Number(raw['prepaidIncome'] ?? raw['PrepaidIncome'] ?? 0),
      expenses: Number(raw['expenses'] ?? raw['Expenses'] ?? 0),
      ownerPayment: Number(raw['ownerPayment'] ?? raw['OwnerPayment'] ?? 0)
    };
  }

  mapOwnerCashReportToOwnerReportSearchResponse(report: OwnerCashReportResponse): OwnerStatementSearchResponse {
    return {
      summaries: (report.rows ?? []).map(row => ({
        officeId: row.officeId,
        officeName: row.officeName,
        ownerId: row.ownerId ?? null,
        propertyId: row.propertyId,
        propertyCode: row.propertyCode,
        companyName: row.companyName ?? null,
        ownerNames: row.ownerNames,
        ownerNameLine: row.ownerNameLine,
        expected: 0,
        prePaid: 0,
        paidIncome: 0,
        outstanding: 0,
        income: row.receivedIncome,
        expenses: row.ownerExpenses,
        balance: row.receivedIncome - row.ownerExpenses,
        startingBalance: row.startingBalance,
        workingCapital: row.workingCapital,
        workingCapitalBalanceDue: row.receivedIncome - row.ownerExpenses,
        ownerPayment: row.ownerPayment,
        endingBalance: row.endingBalance
      })),
      propertyActivityLines: report.propertyActivityLines ?? []
    };
  }

  mapOwnerAccrualReportResponse(raw: Record<string, unknown>): OwnerAccrualReportResponse {
    const rowsRaw = raw['rows'] ?? raw['Rows'] ?? [];
    const activityLinesRaw = raw['propertyActivityLines'] ?? raw['PropertyActivityLines'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapOwnerAccrualReportRow(row as Record<string, unknown>))
      : [];
    const propertyActivityLines = Array.isArray(activityLinesRaw)
      ? activityLinesRaw.map(line => this.mapOwnerCashReportPropertyActivityLine(line as Record<string, unknown>))
      : [];

    return { rows, propertyActivityLines };
  }

  mapOwnerReportsBundleResponse(raw: Record<string, unknown>): OwnerReportsBundleResponse {
    const cashRaw = (raw['cash'] ?? raw['Cash'] ?? {}) as Record<string, unknown>;
    const accrualRaw = (raw['accrual'] ?? raw['Accrual'] ?? {}) as Record<string, unknown>;
    const recapRaw = (raw['recap'] ?? raw['Recap'] ?? {}) as Record<string, unknown>;
    const outstandingRaw = raw['outstandingInvoices'] ?? raw['OutstandingInvoices'];
    return {
      cash: this.mapOwnerCashReportResponse(cashRaw),
      accrual: this.mapOwnerAccrualReportResponse(accrualRaw),
      recap: this.mapRecapReportResponse(recapRaw),
      outstandingInvoices: this.mapOwnerInvoiceOutstandingRows(outstandingRaw)
    };
  }

  mapOwnerInvoiceOutstandingRows(raw: unknown): OwnerInvoiceOutstandingResponse[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.map(row => this.mapOwnerInvoiceOutstandingRow(row as Record<string, unknown>));
  }

  mapOwnerInvoiceOutstandingRow(raw: Record<string, unknown>): OwnerInvoiceOutstandingResponse {
    const accountingPeriodRaw = raw['accountingPeriod'] ?? raw['AccountingPeriod'] ?? '';
    const accountingPeriod = String(accountingPeriodRaw).trim();
    return {
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim(),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      invoiceId: String(raw['invoiceId'] ?? raw['InvoiceId'] ?? '').trim(),
      invoiceCode: String(raw['invoiceCode'] ?? raw['InvoiceCode'] ?? '').trim(),
      accountingPeriod,
      description: String(raw['description'] ?? raw['Description'] ?? '').trim(),
      expectedAmount: Number(raw['expectedAmount'] ?? raw['ExpectedAmount'] ?? 0),
      actualAmount: Number(raw['actualAmount'] ?? raw['ActualAmount'] ?? 0),
      outstanding: Number(raw['outstanding'] ?? raw['Outstanding'] ?? 0)
    };
  }

  filterOwnerStatementOutstandingInvoices(
    rows: OwnerInvoiceOutstandingResponse[] | null | undefined,
    request: OwnerStatementPropertyActivityLineSearchRequest
  ): OwnerInvoiceOutstandingResponse[] {
    const propertyId = (request.propertyId || '').trim();
    const officeIds = new Set((request.officeIds ?? []).filter(id => id > 0));
    const endDate = (request.endDate || request.startDate || '').trim();

    return (rows ?? []).filter(row => {
      if (propertyId && (row.propertyId || '').trim() !== propertyId) {
        return false;
      }

      if (officeIds.size > 0 && !officeIds.has(row.officeId)) {
        return false;
      }

      if (endDate) {
        const rowAccountingPeriod = (row.accountingPeriod || '').trim();
        if (rowAccountingPeriod && rowAccountingPeriod >= endDate) {
          return false;
        }
      }

      return Number(row.outstanding) > 0;
    });
  }

  mapOwnerAccrualReportRow(raw: Record<string, unknown>): OwnerAccrualReportRowResponse {
    const companyNameRaw = raw['companyName'] ?? raw['CompanyName'];
    return {
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim(),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      officeName: String(raw['officeName'] ?? raw['OfficeName'] ?? ''),
      ownerId: String(raw['ownerId'] ?? raw['OwnerId'] ?? '').trim() || null,
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? ''),
      companyName: companyNameRaw == null || String(companyNameRaw).trim() === '' ? null : String(companyNameRaw).trim(),
      ownerNames: String(raw['ownerNames'] ?? raw['OwnerNames'] ?? ''),
      ownerNameLine: String(raw['ownerNameLine'] ?? raw['OwnerNameLine'] ?? ''),
      startingBalance: Number(raw['startingBalance'] ?? raw['StartingBalance'] ?? 0),
      invoicedIncome: Number(raw['invoicedIncome'] ?? raw['InvoicedIncome'] ?? 0),
      ownerExpenses: Number(raw['ownerExpenses'] ?? raw['OwnerExpenses'] ?? 0),
      ownerProfit: Number(raw['ownerProfit'] ?? raw['OwnerProfit'] ?? 0)
    };
  }

  mapOwnerAccrualReportToOwnerReportSearchResponse(report: OwnerAccrualReportResponse): OwnerStatementSearchResponse {
    return {
      summaries: (report.rows ?? []).map(row => ({
        officeId: row.officeId,
        officeName: row.officeName,
        ownerId: row.ownerId ?? null,
        propertyId: row.propertyId,
        propertyCode: row.propertyCode,
        companyName: row.companyName ?? null,
        ownerNames: row.ownerNames,
        ownerNameLine: row.ownerNameLine,
        expected: row.invoicedIncome,
        prePaid: 0,
        paidIncome: 0,
        outstanding: 0,
        income: 0,
        expenses: row.ownerExpenses,
        balance: row.ownerProfit,
        startingBalance: row.startingBalance,
        workingCapital: 0,
        workingCapitalBalanceDue: row.ownerProfit,
        ownerPayment: 0,
        endingBalance: 0
      })),
      propertyActivityLines: report.propertyActivityLines ?? []
    };
  }

  filterOwnerReportSummariesByProperty(
    summaries: OwnerStatementResponse[],
    propertyId?: string | null
  ): OwnerStatementResponse[] {
    const selectedPropertyId = (propertyId || '').trim();
    if (!selectedPropertyId) {
      return summaries || [];
    }

    return (summaries || []).filter(row => (row.propertyId || '').trim() === selectedPropertyId);
  }

  filterOwnerReportPropertyActivityLinesByProperty(
    lines: OwnerStatementPropertyActivityLineResponse[],
    propertyId?: string | null
  ): OwnerStatementPropertyActivityLineResponse[] {
    const selectedPropertyId = (propertyId || '').trim();
    if (!selectedPropertyId) {
      return lines || [];
    }

    return (lines || []).filter(line => (line.propertyId || '').trim() === selectedPropertyId);
  }

  mapOwnerReportOfficeGroups(reports: OwnerStatementResponse[]): OwnerStatementOfficeGroup[] {
    const officeMap = new Map<string, { officeId: number; officeName: string; properties: OwnerStatementPropertyRow[] }>();
    (reports || []).forEach(report => {
      const officeId = Number(report.officeId) || 0;
      const officeName = (report.officeName || '').trim();
      const officeKey = `${officeId}::${officeName.toLowerCase()}`;
      if (!officeMap.has(officeKey)) {
        officeMap.set(officeKey, { officeId, officeName, properties: [] });
      }

      officeMap.get(officeKey)!.properties.push({
        propertyId: report.propertyId || '',
        companyName: report.companyName ?? null,
        ownerNames: report.ownerNames,
        ownerNameLine: report.ownerNameLine,
        ownerId: (report.ownerId || '').trim(),
        propertyCode: report.propertyCode || '',
        expected: Number(report.expected) || 0,
        prePaid: Number(report.prePaid) || 0,
        paidIncome: Number(report.paidIncome) || 0,
        outstanding: Number(report.outstanding) || 0,
        income: Number(report.income) || 0,
        expenses: Number(report.expenses) || 0,
        balance: Number(report.balance) || 0,
        startingBalance: Number(report.startingBalance) || 0,
        workingCapital: Number(report.workingCapital) || 0,
        workingCapitalBalanceDue: Number(report.workingCapitalBalanceDue) || 0,
        ownerPayment: Number(report.ownerPayment) || 0,
        endingBalance: Number(report.endingBalance) || 0
      });
    });

    const officeGroups = Array.from(officeMap.values()).map(office => {
      const compareCodes = this.propertySortService.compareCodes([office.officeId]);
      const properties = [...office.properties].sort((a, b) => compareCodes(a.propertyCode, b.propertyCode));
      const resolvedOfficeName = office.officeName || `Office ${office.officeId}`;
      return {
        rowId: `office:${office.officeId}`,
        officeId: office.officeId,
        officeName: resolvedOfficeName,
        properties,
        expected: properties.reduce((sum, property) => sum + property.expected, 0),
        prePaid: properties.reduce((sum, property) => sum + property.prePaid, 0),
        paidIncome: properties.reduce((sum, property) => sum + property.paidIncome, 0),
        outstanding: properties.reduce((sum, property) => sum + property.outstanding, 0),
        income: properties.reduce((sum, property) => sum + property.income, 0),
        expenses: properties.reduce((sum, property) => sum + property.expenses, 0),
        balance: properties.reduce((sum, property) => sum + property.balance, 0),
        startingBalance: properties.reduce((sum, property) => sum + property.startingBalance, 0),
        workingCapital: properties.reduce((sum, property) => sum + property.workingCapital, 0),
        workingCapitalBalanceDue: properties.reduce((sum, property) => sum + property.workingCapitalBalanceDue, 0),
        ownerPayment: properties.reduce((sum, property) => sum + property.ownerPayment, 0),
        endingBalance: properties.reduce((sum, property) => sum + property.endingBalance, 0)
      };
    });

    return officeGroups.sort((a, b) => a.officeName.localeCompare(b.officeName));
  }

  mapOwnerReportPropertyActivityDisplays(
    propertyRowId: string,
    lines: OwnerStatementPropertyActivityLineResponse[],
    reportKind: 'accrual' | 'cash' = 'accrual'
  ): OwnerStatementPropertyActivityLineDisplay[] {
    return (lines || []).map((line, index) => {
      const expectedIncomeValue = Number(line.expectedIncome) || 0;
      const paidIncomeValue = Number(line.receivedIncome) || 0;
      const prePaidValue = Number(line.prepaidIncome) || 0;
      const expensesValue = Number(line.expenses) || 0;
      const unpaidValue = reportKind === 'accrual'
        ? 0
        : Math.max(0, expectedIncomeValue - paidIncomeValue);
      const ownerProfitValue = Math.max(0, expectedIncomeValue - expensesValue);

      return {
        rowId: `${propertyRowId}:activity:${index}`,
        activityId: (line.activityId || '').trim() || null,
        sourceId: (line.sourceId || '').trim() || null,
        journalEntryLineId: (line.journalEntryLineId || '').trim() || null,
        activityType: line.activityType || '',
        activityDate: this.formatOwnerReportMonthDay(line.activityDate),
        accountingPeriod: (line.accountingPeriod || '').trim() || this.formatOwnerReportMonthDay(line.activityDate),
        documentCode: line.documentCode || '',
        description: line.description || '',
        expectedIncome: this.formatter.currencyUsd(expectedIncomeValue),
        receivedIncome: this.formatter.currencyUsd(paidIncomeValue),
        expenses: this.formatter.currencyUsd(expensesValue),
        ownerPayment: this.formatter.currencyUsd(prePaidValue),
        expectedIncomeValue,
        paidIncomeValue,
        prePaidValue,
        expensesValue,
        unpaidValue,
        ownerProfitValue
      };
    });
  }

  mapOwnerReportPropertyActivityByPropertyRowId(
    lines: OwnerStatementPropertyActivityLineResponse[],
    reportKind: 'accrual' | 'cash' = 'accrual'
  ): Map<string, OwnerStatementPropertyActivityLineDisplay[]> {
    const grouped = new Map<string, OwnerStatementPropertyActivityLineResponse[]>();
    (lines || []).forEach(line => {
      const officeId = Number(line.officeId) || 0;
      const propertyId = (line.propertyId || '').trim();
      if (officeId <= 0 || !propertyId) {
        return;
      }

      const propertyRowId = `property:${officeId}:${propertyId}`;
      const existing = grouped.get(propertyRowId) || [];
      existing.push(line);
      grouped.set(propertyRowId, existing);
    });

    const result = new Map<string, OwnerStatementPropertyActivityLineDisplay[]>();
    grouped.forEach((propertyLines, propertyRowId) => {
      const filteredLines = propertyLines.filter(line => {
        const expectedIncome = Number(line.expectedIncome) || 0;
        const receivedIncome = Number(line.receivedIncome) || 0;
        const prepaidIncome = Number(line.prepaidIncome) || 0;
        const ownerPayment = Number(line.ownerPayment) || 0;
        const expenses = Number(line.expenses) || 0;
        if (reportKind === 'cash') {
          return receivedIncome !== 0 || ownerPayment !== 0 || expenses !== 0;
        }

        return expectedIncome !== 0 || prepaidIncome !== 0 || expenses !== 0;
      });
      if (filteredLines.length === 0) {
        return;
      }

      const sortedLines = this.sortOwnerReportPropertyActivityLines(filteredLines, reportKind);
      result.set(propertyRowId, this.mapOwnerReportPropertyActivityDisplays(propertyRowId, sortedLines, reportKind));
    });

    return result;
  }

  formatOwnerReportMonthDay(inputDate: string): string {
    if (!inputDate) {
      return '';
    }

    const date = this.utility.parseCalendarDateInput(inputDate);
    if (!date) {
      return '';
    }

    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    return `${month}.${year}`;
  }

  mapOwnerStatementMonthLineSearchRequest(searchRequest?: MaintenanceListSearchRequest | null): OwnerStatementMonthLineSearchRequest {
    return {
      officeIds: (searchRequest?.officeIds ?? []).filter(id => id > 0),
      propertyId: searchRequest?.propertyId ?? null,
      startDate: searchRequest?.startDate ?? null,
      endDate: searchRequest?.endDate ?? null
    };
  }

  mapOwnerCashReportToMonthLines(report: OwnerCashReportResponse, request: OwnerStatementMonthLineSearchRequest): OwnerStatementMonthLineResponse[] {
    const periodStartDate = (request.startDate ?? '').trim();
    const periodEndDate = (request.endDate ?? request.startDate ?? '').trim();
    const monthDate = periodEndDate || periodStartDate;

    return (report.rows ?? []).map(row => {
      const ownerId = (row.ownerId || '').trim();
      const propertyId = (row.propertyId || '').trim();
      const income = Number(row.receivedIncome) || 0;
      const expenses = Number(row.ownerExpenses) || 0;
      const startingBalance = Number(row.startingBalance) || 0;
      const workingCapital = Number(row.workingCapital) || 0;
      const grossOwed = Number(row.ownerPayment) || 0;
      const paid = Number(row.ownerPaymentPaid) || 0;
      const ownerPayment = this.calculateOwnerStatementRemainingOwed(grossOwed, paid);
      const endingBalance = this.calculateOwnerStatementEndingBalance(startingBalance, income, expenses, paid);

      return {
        ownerStatementLineId: [row.officeId, ownerId, propertyId].join('|'),
        officeId: row.officeId,
        officeName: row.officeName,
        ownerId,
        ownerName: row.ownerNameLine,
        propertyId,
        propertyCode: row.propertyCode,
        companyName: row.companyName ?? null,
        ownerNames: row.ownerNames,
        monthDate,
        periodStartDate,
        periodEndDate: periodEndDate || periodStartDate,
        expected: 0,
        prePaid: 0,
        paidIncome: 0,
        outstanding: 0,
        startingBalance,
        income,
        expenses,
        balance: income - expenses,
        ownerPayment,
        ownerPaymentPaid: row.ownerPaymentPaid,
        endingBalance,
        workingCapital,
        workingCapitalBalanceDue: income - expenses
      };
    });
  }

  mapOwnerPaymentsRequest(
    lines: OwnerStatementMonthLineListDisplay[],
    paymentDate: string,
    paymentTypeId: number,
    chartOfAccountId: number,
    description: string
  ): OwnerPaymentsRequest {
    const trimmedDescription = (description || '').trim();
    return {
      paymentDate,
      payments: (lines ?? [])
        .map(line => ({
          officeId: line.officeId,
          ownerId: (line.ownerId || '').trim(),
          propertyId: (line.propertyId || '').trim(),
          paymentTypeId,
          chartOfAccountId,
          description: trimmedDescription,
          amount: this.parseCurrencyValue(line.toBePaid || line.ownerPayment)
        }))
        .filter(payment => payment.officeId > 0
          && !!payment.ownerId
          && !!payment.propertyId
          && payment.amount !== 0)
    };
  }

  mapOwnerStatementMonthLineDisplays(rows: OwnerStatementMonthLineResponse[]): OwnerStatementMonthLineListDisplay[] {
    return (rows || []).map(row => ({
      ownerStatementLineId: (row.ownerStatementLineId || '').trim(),
      officeId: row.officeId,
      ownerId: (row.ownerId || '').trim(),
      propertyId: (row.propertyId || '').trim(),
      officeName: (row.officeName || '').trim(),
      ownerName: (row.ownerName || '').trim(),
      propertyCode: (row.propertyCode || '').trim(),
      companyName: row.companyName ?? null,
      ownerNames: (row.ownerNames || row.ownerName || '').trim(),
      monthDate: (row.monthDate || '').trim(),
      periodStartDate: (row.periodStartDate || row.monthDate || '').trim(),
      periodEndDate: (row.periodEndDate || row.monthDate || '').trim(),
      monthDisplay: this.formatOwnerStatementPeriodDisplay(row.periodStartDate ?? row.monthDate, row.periodEndDate ?? row.monthDate),
      startingBalance: this.formatter.currencyUsd(Number(row.startingBalance) || 0),
      income: this.formatter.currencyUsd(Number(row.income) || 0),
      expenses: this.formatter.currencyUsd(Number(row.expenses) || 0),
      ownerPayment: this.formatter.currencyUsd(Number(row.ownerPayment) || 0),
      ownerPaymentPaid: this.formatter.currencyUsd(Number(row.ownerPaymentPaid) || 0),
      endingBalance: this.formatter.currencyUsd(Number(row.endingBalance) || 0),
      workingCapital: this.formatter.currencyUsd(Number(row.workingCapital) || 0)
    }));
  }

  formatOwnerStatementPeriodDisplay(startDate: string | null | undefined, endDate: string | null | undefined): string {
    const start = this.formatOwnerStatementMonthDate(startDate);
    const end = this.formatOwnerStatementMonthDate(endDate);
    if (!start && !end) {
      return '';
    }
    if (!start || start === end) {
      return end || start;
    }
    return `${start} - ${end}`;
  }

  formatOwnerStatementPeriodTitle(startDate: string | null | undefined, endDate: string | null | undefined): string {
    const start = this.utility.parseCalendarDateInput(startDate);
    const end = this.utility.parseCalendarDateInput(endDate ?? startDate);
    if (!start && !end) {
      return '';
    }
    if (!start || !end) {
      const date = start ?? end!;
      return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }

    const startMonth = start.toLocaleString('en-US', { month: 'long' });
    const endMonth = end.toLocaleString('en-US', { month: 'long' });
    const startYear = start.getFullYear();
    const endYear = end.getFullYear();
    if (startMonth === endMonth && startYear === endYear) {
      return `${startMonth} ${startYear}`;
    }
    if (startYear === endYear) {
      return `${startMonth} - ${endMonth} ${endYear}`;
    }
    return `${startMonth} ${startYear} - ${endMonth} ${endYear}`;
  }

  /** Owner statement month label, e.g. "Oct 2026" or "Oct 2026 - Dec 2026". */
  formatOwnerStatementPeriodMonthLabel(startDate: string | null | undefined, endDate: string | null | undefined): string {
    return this.formatOwnerStatementPeriodDisplay(startDate, endDate);
  }

  formatOwnerStatementMonthDate(value: string | null | undefined): string {
    const raw = String(value || '').trim();
    if (!raw) {
      return '';
    }

    const date = this.utility.parseCalendarDateInput(raw);
    if (!date) {
      return raw;
    }

    const month = date.toLocaleDateString('en-US', { month: 'short' });
    return `${month} ${date.getFullYear()}`;
  }

  isOwnerStatementActivityLineInPeriodRange(
    line: OwnerStatementPropertyActivityLineResponse,
    startDate: string | null | undefined,
    endDate: string | null | undefined
  ): boolean {
    const journalEntryKindId = Number(line.journalEntryKindId) || 0;
    if (journalEntryKindId === JournalEntryKind.PrePaymentReceive
      || journalEntryKindId === JournalEntryKind.PrePaymentApply) {
      return false;
    }

    const periodMonth = this.getOwnerStatementAccountingPeriodMonthOrdinal(line.accountingPeriod);
    if (periodMonth == null) {
      return false;
    }

    const rangeStart = this.utility.parseCalendarDateInput(startDate);
    const rangeEnd = this.utility.parseCalendarDateInput(endDate ?? startDate);
    const startMonth = rangeStart ? this.getCalendarMonthOrdinal(rangeStart) : null;
    const endMonth = rangeEnd ? this.getCalendarMonthOrdinal(rangeEnd) : startMonth;
    if (startMonth != null && periodMonth < startMonth) {
      return false;
    }
    if (endMonth != null && periodMonth > endMonth) {
      return false;
    }
    return true;
  }

  getOwnerStatementPropertyActivityKey(officeId: number, propertyId: string): string {
    return `${officeId}|${(propertyId || '').trim()}`;
  }

  groupOwnerStatementActivityLinesByProperty(
    lines: OwnerStatementPropertyActivityLineResponse[],
    startDate: string | null | undefined,
    endDate: string | null | undefined
  ): Map<string, OwnerStatementPropertyActivityLineResponse[]> {
    const grouped = new Map<string, OwnerStatementPropertyActivityLineResponse[]>();
    for (const line of lines ?? []) {
      if (!this.isOwnerStatementActivityLineInPeriodRange(line, startDate, endDate)) {
        continue;
      }

      const key = this.getOwnerStatementPropertyActivityKey(line.officeId, line.propertyId || '');
      const bucket = grouped.get(key) ?? [];
      bucket.push(line);
      grouped.set(key, bucket);
    }
    return grouped;
  }

  calculateOwnerStatementRemainingOwed(grossOwed: number, paidAmount: number): number {
    const remaining = grossOwed - (Number(paidAmount) || 0);
    return remaining <= 0 ? 0 : Math.round(remaining * 100) / 100;
  }

  calculateOwnerStatementEndingBalance(
    startingBalance: number,
    income: number,
    expenses: number,
    ownerPaymentPaid: number
  ): number {
    const endingBalance = startingBalance + income - expenses - (Number(ownerPaymentPaid) || 0);
    return endingBalance < 0 ? 0 : Math.round(endingBalance * 100) / 100;
  }

  filterOwnerStatementPropertyActivityLines(
    lines: OwnerStatementPropertyActivityLineResponse[],
    request: OwnerStatementPropertyActivityLineSearchRequest
  ): OwnerStatementPropertyActivityLineResponse[] {
    const propertyId = (request.propertyId || '').trim();

    return (lines ?? [])
      .filter(line => (line.propertyId || '').trim() === propertyId)
      .sort((a, b) => this.compareOwnerReportPropertyActivityLines(a, b, 'accrual'));
  }

sortOwnerReportPropertyActivityLines(
    lines: OwnerStatementPropertyActivityLineResponse[],
    reportKind: 'accrual' | 'cash'
  ): OwnerStatementPropertyActivityLineResponse[] {
    return [...(lines || [])].sort((a, b) => this.compareOwnerReportPropertyActivityLines(a, b, reportKind));
  }

compareOwnerReportPropertyActivityLines(
    a: OwnerStatementPropertyActivityLineResponse,
    b: OwnerStatementPropertyActivityLineResponse,
    reportKind: 'accrual' | 'cash'
  ): number {
    if (reportKind === 'cash') {
      const dateCompare = this.utility.compareCalendarDateStrings(a.activityDate, b.activityDate);
      if (dateCompare !== 0) {
        return dateCompare;
      }

      const periodCompare = this.compareOwnerReportAccountingPeriods(a.accountingPeriod, b.accountingPeriod);
      if (periodCompare !== 0) {
        return periodCompare;
      }
    } else {
      const periodCompare = this.compareOwnerReportAccountingPeriods(a.accountingPeriod, b.accountingPeriod);
      if (periodCompare !== 0) {
        return periodCompare;
      }

      const dateCompare = this.utility.compareCalendarDateStrings(a.activityDate, b.activityDate);
      if (dateCompare !== 0) {
        return dateCompare;
      }
    }

    const sortOrderCompare = this.getOwnerReportActivityLineSortOrder(a) - this.getOwnerReportActivityLineSortOrder(b);
    if (sortOrderCompare !== 0) {
      return sortOrderCompare;
    }

    return (a.documentCode || '').localeCompare(b.documentCode || '', undefined, { sensitivity: 'base' });
  }

  getOwnerStatementAccountingPeriodMonthOrdinal(value: string | null | undefined): number | null {
    const trimmed = (value || '').trim();
    if (!trimmed || trimmed === '—') {
      return null;
    }

    const monthYearMatch = /^(\d{2})\.(\d{2})$/.exec(trimmed);
    if (monthYearMatch) {
      const month = Number(monthYearMatch[1]);
      const year = 2000 + Number(monthYearMatch[2]);
      if (Number.isFinite(month) && Number.isFinite(year) && month >= 1 && month <= 12) {
        return year * 100 + month;
      }
    }

    const dateOrdinal = this.utility.parseCalendarDateToOrdinal(trimmed);
    if (dateOrdinal == null) {
      return null;
    }

    return Math.floor(dateOrdinal / 100);
  }

  getCalendarMonthOrdinal(date: Date): number {
    return date.getFullYear() * 100 + (date.getMonth() + 1);
  }

compareOwnerReportAccountingPeriods(
    a: string | null | undefined,
    b: string | null | undefined
  ): number {
    const left = this.getOwnerStatementAccountingPeriodMonthOrdinal(a);
    const right = this.getOwnerStatementAccountingPeriodMonthOrdinal(b);
    if (left === null && right === null) {
      return 0;
    }
    if (left === null) {
      return -1;
    }
    if (right === null) {
      return 1;
    }
    return left - right;
  }

getOwnerReportActivityLineSortOrder(line: OwnerStatementPropertyActivityLineResponse): number {
    const expectedIncome = Number(line.expectedIncome) || 0;
    const receivedIncome = Number(line.receivedIncome) || 0;
    const prepaidIncome = Number(line.prepaidIncome) || 0;
    const expenses = Number(line.expenses) || 0;

    if (expenses !== 0 && expectedIncome === 0 && receivedIncome === 0 && prepaidIncome === 0) {
      return 3;
    }
    if (expectedIncome > receivedIncome) {
      return 0;
    }
    if (prepaidIncome !== 0 && expectedIncome === 0 && receivedIncome === 0) {
      return 2;
    }
    if (expectedIncome === 0 && receivedIncome !== 0) {
      return 2;
    }
    return 1;
  }

  resolveIsClearedFlag(value: unknown): boolean {
    if (value === true || value === 1) {
      return true;
    }

    if (value === false || value === 0 || value == null) {
      return false;
    }

    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      return normalized === 'true' || normalized === '1';
    }

    return false;
  }

  parseCurrencyValue(value: string | null | undefined): number {
    const raw = String(value || '').trim();
    if (!raw) {
      return 0;
    }

    const parsed = Number(raw.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  mapReceiptResponse(raw: ReceiptResponse | Record<string, unknown>): ReceiptResponse {
    const base = raw as ReceiptResponse;
    const rawRecord = raw as Record<string, unknown>;
    const receiptDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['receiptDate'] ?? rawRecord['ReceiptDate'] ?? base.receiptDate
      ) ??
      base.receiptDate ??
      '';
    const dueDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['dueDate'] ?? rawRecord['DueDate'] ?? base.dueDate
      ) ??
      receiptDate;
    const accountingPeriod =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['accountingPeriod'] ?? rawRecord['AccountingPeriod'] ?? base.accountingPeriod
      ) ??
      receiptDate;
    const billNumberRaw = rawRecord['billNumber'] ?? rawRecord['BillNumber'] ?? base.billNumber;
    const billNumber =
      billNumberRaw == null || String(billNumberRaw).trim().length === 0
        ? null
        : String(billNumberRaw).trim();
    const paidDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['paidDate'] ?? rawRecord['PaidDate'] ?? base.paidDate
      ) ?? null;
    const paymentDescriptionRaw = rawRecord['paymentDescription'] ?? rawRecord['PaymentDescription'] ?? base.paymentDescription;
    const paymentDescription =
      paymentDescriptionRaw == null || String(paymentDescriptionRaw).trim().length === 0
        ? null
        : String(paymentDescriptionRaw).trim();
    const createdOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['createdOn'] ?? rawRecord['CreatedOn'] ?? base.createdOn
      ) ??
      base.createdOn ??
      '';
    const invoiceIdRaw = rawRecord['invoiceId'] ?? rawRecord['InvoiceId'] ?? base.invoiceId;
    const invoiceId = invoiceIdRaw == null || String(invoiceIdRaw).trim().length === 0
      ? null
      : String(invoiceIdRaw).trim();
    const receiptCodeRaw = rawRecord['receiptCode'] ?? rawRecord['ReceiptCode'] ?? base.receiptCode;
    const receiptCode = String(receiptCodeRaw ?? base.receiptCode ?? '').trim();
    const receiptIdRaw = rawRecord['receiptId'] ?? rawRecord['ReceiptId'] ?? base.receiptId;
    const receiptId = String(receiptIdRaw ?? '').trim();
    const paymentTypeIdRaw = rawRecord['paymentTypeId'] ?? rawRecord['PaymentTypeId'] ?? base.paymentTypeId;
    const paymentTypeId = paymentTypeIdRaw == null ? 0 : Number(paymentTypeIdRaw);
    const checkPrintedRaw = rawRecord['checkPrinted'] ?? rawRecord['CheckPrinted'] ?? base.checkPrinted;
    const checkPrinted = checkPrintedRaw === true || checkPrintedRaw === 'true' || checkPrintedRaw === 1;
    const isUtilityRaw = rawRecord['isUtility'] ?? rawRecord['IsUtility'] ?? base.isUtility;
    const isUtility = isUtilityRaw === true || isUtilityRaw === 'true' || isUtilityRaw === 1;
    const businessPrivateRaw = rawRecord['businessPrivate'] ?? rawRecord['BusinessPrivate'] ?? base.businessPrivate;
    const businessPrivate = businessPrivateRaw === true || businessPrivateRaw === 'true' || businessPrivateRaw === 1;
    const noReceiptAvailableRaw = rawRecord['noReceiptAvailable'] ?? rawRecord['NoReceiptAvailable'] ?? base.noReceiptAvailable;
    const noReceiptAvailable = noReceiptAvailableRaw === true || noReceiptAvailableRaw === 'true' || noReceiptAvailableRaw === 1;
    const agreementLineIdRaw = rawRecord['agreementLineId'] ?? rawRecord['AgreementLineId'] ?? base.agreementLineId;
    const parsedAgreementLineId = Number(agreementLineIdRaw);
    const agreementLineId = Number.isFinite(parsedAgreementLineId) && parsedAgreementLineId > 0
      ? parsedAgreementLineId
      : null;
    const agreementLineNotesRaw = rawRecord['agreementLineNotes'] ?? rawRecord['AgreementLineNotes'] ?? base.agreementLineNotes;
    const agreementLineNotes = agreementLineNotesRaw == null ? null : String(agreementLineNotesRaw).trim() || null;

    return {
      ...base,
      receiptDate,
      dueDate,
      accountingPeriod,
      billNumber,
      paidDate,
      paymentDescription,
      createdOn,
      invoiceId,
      receiptCode,
      receiptId,
      paymentTypeId: Number.isFinite(paymentTypeId) ? paymentTypeId : 0,
      checkPrinted,
      isUtility,
      businessPrivate,
      noReceiptAvailable,
      agreementLineId,
      agreementLineNotes,
      journalEntryId: this.mapOptionalJournalEntryId(rawRecord, base.journalEntryId),
      postingStatusId: this.mapOptionalPostingStatusId(rawRecord, base.postingStatusId),
      splits: this.mapReceiptSplitsFromApi(base.splits, { isUtility })
    };
  }

  mapReceiptSplitsFromApi(
    splits: Split[] | undefined | null,
    options?: { isUtility?: boolean | null }
  ): Split[] {
    const mapped = (splits || []).map(split => this.mapReceiptSplitFromApi(split, options));
    const seenSplitIds = new Set<number>();
    return mapped.filter(split => {
      const splitId = Number(split.receiptSplitId ?? 0);
      if (!Number.isFinite(splitId) || splitId <= 0) {
        return true;
      }
      if (seenSplitIds.has(splitId)) {
        return false;
      }
      seenSplitIds.add(splitId);
      return true;
    });
  }

  readSplitChartOfAccountId(split: Split | Record<string, unknown> | undefined | null): number | null {
    if (!split) {
      return null;
    }
    const record = split as Split & Record<string, unknown>;
    const chartOfAccountId = Number(
      record.chartOfAccountId
      ?? record['ChartOfAccountId']
      ?? 0
    );
    return Number.isFinite(chartOfAccountId) && chartOfAccountId > 0 ? chartOfAccountId : null;
  }

  mapReceiptSplitFromApi(
    raw: Split | Record<string, unknown>,
    options?: { isUtility?: boolean | null }
  ): Split {
    const record = raw as Split & Record<string, unknown>;
    const chartOfAccountId = this.readSplitChartOfAccountId(record) ?? undefined;
    const receiptTypeId = Number(record.receiptTypeId ?? record['ReceiptTypeId'] ?? 0);
    const workOrderId = (record.workOrderId ?? record['WorkOrderId'] ?? null) as string | null;
    const workOrderCode = String(record.workOrderCode ?? record['WorkOrderCode'] ?? record.workOrder ?? record['WorkOrder'] ?? '').trim();
    const mappedSplit: Split = {
      receiptSplitId: (record.receiptSplitId ?? record['ReceiptSplitId'] ?? null) as number | null,
      amount: Number(record.amount ?? record['Amount'] ?? 0) || 0,
      foreignAmount: record.foreignAmount ?? (record['ForeignAmount'] as number | null | undefined) ?? null,
      description: String(record.description ?? record['Description'] ?? '').trim(),
      propertyId: String(record.propertyId ?? record['PropertyId'] ?? '').trim() || null,
      workOrderId,
      workOrderCode,
      workOrder: String(record.workOrder ?? record['WorkOrder'] ?? record.workOrderCode ?? record['WorkOrderCode'] ?? '').trim(),
      receiptTypeId: Number.isFinite(receiptTypeId) ? receiptTypeId : 0,
      chartOfAccountId: chartOfAccountId ?? null,
      chartOfAccountDisplayName: String(
        record.chartOfAccountDisplayName ?? record['ChartOfAccountDisplayName'] ?? ''
      ).trim() || null,
      agreementLineId: Number(record.agreementLineId ?? record['AgreementLineId'] ?? 0) > 0 ? Number(record.agreementLineId ?? record['AgreementLineId']) : null
    };
    const workOrderDisplay = this.resolveReceiptSplitWorkOrderDisplay(mappedSplit, options);
    mappedSplit.workOrder = workOrderDisplay;
    return mappedSplit;
  }

  readonly receiptWorkOrderMissingLabel = 'Missing';

  isReceiptWorkOrderMissingDisplay(value: string | null | undefined): boolean {
    return String(value ?? '').trim() === this.receiptWorkOrderMissingLabel;
  }

  shouldShowMissingWorkOrderForSplit(
    split: Pick<Split, 'receiptTypeId' | 'workOrderId'>,
    isUtility?: boolean | null
  ): boolean {
    const workOrderId = String(split.workOrderId ?? '').trim();
    if (workOrderId) {
      return false;
    }

    const receiptTypeId = Number(split.receiptTypeId ?? -1);
    if (receiptTypeId === ReceiptType.Tenant) {
      return true;
    }
    if (receiptTypeId === ReceiptType.Owner) {
      return isUtility !== true;
    }
    return false;
  }

  resolveReceiptSplitWorkOrderDisplay(
    split: Pick<Split, 'receiptTypeId' | 'workOrderId' | 'workOrderCode' | 'workOrder'>,
    options?: { isUtility?: boolean | null }
  ): string {
    if (this.shouldShowMissingWorkOrderForSplit(split, options?.isUtility)) {
      return this.receiptWorkOrderMissingLabel;
    }
    return String(split.workOrderCode ?? split.workOrder ?? '').trim();
  }

  resolveReceiptWorkOrderListDisplay(
    splits: Split[] | undefined | null,
    options?: { isUtility?: boolean | null }
  ): string {
    const labels = (splits || [])
      .map(split => this.resolveReceiptSplitWorkOrderDisplay(split, options))
      .filter(label => label.length > 0);
    return Array.from(new Set(labels)).join(', ');
  }

  buildReceiptSplitKey(receiptId: string, splitIndex: number, receiptSplitId?: number | null): string {
    const numericSplitId = Number(receiptSplitId);
    const identity = Number.isFinite(numericSplitId) && numericSplitId > 0
      ? `sid-${numericSplitId}`
      : `idx-${splitIndex}`;
    return `${receiptId}::${identity}`;
  }

  resolveFirstMissingWorkOrderSplit(
    receipt: { receiptId: string; splits?: Split[] | null; isUtility?: boolean | null }
  ): { receiptId: string; splitKey: string; receiptTypeId: number } | null {
    const receiptId = String(receipt.receiptId ?? '').trim();
    if (!receiptId) {
      return null;
    }

    const splits = receipt.splits || [];
    for (let index = 0; index < splits.length; index++) {
      const split = splits[index];
      if (!this.shouldShowMissingWorkOrderForSplit(split, receipt.isUtility)) {
        continue;
      }
      return {
        receiptId,
        splitKey: this.buildReceiptSplitKey(receiptId, index, split.receiptSplitId ?? null),
        receiptTypeId: Number(split.receiptTypeId) || 0
      };
    }
    return null;
  }

  mapReceiptSplitsForRequest(splits: Split[] | undefined | null): Split[] {
    return this.mapReceiptSplitsFromApi(splits).map(split => {
      const chartOfAccountId = this.readSplitChartOfAccountId(split);
      const workOrderCode = this.sanitizeReceiptSplitWorkOrderForRequest(split.workOrderCode ?? split.workOrder);
      return {
        receiptSplitId: split.receiptSplitId ?? null,
        amount: Number(split.amount) || 0,
        foreignAmount: split.foreignAmount ?? null,
        description: String(split.description ?? '').trim(),
        propertyId: String(split.propertyId ?? '').trim() || null,
        workOrderId: split.workOrderId ?? null,
        workOrderCode,
        workOrder: workOrderCode,
        receiptTypeId: split.receiptTypeId ?? 0,
        chartOfAccountId,
        agreementLineId: Number(split.agreementLineId ?? 0) > 0 ? Number(split.agreementLineId) : null
      };
    });
  }

  sanitizeReceiptSplitWorkOrderForRequest(value: string | null | undefined): string | null {
    const normalized = String(value ?? '').trim();
    if (!normalized || this.isReceiptWorkOrderMissingDisplay(normalized)) {
      return null;
    }
    return normalized;
  }

  mapReceiptUpdateRequest(
    receipt: ReceiptResponse,
    updates: Partial<Pick<ReceiptRequest, 'bankCardId' | 'vendorId' | 'vendorName' | 'receiptDate' | 'isActive' | 'isUtility' | 'businessPrivate' | 'splits'>> = {}
  ): ReceiptRequest {
    const hasBankCardId = Object.prototype.hasOwnProperty.call(updates, 'bankCardId');
    const hasVendorId = Object.prototype.hasOwnProperty.call(updates, 'vendorId');
    const hasVendorName = Object.prototype.hasOwnProperty.call(updates, 'vendorName');
    const hasReceiptDate = Object.prototype.hasOwnProperty.call(updates, 'receiptDate');
    const hasIsActive = Object.prototype.hasOwnProperty.call(updates, 'isActive');
    const hasIsUtility = Object.prototype.hasOwnProperty.call(updates, 'isUtility');
    const hasBusinessPrivate = Object.prototype.hasOwnProperty.call(updates, 'businessPrivate');

    return {
      receiptId: receipt.receiptId,
      organizationId: receipt.organizationId,
      officeId: receipt.officeId,
      propertyIds: [...(receipt.propertyIds || [])],
      receiptDate: hasReceiptDate ? (updates.receiptDate || '') : (receipt.receiptDate || ''),
      dueDate: receipt.dueDate,
      accountingPeriod: receipt.accountingPeriod,
      billNumber: receipt.billNumber ?? null,
      ticketId: receipt.ticketId || '',
      amount: Number(receipt.amount) || 0,
      foreignAmount: receipt.foreignAmount ?? null,
      currencyId: receipt.currencyId ?? Currency.Usd,
      description: String(receipt.description ?? '').trim(),
      bankCardId: hasBankCardId ? (updates.bankCardId ?? null) : (receipt.bankCardId ?? null),
      vendorId: hasVendorId ? (updates.vendorId ?? null) : (receipt.vendorId ?? null),
      vendorName: hasVendorName ? (updates.vendorName ?? null) : (receipt.vendorName ?? null),
      paidAmount: Number(receipt.paidAmount ?? 0) || 0,
      paidDate: receipt.paidDate ?? null,
      paymentDescription: receipt.paymentDescription ?? null,
      splits: this.mapReceiptSplitsForRequest(updates.splits ?? receipt.splits),
      agreementLineId: receipt.agreementLineId ?? null,
      paymentTypeId: receipt.paymentTypeId,
      checkPrinted: receipt.checkPrinted,
      receiptPath: receipt.receiptPath ?? null,
      noReceiptAvailable: receipt.noReceiptAvailable === true,
      isUtility: hasIsUtility ? (updates.isUtility ?? receipt.isUtility ?? false) : (receipt.isUtility ?? false),
      businessPrivate: hasBusinessPrivate ? (updates.businessPrivate ?? receipt.businessPrivate ?? false) : (receipt.businessPrivate ?? false),
      isActive: hasIsActive ? (updates.isActive ?? receipt.isActive) : receipt.isActive
    };
  }

  mapReceiptDisplays(receipts: ReceiptResponse[]): ReceiptDisplayList[] {
    return (receipts || []).map((receipt: ReceiptResponse): ReceiptDisplayList => {
      const isUtility = receipt.isUtility === true;
      const splits = this.mapReceiptSplitsFromApi(receipt.splits, { isUtility });
      const splitTotalAmount = this.utility.sumCurrencyAmounts(splits.map(split => split.amount));
      const receiptAmount = this.utility.roundCurrency(Number(receipt.amount) || 0);
      const distinctReceiptTypes = Array.from(
        new Set(
          splits
            .map(split => getReceiptType(split.receiptTypeId))
            .filter(typeLabel => typeLabel.length > 0)
        )
      );
      const workOrderDisplay = this.resolveReceiptWorkOrderListDisplay(splits, { isUtility });
      const receiptTypeDisplay = distinctReceiptTypes.join(', ');
      const receiptTypeTooltip = distinctReceiptTypes.join(', ');
      const distinctAccounts = Array.from(
        new Set(
          splits
            .map(split => (split.chartOfAccountDisplayName || '').trim())
            .filter(label => label.length > 0)
        )
      );
      const accountDisplay = distinctAccounts.join(', ');
      const isFirstSplitBill = Number(receipt.bankCardId ?? 0) === 0;
      const vendorDisplay = (receipt.vendorName || '').trim();
      const isSplitAmountValid = this.utility.isSplitTotalWithinDocumentAmount(splitTotalAmount, receiptAmount);
      const paidAmountValue = Number((receipt as ReceiptResponse & { paidAmount?: number }).paidAmount ?? 0) || 0;
      const dueAmountValue = Math.max(0, receiptAmount - paidAmountValue);
      const notes = String((receipt as ReceiptResponse & { notes?: string | null }).notes ?? receipt.agreementLineNotes ?? '').trim();
      return {
        receiptId: receipt.receiptId,
        receiptCode: receipt.receiptCode,
        invoiceId: (receipt as ReceiptResponse & { invoiceId?: string | null }).invoiceId ?? null,
        officeId: receipt.officeId,
        officeName: receipt.officeName,
        propertyIds: receipt.propertyIds || [],
        receiptDate: this.formatter.formatDateString(receipt.receiptDate),
        billNumber: (receipt.billNumber || '').trim() || '—',
        dueDate: this.formatter.formatDateString(receipt.dueDate),
        accountingPeriod: receipt.accountingPeriod,
        period: this.formatter.formatInvoiceListAccountingPeriod(receipt.accountingPeriod),
        created: this.formatter.formatInvoiceListCreatedOn(receipt.createdOn),
        propertyCode: '',
        ticketId: receipt.ticketId,
        description: receipt.description || '',
        descriptionDisplay: receipt.description || '',
        amount: receiptAmount,
        amountDisplay: this.formatter.currencyUsd(receiptAmount),
        foreignAmount: receipt.foreignAmount ?? null,
        currencyId: receipt.currencyId ?? Currency.Usd,
        exchangeRate: receipt.exchangeRate ?? null,
        paidAmountValue,
        dueAmountValue,
        paidAmount: this.formatter.currencyUsd(paidAmountValue),
        paidDate: receipt.paidDate ? this.formatter.formatDateString(receipt.paidDate) : null,
        paymentDescription: (receipt.paymentDescription || '').trim() || null,
        dueAmount: this.formatter.currencyUsd(dueAmountValue),
        splits,
        splitTotalAmount,
        splitTotalDisplay: this.formatter.currencyUsd(splitTotalAmount),
        splitSummaryDisplay: `${splits.length} split${splits.length === 1 ? '' : 's'}`,
        bankCardId: receipt.bankCardId ?? null,
        vendorId: receipt.vendorId ?? null,
        vendorName: receipt.vendorName ?? null,
        agreementLineId: receipt.agreementLineId ?? null,
        notes,
        infoHidden: false,
        bankCardDisplayName: (receipt.bankCardDisplayName || '').trim(),
        accountDisplay,
        vendorDisplay,
        vendorDisplayReadOnly: !isFirstSplitBill,
        isSplitAmountValid,
        workOrderDisplay,
        receiptTypeDisplay,
        receiptTypeTooltip,
        receiptPath: receipt.receiptPath ?? null,
        noReceiptAvailable: receipt.noReceiptAvailable === true,
        isUtility: receipt.isUtility ?? false,
        businessPrivate: receipt.businessPrivate ?? false,
        postingStatusId: receipt.postingStatusId ?? null,
        isActive: receipt.isActive,
        createdBy: receipt.createdBy ?? receipt.createdByName ?? '',
        createdByName: receipt.createdByName ?? receipt.createdBy ?? '',
        modifiedOn: this.formatter.formatDateString(receipt.modifiedOn),
        modifiedBy: receipt.modifiedBy
      };
    });
  }

  mapReceiptDraftUpdateRequest(
    draft: ReceiptDraftResponse,
    updates: Partial<Pick<ReceiptDraftRequest, 'vendorId' | 'vendorName'>> = {}
  ): ReceiptDraftRequest {
    const hasVendorId = Object.prototype.hasOwnProperty.call(updates, 'vendorId');
    const hasVendorName = Object.prototype.hasOwnProperty.call(updates, 'vendorName');
    return {
      receiptDraftId: draft.receiptDraftId,
      organizationId: draft.organizationId,
      officeId: draft.officeId,
      propertyIds: [...(draft.propertyIds || [])],
      receiptDate: draft.receiptDate,
      dueDate: draft.dueDate,
      accountingPeriod: draft.accountingPeriod,
      billNumber: draft.billNumber,
      amount: Number(draft.amount) || 0,
      description: draft.description,
      bankCardId: draft.bankCardId,
      vendorId: hasVendorId ? (updates.vendorId ?? null) : (draft.vendorId ?? null),
      vendorName: hasVendorName ? (updates.vendorName ?? null) : (draft.vendorName ?? null),
      paidAmount: draft.paidAmount,
      paidDate: draft.paidDate,
      paymentDescription: draft.paymentDescription,
      splits: draft.splits || [],
      agreementLineId: draft.agreementLineId,
      receiptPath: draft.receiptPath,
      isUtility: draft.isUtility,
      businessPrivate: draft.businessPrivate,
      isActive: draft.isActive !== false,
      draftSourceFlags: draft.draftSourceFlags ?? ReceiptDraftSourceFlags.None,
      extractionJson: draft.extractionJson ?? null
    };
  }

  mapReceiptDraftDisplays(drafts: ReceiptDraftResponse[]): ReceiptDisplayList[] {
    return (drafts || []).map((draft: ReceiptDraftResponse): ReceiptDisplayList => {
      const isUtility = draft.isUtility === true;
      const splits = this.mapReceiptSplitsFromApi(draft.splits, { isUtility });
      const splitTotalAmount = this.utility.sumCurrencyAmounts(splits.map(split => split.amount));
      const receiptAmount = this.utility.roundCurrency(Number(draft.amount) || 0);
      const distinctReceiptTypes = Array.from(
        new Set(
          splits
            .map(split => getReceiptType(split.receiptTypeId))
            .filter(typeLabel => typeLabel.length > 0)
        )
      );
      const workOrderDisplay = this.resolveReceiptWorkOrderListDisplay(splits, { isUtility }) || this.receiptWorkOrderMissingLabel;
      const receiptTypeDisplay = distinctReceiptTypes.join(', ');
      const receiptTypeTooltip = distinctReceiptTypes.join(', ');
      const distinctAccounts = Array.from(
        new Set(
          splits
            .map(split => (split.chartOfAccountDisplayName || '').trim())
            .filter(label => label.length > 0)
        )
      );
      const accountDisplay = distinctAccounts.join(', ');
      const vendorDisplay = (draft.vendorName || '').trim();
      const isSplitAmountValid = this.utility.isSplitTotalWithinDocumentAmount(splitTotalAmount, receiptAmount);
      const paidAmountValue = Number(draft.paidAmount ?? 0) || 0;
      const dueAmountValue = Math.max(0, receiptAmount - paidAmountValue);
      const notes = String(draft.agreementLineNotes ?? '').trim();
      return {
        receiptId: draft.receiptDraftId,
        receiptCode: draft.draftCode,
        invoiceId: null,
        officeId: Number(draft.officeId ?? 0),
        officeName: draft.officeName || '',
        propertyIds: draft.propertyIds || [],
        receiptDate: this.formatter.formatDateString(draft.receiptDate),
        billNumber: (draft.billNumber || '').trim() || '—',
        dueDate: this.formatter.formatDateString(draft.dueDate),
        accountingPeriod: draft.accountingPeriod ?? '',
        period: this.formatter.formatInvoiceListAccountingPeriod(draft.accountingPeriod),
        created: this.formatter.formatInvoiceListCreatedOn(draft.createdOn),
        propertyCode: '',
        ticketId: '',
        description: draft.description || '',
        descriptionDisplay: draft.description || '',
        amount: receiptAmount,
        amountDisplay: this.formatter.currencyUsd(receiptAmount),
        paidAmountValue,
        dueAmountValue,
        paidAmount: this.formatter.currencyUsd(paidAmountValue),
        paidDate: draft.paidDate ? this.formatter.formatDateString(draft.paidDate) : null,
        paymentDescription: (draft.paymentDescription || '').trim() || null,
        dueAmount: this.formatter.currencyUsd(dueAmountValue),
        splits,
        splitTotalAmount,
        splitTotalDisplay: this.formatter.currencyUsd(splitTotalAmount),
        splitSummaryDisplay: `${splits.length} split${splits.length === 1 ? '' : 's'}`,
        bankCardId: draft.bankCardId ?? null,
        vendorId: draft.vendorId ?? null,
        vendorName: draft.vendorName ?? null,
        agreementLineId: draft.agreementLineId ?? null,
        notes,
        infoHidden: false,
        bankCardDisplayName: (draft.bankCardDisplayName || '').trim(),
        accountDisplay,
        vendorDisplay,
        vendorDisplayReadOnly: false,
        isSplitAmountValid,
        workOrderDisplay,
        receiptTypeDisplay,
        receiptTypeTooltip,
        receiptPath: draft.receiptPath ?? null,
        isUtility: draft.isUtility ?? false,
        businessPrivate: draft.businessPrivate ?? false,
        postingStatusId: null,
        isActive: draft.isActive,
        createdBy: draft.createdBy ?? '',
        createdByName: draft.createdBy ?? '',
        modifiedOn: this.formatter.formatDateString(draft.modifiedOn),
        modifiedBy: draft.modifiedBy
      };
    });
  }

  mapCreditReportLines(lines: CreditReportLineResponse[], section: 'complete' | 'draft' | 'missing' | 'unknown'): CreditReportLineDisplay[] {
    return (lines || []).map((line, index) => ({
      lineKey: `${section}-${line.receiptId || line.receiptDraftId || line.paymentId || index}-${line.chargeDate || ''}-${line.amount}`,
      chargeDate: this.formatter.formatDateString(line.chargeDate) || '—',
      vendor: (line.vendorName || '').trim() || '—',
      workOrderDisplay: this.resolveCreditReportWorkOrderDisplay(line),
      amount: this.formatter.currencyUsd(Number(line.amount) || 0),
      bankCardId: line.bankCardId ?? null,
      cardOwner: '—',
      documentCode: (line.billCodes || line.receiptCode || line.draftCode || line.paymentCode || '').trim() || '—',
      description: (line.description || '').trim(),
      isComplete: section === 'complete',
      isDraft: section === 'draft',
      isMissing: section === 'missing',
      isUnknown: section === 'unknown',
      selected: false,
      disabled: section !== 'missing',
      receiptId: line.receiptId ?? null,
      receiptDraftId: line.receiptDraftId ?? null,
      sourceLine: line
    }));
  }

  mapCreditReportLineFromDraft(line: CreditReportLineDisplay, draft: ReceiptDraftResponse): CreditReportLineDisplay {
    const vendorName = (draft.vendorName || '').trim();
    const draftCode = (draft.draftCode || '').trim();
    return {
      ...line,
      chargeDate: this.formatter.formatDateString(draft.receiptDate) || line.chargeDate,
      vendor: vendorName || '—',
      amount: this.formatter.currencyUsd(Number(draft.amount) || 0),
      bankCardId: draft.bankCardId ?? null,
      documentCode: draftCode || line.documentCode,
      description: (draft.description || '').trim(),
      isComplete: false,
      isDraft: true,
      isMissing: false,
      isUnknown: false,
      selected: false,
      disabled: true,
      receiptDraftId: draft.receiptDraftId,
      sourceLine: line.sourceLine
        ? {
            ...line.sourceLine,
            chargeDate: draft.receiptDate ?? line.sourceLine.chargeDate,
            amount: Number(draft.amount) || 0,
            vendorName: vendorName || null,
            vendorId: draft.vendorId ?? null,
            bankCardId: draft.bankCardId ?? null,
            bankCardDisplayName: (draft.bankCardDisplayName || '').trim() || null,
            description: (draft.description || '').trim() || null,
            receiptDraftId: draft.receiptDraftId,
            draftCode: draftCode || null,
            statementVendorName: line.sourceLine.statementVendorName,
            statementChargeDate: line.sourceLine.statementChargeDate || line.sourceLine.chargeDate,
            statementAmount: line.sourceLine.statementAmount ?? line.sourceLine.amount
          }
        : line.sourceLine
    };
  }

  mapCreditReportLineFromReceipt(line: CreditReportLineDisplay, receipt: ReceiptResponse, stillMatches: boolean): CreditReportLineDisplay {
    const source = line.sourceLine;
    const statementDate = source?.statementChargeDate || source?.chargeDate || null;
    const statementAmount = source?.statementAmount ?? source?.amount ?? 0;
    const statementVendor = (source?.statementVendorName || '').trim();
    if (!stillMatches) {
      const restored: CreditReportLineResponse = {
        ...(source || { amount: Number(statementAmount) || 0 }),
        chargeDate: statementDate,
        amount: Number(statementAmount) || 0,
        vendorName: statementVendor || source?.vendorName || null,
        vendorId: null,
        statementVendorName: statementVendor || source?.statementVendorName || null,
        statementChargeDate: statementDate,
        statementAmount: Number(statementAmount) || 0,
        description: null,
        receiptId: null,
        receiptCode: null,
        receiptDraftId: null,
        draftCode: null
      };
      return {
        ...line,
        chargeDate: this.formatter.formatDateString(statementDate) || line.chargeDate,
        vendor: statementVendor || line.vendor,
        amount: this.formatter.currencyUsd(Number(statementAmount) || 0),
        documentCode: '—',
        description: '',
        workOrderDisplay: '—',
        isComplete: false,
        isDraft: false,
        isMissing: true,
        isUnknown: false,
        selected: false,
        disabled: false,
        receiptId: null,
        receiptDraftId: null,
        sourceLine: restored
      };
    }

    const vendorName = (receipt.vendorName || '').trim();
    const receiptCode = (receipt.receiptCode || '').trim();
    const nextSource: CreditReportLineResponse = {
      ...(source || { amount: Number(receipt.amount) || 0 }),
      chargeDate: receipt.receiptDate,
      amount: Number(receipt.amount) || 0,
      vendorName: vendorName || null,
      vendorId: receipt.vendorId ?? null,
      statementVendorName: statementVendor || source?.statementVendorName || null,
      statementChargeDate: statementDate,
      statementAmount: Number(statementAmount) || 0,
      bankCardId: receipt.bankCardId ?? null,
      bankCardDisplayName: (receipt.bankCardDisplayName || '').trim() || null,
      description: (receipt.description || '').trim() || null,
      receiptId: receipt.receiptId,
      receiptCode: receiptCode || null,
      receiptDraftId: null,
      draftCode: null,
      isUtility: receipt.isUtility ?? false,
      splits: (receipt.splits || []).map(split => ({
        workOrderId: split.workOrderId ?? null,
        workOrderCode: split.workOrderCode ?? null,
        receiptTypeId: Number(split.receiptTypeId ?? 0)
      }))
    };
    return {
      ...line,
      chargeDate: this.formatter.formatDateString(receipt.receiptDate) || line.chargeDate,
      vendor: vendorName || '—',
      amount: this.formatter.currencyUsd(Number(receipt.amount) || 0),
      bankCardId: receipt.bankCardId ?? null,
      documentCode: receiptCode || line.documentCode,
      description: (receipt.description || '').trim(),
      workOrderDisplay: this.resolveCreditReportWorkOrderDisplay(nextSource),
      isComplete: true,
      isDraft: false,
      isMissing: false,
      isUnknown: false,
      selected: false,
      disabled: true,
      receiptId: receipt.receiptId,
      receiptDraftId: null,
      sourceLine: nextSource
    };
  }

  mapCreditReportUnknownReceipt(receipt: ReceiptResponse, lineKey?: string | null): CreditReportLineDisplay {
    const vendorName = (receipt.vendorName || '').trim();
    const receiptCode = (receipt.receiptCode || '').trim();
    const source: CreditReportLineResponse = {
      chargeDate: receipt.receiptDate,
      amount: Number(receipt.amount) || 0,
      vendorName: vendorName || null,
      vendorId: receipt.vendorId ?? null,
      statementVendorName: vendorName || null,
      bankCardId: receipt.bankCardId ?? null,
      bankCardDisplayName: (receipt.bankCardDisplayName || '').trim() || null,
      description: (receipt.description || '').trim() || null,
      receiptId: receipt.receiptId,
      receiptCode: receiptCode || null
    };
    return {
      lineKey: (lineKey || '').trim() || `unknown-${receipt.receiptId}`,
      chargeDate: this.formatter.formatDateString(receipt.receiptDate) || '—',
      vendor: vendorName || '—',
      workOrderDisplay: this.resolveCreditReportWorkOrderDisplay(source),
      amount: this.formatter.currencyUsd(Number(receipt.amount) || 0),
      bankCardId: receipt.bankCardId ?? null,
      cardOwner: '—',
      documentCode: receiptCode || '—',
      description: (receipt.description || '').trim(),
      isComplete: false,
      isDraft: false,
      isMissing: false,
      isUnknown: true,
      selected: false,
      disabled: true,
      receiptId: receipt.receiptId,
      receiptDraftId: null,
      sourceLine: source
    };
  }

  mapCreditReportCardOwner(cardName?: string | null): string {
    return (cardName || '').trim() || '—';
  }

  mapCreditReportLinePrefill(line: CreditReportLineDisplay, officeId: number | null): ReceiptPrefill {
    const source = line.sourceLine;
    const amount = Number(source?.amount ?? 0);
    const chargeDate = source?.chargeDate || null;
    return {
      key: `${line.lineKey}-${Date.now()}`,
      officeId,
      receiptDate: chargeDate,
      dueDate: chargeDate,
      accountingPeriod: chargeDate,
      amount: Number.isFinite(amount) ? amount : 0,
      vendorId: Number(line.bankCardId ?? source?.bankCardId ?? 0) > 0 ? null : (source?.vendorId ?? null),
      vendorName: (source?.vendorName || '').trim() || (line.vendor !== '—' ? line.vendor : null),
      bankCardId: line.bankCardId ?? source?.bankCardId ?? null,
      cardPaymentDetected: true,
      description: (source?.description || '').trim() || null
    };
  }

  resolveCreditReportWorkOrderDisplay(line: CreditReportLineResponse): string {
    const splits: Split[] = (line.splits || []).map(split => ({
      amount: 0,
      description: '',
      receiptTypeId: Number(split.receiptTypeId ?? -1),
      workOrderId: split.workOrderId ?? null,
      workOrderCode: (split.workOrderCode || '').trim() || null,
      workOrder: (split.workOrderCode || '').trim() || undefined
    }));
    return this.resolveReceiptWorkOrderListDisplay(splits, { isUtility: line.isUtility }) || this.receiptWorkOrderMissingLabel;
  }

  mapCreditReportReportLines(response: CreditReportResponse): CreditReportLineDisplay[] {
    const proposed = response.createdDrafts || [];
    return [
      ...this.mapCreditReportLines(response.completeMatches || [], 'complete'),
      ...this.mapCreditReportLines(response.draftMatches || [], 'draft'),
      ...this.mapCreditReportLines(proposed.filter(line => !!(line.receiptDraftId || line.draftCode)), 'draft'),
      ...this.mapCreditReportLines(proposed.filter(line => !(line.receiptDraftId || line.draftCode)), 'missing'),
      ...this.mapCreditReportLines(response.unknownMatches || [], 'unknown')
    ];
  }

  mapReceiptSplitDetailLines(receipt: Pick<ReceiptDisplayList, 'receiptId' | 'receiptDate' | 'paidDate' | 'paidAmountValue' | 'paymentDescription' | 'splits'>): ReceiptSplitDetailLineDisplay[] {
    const receiptId = String(receipt.receiptId || '').trim();
    const billDate = (receipt.receiptDate || '').trim() || null;
    const lines: ReceiptSplitDetailLineDisplay[] = (receipt.splits || []).map((split, index) => ({
      lineId: `${receiptId}-split-${split.receiptSplitId ?? index}`,
      lineDate: billDate,
      description: (split.description || '').trim() || '—',
      workOrder: (split.workOrderCode || split.workOrder || '').trim() || '—',
      receiptType: getReceiptType(split.receiptTypeId) || '—',
      account: (split.chartOfAccountDisplayName || '').trim() || '—',
      amount: Number(split.amount) || 0
    }));

    const paidAmountValue = Number(receipt.paidAmountValue ?? 0) || 0;
    const paidDate = (receipt.paidDate || '').trim() || null;
    const paymentDescription = (receipt.paymentDescription || '').trim();
    if (Math.abs(paidAmountValue) > 0.005 || !!paidDate || !!paymentDescription) {
      lines.push({
        lineId: `${receiptId}-payment`,
        lineDate: paidDate,
        description: paymentDescription || 'Payment',
        workOrder: '—',
        receiptType: 'Payment',
        account: '—',
        amount: paidAmountValue,
        rowColor: 'var(--color-success-surface)'
      });
    }

    return lines;
  }
  //#endregion

  //#region Deposit Mapping
  mapDepositResponse(raw: DepositResponse | Record<string, unknown>): DepositResponse {
    const base = raw as DepositResponse;
    const rawRecord = raw as Record<string, unknown>;
    const depositDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['depositDate'] ?? rawRecord['DepositDate'] ?? base.depositDate
      ) ??
      base.depositDate ??
      '';
    const accountingPeriod =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['accountingPeriod'] ?? rawRecord['AccountingPeriod'] ?? base.accountingPeriod
      ) ??
      depositDate;
    const createdOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['createdOn'] ?? rawRecord['CreatedOn'] ?? base.createdOn
      ) ??
      base.createdOn ??
      '';
    const depositCodeRaw = rawRecord['depositCode'] ?? rawRecord['DepositCode'] ?? base.depositCode;
    const depositCode = String(depositCodeRaw ?? base.depositCode ?? '').trim();
    const depositIdRaw = rawRecord['depositId'] ?? rawRecord['DepositId'] ?? base.depositId;
    const depositId = String(depositIdRaw ?? '').trim();
    const journalEntryIdRaw = rawRecord['journalEntryId'] ?? rawRecord['JournalEntryId'] ?? base.journalEntryId;
    const journalEntryId = journalEntryIdRaw == null || String(journalEntryIdRaw).trim().length === 0
      ? null
      : String(journalEntryIdRaw).trim();
    const transferIdRaw = rawRecord['transferId'] ?? rawRecord['TransferId'] ?? base.transferId;
    const transferId = transferIdRaw == null || String(transferIdRaw).trim().length === 0
      ? null
      : String(transferIdRaw).trim();
    const transferCode = String(rawRecord['transferCode'] ?? rawRecord['TransferCode'] ?? base.transferCode ?? '').trim();

    const propertyIdRaw = rawRecord['propertyId'] ?? rawRecord['PropertyId'] ?? base.propertyId;
    const propertyId = propertyIdRaw == null || String(propertyIdRaw).trim().length === 0
      ? null
      : String(propertyIdRaw).trim();
    const modifiedOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['modifiedOn'] ?? rawRecord['ModifiedOn'] ?? base.modifiedOn
      ) ??
      base.modifiedOn ??
      '';
    const bankAccountIdRaw = rawRecord['bankAccountId'] ?? rawRecord['BankAccountId'] ?? base.bankAccountId;
    const parsedBankAccountId = Number(bankAccountIdRaw ?? 0);
    const bankAccountId = Number.isFinite(parsedBankAccountId) && parsedBankAccountId > 0
      ? parsedBankAccountId
      : null;
    const createdBy = String(rawRecord['createdBy'] ?? rawRecord['CreatedBy'] ?? base.createdBy ?? base.createdByName ?? '').trim();
    const createdByName = String(rawRecord['createdByName'] ?? rawRecord['CreatedByName'] ?? base.createdByName ?? createdBy).trim();
    const modifiedBy = String(rawRecord['modifiedBy'] ?? rawRecord['ModifiedBy'] ?? base.modifiedBy ?? '').trim();
    const isActiveRaw = rawRecord['isActive'] ?? rawRecord['IsActive'] ?? base.isActive;
    const isActive = isActiveRaw === true || isActiveRaw === 'true' || isActiveRaw === 1;
    const mappedSplits = this.mapDepositSplitsFromApi(
      (rawRecord['splits'] ?? rawRecord['Splits'] ?? base.splits) as DepositSplit[] | undefined | null
    );
    const mappedPropertyIds = this.normalizeDepositPropertyIds(
      rawRecord['propertyIds'] ?? rawRecord['PropertyIds'] ?? base.propertyIds
    );

    return {
      ...base,
      depositDate,
      accountingPeriod,
      createdOn,
      modifiedOn,
      depositCode,
      depositId,
      journalEntryId,
      transferId,
      transferCode,
      propertyId,
      organizationId: String(rawRecord['organizationId'] ?? rawRecord['OrganizationId'] ?? base.organizationId ?? '').trim(),
      officeId: Number(rawRecord['officeId'] ?? rawRecord['OfficeId'] ?? base.officeId ?? 0) || 0,
      officeName: String(rawRecord['officeName'] ?? rawRecord['OfficeName'] ?? base.officeName ?? '').trim(),
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim(),
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      bankAccountId,
      bankAccountDisplayName: String(rawRecord['bankAccountDisplayName'] ?? rawRecord['BankAccountDisplayName'] ?? base.bankAccountDisplayName ?? '').trim(),
      isActive,
      createdBy: createdBy || createdByName,
      createdByName: createdByName || createdBy,
      modifiedBy,
      postingStatusId: this.mapOptionalPostingStatusId(rawRecord, base.postingStatusId),
      splits: mappedSplits,
      propertyIds: this.resolveDepositPropertyIds(mappedSplits, mappedPropertyIds, propertyId)
    };
  }

normalizeDepositPropertyIds(value: unknown): string[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value
      .map(propertyId => String(propertyId ?? '').trim())
      .filter(propertyId => propertyId.length > 0);
  }

resolveDepositPropertyIds(
    splits: DepositSplit[] | undefined | null,
    existing: string[] | undefined | null,
    headerPropertyId?: string | null
  ): string[] {
    const normalizedExisting = this.normalizeDepositPropertyIds(existing);
    if (normalizedExisting.length > 0) {
      return normalizedExisting;
    }
    const propertyIds = new Set<string>();
    const normalizedHeaderPropertyId = (headerPropertyId || '').trim();
    if (normalizedHeaderPropertyId.length > 0) {
      propertyIds.add(normalizedHeaderPropertyId);
    }
    (splits || [])
      .map(split => (split.propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)
      .forEach(propertyId => propertyIds.add(propertyId));
    return Array.from(propertyIds);
  }

  mapDepositSplitsFromApi(splits: DepositSplit[] | undefined | null): DepositSplit[] {
    const mapped = (splits || []).map(split => this.mapDepositSplitFromApi(split));
    const seenSplitIds = new Set<number>();
    return mapped.filter(split => {
      const splitId = Number(split.depositSplitId ?? 0);
      if (!Number.isFinite(splitId) || splitId <= 0) {
        return true;
      }
      if (seenSplitIds.has(splitId)) {
        return false;
      }
      seenSplitIds.add(splitId);
      return true;
    });
  }

  mapDepositSplitFromApi(raw: DepositSplit | Record<string, unknown>): DepositSplit {
    const record = raw as DepositSplit & Record<string, unknown>;
    const chartOfAccountId = Number(record.chartOfAccountId ?? record['ChartOfAccountId'] ?? 0);
    return {
      depositSplitId: (record.depositSplitId ?? record['DepositSplitId'] ?? null) as number | null,
      amount: Number(record.amount ?? record['Amount'] ?? 0) || 0,
      description: String(record.description ?? record['Description'] ?? '').trim(),
      propertyId: String(record.propertyId ?? record['PropertyId'] ?? '').trim() || null,
      propertyCode: String(record.propertyCode ?? record['PropertyCode'] ?? '').trim() || null,
      reservationId: String(record.reservationId ?? record['ReservationId'] ?? '').trim() || null,
      reservationCode: String(record.reservationCode ?? record['ReservationCode'] ?? '').trim() || null,
      contactId: String(record.contactId ?? record['ContactId'] ?? '').trim() || null,
      contactName: String(record.contactName ?? record['ContactName'] ?? '').trim() || null,
      journalEntryLineId: String(record.journalEntryLineId ?? record['JournalEntryLineId'] ?? '').trim() || null,
      chartOfAccountId: Number.isFinite(chartOfAccountId) && chartOfAccountId > 0 ? chartOfAccountId : null,
      chartOfAccountDisplayName: String(record.chartOfAccountDisplayName ?? record['ChartOfAccountDisplayName'] ?? '').trim() || null
    };
  }

  mapDepositDisplays(deposits: DepositResponse[]): DepositDisplayList[] {
    return (deposits || []).map((deposit: DepositResponse): DepositDisplayList => {
      const splits = this.mapDepositSplitsFromApi(deposit.splits);
      const splitTotalAmount = this.utility.sumCurrencyAmounts(splits.map(split => split.amount));
      const depositAmount = this.utility.roundCurrency(Number(deposit.amount) || 0);
      const distinctAccounts = Array.from(
        new Set(
          splits
            .map(split => (split.chartOfAccountDisplayName || '').trim())
            .filter(label => label.length > 0)
        )
      );
      const propertyIds = this.resolveDepositPropertyIds(splits, deposit.propertyIds, deposit.propertyId);
      return {
        depositId: deposit.depositId,
        depositCode: deposit.depositCode,
        officeId: deposit.officeId,
        officeName: deposit.officeName,
        propertyIds,
        depositDate: this.formatter.formatDateString(deposit.depositDate),
        period: this.formatter.formatListAccountingPeriodDot(deposit.accountingPeriod),
        propertyId: this.resolvePrimaryPropertyId(propertyIds, deposit.propertyId, splits),
        propertyCode: this.buildDepositPropertyCodesDisplay(propertyIds, splits),
        reservationId: this.resolvePrimaryReservationId(splits),
        reservationCode: this.buildDepositReservationCodesDisplay(splits),
        contactName: this.buildDepositContactNamesDisplay(splits),
        descriptionDisplay: deposit.description || '',
        amount: depositAmount,
        amountDisplay: this.formatter.currencyUsd(depositAmount),
        splits,
        splitTotalAmount,
        splitTotalDisplay: this.formatter.currencyUsd(splitTotalAmount),
        splitSummaryDisplay: `${splits.length} split${splits.length === 1 ? '' : 's'}`,
        transferId: deposit.transferId ?? null,
        transferCode: (deposit.transferCode || '').trim(),
        bankAccountId: deposit.bankAccountId ?? null,
        bankAccountDisplay: (deposit.bankAccountDisplayName || '').trim(),
        accountDisplay: distinctAccounts.join(', '),
        isSplitAmountValid: this.utility.isSplitTotalWithinDocumentAmount(splitTotalAmount, depositAmount),
        postingStatusId: deposit.postingStatusId ?? null,
        isActive: deposit.isActive,
        createdBy: deposit.createdBy ?? deposit.createdByName ?? '',
        createdByName: deposit.createdByName ?? deposit.createdBy ?? '',
        modifiedOn: this.formatter.formatDateString(deposit.modifiedOn),
        modifiedBy: deposit.modifiedBy
      };
    });
  }

buildDepositPropertyCodesDisplay(propertyIds: string[], splits: DepositSplit[]): string {
    const codes = new Set<string>();
    (propertyIds || [])
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)
      .forEach(propertyId => {
        const splitCode = (splits || [])
          .find(split => (split.propertyId || '').trim() === propertyId)?.propertyCode;
        if ((splitCode || '').trim().length > 0) {
          codes.add((splitCode || '').trim());
        }
      });
    return Array.from(codes).join(', ');
  }

  resolvePrimaryPropertyId(
    propertyIds: string[],
    headerPropertyId?: string | null,
    splits?: Array<{ propertyId?: string | null }>
  ): string | null {
    const fromHeader = (headerPropertyId || '').trim();
    if (fromHeader.length > 0) {
      return fromHeader;
    }

    for (const propertyId of propertyIds || []) {
      const trimmedPropertyId = (propertyId || '').trim();
      if (trimmedPropertyId.length > 0) {
        return trimmedPropertyId;
      }
    }

    for (const split of splits || []) {
      const trimmedPropertyId = (split.propertyId || '').trim();
      if (trimmedPropertyId.length > 0) {
        return trimmedPropertyId;
      }
    }

    return null;
  }

  resolvePrimaryReservationId(splits?: Array<{ reservationId?: string | null }>): string | null {
    for (const split of splits || []) {
      const trimmedReservationId = (split.reservationId || '').trim();
      if (trimmedReservationId.length > 0) {
        return trimmedReservationId;
      }
    }

    return null;
  }

buildDepositReservationCodesDisplay(splits: DepositSplit[]): string {
    const codes = Array.from(
      new Set(
        (splits || [])
          .map(split => (split.reservationCode || '').trim())
          .filter(code => code.length > 0)
      )
    );
    return codes.join(', ');
  }

buildDepositContactNamesDisplay(splits: DepositSplit[]): string {
    const names = Array.from(
      new Set(
        (splits || [])
          .map(split => (split.contactName || '').trim())
          .filter(name => name.length > 0)
      )
    );
    return names.join(', ');
  }

  mapDepositUpdateRequest(deposit: DepositResponse, isActive: boolean): DepositRequest {
    const splits = this.mapDepositSplitsFromApi(deposit.splits).map(split => ({
      depositSplitId: split.depositSplitId ?? null,
      amount: Number(split.amount) || 0,
      description: (split.description || '').trim(),
      propertyId: split.propertyId ?? null,
      reservationId: split.reservationId ?? null,
      contactId: split.contactId ?? null,
      journalEntryLineId: split.journalEntryLineId ?? null,
      chartOfAccountId: split.chartOfAccountId ?? null
    }));

    return {
      depositId: deposit.depositId,
      organizationId: deposit.organizationId,
      officeId: deposit.officeId,
      depositDate: deposit.depositDate,
      accountingPeriod: deposit.accountingPeriod,
      amount: Number(deposit.amount) || 0,
      description: (deposit.description || '').trim(),
      propertyId: deposit.propertyId ?? null,
      bankAccountId: deposit.bankAccountId ?? null,
      splits,
      journalEntryId: deposit.journalEntryId ?? null,
      isActive
    };
  }
  //#endregion

  //#region Payment Mapping
  normalizePaymentTypeId(raw: unknown): number | null {
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  hasLinkedDeposit(depositId: string | null | undefined): boolean {
    const normalizedDepositId = (depositId || '').trim();
    return normalizedDepositId.length > 0
      && normalizedDepositId !== '00000000-0000-0000-0000-000000000000';
  }

  mapPaymentResponse(raw: PaymentResponse | Record<string, unknown>): PaymentResponse {
    const base = raw as PaymentResponse;
    const rawRecord = raw as Record<string, unknown>;
    const paymentDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['paymentDate'] ?? rawRecord['PaymentDate'] ?? base.paymentDate
      ) ??
      base.paymentDate ??
      '';
    const createdOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['createdOn'] ?? rawRecord['CreatedOn'] ?? base.createdOn
      ) ??
      base.createdOn ??
      '';
    const modifiedOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['modifiedOn'] ?? rawRecord['ModifiedOn'] ?? base.modifiedOn
      ) ??
      base.modifiedOn ??
      '';
    const paymentId = String(rawRecord['paymentId'] ?? rawRecord['PaymentId'] ?? base.paymentId ?? '').trim();
    const paymentCode = String(rawRecord['paymentCode'] ?? rawRecord['PaymentCode'] ?? base.paymentCode ?? '').trim();
    const depositIdRaw = rawRecord['depositId'] ?? rawRecord['DepositId'] ?? base.depositId;
    const depositId = depositIdRaw == null || String(depositIdRaw).trim().length === 0
      ? null
      : String(depositIdRaw).trim();
    const paymentKindIdRaw = rawRecord['paymentKindId'] ?? rawRecord['PaymentKindId'] ?? base.paymentKindId;
    const paymentKindId = Number(paymentKindIdRaw ?? 0) || 0;
    const paymentTypeIdRaw = rawRecord['paymentTypeId'] ?? rawRecord['PaymentTypeId'] ?? base.paymentTypeId;
    const paymentTypeId = this.normalizePaymentTypeId(paymentTypeIdRaw);
    const costCodeIdRaw = rawRecord['costCodeId'] ?? rawRecord['CostCodeId'] ?? base.costCodeId;
    const costCodeId = Number(costCodeIdRaw ?? 0) || 0;
    const createdBy = String(rawRecord['createdBy'] ?? rawRecord['CreatedBy'] ?? base.createdBy ?? base.createdByName ?? '').trim();
    const createdByName = String(rawRecord['createdByName'] ?? rawRecord['CreatedByName'] ?? base.createdByName ?? createdBy).trim();
    const modifiedBy = String(rawRecord['modifiedBy'] ?? rawRecord['ModifiedBy'] ?? base.modifiedBy ?? '').trim();
    const isActiveRaw = rawRecord['isActive'] ?? rawRecord['IsActive'] ?? base.isActive;
    const isActive = isActiveRaw === true || isActiveRaw === 'true' || isActiveRaw === 1;
    const invoiceAllocations = this.mapPaymentLedgerLinesFromApi(
      (rawRecord['invoiceAllocations'] ?? rawRecord['InvoiceAllocations'] ?? rawRecord['ledgerLines'] ?? rawRecord['LedgerLines'] ?? base.invoiceAllocations ?? base.ledgerLines) as PaymentLedgerLine[] | undefined | null
    );
    const billAllocations = this.mapPaymentBillAllocationsFromApi(
      (rawRecord['billAllocations'] ?? rawRecord['BillAllocations'] ?? base.billAllocations) as PaymentBillAllocation[] | undefined | null
    );
    const ownerAllocations = this.mapPaymentOwnerAllocationsFromApi(
      (rawRecord['ownerAllocations'] ?? rawRecord['OwnerAllocations'] ?? base.ownerAllocations) as PaymentOwnerAllocation[] | undefined | null
    );
    const chartOfAccountIdRaw = rawRecord['chartOfAccountId'] ?? rawRecord['ChartOfAccountId'] ?? base.chartOfAccountId;
    const chartOfAccountId = chartOfAccountIdRaw == null ? null : Number(chartOfAccountIdRaw) || null;

    return {
      ...base,
      paymentId,
      paymentCode,
      organizationId: String(rawRecord['organizationId'] ?? rawRecord['OrganizationId'] ?? base.organizationId ?? '').trim(),
      officeId: Number(rawRecord['officeId'] ?? rawRecord['OfficeId'] ?? base.officeId ?? 0) || 0,
      officeName: String(rawRecord['officeName'] ?? rawRecord['OfficeName'] ?? base.officeName ?? '').trim(),
      paymentDate,
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      costCodeId,
      costCodeDescription: String(rawRecord['costCodeDescription'] ?? rawRecord['CostCodeDescription'] ?? base.costCodeDescription ?? '').trim(),
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim(),
      paymentKindId,
      paymentTypeId,
      paymentTypeDescription: (String(rawRecord['paymentTypeDescription'] ?? rawRecord['PaymentTypeDescription'] ?? base.paymentTypeDescription ?? '').trim())
        || getPaymentTypeLabel(paymentTypeId),
      depositId,
      depositCode: String(rawRecord['depositCode'] ?? rawRecord['DepositCode'] ?? base.depositCode ?? '').trim(),
      postingStatusId: this.mapOptionalPostingStatusId(rawRecord, base.postingStatusId),
      isActive,
      invoiceAllocations,
      ledgerLines: invoiceAllocations,
      billAllocations,
      ownerAllocations,
      chartOfAccountId,
      createdOn,
      createdBy: createdBy || createdByName,
      createdByName: createdByName || createdBy,
      modifiedOn,
      modifiedBy
    };
  }

  mapPaymentLedgerLinesFromApi(lines: PaymentLedgerLine[] | undefined | null): PaymentLedgerLine[] {
    return (lines || []).map(line => this.mapPaymentLedgerLineFromApi(line));
  }

  mapPaymentBillAllocationsFromApi(allocations: PaymentBillAllocation[] | undefined | null): PaymentBillAllocation[] {
    return (allocations || []).map(allocation => this.mapPaymentBillAllocationFromApi(allocation));
  }

  mapPaymentOwnerAllocationsFromApi(allocations: PaymentOwnerAllocation[] | undefined | null): PaymentOwnerAllocation[] {
    return (allocations || []).map(allocation => this.mapPaymentOwnerAllocationFromApi(allocation));
  }

  mapPaymentOwnerAllocationFromApi(raw: PaymentOwnerAllocation | Record<string, unknown>): PaymentOwnerAllocation {
    const base = raw as PaymentOwnerAllocation;
    const rawRecord = raw as Record<string, unknown>;

    return {
      paymentOwnerAllocationId: String(rawRecord['paymentOwnerAllocationId'] ?? rawRecord['PaymentOwnerAllocationId'] ?? base.paymentOwnerAllocationId ?? '').trim(),
      paymentId: String(rawRecord['paymentId'] ?? rawRecord['PaymentId'] ?? base.paymentId ?? '').trim(),
      ownerId: String(rawRecord['ownerId'] ?? rawRecord['OwnerId'] ?? base.ownerId ?? '').trim(),
      ownerName: String(rawRecord['ownerName'] ?? rawRecord['OwnerName'] ?? base.ownerName ?? '').trim(),
      propertyId: String(rawRecord['propertyId'] ?? rawRecord['PropertyId'] ?? base.propertyId ?? '').trim(),
      propertyCode: String(rawRecord['propertyCode'] ?? rawRecord['PropertyCode'] ?? base.propertyCode ?? '').trim(),
      lineNumber: Number(rawRecord['lineNumber'] ?? rawRecord['LineNumber'] ?? base.lineNumber ?? 0) || 0,
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim()
    };
  }

  mapPaymentBillAllocationFromApi(raw: PaymentBillAllocation | Record<string, unknown>): PaymentBillAllocation {
    const base = raw as PaymentBillAllocation;
    const rawRecord = raw as Record<string, unknown>;
    const costCodeIdRaw = rawRecord['costCodeId'] ?? rawRecord['CostCodeId'] ?? base.costCodeId;
    const costCodeId = costCodeIdRaw == null ? null : Number(costCodeIdRaw) || null;

    return {
      paymentBillAllocationId: String(rawRecord['paymentBillAllocationId'] ?? rawRecord['PaymentBillAllocationId'] ?? base.paymentBillAllocationId ?? '').trim(),
      paymentId: String(rawRecord['paymentId'] ?? rawRecord['PaymentId'] ?? base.paymentId ?? '').trim(),
      receiptId: String(rawRecord['receiptId'] ?? rawRecord['ReceiptId'] ?? base.receiptId ?? '').trim(),
      receiptCode: String(rawRecord['receiptCode'] ?? rawRecord['ReceiptCode'] ?? base.receiptCode ?? '').trim(),
      vendorId: String(rawRecord['vendorId'] ?? rawRecord['VendorId'] ?? base.vendorId ?? '').trim() || null,
      vendorName: String(rawRecord['vendorName'] ?? rawRecord['VendorName'] ?? base.vendorName ?? '').trim(),
      lineNumber: Number(rawRecord['lineNumber'] ?? rawRecord['LineNumber'] ?? base.lineNumber ?? 0) || 0,
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      costCodeId,
      costCodeDescription: String(rawRecord['costCodeDescription'] ?? rawRecord['CostCodeDescription'] ?? base.costCodeDescription ?? '').trim(),
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim()
    };
  }

  mapPaymentLedgerLineFromApi(raw: PaymentLedgerLine | Record<string, unknown>): PaymentLedgerLine {
    const base = raw as PaymentLedgerLine;
    const rawRecord = raw as Record<string, unknown>;
    const ledgerLineDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['ledgerLineDate'] ?? rawRecord['LedgerLineDate'] ?? base.ledgerLineDate
      ) ??
      base.ledgerLineDate ??
      '';
    const reservationIdRaw = rawRecord['reservationId'] ?? rawRecord['ReservationId'] ?? base.reservationId;
    const reservationId = reservationIdRaw == null || String(reservationIdRaw).trim().length === 0
      ? null
      : String(reservationIdRaw).trim();

    return {
      ledgerLineId: String(rawRecord['ledgerLineId'] ?? rawRecord['LedgerLineId'] ?? base.ledgerLineId ?? '').trim(),
      invoiceId: String(rawRecord['invoiceId'] ?? rawRecord['InvoiceId'] ?? base.invoiceId ?? '').trim(),
      invoiceCode: String(rawRecord['invoiceCode'] ?? rawRecord['InvoiceCode'] ?? base.invoiceCode ?? '').trim(),
      lineNumber: Number(rawRecord['lineNumber'] ?? rawRecord['LineNumber'] ?? base.lineNumber ?? 0) || 0,
      reservationId,
      costCodeId: Number(rawRecord['costCodeId'] ?? rawRecord['CostCodeId'] ?? base.costCodeId ?? 0) || 0,
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim(),
      ledgerLineDate,
      paymentId: String(rawRecord['paymentId'] ?? rawRecord['PaymentId'] ?? base.paymentId ?? '').trim(),
      createdOn: this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['createdOn'] ?? rawRecord['CreatedOn'] ?? base.createdOn
      ) ?? base.createdOn,
      createdBy: String(rawRecord['createdBy'] ?? rawRecord['CreatedBy'] ?? base.createdBy ?? '').trim() || undefined,
      modifiedOn: this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['modifiedOn'] ?? rawRecord['ModifiedOn'] ?? base.modifiedOn
      ) ?? base.modifiedOn,
      modifiedBy: String(rawRecord['modifiedBy'] ?? rawRecord['ModifiedBy'] ?? base.modifiedBy ?? '').trim() || undefined
    };
  }

  mapPaymentDisplays(payments: PaymentResponse[]): PaymentDisplayList[] {
    return (payments || []).map((payment: PaymentResponse): PaymentDisplayList => {
      const paymentKindId = Number(payment.paymentKindId ?? 0) || 0;
      const isOutbound = paymentKindId === PaymentKind.Bill;
      const isOwner = paymentKindId === PaymentKind.OwnerOutbound || paymentKindId === PaymentKind.OwnerInbound;
      const ledgerLines = this.mapPaymentLedgerLinesFromApi(payment.invoiceAllocations ?? payment.ledgerLines);
      const billAllocations = this.mapPaymentBillAllocationsFromApi(payment.billAllocations);
      const ownerAllocations = this.mapPaymentOwnerAllocationsFromApi(payment.ownerAllocations);
      const allocatedAmount = isOutbound
        ? billAllocations.reduce((sum, allocation) => sum + (Number(allocation.amount) || 0), 0)
        : isOwner
          ? ownerAllocations.reduce((sum, allocation) => sum + (Number(allocation.amount) || 0), 0)
          : ledgerLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
      const allocationCodes = isOutbound
        ? Array.from(new Set(billAllocations.map(allocation => (allocation.receiptCode || '').trim()).filter(code => code.length > 0)))
        : isOwner
          ? Array.from(new Set(ownerAllocations.map(allocation => (allocation.propertyCode || '').trim()).filter(code => code.length > 0)))
          : Array.from(new Set(ledgerLines.map(line => (line.invoiceCode || '').trim()).filter(code => code.length > 0)));
      const allocationLineCount = isOutbound ? billAllocations.length : isOwner ? ownerAllocations.length : ledgerLines.length;
      const ownerNames = Array.from(new Set(ownerAllocations.map(allocation => (allocation.ownerName || '').trim()).filter(name => name.length > 0)));

      return {
        paymentId: payment.paymentId,
        paymentCode: (payment.paymentCode || '').trim(),
        officeId: payment.officeId,
        officeName: payment.officeName,
        paymentDate: this.formatter.formatDateString(payment.paymentDate),
        amount: Number(payment.amount) || 0,
        amountDisplay: this.formatter.currencyUsd(Number(payment.amount) || 0),
        costCodeId: payment.costCodeId,
        costCodeDescription: (payment.costCodeDescription || '').trim(),
        paymentKindId,
        paymentKindDescription: getPaymentKind(paymentKindId),
        paymentTypeDescription: (payment.paymentTypeDescription || '').trim()
          || getPaymentTypeLabel(this.normalizePaymentTypeId(payment.paymentTypeId)),
        depositCode: (payment.depositCode || '').trim(),
        hasDeposit: !isOutbound && this.hasLinkedDeposit(payment.depositId),
        descriptionDisplay: (payment.description || '').trim(),
        invoiceSummaryDisplay: allocationCodes.join(', '),
        billSummaryDisplay: allocationCodes.join(', '),
        ownerSummaryDisplay: ownerNames.join(', '),
        propertySummaryDisplay: allocationCodes.join(', '),
        allocatedAmount,
        allocatedAmountDisplay: this.formatter.currencyUsd(allocatedAmount),
        ledgerLineSummaryDisplay: `${allocationLineCount} line${allocationLineCount === 1 ? '' : 's'}`,
        ledgerLines,
        billAllocations,
        ownerAllocations,
        postingStatusId: payment.postingStatusId ?? null,
        isActive: payment.isActive,
        createdBy: payment.createdBy ?? payment.createdByName ?? '',
        createdByName: payment.createdByName ?? payment.createdBy ?? '',
        modifiedOn: this.formatter.formatDateString(payment.modifiedOn),
        modifiedBy: payment.modifiedBy
      };
    });
  }

  buildPaymentInvoiceAllocationsRequest(
    source: PaymentResponse | null | undefined,
    organizationId: string,
    shellOfficeId: number | null | undefined,
    fields: {
      paymentDate: string;
      amount: number;
      costCodeId: number;
      description: string;
      paymentTypeId: number | null;
      isActive: boolean;
    }
  ): Omit<CreatePaymentWithInvoiceAllocationsRequest, 'allocations'> {
    const resolvedOfficeId = source?.officeId
      ?? (shellOfficeId != null && Number.isFinite(shellOfficeId) && shellOfficeId > 0 ? shellOfficeId : 0);

    return {
      organizationId: (source?.organizationId || organizationId || '').trim(),
      officeId: resolvedOfficeId,
      paymentDate: fields.paymentDate,
      amount: fields.amount,
      costCodeId: fields.costCodeId,
      description: fields.description,
      paymentTypeId: fields.paymentTypeId,
      depositId: source?.depositId ?? null,
      isActive: fields.isActive
    };
  }

  mapPaymentInvoiceUpdateRequest(payment: PaymentResponse, isActive: boolean): UpdatePaymentInvoiceRequest {
    return {
      paymentId: payment.paymentId,
      organizationId: (payment.organizationId || '').trim(),
      officeId: payment.officeId,
      paymentDate: payment.paymentDate,
      amount: Number(payment.amount) || 0,
      costCodeId: payment.costCodeId,
      description: (payment.description || '').trim(),
      paymentTypeId: payment.paymentTypeId ?? null,
      depositId: payment.depositId ?? null,
      isActive
    };
  }

  mapPaymentBillUpdateRequest(payment: PaymentResponse, isActive: boolean): UpdatePaymentBillRequest {
    return {
      paymentId: payment.paymentId,
      organizationId: (payment.organizationId || '').trim(),
      officeId: payment.officeId,
      paymentDate: payment.paymentDate,
      amount: Number(payment.amount) || 0,
      description: (payment.description || '').trim(),
      paymentTypeId: payment.paymentTypeId ?? null,
      chartOfAccountId: Number(payment.chartOfAccountId) || 0,
      isActive
    };
  }
  //#endregion

  //#region Transfer Mapping
  mapTransferResponse(raw: TransferResponse | Record<string, unknown>): TransferResponse {
    const base = raw as TransferResponse;
    const rawRecord = raw as Record<string, unknown>;
    const transferDate =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['transferDate'] ?? rawRecord['TransferDate'] ?? base.transferDate
      ) ??
      base.transferDate ??
      '';
    const accountingPeriod =
      this.utility.coerceCalendarDateStringFromApi(
        rawRecord['accountingPeriod'] ?? rawRecord['AccountingPeriod'] ?? base.accountingPeriod
      ) ??
      transferDate;
    const createdOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['createdOn'] ?? rawRecord['CreatedOn'] ?? base.createdOn
      ) ??
      base.createdOn ??
      '';
    const transferCodeRaw = rawRecord['transferCode'] ?? rawRecord['TransferCode'] ?? base.transferCode;
    const transferCode = String(transferCodeRaw ?? base.transferCode ?? '').trim();
    const transferIdRaw = rawRecord['transferId'] ?? rawRecord['TransferId'] ?? base.transferId;
    const transferId = String(transferIdRaw ?? '').trim();
    const journalEntryIdRaw = rawRecord['journalEntryId'] ?? rawRecord['JournalEntryId'] ?? base.journalEntryId;
    const journalEntryId = journalEntryIdRaw == null || String(journalEntryIdRaw).trim().length === 0
      ? null
      : String(journalEntryIdRaw).trim();

    const propertyIdRaw = rawRecord['propertyId'] ?? rawRecord['PropertyId'] ?? base.propertyId;
    const propertyId = propertyIdRaw == null || String(propertyIdRaw).trim().length === 0
      ? null
      : String(propertyIdRaw).trim();
    const modifiedOn =
      this.utility.coerceDateTimeOffsetStringFromApi(
        rawRecord['modifiedOn'] ?? rawRecord['ModifiedOn'] ?? base.modifiedOn
      ) ??
      base.modifiedOn ??
      '';
    const bankAccountIdRaw = rawRecord['bankAccountId'] ?? rawRecord['BankAccountId'] ?? base.bankAccountId;
    const parsedBankAccountId = Number(bankAccountIdRaw ?? 0);
    const bankAccountId = Number.isFinite(parsedBankAccountId) && parsedBankAccountId > 0
      ? parsedBankAccountId
      : null;
    const createdBy = String(rawRecord['createdBy'] ?? rawRecord['CreatedBy'] ?? base.createdBy ?? base.createdByName ?? '').trim();
    const createdByName = String(rawRecord['createdByName'] ?? rawRecord['CreatedByName'] ?? base.createdByName ?? createdBy).trim();
    const modifiedBy = String(rawRecord['modifiedBy'] ?? rawRecord['ModifiedBy'] ?? base.modifiedBy ?? '').trim();
    const isActiveRaw = rawRecord['isActive'] ?? rawRecord['IsActive'] ?? base.isActive;
    const isActive = isActiveRaw === false || isActiveRaw === 'false' || isActiveRaw === 0 ? false : true;
    const hasBeenTransferedRaw = rawRecord['hasBeenTransfered'] ?? rawRecord['HasBeenTransfered'] ?? base.hasBeenTransfered;
    const hasBeenTransfered = hasBeenTransferedRaw === true || hasBeenTransferedRaw === 'true' || hasBeenTransferedRaw === 1;
    const mappedSplits = this.mapTransferSplitsFromApi(
      (rawRecord['splits'] ?? rawRecord['Splits'] ?? base.splits) as TransferSplit[] | undefined | null
    );
    const mappedPropertyIds = this.normalizeTransferPropertyIds(
      rawRecord['propertyIds'] ?? rawRecord['PropertyIds'] ?? base.propertyIds
    );

    return {
      ...base,
      transferDate,
      accountingPeriod,
      createdOn,
      modifiedOn,
      transferCode,
      transferId,
      journalEntryId,
      propertyId,
      organizationId: String(rawRecord['organizationId'] ?? rawRecord['OrganizationId'] ?? base.organizationId ?? '').trim(),
      officeId: Number(rawRecord['officeId'] ?? rawRecord['OfficeId'] ?? base.officeId ?? 0) || 0,
      officeName: String(rawRecord['officeName'] ?? rawRecord['OfficeName'] ?? base.officeName ?? '').trim(),
      description: String(rawRecord['description'] ?? rawRecord['Description'] ?? base.description ?? '').trim(),
      amount: Number(rawRecord['amount'] ?? rawRecord['Amount'] ?? base.amount ?? 0) || 0,
      bankAccountId,
      bankAccountDisplayName: String(rawRecord['bankAccountDisplayName'] ?? rawRecord['BankAccountDisplayName'] ?? base.bankAccountDisplayName ?? '').trim(),
      isActive,
      hasBeenTransfered,
      createdBy: createdBy || createdByName,
      createdByName: createdByName || createdBy,
      modifiedBy,
      postingStatusId: this.mapOptionalPostingStatusId(rawRecord, base.postingStatusId),
      splits: mappedSplits,
      propertyIds: this.resolveTransferPropertyIds(mappedSplits, mappedPropertyIds, propertyId)
    };
  }

normalizeTransferPropertyIds(value: unknown): string[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value
      .map(propertyId => String(propertyId ?? '').trim())
      .filter(propertyId => propertyId.length > 0);
  }

resolveTransferPropertyIds(
    splits: TransferSplit[] | undefined | null,
    existing: string[] | undefined | null,
    headerPropertyId?: string | null
  ): string[] {
    const propertyIds = new Set<string>(this.normalizeTransferPropertyIds(existing));
    const normalizedHeaderPropertyId = (headerPropertyId || '').trim();
    if (normalizedHeaderPropertyId.length > 0) {
      propertyIds.add(normalizedHeaderPropertyId);
    }
    (splits || [])
      .map(split => (split.propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)
      .forEach(propertyId => propertyIds.add(propertyId));
    return Array.from(propertyIds);
  }

  mapTransferSplitsFromApi(splits: TransferSplit[] | undefined | null): TransferSplit[] {
    const mapped = (splits || []).map(split => this.mapTransferSplitFromApi(split));
    const seenSplitIds = new Set<number>();
    return mapped.filter(split => {
      const splitId = Number(split.transferSplitId ?? 0);
      if (!Number.isFinite(splitId) || splitId <= 0) {
        return true;
      }
      if (seenSplitIds.has(splitId)) {
        return false;
      }
      seenSplitIds.add(splitId);
      return true;
    });
  }

  mapTransferSplitFromApi(raw: TransferSplit | Record<string, unknown>): TransferSplit {
    const record = raw as TransferSplit & Record<string, unknown>;
    const chartOfAccountId = Number(record.chartOfAccountId ?? record['ChartOfAccountId'] ?? 0);
    return {
      transferSplitId: (record.transferSplitId ?? record['TransferSplitId'] ?? null) as number | null,
      amount: this.parseOptionalAmount(record.amount ?? record['Amount']) ?? 0,
      description: String(record.description ?? record['Description'] ?? '').trim(),
      propertyId: String(record.propertyId ?? record['PropertyId'] ?? '').trim() || null,
      propertyCode: String(record.propertyCode ?? record['PropertyCode'] ?? '').trim() || null,
      reservationId: String(record.reservationId ?? record['ReservationId'] ?? '').trim() || null,
      reservationCode: String(record.reservationCode ?? record['ReservationCode'] ?? '').trim() || null,
      contactId: String(record.contactId ?? record['ContactId'] ?? '').trim() || null,
      contactName: String(record.contactName ?? record['ContactName'] ?? '').trim() || null,
      journalEntryLineId: String(record.journalEntryLineId ?? record['JournalEntryLineId'] ?? '').trim() || null,
      chartOfAccountId: Number.isFinite(chartOfAccountId) && chartOfAccountId > 0 ? chartOfAccountId : null,
      chartOfAccountDisplayName: String(record.chartOfAccountDisplayName ?? record['ChartOfAccountDisplayName'] ?? '').trim() || null,
      sourceJournalEntryLineAmount: this.parseOptionalAmount(record.sourceJournalEntryLineAmount ?? record['SourceJournalEntryLineAmount'])
    };
  }

  parseOptionalAmount(value: unknown): number | null {
    if (value == null || value === '') {
      return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  mapTransferDisplays(transfers: TransferResponse[]): TransferDisplayList[] {
    return (transfers || []).map((transfer: TransferResponse): TransferDisplayList => {
      const splits = this.mapTransferSplitsFromApi(transfer.splits);
      const splitTotalAmount = this.utility.sumCurrencyAmounts(splits.map(split => split.amount));
      const transferAmount = this.utility.roundCurrency(Number(transfer.amount) || 0);
      const distinctAccounts = Array.from(
        new Set(
          splits
            .map(split => (split.chartOfAccountDisplayName || '').trim())
            .filter(label => label.length > 0)
        )
      );
      const propertyIds = this.resolveTransferPropertyIds(splits, transfer.propertyIds, transfer.propertyId);
      return {
        transferId: transfer.transferId,
        transferCode: transfer.transferCode,
        officeId: transfer.officeId,
        officeName: transfer.officeName,
        propertyIds,
        transferDate: this.formatter.formatDateString(transfer.transferDate),
        period: this.formatter.formatListAccountingPeriodDot(transfer.accountingPeriod),
        propertyId: this.resolvePrimaryPropertyId(propertyIds, transfer.propertyId, splits),
        propertyCode: this.buildTransferPropertyCodesDisplay(propertyIds, splits),
        reservationId: this.resolvePrimaryReservationId(splits),
        reservationCode: this.buildTransferReservationCodesDisplay(splits),
        contactName: this.buildTransferContactNamesDisplay(splits),
        descriptionDisplay: this.formatTransferDescriptionDisplay(transfer.description),
        amount: transferAmount,
        amountDisplay: this.formatter.currencyUsd(transferAmount),
        splits,
        splitTotalAmount,
        splitTotalDisplay: this.formatter.currencyUsd(splitTotalAmount),
        splitSummaryDisplay: `${splits.length} split${splits.length === 1 ? '' : 's'}`,
        bankAccountId: transfer.bankAccountId ?? null,
        bankAccountDisplay: (transfer.bankAccountDisplayName || '').trim(),
        accountDisplay: distinctAccounts.join(', '),
        isSplitAmountValid: this.utility.isSplitTotalWithinDocumentAmount(splitTotalAmount, transferAmount),
        hasBeenTransfered: transfer.hasBeenTransfered === true,
        postingStatusId: transfer.postingStatusId ?? null,
        isActive: transfer.isActive,
        createdBy: transfer.createdBy ?? transfer.createdByName ?? '',
        createdByName: transfer.createdByName ?? transfer.createdBy ?? '',
        modifiedOn: this.formatter.formatDateString(transfer.modifiedOn),
        modifiedBy: transfer.modifiedBy
      };
    });
  }

  formatTransferDescriptionDisplay(description: string | null | undefined): string {
    const normalized = (description || '').trim();
    if (!normalized || normalized.localeCompare('Transfer', undefined, { sensitivity: 'accent' }) === 0) {
      return 'Transfer to Escrow Accounts';
    }

    return normalized;
  }

buildTransferPropertyCodesDisplay(
    propertyIds: string[],
    splits: TransferSplit[],
    propertyCodeLookup?: ReadonlyMap<string, string> | null
  ): string {
    const codes = new Set<string>();
    (splits || []).forEach(split => {
      const directCode = (split.propertyCode || '').trim();
      if (directCode.length > 0) {
        codes.add(directCode);
        return;
      }

      const propertyId = (split.propertyId || '').trim();
      if (propertyId.length > 0 && propertyCodeLookup) {
        const lookupCode = (propertyCodeLookup.get(propertyId) || '').trim();
        if (lookupCode.length > 0) {
          codes.add(lookupCode);
        }
      }
    });
    if (codes.size > 0) {
      return Array.from(codes).join(', ');
    }

    (propertyIds || [])
      .map(propertyId => (propertyId || '').trim())
      .filter(propertyId => propertyId.length > 0)
      .forEach(propertyId => {
        const splitCode = (splits || [])
          .find(split => (split.propertyId || '').trim() === propertyId)?.propertyCode;
        if ((splitCode || '').trim().length > 0) {
          codes.add((splitCode || '').trim());
          return;
        }

        if (propertyCodeLookup) {
          const lookupCode = (propertyCodeLookup.get(propertyId) || '').trim();
          if (lookupCode.length > 0) {
            codes.add(lookupCode);
          }
        }
      });
    return Array.from(codes).join(', ');
  }

buildTransferReservationCodesDisplay(splits: TransferSplit[]): string {
    const codes = Array.from(
      new Set(
        (splits || [])
          .map(split => (split.reservationCode || '').trim())
          .filter(code => code.length > 0)
      )
    );
    return codes.join(', ');
  }

buildTransferContactNamesDisplay(splits: TransferSplit[]): string {
    const names = Array.from(
      new Set(
        (splits || [])
          .map(split => (split.contactName || '').trim())
          .filter(name => name.length > 0)
      )
    );
    return names.join(', ');
  }

  mapTransferReportLineAllocationFromApi(raw: Record<string, unknown>): TransferReportLineAllocationResponse {
    return {
      journalEntryLineId: String(raw['journalEntryLineId'] ?? raw['JournalEntryLineId'] ?? '').trim(),
      depositId: String(raw['depositId'] ?? raw['DepositId'] ?? '').trim(),
      escrowAmount: this.parseOptionalAmount(raw['escrowAmount'] ?? raw['EscrowAmount']) ?? 0,
      ownerEscrow: this.parseOptionalAmount(raw['ownerEscrow'] ?? raw['OwnerEscrow']) ?? 0,
      secDep: this.parseOptionalAmount(raw['secDep'] ?? raw['SecDep']) ?? 0,
      sdw: this.parseOptionalAmount(raw['sdw'] ?? raw['Sdw']) ?? 0,
      business: this.parseOptionalAmount(raw['business'] ?? raw['Business']) ?? 0,
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? '').trim() || null,
      reservationId: String(raw['reservationId'] ?? raw['ReservationId'] ?? '').trim() || null,
      contactId: String(raw['contactId'] ?? raw['ContactId'] ?? '').trim() || null,
      description: String(raw['description'] ?? raw['Description'] ?? '').trim()
    };
  }

  mapTransferToFlatReportRowsFromTransferSplits(
    transfer: TransferResponse,
    accountIds: TransferFlatReportAccountIds
  ): TransferFlatReportRowDisplay[] {
    const splits = this.mapTransferSplitsFromApi(transfer.splits)
      .filter(split => Math.abs(Number(split.amount) || 0) > 0.005);
    const groups = this.groupTransferSplitsForReport(splits);
    const transferDate = this.formatter.formatDateString(transfer.transferDate);
    const dateRange = this.formatter.formatListAccountingPeriodDot(transfer.accountingPeriod) || transferDate;
    const location = (transfer.officeName || '').trim();

    return groups
      .map(group => this.buildTransferFlatReportRowFromSplitGroup(
        group,
        transfer,
        accountIds,
        transferDate,
        dateRange,
        location
      ))
      .filter(row => row.escrowDepositValue !== 0 || row.rowTotalValue !== 0);
  }

  groupTransferSplitsForReport(splits: TransferSplit[]): TransferSplit[][] {
    const emptyGuid = '00000000-0000-0000-0000-000000000000';
    const groups = new Map<string, TransferSplit[]>();

    splits.forEach((split, index) => {
      const lineId = (split.journalEntryLineId || '').trim();
      const description = (split.description || '').trim();
      const key = lineId && lineId !== emptyGuid && description
        ? `${lineId}|${description}`
        : lineId && lineId !== emptyGuid
          ? lineId
          : description || `split:${index}`;

      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)?.push(split);
    });

    return Array.from(groups.values());
  }

  buildTransferFlatReportRowFromSplitGroup(
    group: TransferSplit[],
    transfer: TransferResponse,
    accountIds: TransferFlatReportAccountIds,
    transferDate: string,
    dateRange: string,
    location: string
  ): TransferFlatReportRowDisplay {
    const context = group[0];
    const amounts = this.sumTransferSplitsOnce(group, accountIds);
    const businessValue = amounts.business;
    const ownerEscrowValue = amounts.ownerEscrow;
    const secDepValue = amounts.secDep;
    const sdwValue = amounts.sdw;
    const sourceAmount = group
      .map(split => Number(split.sourceJournalEntryLineAmount))
      .find(value => Number.isFinite(value) && Math.abs(value) > 0.005);
    const signed = this.alignTransferReportDestinationsToMainSign(sourceAmount, businessValue, ownerEscrowValue, secDepValue, sdwValue);
    const businessValueSigned = signed.business;
    const ownerEscrowValueSigned = signed.ownerEscrow;
    const secDepValueSigned = signed.secDep;
    const sdwValueSigned = signed.sdw;
    const rowTotalValue = signed.rowTotal;
    const escrowDepositValue = signed.main;
    const outOfBalanceValue = this.roundCurrency(escrowDepositValue - rowTotalValue);
    const reservationCode = (context?.reservationCode || '').trim() || (transfer.transferCode || '').trim();
    const propertyCode = (context?.propertyCode || '').trim();
    const contactName = (context?.contactName || '').trim();
    const description = (context?.description || transfer.description || '').trim();

    return {
      transferDate,
      type: 'Transfer',
      propertyId: (context?.propertyId || transfer.propertyId || '').trim() || null,
      propertyCode,
      reservationId: (context?.reservationId || '').trim() || null,
      reservationCode,
      dateRange: description || dateRange,
      escrowDeposit: this.formatFlatReportAmount(escrowDepositValue),
      escrowDepositValue,
      business: this.formatFlatReportAmount(businessValueSigned),
      businessValue: businessValueSigned,
      ownerEscrow: this.formatFlatReportAmount(ownerEscrowValueSigned),
      ownerEscrowValue: ownerEscrowValueSigned,
      secDep: this.formatFlatReportAmount(secDepValueSigned),
      secDepValue: secDepValueSigned,
      sdw: this.formatFlatReportAmount(sdwValueSigned),
      sdwValue: sdwValueSigned,
      location,
      contactName,
      rowTotal: this.formatFlatReportAmount(rowTotalValue),
      rowTotalValue,
      outOfBalance: this.formatFlatReportAmount(outOfBalanceValue),
      outOfBalanceValue
    };
  }

  sumTransferSplitsOnce(splits: TransferSplit[], accountIds: TransferFlatReportAccountIds): { business: number; ownerEscrow: number; secDep: number; sdw: number } {
    const totals = { business: 0, ownerEscrow: 0, secDep: 0, sdw: 0 };
    for (const split of splits || []) {
      const amount = Number(split.amount) || 0;
      const accountId = Number(split.chartOfAccountId ?? 0);
      if (!(accountId > 0) || amount === 0) {
        continue;
      }
      const isOwner = this.transferReportAccountMatches(accountId, accountIds.ownersAccountId);
      const isSecurityDeposit = this.transferReportAccountMatches(accountId, accountIds.secDepAccountId);
      const isSdw = this.transferReportAccountMatches(accountId, accountIds.sdwAccountId);
      const isBusiness = this.transferReportAccountMatches(accountId, accountIds.businessAccountId);
      const matchCount = Number(isOwner) + Number(isSecurityDeposit) + Number(isSdw) + Number(isBusiness);
      if (matchCount !== 1) {
        if (isBusiness) {
          totals.business += amount;
        }
        continue;
      }
      if (isOwner) {
        totals.ownerEscrow += amount;
      } else if (isSecurityDeposit) {
        totals.secDep += amount;
      } else if (isSdw) {
        totals.sdw += amount;
      } else {
        totals.business += amount;
      }
    }
    return {
      business: this.roundCurrency(totals.business),
      ownerEscrow: this.roundCurrency(totals.ownerEscrow),
      secDep: this.roundCurrency(totals.secDep),
      sdw: this.roundCurrency(totals.sdw)
    };
  }

  transferReportAccountMatches(accountId: number, configuredAccountId: number | null | undefined): boolean {
    const configured = Number(configuredAccountId ?? 0);
    return configured > 0 && accountId === configured;
  }

  mapTransferToFlatReportRowsFromDepositAllocations(transfer: TransferResponse, lineAllocations: TransferReportLineAllocationResponse[]): TransferFlatReportRowDisplay[] {
    const splits = this.mapTransferSplitsFromApi(transfer.splits);
    const transferDate = this.formatter.formatDateString(transfer.transferDate);
    const dateRange = this.formatter.formatListAccountingPeriodDot(transfer.accountingPeriod) || transferDate;
    const location = (transfer.officeName || '').trim();
    const emptyGuid = '00000000-0000-0000-0000-000000000000';

    return (lineAllocations || [])
      .filter(allocation => {
        const amounts = [
          Number(allocation.escrowAmount) || 0,
          Number(allocation.business) || 0,
          Number(allocation.ownerEscrow) || 0,
          Number(allocation.secDep) || 0,
          Number(allocation.sdw) || 0
        ];
        return amounts.some(amount => Math.abs(this.roundCurrency(amount)) > 0.005);
      })
      .map(allocation => {
        const lineId = (allocation.journalEntryLineId || '').trim();
        const hasLineId = !!lineId && lineId !== emptyGuid;
        const allocationDescription = (allocation.description || '').trim().toLowerCase();
        const allocationPropertyId = (allocation.propertyId || '').trim().toLowerCase();
        const allocationReservationId = (allocation.reservationId || '').trim().toLowerCase();
        const sameDeposit = (split: TransferSplit) => {
          const splitPropertyId = (split.propertyId || '').trim().toLowerCase();
          const splitReservationId = (split.reservationId || '').trim().toLowerCase();
          const splitLineId = (split.journalEntryLineId || '').trim().toLowerCase();
          if (allocationPropertyId && splitPropertyId !== allocationPropertyId) {
            return false;
          }
          if (allocationReservationId && splitReservationId !== allocationReservationId) {
            return false;
          }
          if (allocationPropertyId || allocationReservationId) {
            return true;
          }
          return hasLineId && splitLineId === lineId.toLowerCase();
        };
        const depositSplits = splits.filter(sameDeposit);
        const describedSplit = depositSplits.find(split => {
          const splitDescription = (split.description || '').trim().toLowerCase();
          return !!allocationDescription && !!splitDescription && splitDescription === allocationDescription;
        });
        let context = describedSplit || depositSplits[0];
        if (!context && !allocationPropertyId && !allocationReservationId && hasLineId) {
          const lineSplits = splits.filter(split => (split.journalEntryLineId || '').trim().toLowerCase() === lineId.toLowerCase());
          context = lineSplits.length === 1 ? lineSplits[0] : undefined;
        }
        const businessValue = this.roundCurrency(Number(allocation.business) || 0);
        const ownerEscrowValue = this.roundCurrency(Number(allocation.ownerEscrow) || 0);
        const secDepValue = this.roundCurrency(Number(allocation.secDep) || 0);
        const sdwValue = this.roundCurrency(Number(allocation.sdw) || 0);
        const rawEscrowAmount = Number(allocation.escrowAmount);
        const signed = this.alignTransferReportDestinationsToMainSign(
          Number.isFinite(rawEscrowAmount) ? rawEscrowAmount : undefined,
          businessValue,
          ownerEscrowValue,
          secDepValue,
          sdwValue
        );
        const rowTotalValue = signed.rowTotal;
        const escrowDepositValue = signed.main;
        const outOfBalanceValue = this.roundCurrency(escrowDepositValue - rowTotalValue);
        const reservationCode = (context?.reservationCode || '').trim()
          || (transfer.transferCode || '').trim();
        const propertyCode = (context?.propertyCode || '').trim();
        const contactName = (context?.contactName || '').trim();
        const description = (allocation.description || context?.description || transfer.description || '').trim();

        return {
          transferDate,
          type: 'Transfer',
          propertyId: (allocation.propertyId || context?.propertyId || transfer.propertyId || '').trim() || null,
          propertyCode,
          reservationId: (allocation.reservationId || context?.reservationId || '').trim() || null,
          reservationCode,
          dateRange: description || dateRange,
          escrowDeposit: this.formatFlatReportAmount(escrowDepositValue),
          escrowDepositValue,
          business: this.formatFlatReportAmount(signed.business),
          businessValue: signed.business,
          ownerEscrow: this.formatFlatReportAmount(signed.ownerEscrow),
          ownerEscrowValue: signed.ownerEscrow,
          secDep: this.formatFlatReportAmount(signed.secDep),
          secDepValue: signed.secDep,
          sdw: this.formatFlatReportAmount(signed.sdw),
          sdwValue: signed.sdw,
          location,
          contactName,
          rowTotal: this.formatFlatReportAmount(rowTotalValue),
          rowTotalValue,
          outOfBalance: this.formatFlatReportAmount(outOfBalanceValue),
          outOfBalanceValue
        };
      });
  }

  alignTransferReportDestinationsToMainSign(
    sourceAmount: number | undefined,
    business: number,
    ownerEscrow: number,
    secDep: number,
    sdw: number
  ): { main: number; business: number; ownerEscrow: number; secDep: number; sdw: number; rowTotal: number } {
    const destination = this.roundCurrency(business + ownerEscrow + secDep + sdw);
    const hasSource = sourceAmount !== undefined && Number.isFinite(sourceAmount) && Math.abs(sourceAmount) > 0.005;
    const main = hasSource ? this.roundCurrency(sourceAmount as number) : destination;
    const flip = hasSource
      && Math.abs(destination) > 0.005
      && Math.sign(main) !== Math.sign(destination);
    const sign = flip ? -1 : 1;
    const signedBusiness = this.roundCurrency(business * sign);
    const signedOwner = this.roundCurrency(ownerEscrow * sign);
    const signedSecDep = this.roundCurrency(secDep * sign);
    const signedSdw = this.roundCurrency(sdw * sign);
    return {
      main,
      business: signedBusiness,
      ownerEscrow: signedOwner,
      secDep: signedSecDep,
      sdw: signedSdw,
      rowTotal: this.roundCurrency(signedBusiness + signedOwner + signedSecDep + signedSdw)
    };
  }

  formatFlatReportAmount(value: number): string {
    if (!Number.isFinite(value)) {
      return this.formatter.currencyUsd(0);
    }
    return this.formatter.currencyUsd(value);
  }

roundCurrency(value: number): number {
    return this.utility.roundCurrency(value);
  }

  mapTransferUpdateRequest(transfer: TransferResponse, isActive: boolean): TransferRequest {
    const splits = this.mapTransferSplitsFromApi(transfer.splits).map(split => ({
      transferSplitId: split.transferSplitId ?? null,
      amount: Number(split.amount) || 0,
      description: (split.description || '').trim(),
      propertyId: split.propertyId ?? null,
      reservationId: split.reservationId ?? null,
      contactId: split.contactId ?? null,
      journalEntryLineId: split.journalEntryLineId ?? null,
      chartOfAccountId: split.chartOfAccountId ?? null
    }));

    return {
      transferId: transfer.transferId,
      organizationId: transfer.organizationId,
      officeId: transfer.officeId,
      transferDate: transfer.transferDate,
      accountingPeriod: transfer.accountingPeriod,
      amount: Number(transfer.amount) || 0,
      description: (transfer.description || '').trim(),
      propertyId: transfer.propertyId ?? null,
      bankAccountId: transfer.bankAccountId ?? null,
      splits,
      journalEntryId: transfer.journalEntryId ?? null,
      isActive
    };
  }
  //#endregion

  //#region Reservation and Dashboard Mapping
  normalizeReservationListResponses(reservations: ReservationListResponse[] | null | undefined): ReservationListResponse[] {
    return (reservations || []).map(reservation => this.normalizeReservationListResponse(reservation));
  }

  normalizeReservationListResponse(reservation: ReservationListResponse): ReservationListResponse {
    const raw = reservation as ReservationListResponse & Record<string, unknown>;
    return {
      ...reservation,
      hasPets: this.toBooleanValue(raw.hasPets ?? raw['HasPets']),
      isActive: this.toBooleanValue(raw.isActive ?? raw['IsActive']),
    };
  }

  mapReservationList(reservations: ReservationListResponse[]): ReservationListDisplay[] {
    return this.normalizeReservationListResponses(reservations).map<ReservationListDisplay>((o: ReservationListResponse) => {
      const companyName = String(o.companyName || '').trim();
      const tenantName = String(o.tenantName || '').trim();

      return {
        reservationId: this.utility.normalizeId(o.reservationId),
        reservationCode: o.reservationCode,
        externalRefNo: (o.externalRefNo || '').trim() || null,
        propertyId: this.utility.normalizeId(o.propertyId),
        propertyCode: o.propertyCode,
        noticeStatusId: Number(o.noticeStatusId ?? 0),
        officeId: o.officeId,
        officeName: o.officeName,
        office: o.officeName || undefined,
        contactId: this.utility.normalizeId(o.contactId),
        contactName: o.contactName,
        tenantName,
        companyId: this.utility.normalizeIdOrNull(o.companyId),
        companyName,
        agentCode: o.agentCode ?? null,
        monthlyRate: Number(o.monthlyRate ?? 0),
        dailyRate: Number(o.dailyRate ?? 0),
        billingRate: Number(o.billingRate ?? 0),
        billingTypeId: Number(o.billingTypeId ?? 0),
        billingMethodId: Number(o.billingMethodId ?? 0),
        currencyId: Number(o.currencyId ?? Currency.Usd),
        currency: getCurrency(Number(o.currencyId ?? Currency.Usd)).substring(0, 3),
        arrivalDate: this.formatter.formatDateString(o.arrivalDate),
        departureDate: this.formatter.formatDateString(o.departureDate),
        reservationTypeId: o.reservationTypeId,
        reservationStatusId: o.reservationStatusId,
        reservationNoticeId: Number(o.reservationNoticeId ?? 0),
        hasPets: this.toBooleanValue(o.hasPets),
        maidUserId: this.utility.normalizeIdOrNull(o.maidUserId),
        maidStartDate: o.maidStartDate ?? null,
        frequencyId: Number(o.frequencyId ?? 0),
        maidServiceFee: Number(o.maidServiceFee ?? 0),
        overrideOwnerPayout: this.toBooleanValue(o.overrideOwnerPayout),
        managementFeeTypeId: o.managementFeeTypeId == null ? null : Number(o.managementFeeTypeId),
        flatRateAmount: o.flatRateAmount == null ? null : Number(o.flatRateAmount),
        revenueSplitOwner: o.revenueSplitOwner == null ? null : Number(o.revenueSplitOwner),
        currentInvoiceNo: Number(o.currentInvoiceNo ?? 0),
        aCleanerUserId: this.utility.normalizeIdOrNull(o.aCleanerUserId),
        aCleaningDate: o.aCleaningDate ?? null,
        aCarpetUserId: this.utility.normalizeIdOrNull(o.aCarpetUserId),
        aCarpetDate: o.aCarpetDate ?? null,
        aInspectorUserId: this.utility.normalizeIdOrNull(o.aInspectorUserId),
        aInspectingDate: o.aInspectingDate ?? null,
        dCleanerUserId: this.utility.normalizeIdOrNull(o.dCleanerUserId),
        dCleaningDate: o.dCleaningDate ?? null,
        dCarpetUserId: this.utility.normalizeIdOrNull(o.dCarpetUserId),
        dCarpetDate: o.dCarpetDate ?? null,
        dInspectorUserId: this.utility.normalizeIdOrNull(o.dInspectorUserId),
        dInspectingDate: o.dInspectingDate ?? null,
        isActive: o.isActive,
        createdOn: this.formatter.formatDateTimeString(o.createdOn)
      };
    });
  }

  mapUnreturnedSecurityDepositsResponse(raw: UnreturnedSecurityDepositsResponse | ReservationDepartureResponse[] | Record<string, unknown> | null | undefined): UnreturnedSecurityDepositsResponse {
    if (!raw) {
      return this.createEmptyUnreturnedSecurityDepositsResponse();
    }

    if (Array.isArray(raw)) {
      const rows = raw.map(row => this.mapReservationDepartureResponse(row as unknown as Record<string, unknown>));
      return {
        ...this.createEmptyUnreturnedSecurityDepositsResponse(),
        rows,
        totalDepositsOwed: this.roundFinancialReportAmount(rows.reduce((sum, row) => sum + Number(row.deposit || 0), 0))
      };
    }

    if (this.isUnreturnedSecurityDepositsResponse(raw)) {
      const rows = (raw.rows ?? []).map(row => this.mapReservationDepartureResponse(row as unknown as Record<string, unknown>));
      return {
        rows,
        totalDepositsOwed: Number(raw.totalDepositsOwed ?? 0),
        escrowBalance: Number(raw.escrowBalance ?? 0),
        discrepancy: Number(raw.discrepancy ?? 0),
        escrowAccountLabel: String(raw.escrowAccountLabel ?? '').trim()
      };
    }

    const record = raw as Record<string, unknown>;
    const rowsRaw = record['rows'] ?? record['Rows'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapReservationDepartureResponse(row as Record<string, unknown>))
      : [];

    return {
      rows,
      totalDepositsOwed: Number(record['totalDepositsOwed'] ?? record['TotalDepositsOwed'] ?? 0),
      escrowBalance: Number(record['escrowBalance'] ?? record['EscrowBalance'] ?? 0),
      discrepancy: Number(record['discrepancy'] ?? record['Discrepancy'] ?? 0),
      escrowAccountLabel: String(record['escrowAccountLabel'] ?? record['EscrowAccountLabel'] ?? '').trim()
    };
  }

  isUnreturnedSecurityDepositsResponse(value: unknown): value is UnreturnedSecurityDepositsResponse {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }

    return 'rows' in value && 'totalDepositsOwed' in value && 'escrowBalance' in value && 'discrepancy' in value;
  }

  createEmptyUnreturnedSecurityDepositsResponse(): UnreturnedSecurityDepositsResponse {
    return {
      rows: [],
      totalDepositsOwed: 0,
      escrowBalance: 0,
      discrepancy: 0,
      escrowAccountLabel: ''
    };
  }

  mapReservationDepartureResponse(raw: Record<string, unknown>): ReservationDepartureResponse {
    const agentCode = String(raw['agentCode'] ?? raw['AgentCode'] ?? '').trim();
    const companyName = String(raw['companyName'] ?? raw['CompanyName'] ?? '').trim();

    return {
      reservationId: this.utility.normalizeId(String(raw['reservationId'] ?? raw['ReservationId'] ?? '')),
      reservationCode: String(raw['reservationCode'] ?? raw['ReservationCode'] ?? ''),
      propertyId: this.utility.normalizeId(String(raw['propertyId'] ?? raw['PropertyId'] ?? '')),
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? ''),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      officeName: String(raw['officeName'] ?? raw['OfficeName'] ?? ''),
      agentCode: agentCode || null,
      contactId: this.utility.normalizeId(String(raw['contactId'] ?? raw['ContactId'] ?? '')),
      contactName: String(raw['contactName'] ?? raw['ContactName'] ?? ''),
      companyId: this.utility.normalizeIdOrNull(String(raw['companyId'] ?? raw['CompanyId'] ?? '')),
      companyName: companyName || null,
      tenantName: String(raw['tenantName'] ?? raw['TenantName'] ?? ''),
      monthlyRate: Number(raw['monthlyRate'] ?? raw['MonthlyRate'] ?? 0),
      dailyRate: Number(raw['dailyRate'] ?? raw['DailyRate'] ?? 0),
      billingRate: Number(raw['billingRate'] ?? raw['BillingRate'] ?? 0),
      billingTypeId: Number(raw['billingTypeId'] ?? raw['BillingTypeId'] ?? 0),
      arrivalDate: this.utility.coerceCalendarDateStringFromApi(raw['arrivalDate'] ?? raw['ArrivalDate']) ?? '',
      departureDate: this.utility.coerceCalendarDateStringFromApi(raw['departureDate'] ?? raw['DepartureDate']) ?? '',
      reservationTypeId: Number(raw['reservationTypeId'] ?? raw['ReservationTypeId'] ?? 0),
      reservationStatusId: Number(raw['reservationStatusId'] ?? raw['ReservationStatusId'] ?? 0),
      hasPets: !!(raw['hasPets'] ?? raw['HasPets']),
      depositTypeId: Number(raw['depositTypeId'] ?? raw['DepositTypeId'] ?? 0),
      deposit: Number(raw['deposit'] ?? raw['Deposit'] ?? 0),
      depositReturned: !!(raw['depositReturned'] ?? raw['DepositReturned']),
      paymentProcessed: !!(raw['paymentProcessed'] ?? raw['PaymentProcessed']),
      securityDepositReturnDate: this.utility.coerceCalendarDateStringFromApi(raw['securityDepositReturnDate'] ?? raw['SecurityDepositReturnDate']) ?? '',
      collectedAmount: Number(raw['collectedAmount'] ?? raw['CollectedAmount'] ?? raw['paidAmount'] ?? raw['PaidAmount'] ?? 0),
      returnedAmount: Number(raw['returnedAmount'] ?? raw['ReturnedAmount'] ?? 0),
      transferredAmount: Number(raw['transferredAmount'] ?? raw['TransferredAmount'] ?? 0),
      owedAmount: Number(raw['owedAmount'] ?? raw['OwedAmount'] ?? 0),
      balanceAmount: Number(raw['balanceAmount'] ?? raw['BalanceAmount'] ?? 0),
      toBeTransferredAmount: Number(raw['toBeTransferredAmount'] ?? raw['ToBeTransferredAmount'] ?? 0),
      journalEntryId: this.utility.normalizeIdOrNull(String(raw['journalEntryId'] ?? raw['JournalEntryId'] ?? '')),
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? '').trim(),
      paidJournalEntryId: this.utility.normalizeIdOrNull(String(raw['paidJournalEntryId'] ?? raw['PaidJournalEntryId'] ?? '')),
      paidJournalEntryCode: String(raw['paidJournalEntryCode'] ?? raw['PaidJournalEntryCode'] ?? '').trim(),
      invoiceId: this.utility.normalizeIdOrNull(String(raw['invoiceId'] ?? raw['InvoiceId'] ?? '')),
      invoiceCode: String(raw['invoiceCode'] ?? raw['InvoiceCode'] ?? '').trim()
    };
  }

  mapSecurityDepositDetailResponse(raw: Record<string, unknown> | SecurityDepositDetailResponse | null | undefined): SecurityDepositDetailResponse {
    if (!raw) {
      return this.createEmptySecurityDepositDetailResponse();
    }

    if (this.isSecurityDepositDetailResponse(raw)) {
      return raw;
    }

    const record = raw as Record<string, unknown>;
    const reservationRaw = (record['reservation'] ?? record['Reservation'] ?? {}) as Record<string, unknown>;

    return {
      reservation: this.mapReservationDepartureResponse(reservationRaw),
      depositAmount: Number(record['depositAmount'] ?? record['DepositAmount'] ?? 0),
      collectedAmount: Number(record['collectedAmount'] ?? record['CollectedAmount'] ?? 0),
      owedAmount: Number(record['owedAmount'] ?? record['OwedAmount'] ?? 0),
      balanceAmount: Number(record['balanceAmount'] ?? record['BalanceAmount'] ?? 0),
      returnedAmount: Number(record['returnedAmount'] ?? record['ReturnedAmount'] ?? 0),
      remainingReturnAmount: Number(record['remainingReturnAmount'] ?? record['RemainingReturnAmount'] ?? 0),
      securityDepositCharges: this.mapSecurityDepositDetailLines(record['securityDepositCharges'] ?? record['SecurityDepositCharges']),
      outstandingCharges: this.mapSecurityDepositDetailLines(record['outstandingCharges'] ?? record['OutstandingCharges']),
      securityDepositPayments: this.mapSecurityDepositDetailLines(record['securityDepositPayments'] ?? record['SecurityDepositPayments']),
      returnPayments: this.mapSecurityDepositDetailReturnLines(record['returnPayments'] ?? record['ReturnPayments'])
    };
  }

  isSecurityDepositDetailResponse(value: unknown): value is SecurityDepositDetailResponse {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }

    return 'reservation' in value && 'securityDepositCharges' in value && 'securityDepositPayments' in value;
  }

  createEmptySecurityDepositDetailResponse(): SecurityDepositDetailResponse {
    return {
      reservation: this.mapReservationDepartureResponse({}),
      depositAmount: 0,
      collectedAmount: 0,
      owedAmount: 0,
      balanceAmount: 0,
      returnedAmount: 0,
      remainingReturnAmount: 0,
      securityDepositCharges: [],
      outstandingCharges: [],
      securityDepositPayments: [],
      returnPayments: []
    };
  }

  mapSecurityDepositDetailLines(raw: unknown): SecurityDepositDetailLineResponse[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.map(line => this.mapSecurityDepositDetailLine(line as Record<string, unknown>));
  }

  mapSecurityDepositDetailLine(raw: Record<string, unknown>): SecurityDepositDetailLineResponse {
    return {
      invoiceId: this.utility.normalizeIdOrNull(String(raw['invoiceId'] ?? raw['InvoiceId'] ?? '')),
      invoiceCode: String(raw['invoiceCode'] ?? raw['InvoiceCode'] ?? '').trim(),
      ledgerLineId: this.utility.normalizeIdOrNull(String(raw['ledgerLineId'] ?? raw['LedgerLineId'] ?? '')),
      lineDate: this.utility.coerceCalendarDateStringFromApi(raw['lineDate'] ?? raw['LineDate']) ?? null,
      description: String(raw['description'] ?? raw['Description'] ?? '').trim(),
      amount: Number(raw['amount'] ?? raw['Amount'] ?? 0),
      journalEntryId: this.utility.normalizeIdOrNull(String(raw['journalEntryId'] ?? raw['JournalEntryId'] ?? '')),
      journalEntryCode: String(raw['journalEntryCode'] ?? raw['JournalEntryCode'] ?? '').trim()
    };
  }

  mapSecurityDepositDetailReturnLines(raw: unknown): SecurityDepositDetailReturnLineResponse[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.map(line => {
      const record = line as Record<string, unknown>;
      return {
        journalEntryId: this.utility.normalizeId(String(record['journalEntryId'] ?? record['JournalEntryId'] ?? '')),
        journalEntryCode: String(record['journalEntryCode'] ?? record['JournalEntryCode'] ?? '').trim(),
        transactionDate: this.utility.coerceCalendarDateStringFromApi(record['transactionDate'] ?? record['TransactionDate']) ?? '',
        memo: String(record['memo'] ?? record['Memo'] ?? '').trim(),
        amount: Number(record['amount'] ?? record['Amount'] ?? 0)
      };
    });
  }

  mapUnreturnedSecurityDeposits(response: UnreturnedSecurityDepositsResponse | ReservationDepartureResponse[] | null | undefined): UnreturnedSecurityDepositDisplay[] {
    const rows = Array.isArray(response)
      ? response
      : (response?.rows || []);

    return (rows || []).map(row => {
      const companyName = String(row.companyName || '').trim();
      const tenantName = String(row.tenantName || '').trim();
      const contactName = String(row.contactName || '').trim();

      const collectedAmount = Number(row.collectedAmount ?? 0);
      const owedAmount = Number(row.owedAmount ?? 0);
      const transferredAmount = Number(row.transferredAmount ?? 0);
      const paidAmount = Number(row.returnedAmount ?? 0);
      const balanceAmount = Number(row.balanceAmount ?? 0);
      const toBeTransferredAmount = this.roundFinancialReportAmount(Math.max(0, Number(row.toBeTransferredAmount ?? 0)));
      const tbrAmount = this.roundFinancialReportAmount(Math.max(0, balanceAmount));
      const remainingReturnAmount = this.roundFinancialReportAmount(Math.max(0, tbrAmount - paidAmount));
      const depositReturned = !!row.depositReturned;
      const paymentProcessed = !!row.paymentProcessed;
      const depositComplete = Number(row.deposit ?? 0) > 0
        && collectedAmount > 0
        && this.roundFinancialReportAmount(collectedAmount) === this.roundFinancialReportAmount(paidAmount + transferredAmount);

      return {
        reservationId: this.utility.normalizeId(row.reservationId),
        reservationCode: row.reservationCode,
        propertyCode: row.propertyCode,
        officeId: row.officeId,
        invoiceId: this.utility.normalizeId(row.invoiceId ?? ''),
        invoiceCode: String(row.invoiceCode ?? '').trim(),
        contactName,
        tenantName,
        companyName,
        arrivalDate: this.formatter.formatDateString(row.arrivalDate),
        departureDate: this.formatter.formatDateString(row.departureDate),
        securityDepositReturnDate: this.formatter.formatDateString(row.securityDepositReturnDate),
        depositDisplay: this.formatter.currencyUsd(row.deposit),
        deposit: Number(row.deposit ?? 0),
        collectedDisplay: this.formatter.currencyUsd(collectedAmount),
        collectedAmount,
        owedDisplay: this.formatter.currencyUsd(owedAmount),
        owedAmount,
        tbtDisplay: this.formatter.currencyUsd(toBeTransferredAmount),
        toBeTransferredAmount,
        returnedBalanceAmount: remainingReturnAmount,
        returnedDisplay: this.formatter.currencyUsd(remainingReturnAmount),
        paidDisplay: this.formatter.currencyUsd(paidAmount),
        paidAmount,
        transferredDisplay: this.formatter.currencyUsd(transferredAmount),
        transferredAmount,
        journalEntryId: this.utility.normalizeId(row.paidJournalEntryId ?? ''),
        journalEntryCode: String(row.paidJournalEntryCode ?? '').trim(),
        paidJournalEntryId: this.utility.normalizeId(row.paidJournalEntryId ?? ''),
        paidJournalEntryCode: String(row.paidJournalEntryCode ?? '').trim(),
        returnJournalEntryId: this.utility.normalizeId(row.returnJournalEntryId ?? ''),
        returnJournalEntryCode: String(row.returnJournalEntryCode ?? '').trim(),
        depositReturned,
        paymentProcessed,
        depositComplete,
        payableDisabled: depositReturned || collectedAmount <= 0 || remainingReturnAmount <= 0,
        transferDisabled: !depositReturned,
        paymentProcessedDisabled: !depositReturned,
        undoDisabled: !depositReturned && !depositComplete
      };
    });
  }

  mapExtraFeeLinesResponseToRequest(lines: ExtraFeeLineResponse[] | null | undefined): ExtraFeeLineRequest[] {
    return (lines || []).map(line => ({
      extraFeeLineId: line.extraFeeLineId,
      reservationId: line.reservationId,
      feeDescription: line.feeDescription,
      feeAmount: line.feeAmount,
      feeFrequencyId: line.feeFrequencyId,
      costCodeId: line.costCodeId
    }));
  }

  mapExternalCalendarEventsToReservationList(
    property: Pick<PropertyListResponse, 'propertyId' | 'propertyCode' | 'officeId' | 'officeName' | 'monthlyRate' | 'dailyRate'>,
    events: ExternalCalendarImportEvent[],
    calendarKey = '0'
  ): ReservationListResponse[] {
    const defaultLabel = 'External Calendar';
    return (events || []).map((event, index) => {
      const summary = String(event.summary || '').trim() || defaultLabel;
      const uid = String(event.uid || '').trim() || `${event.arrivalDate}-${event.departureDate}-${index}`;
      return {
        reservationId: `extcal:${property.propertyId}:${calendarKey}:${uid}`,
        reservationCode: summary,
        propertyId: property.propertyId,
        propertyCode: property.propertyCode,
        noticeStatusId: 0,
        officeId: property.officeId,
        officeName: property.officeName,
        contactId: '',
        contactName: summary,
        companyId: null,
        companyName: null,
        tenantName: summary,
        agentCode: null,
        monthlyRate: property.monthlyRate,
        dailyRate: property.dailyRate,
        billingRate: 0,
        billingTypeId: 0,
        billingMethodId: 0,
        currencyId: Currency.Usd,
        arrivalDate: event.arrivalDate,
        departureDate: event.departureDate,
        reservationTypeId: ReservationType.Individual,
        reservationStatusId: ReservationStatus.Confirmed,
        reservationNoticeId: 0,
        hasPets: false,
        maidUserId: null,
        maidStartDate: null,
        frequencyId: 0,
        maidServiceFee: 0,
        currentInvoiceNo: 0,
        isActive: true,
        createdOn: event.arrivalDate
      };
    });
  }

  //#endregion

  //#region Financial Report Mapping
  private readonly financialReportProfitLossAccountTypes = [
    AccountType.Income,
    AccountType.OtherIncome,
    AccountType.CostOfGoodsSold,
    AccountType.Expense,
    AccountType.OtherExpense,
    AccountType.Taxes
  ];

  /** Year-end close JEs posted the day after fiscal year-end; excluded from P&L activity. */
  isRetainedEarningsCloseJournalEntryLine(
    line: Pick<JournalEntryLineSearchResponse, 'journalEntryMemo' | 'sourceTypeId'>
  ): boolean {
    const sourceTypeId = Number(line.sourceTypeId);
    const memo = line.journalEntryMemo?.trim() ?? '';
    return sourceTypeId === SourceType.Journal
      && memo.toLowerCase().startsWith('retained earnings for ');
  }

  shouldExcludeRetainedEarningsCloseFromProfitLossActivity(
    line: JournalEntryLineSearchResponse,
    accountTypeId: number | undefined
  ): boolean {
    return this.isRetainedEarningsCloseJournalEntryLine(line)
      && this.isFinancialReportProfitLossAccountType(accountTypeId);
  }

  buildFinancialReport(request: FinancialReportBuildRequest): FinancialReportResult {
    request = {
      ...request,
      reportClass: this.normalizeFinancialReportClass(request.reportClass)
    };
    if (request.reportKind === 'balanceSheet') {
      return this.buildBalanceSheetReport(request);
    }
    return this.buildProfitLossReport(request);
  }

  normalizeFinancialReportClass(reportClass: Class | number | null | undefined): Class {
    const normalized = Number(reportClass);
    if (!Number.isFinite(normalized) || normalized < Class.TotalOnly || normalized > Class.Account) {
      return Class.TotalOnly;
    }
    return normalized as Class;
  }

  buildProfitLossReport(request: FinancialReportBuildRequest): FinancialReportResult {
    const filteredAccounts = this.filterFinancialReportAccounts(request.accounts, request.chartOfAccountId, [
      AccountType.Income,
      AccountType.OtherIncome,
      AccountType.CostOfGoodsSold,
      AccountType.Expense,
      AccountType.OtherExpense,
      AccountType.Taxes
    ]);
    const { accounts, chartOfAccountId, accountIdRemap } = this.prepareFinancialReportScope(
      filteredAccounts,
      request.chartOfAccountId
    );
    const columnContext = this.buildFinancialReportColumnContext(
      request.reportClass ?? Class.TotalOnly,
      request.startDate,
      request.endDate,
      false,
      request.lines,
      accounts
    );
    const rawAmountsByAccountId = this.aggregateProfitLossAmountsByAccountIdAndColumn(
      request.lines,
      request.startDate,
      request.endDate,
      filteredAccounts,
      columnContext,
      accountIdRemap
    );
    const amountsByAccountIdAndColumn = this.consolidateFinancialReportAmountsByAccountIdAndColumn(
      rawAmountsByAccountId,
      accountIdRemap,
      columnContext.columnIds,
      filteredAccounts
    );
    const incomeAccounts = accounts.filter(account => account.accountTypeId === AccountType.Income);
    const otherIncomeAccounts = accounts.filter(account => account.accountTypeId === AccountType.OtherIncome);
    const cogsAccounts = accounts.filter(account => account.accountTypeId === AccountType.CostOfGoodsSold);
    const expenseAccounts = accounts.filter(account => account.accountTypeId === AccountType.Expense);
    const otherExpenseAccounts = accounts.filter(account => account.accountTypeId === AccountType.OtherExpense);
    const taxAccounts = accounts.filter(account => account.accountTypeId === AccountType.Taxes);
    const incomeTree = this.buildFinancialReportAccountTree(incomeAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const otherIncomeTree = this.buildFinancialReportAccountTree(otherIncomeAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const cogsTree = this.buildFinancialReportAccountTree(cogsAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const expenseTree = this.buildFinancialReportAccountTree(expenseAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const otherExpenseTree = this.buildFinancialReportAccountTree(otherExpenseAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const taxTree = this.buildFinancialReportAccountTree(taxAccounts, amountsByAccountIdAndColumn, chartOfAccountId, columnContext);
    const totalIncome = this.sumFinancialReportTreeAmounts(incomeTree);
    const totalOtherIncome = this.sumFinancialReportTreeAmounts(otherIncomeTree);
    const totalCogs = this.sumFinancialReportTreeAmounts(cogsTree);
    const totalExpense = this.sumFinancialReportTreeAmounts(expenseTree);
    const totalOtherExpense = this.sumFinancialReportTreeAmounts(otherExpenseTree);
    const totalTaxes = this.sumFinancialReportTreeAmounts(taxTree);
    const grossProfit = this.roundFinancialReportAmount(totalIncome - totalCogs);
    const netOperatingIncome = this.roundFinancialReportAmount(grossProfit - totalExpense);
    const netOtherIncome = this.roundFinancialReportAmount(totalOtherIncome - totalOtherExpense);
    const netIncomeBeforeTaxes = this.roundFinancialReportAmount(netOperatingIncome + netOtherIncome);
    const netIncome = this.roundFinancialReportAmount(netIncomeBeforeTaxes - totalTaxes);
    const incomeColumnAmounts = this.sumFinancialReportTreeColumnAmounts(incomeTree, columnContext);
    const otherIncomeColumnAmounts = this.sumFinancialReportTreeColumnAmounts(otherIncomeTree, columnContext);
    const cogsColumnAmounts = this.sumFinancialReportTreeColumnAmounts(cogsTree, columnContext);
    const expenseColumnAmounts = this.sumFinancialReportTreeColumnAmounts(expenseTree, columnContext);
    const otherExpenseColumnAmounts = this.sumFinancialReportTreeColumnAmounts(otherExpenseTree, columnContext);
    const taxColumnAmounts = this.sumFinancialReportTreeColumnAmounts(taxTree, columnContext);
    const grossProfitColumnAmounts = this.subtractFinancialReportColumnAmounts(incomeColumnAmounts, cogsColumnAmounts, columnContext);
    const netOperatingIncomeColumnAmounts = this.subtractFinancialReportColumnAmounts(grossProfitColumnAmounts, expenseColumnAmounts, columnContext);
    const netOtherIncomeColumnAmounts = this.subtractFinancialReportColumnAmounts(otherIncomeColumnAmounts, otherExpenseColumnAmounts, columnContext);
    const netIncomeBeforeTaxesColumnAmounts = this.addFinancialReportColumnAmounts(netOperatingIncomeColumnAmounts, netOtherIncomeColumnAmounts, columnContext);
    const netIncomeColumnAmounts = this.subtractFinancialReportColumnAmounts(netIncomeBeforeTaxesColumnAmounts, taxColumnAmounts, columnContext);
    const incomeDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Income],
      mode: 'activity'
    };
    const otherIncomeDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.OtherIncome],
      mode: 'activity'
    };
    const cogsDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.CostOfGoodsSold],
      mode: 'activity'
    };
    const expenseDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Expense],
      mode: 'activity'
    };
    const otherExpenseDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.OtherExpense],
      mode: 'activity'
    };
    const grossProfitDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Income, AccountType.CostOfGoodsSold],
      mode: 'activity'
    };
    const netOperatingIncomeDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Income, AccountType.CostOfGoodsSold, AccountType.Expense],
      mode: 'activity'
    };
    const netOtherIncomeDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.OtherIncome, AccountType.OtherExpense],
      mode: 'activity'
    };
    const netIncomeBeforeTaxesDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Income, AccountType.OtherIncome, AccountType.CostOfGoodsSold, AccountType.Expense, AccountType.OtherExpense],
      mode: 'activity'
    };
    const taxDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Taxes],
      mode: 'activity'
    };
    const netIncomeDrillDown: FinancialReportDrillDownSpec = {
      includeProfitLossActivity: true,
      mode: 'activity'
    };

    return {
      reportTitle: 'Profit & Loss',
      periodLabel: this.buildFinancialReportPeriodLabel(request.startDate, request.endDate, false),
      columns: columnContext.columns,
      showTotalColumn: columnContext.showTotalColumn,
      drillDownContext: this.buildFinancialReportDrillDownContext(
        'profitLoss',
        columnContext,
        accounts,
        accountIdRemap,
        request.startDate,
        request.endDate
      ),
      sections: [
        this.buildFinancialReportSectionNode('section-income', 'Income', incomeTree, totalIncome, incomeColumnAmounts, 0, incomeDrillDown),
        this.buildFinancialReportTotalNode('total-income', 'Total Income', totalIncome, incomeColumnAmounts, 0, incomeDrillDown),
        this.buildFinancialReportSectionNode('section-cogs', 'Cost of Goods Sold', cogsTree, totalCogs, cogsColumnAmounts, 0, cogsDrillDown),
        this.buildFinancialReportTotalNode('total-cogs', 'Total COGS', totalCogs, cogsColumnAmounts, 0, cogsDrillDown),
        this.buildFinancialReportSummaryNode('summary-gross-profit', 'Gross Profit', grossProfit, grossProfitColumnAmounts, 0, grossProfitDrillDown),
        this.buildFinancialReportSectionNode('section-expense', 'Expense', expenseTree, totalExpense, expenseColumnAmounts, 0, expenseDrillDown),
        this.buildFinancialReportTotalNode('total-expense', 'Total Expense', totalExpense, expenseColumnAmounts, 0, expenseDrillDown),
        this.buildFinancialReportSummaryNode('summary-net-operating-income', 'Net Operating Income', netOperatingIncome, netOperatingIncomeColumnAmounts, 0, netOperatingIncomeDrillDown),
        this.buildFinancialReportSectionNode('section-other-income', 'Other Income', otherIncomeTree, totalOtherIncome, otherIncomeColumnAmounts, 0, otherIncomeDrillDown),
        this.buildFinancialReportTotalNode('total-other-income', 'Total Other Income', totalOtherIncome, otherIncomeColumnAmounts, 0, otherIncomeDrillDown),
        this.buildFinancialReportSectionNode('section-other-expense', 'Other Expense', otherExpenseTree, totalOtherExpense, otherExpenseColumnAmounts, 0, otherExpenseDrillDown),
        this.buildFinancialReportTotalNode('total-other-expense', 'Total Other Expense', totalOtherExpense, otherExpenseColumnAmounts, 0, otherExpenseDrillDown),
        this.buildFinancialReportSummaryNode('summary-net-other-income', 'Net Other Income', netOtherIncome, netOtherIncomeColumnAmounts, 0, netOtherIncomeDrillDown),
        this.buildFinancialReportSummaryNode('summary-net-income-before-taxes', 'Net Income Before Taxes', netIncomeBeforeTaxes, netIncomeBeforeTaxesColumnAmounts, 0, netIncomeBeforeTaxesDrillDown),
        this.buildFinancialReportSectionNode('section-taxes', 'Taxes', taxTree, totalTaxes, taxColumnAmounts, 0, taxDrillDown),
        this.buildFinancialReportTotalNode('total-taxes', 'Total Taxes', totalTaxes, taxColumnAmounts, 0, taxDrillDown),
        this.buildFinancialReportSummaryNode('summary-net-income', 'Net Income', netIncome, netIncomeColumnAmounts, 0, netIncomeDrillDown)
      ]
    };
  }

  buildBalanceSheetReport(request: FinancialReportBuildRequest): FinancialReportResult {
    const asOfDate = this.resolveFinancialReportBalanceSheetAsOfDate(request.endDate);
    const accountingYearStart = this.resolveAsOfReportYearStartDate(
      asOfDate,
      request.yearEndMonth,
      request.yearEndDay
    );
    request = {
      ...request,
      startDate: null,
      endDate: asOfDate
    };

    const balanceFilteredAccounts = this.filterFinancialReportAccounts(request.accounts, request.chartOfAccountId, [
      AccountType.Bank,
      AccountType.AccountsReceivable,
      AccountType.OtherCurrentAsset,
      AccountType.FixedAsset,
      AccountType.OtherAsset,
      AccountType.AccountsPayable,
      AccountType.CreditCard,
      AccountType.OtherCurrentLiability,
      AccountType.LongTermLiability,
      AccountType.Equity
    ]);
    const { accounts: balanceAccounts, chartOfAccountId, accountIdRemap } = this.prepareFinancialReportScope(
      balanceFilteredAccounts,
      request.chartOfAccountId
    );
    const columnContext = this.buildFinancialReportColumnContext(
      request.reportClass ?? Class.TotalOnly,
      request.startDate,
      request.endDate,
      true,
      request.lines,
      balanceAccounts,
      request.yearEndMonth,
      request.yearEndDay
    );
    const rawBalanceAmountsByAccountId = this.aggregateBalanceSheetAmountsByAccountIdAndColumn(
      request.lines,
      request.endDate,
      balanceFilteredAccounts,
      columnContext,
      accountIdRemap
    );
    const balanceAmountsByAccountIdAndColumn = this.consolidateFinancialReportAmountsByAccountIdAndColumn(
      rawBalanceAmountsByAccountId,
      accountIdRemap,
      columnContext.columnIds,
      balanceFilteredAccounts
    );
    const plFilteredAccounts = this.filterFinancialReportAccounts(request.accounts, request.chartOfAccountId, [
      AccountType.Income,
      AccountType.OtherIncome,
      AccountType.CostOfGoodsSold,
      AccountType.Expense,
      AccountType.OtherExpense
    ]);
    const { accounts: plAccounts, accountIdRemap: plAccountIdRemap } = this.prepareFinancialReportScope(
      plFilteredAccounts,
      request.chartOfAccountId
    );
    // Net Income uses P&L activity from accounting-year start through each column as-of (YTD).
    const rawProfitLossAmountsByAccountId = this.aggregateProfitLossAmountsByAccountIdAndColumn(
      request.lines,
      accountingYearStart,
      request.endDate,
      plFilteredAccounts,
      columnContext,
      plAccountIdRemap
    );
    const profitLossAmountsByAccountIdAndColumn = this.consolidateFinancialReportAmountsByAccountIdAndColumn(
      rawProfitLossAmountsByAccountId,
      plAccountIdRemap,
      columnContext.columnIds,
      plFilteredAccounts
    );
    const periodNetIncomeColumnAmounts = this.subtractFinancialReportColumnAmounts(
      this.subtractFinancialReportColumnAmounts(
        this.sumFinancialReportAmountsForAccountTypesColumnAmounts(profitLossAmountsByAccountIdAndColumn, plAccounts, columnContext, AccountType.Income, AccountType.OtherIncome),
        this.sumFinancialReportAmountsForAccountTypesColumnAmounts(profitLossAmountsByAccountIdAndColumn, plAccounts, columnContext, AccountType.CostOfGoodsSold),
        columnContext
      ),
      this.sumFinancialReportAmountsForAccountTypesColumnAmounts(profitLossAmountsByAccountIdAndColumn, plAccounts, columnContext, AccountType.Expense, AccountType.OtherExpense),
      columnContext
    );
    // Time columns: Jan = Jan; Feb = Jan+Feb; March = Jan+Feb+March; ... through year end.
    const netIncomeColumnAmounts = this.finalizeFinancialReportColumnAmounts(
      this.accumulateFinancialReportColumnAmountsToYearToDate(periodNetIncomeColumnAmounts, columnContext),
      columnContext,
      'balance'
    );
    const netIncome = this.getFinancialReportTotalFromColumnAmounts(netIncomeColumnAmounts, columnContext);

    const assetAccounts = balanceAccounts.filter(account =>
      account.accountTypeId === AccountType.Bank
      || account.accountTypeId === AccountType.AccountsReceivable
      || account.accountTypeId === AccountType.OtherCurrentAsset
      || account.accountTypeId === AccountType.FixedAsset
      || account.accountTypeId === AccountType.OtherAsset);
    const liabilityAccounts = balanceAccounts.filter(account =>
      account.accountTypeId === AccountType.AccountsPayable
      || account.accountTypeId === AccountType.CreditCard
      || account.accountTypeId === AccountType.OtherCurrentLiability
      || account.accountTypeId === AccountType.LongTermLiability);
    const equityAccounts = balanceAccounts.filter(account => account.accountTypeId === AccountType.Equity);

    const currentAssetTree = this.buildFinancialReportAccountTree(
      assetAccounts.filter(account =>
        account.accountTypeId === AccountType.Bank
        || account.accountTypeId === AccountType.AccountsReceivable
        || account.accountTypeId === AccountType.OtherCurrentAsset),
      balanceAmountsByAccountIdAndColumn,
      chartOfAccountId,
      columnContext
    );
    const fixedAssetTree = this.buildFinancialReportAccountTree(
      assetAccounts.filter(account => account.accountTypeId === AccountType.FixedAsset),
      balanceAmountsByAccountIdAndColumn,
      chartOfAccountId,
      columnContext
    );
    const otherAssetTree = this.buildFinancialReportAccountTree(
      assetAccounts.filter(account => account.accountTypeId === AccountType.OtherAsset),
      balanceAmountsByAccountIdAndColumn,
      chartOfAccountId,
      columnContext
    );
    const currentLiabilityTree = this.buildFinancialReportAccountTree(
      liabilityAccounts.filter(account =>
        account.accountTypeId === AccountType.AccountsPayable
        || account.accountTypeId === AccountType.CreditCard
        || account.accountTypeId === AccountType.OtherCurrentLiability),
      balanceAmountsByAccountIdAndColumn,
      chartOfAccountId,
      columnContext
    );
    const longTermLiabilityTree = this.buildFinancialReportAccountTree(
      liabilityAccounts.filter(account => account.accountTypeId === AccountType.LongTermLiability),
      balanceAmountsByAccountIdAndColumn,
      chartOfAccountId,
      columnContext
    );
    const equityTree = this.buildFinancialReportAccountTree(equityAccounts, balanceAmountsByAccountIdAndColumn, chartOfAccountId, columnContext);

    const totalCurrentAssets = this.sumFinancialReportTreeAmounts(currentAssetTree);
    const totalFixedAssets = this.sumFinancialReportTreeAmounts(fixedAssetTree);
    const totalOtherAssets = this.sumFinancialReportTreeAmounts(otherAssetTree);
    const totalAssets = this.roundFinancialReportAmount(totalCurrentAssets + totalFixedAssets + totalOtherAssets);
    const totalCurrentLiabilities = this.sumFinancialReportTreeAmounts(currentLiabilityTree);
    const totalLongTermLiabilities = this.sumFinancialReportTreeAmounts(longTermLiabilityTree);
    const totalLiabilities = this.roundFinancialReportAmount(totalCurrentLiabilities + totalLongTermLiabilities);
    const totalEquityAccounts = this.sumFinancialReportTreeAmounts(equityTree);
    const totalEquity = this.roundFinancialReportAmount(totalEquityAccounts + netIncome);
    const totalLiabilitiesAndEquity = this.roundFinancialReportAmount(totalLiabilities + totalEquity);
    const totalAssetsColumnAmounts = this.sumFinancialReportTreeColumnAmounts([...currentAssetTree, ...fixedAssetTree, ...otherAssetTree], columnContext);
    const totalCurrentAssetsColumnAmounts = this.sumFinancialReportTreeColumnAmounts(currentAssetTree, columnContext);
    const totalFixedAssetsColumnAmounts = this.sumFinancialReportTreeColumnAmounts(fixedAssetTree, columnContext);
    const totalOtherAssetsColumnAmounts = this.sumFinancialReportTreeColumnAmounts(otherAssetTree, columnContext);
    const totalCurrentLiabilitiesColumnAmounts = this.sumFinancialReportTreeColumnAmounts(currentLiabilityTree, columnContext);
    const totalLongTermLiabilitiesColumnAmounts = this.sumFinancialReportTreeColumnAmounts(longTermLiabilityTree, columnContext);
    const totalLiabilitiesColumnAmounts = this.addFinancialReportColumnAmounts(totalCurrentLiabilitiesColumnAmounts, totalLongTermLiabilitiesColumnAmounts, columnContext);
    const totalEquityAccountsColumnAmounts = this.sumFinancialReportTreeColumnAmounts(equityTree, columnContext);
    const totalEquityColumnAmounts = this.addFinancialReportColumnAmounts(totalEquityAccountsColumnAmounts, netIncomeColumnAmounts, columnContext);
    const totalLiabilitiesAndEquityColumnAmounts = this.addFinancialReportColumnAmounts(totalLiabilitiesColumnAmounts, totalEquityColumnAmounts, columnContext);

    const currentAssetDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Bank, AccountType.AccountsReceivable, AccountType.OtherCurrentAsset],
      mode: 'balance'
    };
    const fixedAssetDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.FixedAsset],
      mode: 'balance'
    };
    const otherAssetDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.OtherAsset],
      mode: 'balance'
    };
    const totalAssetsDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [
        AccountType.Bank,
        AccountType.AccountsReceivable,
        AccountType.OtherCurrentAsset,
        AccountType.FixedAsset,
        AccountType.OtherAsset
      ],
      mode: 'balance'
    };
    const currentLiabilityDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.AccountsPayable, AccountType.CreditCard, AccountType.OtherCurrentLiability],
      mode: 'balance'
    };
    const longTermLiabilityDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.LongTermLiability],
      mode: 'balance'
    };
    const totalLiabilitiesDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [
        AccountType.AccountsPayable,
        AccountType.CreditCard,
        AccountType.OtherCurrentLiability,
        AccountType.LongTermLiability
      ],
      mode: 'balance'
    };
    const netIncomeDrillDown: FinancialReportDrillDownSpec = {
      includeProfitLossActivity: true,
      mode: 'activity'
    };
    const totalEquityDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [AccountType.Equity],
      includeProfitLossActivity: true,
      mode: 'balance'
    };
    const totalLiabilitiesAndEquityDrillDown: FinancialReportDrillDownSpec = {
      accountTypeIds: [
        AccountType.AccountsPayable,
        AccountType.CreditCard,
        AccountType.OtherCurrentLiability,
        AccountType.LongTermLiability,
        AccountType.Equity
      ],
      includeProfitLossActivity: true,
      mode: 'balance'
    };

    const assetChildNodes: FinancialReportTreeNode[] = [];
    if (currentAssetTree.length > 0) {
      assetChildNodes.push(this.buildFinancialReportSectionNode('section-current-assets', 'Current Assets', currentAssetTree, totalCurrentAssets, totalCurrentAssetsColumnAmounts, 1, currentAssetDrillDown));
    }
    if (fixedAssetTree.length > 0) {
      assetChildNodes.push(this.buildFinancialReportSectionNode('section-fixed-assets', 'Fixed Assets', fixedAssetTree, totalFixedAssets, totalFixedAssetsColumnAmounts, 1, fixedAssetDrillDown));
    }
    if (otherAssetTree.length > 0) {
      assetChildNodes.push(this.buildFinancialReportSectionNode('section-other-assets', 'Other Assets', otherAssetTree, totalOtherAssets, totalOtherAssetsColumnAmounts, 1, otherAssetDrillDown));
    }
    assetChildNodes.push(this.buildFinancialReportTotalNode('total-assets', 'TOTAL ASSETS', totalAssets, totalAssetsColumnAmounts, 1, totalAssetsDrillDown));

    const assetSections: FinancialReportTreeNode[] = [
      this.buildFinancialReportSectionNode('section-assets', 'ASSETS', assetChildNodes, totalAssets, totalAssetsColumnAmounts, 0, totalAssetsDrillDown)
    ];

    const liabilityEquityChildNodes: FinancialReportTreeNode[] = [];
    if (currentLiabilityTree.length > 0) {
      liabilityEquityChildNodes.push(this.buildFinancialReportSectionNode('section-current-liabilities', 'Current Liabilities', currentLiabilityTree, totalCurrentLiabilities, totalCurrentLiabilitiesColumnAmounts, 1, currentLiabilityDrillDown));
    }
    if (longTermLiabilityTree.length > 0) {
      liabilityEquityChildNodes.push(this.buildFinancialReportSectionNode('section-long-term-liabilities', 'Long Term Liabilities', longTermLiabilityTree, totalLongTermLiabilities, totalLongTermLiabilitiesColumnAmounts, 1, longTermLiabilityDrillDown));
    }
    liabilityEquityChildNodes.push(this.buildFinancialReportTotalNode('total-liabilities', 'Total Liabilities', totalLiabilities, totalLiabilitiesColumnAmounts, 1, totalLiabilitiesDrillDown));
    const equityNodes = [
      ...equityTree,
      this.buildFinancialReportLineItemNode('line-net-income', 'Net Income', netIncome, netIncomeColumnAmounts, 1, netIncomeDrillDown)
    ];
    liabilityEquityChildNodes.push(this.buildFinancialReportSectionNode('section-equity', 'Equity', equityNodes, totalEquity, totalEquityColumnAmounts, 1, totalEquityDrillDown));
    liabilityEquityChildNodes.push(this.buildFinancialReportTotalNode('total-equity', 'Total Equity', totalEquity, totalEquityColumnAmounts, 1, totalEquityDrillDown));
    liabilityEquityChildNodes.push(this.buildFinancialReportTotalNode('total-liabilities-equity', 'TOTAL LIABILITIES & EQUITY', totalLiabilitiesAndEquity, totalLiabilitiesAndEquityColumnAmounts, 1, totalLiabilitiesAndEquityDrillDown));

    const liabilityEquitySections: FinancialReportTreeNode[] = [
      this.buildFinancialReportSectionNode('section-liabilities-equity', 'LIABILITIES & EQUITY', liabilityEquityChildNodes, totalLiabilitiesAndEquity, totalLiabilitiesAndEquityColumnAmounts, 0, totalLiabilitiesAndEquityDrillDown)
    ];

    return {
      reportTitle: 'Balance Sheet',
      periodLabel: this.buildFinancialReportPeriodLabel(request.startDate, request.endDate, true),
      columns: columnContext.columns,
      showTotalColumn: columnContext.showTotalColumn,
      drillDownContext: this.buildFinancialReportDrillDownContext(
        'balanceSheet',
        columnContext,
        balanceAccounts,
        accountIdRemap,
        accountingYearStart,
        request.endDate
      ),
      sections: [...assetSections, ...liabilityEquitySections]
    };
  }

  buildFinancialReportColumnContext(
    reportClass: Class,
    startDate: string | null,
    endDate: string | null,
    balanceSheet: boolean,
    lines: JournalEntryLineSearchResponse[],
    accounts: ChartOfAccountResponse[],
    yearEndMonth?: number | null,
    yearEndDay?: number | null
  ): FinancialReportColumnContext {
    const normalizedReportClass = this.normalizeFinancialReportClass(reportClass);
    const columnStartDate = balanceSheet
      ? this.resolveFinancialReportBalanceSheetColumnStartDate(endDate, normalizedReportClass, yearEndMonth, yearEndDay)
      : startDate;
    const columnEndDate = endDate;

    if (normalizedReportClass === Class.TotalOnly) {
      const totalColumn: FinancialReportColumn = {
        columnId: FINANCIAL_REPORT_TOTAL_COLUMN_ID,
        label: this.buildFinancialReportColumnHeaderLabel(columnStartDate, columnEndDate, balanceSheet)
      };
      return {
        reportClass: normalizedReportClass,
        columns: [totalColumn],
        showTotalColumn: false,
        columnIds: [FINANCIAL_REPORT_TOTAL_COLUMN_ID],
        isTimeBased: false,
        balanceSheet
      };
    }

    const dataColumns = this.isFinancialReportTimeBasedClass(normalizedReportClass)
      ? this.buildFinancialReportTimePeriodColumns(normalizedReportClass, columnStartDate, columnEndDate)
      : this.buildFinancialReportEntityColumns(normalizedReportClass, lines, accounts);

    const columns = dataColumns.length > 0
      ? dataColumns
      : [{
        columnId: FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID,
        label: 'Unassigned'
      }];

    return {
      reportClass: normalizedReportClass,
      columns,
      showTotalColumn: true,
      columnIds: columns.map(column => column.columnId),
      isTimeBased: this.isFinancialReportTimeBasedClass(normalizedReportClass),
      balanceSheet
    };
  }

  isFinancialReportTimeBasedClass(reportClass: Class): boolean {
    return reportClass === Class.Month
      || reportClass === Class.Quarter
      || reportClass === Class.Year;
  }

  buildFinancialReportTimePeriodColumns(
    reportClass: Class,
    startDate: string | null,
    endDate: string | null
  ): FinancialReportColumn[] {
    const normalizedStartDate = this.normalizeFinancialReportDate(startDate);
    const normalizedEndDate = this.normalizeFinancialReportDate(endDate);
    const start = this.formatter.parseCalendarPrefixToLocalDate(normalizedStartDate);
    const end = this.formatter.parseCalendarPrefixToLocalDate(normalizedEndDate);
    if (!start || !end) {
      return [];
    }

    const columns: FinancialReportColumn[] = [];
    if (reportClass === Class.Month) {
      let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
      const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
      while (cursor.getTime() <= endMonth.getTime()) {
        const periodStartDate = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const periodEndDate = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
        columns.push(this.buildFinancialReportTimePeriodColumn(
          `month-${cursor.getFullYear()}-${cursor.getMonth() + 1}`,
          periodStartDate,
          normalizedStartDate,
          periodEndDate,
          normalizedEndDate
        ));
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      }
      return columns;
    }

    if (reportClass === Class.Quarter) {
      let cursor = new Date(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3, 1);
      const endQuarterStart = new Date(end.getFullYear(), Math.floor(end.getMonth() / 3) * 3, 1);
      while (cursor.getTime() <= endQuarterStart.getTime()) {
        const quarterIndex = Math.floor(cursor.getMonth() / 3) + 1;
        const periodStartDate = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const periodEndDate = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 0);
        columns.push(this.buildFinancialReportTimePeriodColumn(
          `quarter-${cursor.getFullYear()}-${quarterIndex}`,
          periodStartDate,
          normalizedStartDate,
          periodEndDate,
          normalizedEndDate,
          `Q${quarterIndex} ${String(cursor.getFullYear() % 100).padStart(2, '0')}`
        ));
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 1);
      }
      return columns;
    }

    for (let year = start.getFullYear(); year <= end.getFullYear(); year++) {
      const periodStartDate = new Date(year, 0, 1);
      const periodEndDate = new Date(year, 11, 31);
      columns.push(this.buildFinancialReportTimePeriodColumn(
        `year-${year}`,
        periodStartDate,
        normalizedStartDate,
        periodEndDate,
        normalizedEndDate,
        String(year)
      ));
    }
    return columns;
  }

  buildFinancialReportTimePeriodColumn(
    columnId: string,
    periodStartDate: Date,
    reportStartDate: string | null,
    periodEndDate: Date,
    reportEndDate: string | null,
    labelOverride?: string
  ): FinancialReportColumn {
    const periodStart = this.normalizeFinancialReportDate(this.utility.formatDateOnlyForApi(periodStartDate));
    const periodEnd = this.normalizeFinancialReportDate(this.utility.formatDateOnlyForApi(periodEndDate));
    const clampedStart = reportStartDate && periodStart && reportStartDate > periodStart ? reportStartDate : periodStart;
    const clampedEnd = reportEndDate && periodEnd && reportEndDate < periodEnd ? reportEndDate : periodEnd;
    const labelDate = this.formatter.parseCalendarPrefixToLocalDate(clampedEnd || periodEnd);
    const label = labelOverride || (labelDate
      ? `${labelDate.toLocaleDateString('en-US', { month: 'short' })} ${String(labelDate.getFullYear() % 100).padStart(2, '0')}`
      : columnId);

    return {
      columnId,
      label,
      periodStart: clampedStart,
      periodEnd: clampedEnd
    };
  }

  buildFinancialReportEntityColumns(
    reportClass: Class,
    lines: JournalEntryLineSearchResponse[],
    accounts: ChartOfAccountResponse[]
  ): FinancialReportColumn[] {
    const entityMap = new Map<string, string>();

    if (reportClass === Class.Account) {
      accounts.forEach(account => {
        entityMap.set(String(account.accountId), this.formatFinancialReportAccountLabel(account));
      });
      return this.sortFinancialReportEntityColumns(entityMap);
    }

    (lines || []).forEach(line => {
      if (!this.isFinancialReportLineEligibleForClass(line, reportClass)) {
        return;
      }
      const columnId = this.resolveFinancialReportEntityColumnId(line, reportClass, accounts);
      const label = this.resolveFinancialReportEntityColumnLabel(line, reportClass, accounts, columnId);
      entityMap.set(columnId, label);
    });

    return this.sortFinancialReportEntityColumns(entityMap);
  }

  sortFinancialReportEntityColumns(entityMap: Map<string, string>): FinancialReportColumn[] {
    return [...entityMap.entries()]
      .sort((left, right) => {
        if (left[0] === FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID) {
          return 1;
        }
        if (right[0] === FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID) {
          return -1;
        }
        return left[1].localeCompare(right[1], undefined, { numeric: true, sensitivity: 'base' });
      })
      .map(([columnId, label]) => ({ columnId, label }));
  }

  isFinancialReportLineEligibleForClass(line: JournalEntryLineSearchResponse, reportClass: Class): boolean {
    const sourceTypeId = line.sourceTypeId ?? null;
    switch (reportClass) {
      case Class.Customer:
        return this.isFinancialReportCustomerSourceType(sourceTypeId);
      case Class.Vendor:
        return this.isFinancialReportVendorSourceType(sourceTypeId);
      case Class.Employee:
        return this.isFinancialReportEmployeeSourceType(sourceTypeId);
      case Class.OtherName:
        return !this.isFinancialReportCustomerSourceType(sourceTypeId)
          && !this.isFinancialReportVendorSourceType(sourceTypeId)
          && !this.isFinancialReportEmployeeSourceType(sourceTypeId);
      default:
        return true;
    }
  }

  isFinancialReportCustomerSourceType(sourceTypeId: number | null): boolean {
    return sourceTypeId === SourceType.Invoice
      || sourceTypeId === SourceType.InvoicePayment
      || sourceTypeId === SourceType.InvoiceCredit
      || sourceTypeId === SourceType.Receipt
      || sourceTypeId === SourceType.CreditMemo
      || sourceTypeId === SourceType.Deposit;
  }

  isFinancialReportVendorSourceType(sourceTypeId: number | null): boolean {
    return sourceTypeId === SourceType.Bill
      || sourceTypeId === SourceType.BillPayment
      || sourceTypeId === SourceType.BillCredit;
  }

  isFinancialReportEmployeeSourceType(sourceTypeId: number | null): boolean {
    return sourceTypeId === SourceType.Paycheck
      || sourceTypeId === SourceType.PayrollLiabilityCheck;
  }

  resolveFinancialReportEntityColumnId(
    line: JournalEntryLineSearchResponse,
    reportClass: Class,
    accounts: ChartOfAccountResponse[]
  ): string {
    void accounts;
    switch (reportClass) {
      case Class.Customer:
      case Class.Vendor:
      case Class.Employee:
      case Class.OtherName:
        return line.contactId?.trim() || line.contactName?.trim() || FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID;
      case Class.Class:
        return line.propertyCode?.trim() || line.propertyId?.trim() || FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID;
      case Class.Item:
        return line.costCodeId != null && line.costCodeId > 0
          ? String(line.costCodeId)
          : FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID;
      case Class.CustomerJob:
        return line.reservationId?.trim() || line.reservationCode?.trim() || FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID;
      case Class.Account:
        return String(line.chartOfAccountId);
      default:
        return FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID;
    }
  }

  resolveFinancialReportEntityColumnLabel(
    line: JournalEntryLineSearchResponse,
    reportClass: Class,
    accounts: ChartOfAccountResponse[],
    columnId: string
  ): string {
    if (columnId === FINANCIAL_REPORT_UNASSIGNED_COLUMN_ID) {
      return 'Unassigned';
    }

    switch (reportClass) {
      case Class.Customer:
      case Class.Vendor:
      case Class.Employee:
      case Class.OtherName:
        return line.contactName?.trim() || 'Unknown Contact';
      case Class.Class:
        return line.propertyCode?.trim() || 'Unknown Property';
      case Class.Item:
        return line.costCodeId != null && line.costCodeId > 0 ? `Item ${line.costCodeId}` : 'Unassigned';
      case Class.CustomerJob:
        return line.reservationCode?.trim() || 'Unknown Reservation';
      case Class.Account: {
        const account = accounts.find(item => String(item.accountId) === columnId);
        return account ? this.formatFinancialReportAccountLabel(account) : columnId;
      }
      default:
        return columnId;
    }
  }

  resolveFinancialReportLineColumnId(
    line: JournalEntryLineSearchResponse,
    columnContext: FinancialReportColumnContext,
    accounts: ChartOfAccountResponse[]
  ): string | null {
    if (columnContext.reportClass === Class.TotalOnly) {
      return FINANCIAL_REPORT_TOTAL_COLUMN_ID;
    }

    if (columnContext.isTimeBased) {
      return this.resolveFinancialReportTimePeriodColumnId(line.transactionDate, columnContext.columns);
    }

    if (!this.isFinancialReportLineEligibleForClass(line, columnContext.reportClass)) {
      return null;
    }

    const columnId = this.resolveFinancialReportEntityColumnId(line, columnContext.reportClass, accounts);
    return columnContext.columnIds.includes(columnId) ? columnId : null;
  }

  resolveFinancialReportTimePeriodColumnId(
    transactionDate: string | null | undefined,
    columns: FinancialReportColumn[]
  ): string | null {
    const lineDate = this.normalizeFinancialReportDate(transactionDate);
    if (!lineDate) {
      return null;
    }

    for (const column of columns) {
      const periodStart = this.normalizeFinancialReportDate(column.periodStart);
      const periodEnd = this.normalizeFinancialReportDate(column.periodEnd);
      if (periodStart && lineDate < periodStart) {
        continue;
      }
      if (periodEnd && lineDate > periodEnd) {
        continue;
      }
      return column.columnId;
    }

    return null;
  }

  aggregateProfitLossAmountsByAccountIdAndColumn(
    lines: JournalEntryLineSearchResponse[],
    startDate: string | null,
    endDate: string | null,
    accounts: ChartOfAccountResponse[],
    columnContext: FinancialReportColumnContext,
    accountIdRemap?: Map<number, number>
  ): Map<number, Map<string, { debit: number; credit: number }>> {
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const totals = new Map<number, Map<string, { debit: number; credit: number }>>();

    for (const line of lines || []) {
      if (accountTypeById.get(line.chartOfAccountId) === undefined) {
        continue;
      }
      if (this.shouldExcludeRetainedEarningsCloseFromProfitLossActivity(line, accountTypeById.get(line.chartOfAccountId))) {
        continue;
      }
      if (!this.isJournalEntryLineInDateRange(line.transactionDate, startDate, endDate)) {
        continue;
      }

      const accountId = accountIdRemap?.get(line.chartOfAccountId) ?? line.chartOfAccountId;
      const columnId = this.resolveFinancialReportLineColumnId(line, columnContext, accounts);
      if (!columnId) {
        continue;
      }

      const accountTotals = totals.get(accountId) || new Map<string, { debit: number; credit: number }>();
      const columnTotals = accountTotals.get(columnId) || { debit: 0, credit: 0 };
      columnTotals.debit += Number(line.debit) || 0;
      columnTotals.credit += Number(line.credit) || 0;
      accountTotals.set(columnId, columnTotals);
      totals.set(accountId, accountTotals);
    }

    return totals;
  }

  /** Running total across time columns: each column = sum of that period and all prior periods in the report. */
  accumulateFinancialReportColumnAmountsToYearToDate(
    amounts: Record<string, number>,
    columnContext: FinancialReportColumnContext
  ): Record<string, number> {
    if (!columnContext.isTimeBased) {
      return { ...amounts };
    }

    const result = this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn);
    let runningTotal = 0;
    columnContext.columnIds.forEach(columnId => {
      runningTotal = this.roundFinancialReportAmount(runningTotal + (Number(amounts[columnId]) || 0));
      result[columnId] = runningTotal;
    });
    return result;
  }

  aggregateBalanceSheetAmountsByAccountIdAndColumn(
    lines: JournalEntryLineSearchResponse[],
    endDate: string | null,
    accounts: ChartOfAccountResponse[],
    columnContext: FinancialReportColumnContext,
    accountIdRemap?: Map<number, number>
  ): Map<number, Map<string, { debit: number; credit: number }>> {
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const totals = new Map<number, Map<string, { debit: number; credit: number }>>();

    for (const line of lines || []) {
      if (accountTypeById.get(line.chartOfAccountId) === undefined) {
        continue;
      }
      if (!this.isJournalEntryLineOnOrBeforeDate(line.transactionDate, endDate)) {
        continue;
      }

      const accountId = accountIdRemap?.get(line.chartOfAccountId) ?? line.chartOfAccountId;
      const targetColumnIds = columnContext.isTimeBased
        ? columnContext.columns
          .filter(column => this.isJournalEntryLineOnOrBeforeDate(line.transactionDate, column.periodEnd || endDate))
          .map(column => column.columnId)
        : [this.resolveFinancialReportLineColumnId(line, columnContext, accounts)].filter((columnId): columnId is string => !!columnId);

      if (targetColumnIds.length === 0) {
        continue;
      }

      targetColumnIds.forEach(columnId => {
        const accountTotals = totals.get(accountId) || new Map<string, { debit: number; credit: number }>();
        const columnTotals = accountTotals.get(columnId) || { debit: 0, credit: 0 };
        columnTotals.debit += Number(line.debit) || 0;
        columnTotals.credit += Number(line.credit) || 0;
        accountTotals.set(columnId, columnTotals);
        totals.set(accountId, accountTotals);
      });
    }

    return totals;
  }

  consolidateFinancialReportAmountsByAccountIdAndColumn(
    rawTotals: Map<number, Map<string, { debit: number; credit: number }>>,
    accountIdRemap: Map<number, number>,
    columnIds: string[],
    accounts: ChartOfAccountResponse[]
  ): Map<number, Map<string, number>> {
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const consolidated = new Map<number, Map<string, number>>();

    rawTotals.forEach((columnTotals, accountId) => {
      const canonicalAccountId = accountIdRemap.get(accountId) ?? accountId;
      const accountTypeId = accountTypeById.get(canonicalAccountId) ?? accountTypeById.get(accountId);
      if (accountTypeId === undefined) {
        return;
      }

      const accountAmounts = consolidated.get(canonicalAccountId) || new Map<string, number>();
      columnTotals.forEach((value, columnId) => {
        if (!columnIds.includes(columnId)) {
          return;
        }
        const signedAmount = this.signedFinancialReportAmount(accountTypeId, value.debit, value.credit);
        accountAmounts.set(columnId, this.roundFinancialReportAmount((accountAmounts.get(columnId) || 0) + signedAmount));
      });
      consolidated.set(canonicalAccountId, accountAmounts);
    });

    return consolidated;
  }

  getFinancialReportAccountColumnAmounts(
    columnAmounts: Map<string, number> | undefined,
    columnContext: FinancialReportColumnContext
  ): Record<string, number> {
    const amounts = this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn);
    (columnAmounts || new Map<string, number>()).forEach((amount, columnId) => {
      if (amounts[columnId] !== undefined) {
        amounts[columnId] = this.roundFinancialReportAmount(amount);
      }
    });
    return this.finalizeFinancialReportColumnAmounts(amounts, columnContext, 'balance');
  }

  createEmptyFinancialReportColumnAmounts(columnIds: string[], includeTotal: boolean): Record<string, number> {
    const amounts: Record<string, number> = {};
    columnIds.forEach(columnId => {
      amounts[columnId] = 0;
    });
    if (includeTotal) {
      amounts[FINANCIAL_REPORT_TOTAL_COLUMN_ID] = 0;
    }
    return amounts;
  }

  finalizeFinancialReportColumnAmounts(
    amounts: Record<string, number>,
    columnContext: FinancialReportColumnContext,
    mode: 'activity' | 'balance' = 'activity'
  ): Record<string, number> {
    if (columnContext.showTotalColumn) {
      amounts[FINANCIAL_REPORT_TOTAL_COLUMN_ID] = this.resolveFinancialReportTotalColumnAmount(amounts, columnContext, mode);
    }
    return amounts;
  }

  resolveFinancialReportTotalColumnAmount(
    amounts: Record<string, number>,
    columnContext: FinancialReportColumnContext,
    mode: 'activity' | 'balance'
  ): number {
    if (columnContext.balanceSheet && columnContext.isTimeBased && mode === 'balance') {
      const lastColumnId = columnContext.columnIds[columnContext.columnIds.length - 1];
      return this.roundFinancialReportAmount(lastColumnId ? (amounts[lastColumnId] || 0) : 0);
    }

    return this.roundFinancialReportAmount(
      columnContext.columnIds.reduce((sum, columnId) => sum + (amounts[columnId] || 0), 0)
    );
  }

  getFinancialReportTotalFromColumnAmounts(
    columnAmounts: Record<string, number>,
    columnContext: FinancialReportColumnContext
  ): number {
    if (columnContext.showTotalColumn) {
      return this.roundFinancialReportAmount(columnAmounts[FINANCIAL_REPORT_TOTAL_COLUMN_ID] || 0);
    }
    return this.roundFinancialReportAmount(columnAmounts[FINANCIAL_REPORT_TOTAL_COLUMN_ID] || columnAmounts[columnContext.columnIds[0]] || 0);
  }

  addFinancialReportColumnAmounts(
    left: Record<string, number>,
    right: Record<string, number>,
    columnContext: FinancialReportColumnContext
  ): Record<string, number> {
    const amounts = this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn);
    Object.keys(amounts).forEach(key => {
      amounts[key] = this.roundFinancialReportAmount((left[key] || 0) + (right[key] || 0));
    });
    return amounts;
  }

  subtractFinancialReportColumnAmounts(
    left: Record<string, number>,
    right: Record<string, number>,
    columnContext: FinancialReportColumnContext
  ): Record<string, number> {
    const amounts = this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn);
    Object.keys(amounts).forEach(key => {
      amounts[key] = this.roundFinancialReportAmount((left[key] || 0) - (right[key] || 0));
    });
    return amounts;
  }

  sumFinancialReportTreeColumnAmounts(
    nodes: FinancialReportTreeNode[],
    columnContext: FinancialReportColumnContext
  ): Record<string, number> {
    return (nodes || []).reduce(
      (totals, node) => this.addFinancialReportColumnAmounts(totals, node.columnAmounts, columnContext),
      this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn)
    );
  }

  sumFinancialReportAmountsForAccountTypesAndColumn(
    amountsByAccountIdAndColumn: Map<number, Map<string, number>>,
    accounts: ChartOfAccountResponse[],
    columnContext: FinancialReportColumnContext,
    ...accountTypeIds: AccountType[]
  ): number {
    return this.getFinancialReportTotalFromColumnAmounts(
      this.sumFinancialReportAmountsForAccountTypesColumnAmounts(amountsByAccountIdAndColumn, accounts, columnContext, ...accountTypeIds),
      columnContext
    );
  }

  sumFinancialReportAmountsForAccountTypesColumnAmounts(
    amountsByAccountIdAndColumn: Map<number, Map<string, number>>,
    accounts: ChartOfAccountResponse[],
    columnContext: FinancialReportColumnContext,
    ...accountTypeIds: AccountType[]
  ): Record<string, number> {
    const allowedTypes = new Set<number>(accountTypeIds);
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const totals = this.createEmptyFinancialReportColumnAmounts(columnContext.columnIds, columnContext.showTotalColumn);

    amountsByAccountIdAndColumn.forEach((columnAmounts, accountId) => {
      const accountTypeId = accountTypeById.get(accountId);
      if (accountTypeId === undefined || !allowedTypes.has(accountTypeId)) {
        return;
      }
      Object.keys(totals).forEach(key => {
        totals[key] = this.roundFinancialReportAmount(totals[key] + (columnAmounts.get(key) || 0));
      });
    });

    return totals;
  }

  aggregateProfitLossAmountsByAccountId(
    lines: import('../authenticated/accounting/models/journal-entry.model').JournalEntryLineSearchResponse[],
    startDate: string | null,
    endDate: string | null,
    accounts: ChartOfAccountResponse[]
  ): Map<number, number> {
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const totals = new Map<number, { debit: number; credit: number }>();

    for (const line of lines || []) {
      const accountTypeId = accountTypeById.get(line.chartOfAccountId);
      if (accountTypeId === undefined) {
        continue;
      }
      if (this.shouldExcludeRetainedEarningsCloseFromProfitLossActivity(line, accountTypeId)) {
        continue;
      }
      if (!this.isJournalEntryLineInDateRange(line.transactionDate, startDate, endDate)) {
        continue;
      }

      const current = totals.get(line.chartOfAccountId) || { debit: 0, credit: 0 };
      current.debit += Number(line.debit) || 0;
      current.credit += Number(line.credit) || 0;
      totals.set(line.chartOfAccountId, current);
    }

    const amounts = new Map<number, number>();
    totals.forEach((value, accountId) => {
      const accountTypeId = accountTypeById.get(accountId);
      if (accountTypeId === undefined) {
        return;
      }
      amounts.set(accountId, this.signedFinancialReportAmount(accountTypeId, value.debit, value.credit));
    });
    return amounts;
  }

  aggregateBalanceSheetAmountsByAccountId(
    lines: import('../authenticated/accounting/models/journal-entry.model').JournalEntryLineSearchResponse[],
    endDate: string | null,
    accounts: ChartOfAccountResponse[]
  ): Map<number, number> {
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    const totals = new Map<number, { debit: number; credit: number }>();

    for (const line of lines || []) {
      const accountTypeId = accountTypeById.get(line.chartOfAccountId);
      if (accountTypeId === undefined) {
        continue;
      }
      if (!this.isJournalEntryLineOnOrBeforeDate(line.transactionDate, endDate)) {
        continue;
      }

      const current = totals.get(line.chartOfAccountId) || { debit: 0, credit: 0 };
      current.debit += Number(line.debit) || 0;
      current.credit += Number(line.credit) || 0;
      totals.set(line.chartOfAccountId, current);
    }

    const amounts = new Map<number, number>();
    totals.forEach((value, accountId) => {
      const accountTypeId = accountTypeById.get(accountId);
      if (accountTypeId === undefined) {
        return;
      }
      amounts.set(accountId, this.signedFinancialReportAmount(accountTypeId, value.debit, value.credit));
    });
    return amounts;
  }

  buildFinancialReportAccountTree(
    accounts: ChartOfAccountResponse[],
    amountsByAccountIdAndColumn: Map<number, Map<string, number>>,
    chartOfAccountId: number | null,
    columnContext: FinancialReportColumnContext
  ): FinancialReportTreeNode[] {
    const allowedAccountIds = this.resolveFinancialReportAllowedAccountIds(accounts, chartOfAccountId);
    const scopedAccounts = accounts
      .filter(account => allowedAccountIds.has(account.accountId))
      .sort((left, right) => this.compareFinancialReportAccounts(left, right));
    const accountById = new Map(scopedAccounts.map(account => [account.accountId, account]));
    const childrenByParentId = new Map<number, ChartOfAccountResponse[]>();

    scopedAccounts.forEach(account => {
      const parentAccountId = account.isSubaccount ? account.subAccountId ?? null : null;
      if (parentAccountId != null && accountById.has(parentAccountId)) {
        const siblings = childrenByParentId.get(parentAccountId) || [];
        siblings.push(account);
        childrenByParentId.set(parentAccountId, siblings);
      }
    });

    const rootAccounts = scopedAccounts.filter(account => {
      const parentAccountId = account.isSubaccount ? account.subAccountId ?? null : null;
      return parentAccountId == null || !accountById.has(parentAccountId);
    });

    return rootAccounts
      .map(account => this.buildFinancialReportAccountNode(account, childrenByParentId, amountsByAccountIdAndColumn, columnContext, 1))
      .filter(node => node.amount !== 0 || node.childNodes.length > 0);
  }

  buildFinancialReportAccountNode(
    account: ChartOfAccountResponse,
    childrenByParentId: Map<number, ChartOfAccountResponse[]>,
    amountsByAccountIdAndColumn: Map<number, Map<string, number>>,
    columnContext: FinancialReportColumnContext,
    depth: number
  ): FinancialReportTreeNode {
    const childAccounts = (childrenByParentId.get(account.accountId) || [])
      .slice()
      .sort((left, right) => this.compareFinancialReportAccounts(left, right));
    const childNodes = childAccounts
      .map(childAccount => this.buildFinancialReportAccountNode(childAccount, childrenByParentId, amountsByAccountIdAndColumn, columnContext, depth + 1))
      .filter(node => node.amount !== 0 || node.childNodes.length > 0);
    const ownColumnAmounts = this.getFinancialReportAccountColumnAmounts(amountsByAccountIdAndColumn.get(account.accountId), columnContext);
    const rolledUpColumnAmounts = this.addFinancialReportColumnAmounts(
      ownColumnAmounts,
      this.sumFinancialReportTreeColumnAmounts(childNodes, columnContext),
      columnContext
    );
    const amount = this.getFinancialReportTotalFromColumnAmounts(rolledUpColumnAmounts, columnContext);
    const drillDownMode = columnContext.balanceSheet ? 'balance' : 'activity';
    const displayChildNodes = [...childNodes];

    if (!columnContext.balanceSheet && childNodes.length > 0) {
      const groupAccountIds = this.collectFinancialReportAccountGroupIds(account.accountId, childNodes);
      const groupDrillDownSpec: FinancialReportDrillDownSpec = {
        accountIds: groupAccountIds,
        mode: drillDownMode
      };

      if (this.hasNonZeroFinancialReportColumnAmounts(ownColumnAmounts, columnContext)) {
        displayChildNodes.push(this.buildFinancialReportLineItemNode(
          `account-${account.accountId}-other`,
          this.formatFinancialReportAccountOtherLabel(account),
          this.getFinancialReportTotalFromColumnAmounts(ownColumnAmounts, columnContext),
          ownColumnAmounts,
          depth + 1,
          {
            accountIds: [account.accountId],
            mode: drillDownMode
          }
        ));
      }

      displayChildNodes.push(this.buildFinancialReportLineItemNode(
        `account-${account.accountId}-total`,
        'Total',
        amount,
        rolledUpColumnAmounts,
        depth + 1,
        groupDrillDownSpec
      ));

      return {
        nodeId: `account-${account.accountId}`,
        label: this.formatFinancialReportAccountLabel(account),
        amount,
        columnAmounts: rolledUpColumnAmounts,
        depth,
        rowKind: 'account',
        accountId: account.accountId,
        drillDownSpec: groupDrillDownSpec,
        childNodes: displayChildNodes
      };
    }

    const accountIds = this.collectFinancialReportAccountGroupIds(account.accountId, childNodes);

    return {
      nodeId: `account-${account.accountId}`,
      label: this.formatFinancialReportAccountLabel(account),
      amount,
      columnAmounts: rolledUpColumnAmounts,
      depth,
      rowKind: 'account',
      accountId: account.accountId,
      drillDownSpec: {
        accountIds,
        mode: drillDownMode
      },
      childNodes: displayChildNodes
    };
  }

  buildFinancialReportSectionNode(
    nodeId: string,
    label: string,
    childNodes: FinancialReportTreeNode[],
    amount: number,
    columnAmounts: Record<string, number>,
    depth = 0,
    drillDownSpec?: FinancialReportDrillDownSpec
  ): FinancialReportTreeNode {
    return {
      nodeId,
      label,
      amount: this.roundFinancialReportAmount(amount),
      columnAmounts,
      depth,
      rowKind: 'section',
      drillDownSpec,
      childNodes
    };
  }

  buildFinancialReportTotalNode(
    nodeId: string,
    label: string,
    amount: number,
    columnAmounts: Record<string, number>,
    depth = 0,
    drillDownSpec?: FinancialReportDrillDownSpec
  ): FinancialReportTreeNode {
    return {
      nodeId,
      label,
      amount: this.roundFinancialReportAmount(amount),
      columnAmounts,
      depth,
      rowKind: 'total',
      drillDownSpec,
      childNodes: []
    };
  }

  buildFinancialReportSummaryNode(
    nodeId: string,
    label: string,
    amount: number,
    columnAmounts: Record<string, number>,
    depth = 0,
    drillDownSpec?: FinancialReportDrillDownSpec
  ): FinancialReportTreeNode {
    return {
      nodeId,
      label,
      amount: this.roundFinancialReportAmount(amount),
      columnAmounts,
      depth,
      rowKind: 'summary',
      drillDownSpec,
      childNodes: []
    };
  }

  buildFinancialReportLineItemNode(
    nodeId: string,
    label: string,
    amount: number,
    columnAmounts: Record<string, number>,
    depth = 0,
    drillDownSpec?: FinancialReportDrillDownSpec
  ): FinancialReportTreeNode {
    return {
      nodeId,
      label,
      amount: this.roundFinancialReportAmount(amount),
      columnAmounts,
      depth,
      rowKind: 'account',
      drillDownSpec,
      childNodes: []
    };
  }

  prepareFinancialReportScope(
    filteredAccounts: ChartOfAccountResponse[],
    chartOfAccountId: number | null
  ): {
    accounts: ChartOfAccountResponse[];
    chartOfAccountId: number | null;
    accountIdRemap: Map<number, number>;
  } {
    const { accounts, accountIdRemap, remapChartOfAccountId } = this.consolidateFinancialReportAccountsByCode(filteredAccounts);
    return {
      accounts,
      chartOfAccountId: remapChartOfAccountId(chartOfAccountId),
      accountIdRemap
    };
  }

  consolidateFinancialReportAccountsByCode(accounts: ChartOfAccountResponse[]): {
    accounts: ChartOfAccountResponse[];
    accountIdRemap: Map<number, number>;
    remapChartOfAccountId(chartOfAccountId: number | null): number | null;
  } {
    const sortedAccounts = [...(accounts || [])].sort((left, right) => this.compareFinancialReportAccounts(left, right));
    const accountById = new Map(sortedAccounts.map(account => [account.accountId, account]));
    const canonicalByKey = new Map<string, ChartOfAccountResponse>();
    const accountIdRemap = new Map<number, number>();

    sortedAccounts.forEach(account => {
      const key = this.financialReportAccountKey(account);
      const canonicalAccount = canonicalByKey.get(key);
      if (!canonicalAccount) {
        canonicalByKey.set(key, account);
        accountIdRemap.set(account.accountId, account.accountId);
        return;
      }
      accountIdRemap.set(account.accountId, canonicalAccount.accountId);
    });

    const consolidatedAccounts = [...canonicalByKey.values()].map(account => {
      let subAccountId = account.subAccountId ?? null;
      let isSubaccount = account.isSubaccount;
      if (isSubaccount && subAccountId != null) {
        const parentAccount = accountById.get(subAccountId);
        if (parentAccount) {
          const parentKey = this.financialReportAccountKey(parentAccount);
          subAccountId = canonicalByKey.get(parentKey)?.accountId ?? null;
        } else {
          subAccountId = null;
        }
      }
      if (subAccountId == null) {
        isSubaccount = false;
      }

      return {
        ...account,
        subAccountId,
        isSubaccount
      };
    });

    return {
      accounts: consolidatedAccounts.sort((left, right) => this.compareFinancialReportAccounts(left, right)),
      accountIdRemap,
      remapChartOfAccountId: (selectedChartOfAccountId: number | null) => {
        if (selectedChartOfAccountId == null || selectedChartOfAccountId <= 0) {
          return selectedChartOfAccountId;
        }
        return accountIdRemap.get(selectedChartOfAccountId) ?? selectedChartOfAccountId;
      }
    };
  }

  consolidateFinancialReportAmountsByAccountId(
    amountsByAccountId: Map<number, number>,
    accountIdRemap: Map<number, number>
  ): Map<number, number> {
    const consolidatedAmounts = new Map<number, number>();
    amountsByAccountId.forEach((amount, accountId) => {
      const canonicalAccountId = accountIdRemap.get(accountId) ?? accountId;
      consolidatedAmounts.set(
        canonicalAccountId,
        this.roundFinancialReportAmount((consolidatedAmounts.get(canonicalAccountId) || 0) + amount)
      );
    });
    return consolidatedAmounts;
  }

  financialReportAccountKey(account: ChartOfAccountResponse): string {
    return `${account.accountTypeId}:${(account.accountNo || '').trim()}`;
  }

  filterFinancialReportAccounts(
    accounts: ChartOfAccountResponse[],
    chartOfAccountId: number | null,
    accountTypeIds: AccountType[]
  ): ChartOfAccountResponse[] {
    const allowedTypes = new Set<number>(accountTypeIds);
    const scopedAccounts = (accounts || []).filter(account => allowedTypes.has(account.accountTypeId));
    const allowedAccountIds = this.resolveFinancialReportAllowedAccountIds(scopedAccounts, chartOfAccountId);
    return scopedAccounts.filter(account => allowedAccountIds.has(account.accountId));
  }

  resolveFinancialReportAllowedAccountIds(
    accounts: ChartOfAccountResponse[],
    chartOfAccountId: number | null
  ): Set<number> {
    const accountById = new Map((accounts || []).map(account => [account.accountId, account]));
    if (chartOfAccountId == null || chartOfAccountId <= 0) {
      return new Set(accountById.keys());
    }
    if (!accountById.has(chartOfAccountId)) {
      return new Set<number>();
    }

    const childrenByParentId = new Map<number, number[]>();
    accountById.forEach(account => {
      const parentAccountId = account.isSubaccount ? account.subAccountId ?? null : null;
      if (parentAccountId != null && accountById.has(parentAccountId)) {
        const siblings = childrenByParentId.get(parentAccountId) || [];
        siblings.push(account.accountId);
        childrenByParentId.set(parentAccountId, siblings);
      }
    });

    const allowedAccountIds = new Set<number>();
    const visit = (accountId: number) => {
      if (!accountById.has(accountId) || allowedAccountIds.has(accountId)) {
        return;
      }
      allowedAccountIds.add(accountId);
      (childrenByParentId.get(accountId) || []).forEach(childAccountId => visit(childAccountId));
    };
    visit(chartOfAccountId);
    return allowedAccountIds;
  }

  signedFinancialReportAmount(
    accountTypeId: number,
    debit: number,
    credit: number
  ): number {
    const normalizedDebit = Number(debit) || 0;
    const normalizedCredit = Number(credit) || 0;
    if (isCreditNormalAccountType(accountTypeId)) {
      return this.roundFinancialReportAmount(normalizedCredit - normalizedDebit);
    }
    return this.roundFinancialReportAmount(normalizedDebit - normalizedCredit);
  }

  sumFinancialReportTreeAmounts(nodes: FinancialReportTreeNode[]): number {
    return this.roundFinancialReportAmount((nodes || []).reduce((sum, node) => sum + node.amount, 0));
  }

  sumFinancialReportAmountsForAccountTypes(
    amountsByAccountId: Map<number, number>,
    accounts: ChartOfAccountResponse[],
    ...accountTypeIds: AccountType[]
  ): number {
    const allowedTypes = new Set<number>(accountTypeIds);
    const accountTypeById = new Map(accounts.map(account => [account.accountId, account.accountTypeId]));
    let total = 0;
    amountsByAccountId.forEach((amount, accountId) => {
      const accountTypeId = accountTypeById.get(accountId);
      if (accountTypeId !== undefined && allowedTypes.has(accountTypeId)) {
        total += amount;
      }
    });
    return this.roundFinancialReportAmount(total);
  }

  isJournalEntryLineInDateRange(
    transactionDate: string | null | undefined,
    startDate: string | null,
    endDate: string | null
  ): boolean {
    const lineDate = this.normalizeFinancialReportDate(transactionDate);
    if (!lineDate) {
      return false;
    }
    const normalizedStartDate = this.normalizeFinancialReportDate(startDate);
    const normalizedEndDate = this.normalizeFinancialReportDate(endDate);
    if (normalizedStartDate && lineDate < normalizedStartDate) {
      return false;
    }
    if (normalizedEndDate && lineDate > normalizedEndDate) {
      return false;
    }
    return true;
  }

  isJournalEntryLineOnOrBeforeDate(transactionDate: string | null | undefined, endDate: string | null): boolean {
    const lineDate = this.normalizeFinancialReportDate(transactionDate);
    if (!lineDate) {
      return false;
    }
    const normalizedEndDate = this.normalizeFinancialReportDate(endDate);
    if (normalizedEndDate && lineDate > normalizedEndDate) {
      return false;
    }
    return true;
  }

  normalizeFinancialReportDate(value: string | null | undefined): string | null {
    const normalized = this.utility.toDateOnlyJsonString(value);
    return normalized || null;
  }

  resolveFinancialReportBalanceSheetAsOfDate(endDate: string | null | undefined): string {
    return this.normalizeFinancialReportDate(endDate)
      ?? this.normalizeFinancialReportDate(this.utility.formatDateOnlyForApi(new Date()))
      ?? '';
  }

  resolveAsOfReportYearStartDate(
    asOfDate: string | null | undefined,
    yearEndMonth?: number | null,
    yearEndDay?: number | null
  ): string | null {
    return this.utility.resolveAccountingYearStartDateFromAsOf(
      this.normalizeFinancialReportDate(asOfDate),
      yearEndMonth ?? 12,
      yearEndDay ?? 31
    );
  }

  resolveFinancialReportBalanceSheetColumnStartDate(
    endDate: string | null,
    reportClass: Class,
    yearEndMonth?: number | null,
    yearEndDay?: number | null
  ): string | null {
    if (!this.isFinancialReportTimeBasedClass(reportClass)) {
      return null;
    }

    return this.resolveAsOfReportYearStartDate(endDate, yearEndMonth, yearEndDay);
  }


  formatFinancialReportAsOfDate(dateString: string | null | undefined): string {
    const date = this.formatter.parseCalendarPrefixToLocalDate(this.normalizeFinancialReportDate(dateString) ?? undefined);
    if (!date) {
      return '';
    }

    const month = date.toLocaleDateString('en-US', { month: 'long' });
    const day = String(date.getDate());
    const year = String(date.getFullYear());
    return `${month} ${day}, ${year}`;
  }

  buildFinancialReportColumnHeaderLabel(startDate: string | null, endDate: string | null, balanceSheet: boolean): string {
    if (balanceSheet) {
      return this.formatFinancialReportAsOfDate(endDate);
    }

    const formatMonthYear = (date: Date): string => {
      const month = date.toLocaleDateString('en-US', { month: 'short' });
      const year = String(date.getFullYear() % 100).padStart(2, '0');
      return `${month} ${year}`;
    };

    const start = this.formatter.parseCalendarPrefixToLocalDate(startDate);
    const end = this.formatter.parseCalendarPrefixToLocalDate(endDate);
    if (start && end) {
      const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
      const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
      const endYear = String(end.getFullYear() % 100).padStart(2, '0');
      if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
        return `${endMonth} ${endYear}`;
      }
      if (start.getFullYear() !== end.getFullYear()) {
        const startYear = String(start.getFullYear() % 100).padStart(2, '0');
        return `${startMonth} ${startYear} - ${endMonth} ${endYear}`;
      }
      return `${startMonth} - ${endMonth} ${endYear}`;
    }
    if (end) {
      return formatMonthYear(end);
    }
    if (start) {
      return formatMonthYear(start);
    }
    return '';
  }

  buildFinancialReportPeriodLabel(startDate: string | null, endDate: string | null, balanceSheet: boolean): string {
    if (balanceSheet) {
      const formattedEndDate = this.formatFinancialReportAsOfDate(endDate);
      return formattedEndDate ? `As of ${formattedEndDate}` : 'As of';
    }

    const start = this.formatter.parseCalendarPrefixToLocalDate(startDate);
    const end = this.formatter.parseCalendarPrefixToLocalDate(endDate);
    if (start && end) {
      const startMonth = start.toLocaleDateString('en-US', { month: 'long' });
      const endMonth = end.toLocaleDateString('en-US', { month: 'long' });
      const endYear = end.getFullYear();
      if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
        return `${endMonth} ${endYear}`;
      }
      if (start.getFullYear() !== endYear) {
        return `${startMonth} ${start.getFullYear()} - ${endMonth} ${endYear}`;
      }
      return `${startMonth} - ${endMonth} ${endYear}`;
    }
    if (end) {
      const endMonth = end.toLocaleDateString('en-US', { month: 'long' });
      return `${endMonth} ${end.getFullYear()}`;
    }
    if (start) {
      const startMonth = start.toLocaleDateString('en-US', { month: 'long' });
      return `${startMonth} ${start.getFullYear()}`;
    }
    return '';
  }

  formatFinancialReportAccountLabel(account: ChartOfAccountResponse): string {
    const accountNo = (account.accountNo || '').trim();
    const name = (account.name || '').trim();
    if (accountNo && name) {
      return `${accountNo} - ${name}`;
    }
    return accountNo || name || 'Account';
  }

  formatFinancialReportAccountOtherLabel(account: ChartOfAccountResponse): string {
    const accountNo = (account.accountNo || '').trim();
    const name = (account.name || '').trim();
    if (accountNo && name) {
      return `${accountNo} - ${name} - Other`;
    }
    if (accountNo) {
      return `${accountNo} - Other`;
    }

    return name ? `${name} - Other` : 'Other';
  }

  hasNonZeroFinancialReportColumnAmounts(
    columnAmounts: Record<string, number>,
    columnContext: FinancialReportColumnContext
  ): boolean {
    if (Math.abs(this.getFinancialReportTotalFromColumnAmounts(columnAmounts, columnContext)) > 0.005) {
      return true;
    }

    return columnContext.columnIds.some(columnId => Math.abs(Number(columnAmounts[columnId] || 0)) > 0.005);
  }

  collectFinancialReportAccountGroupIds(
    parentAccountId: number,
    childNodes: FinancialReportTreeNode[]
  ): number[] {
    const accountIds = new Set<number>([parentAccountId]);
    (childNodes || []).forEach(childNode => {
      if (childNode.accountId != null) {
        accountIds.add(childNode.accountId);
      }
      this.collectFinancialReportAccountIdsFromTree(childNode.childNodes).forEach(accountId => accountIds.add(accountId));
    });
    return [...accountIds];
  }

  compareFinancialReportAccounts(left: ChartOfAccountResponse, right: ChartOfAccountResponse): number {
    const leftLabel = `${left.accountNo || ''} ${left.name || ''}`.trim();
    const rightLabel = `${right.accountNo || ''} ${right.name || ''}`.trim();
    return leftLabel.localeCompare(rightLabel, undefined, { numeric: true, sensitivity: 'base' });
  }

  roundFinancialReportAmount(amount: number): number {
    if (!isFinite(amount)) {
      return 0;
    }
    return Math.round(amount * 100) / 100;
  }

  recalculateEscrowTransfer(result: EscrowReportResult, cushion: number): EscrowReportResult {
    const nextCushion = this.normalizeEscrowOwnerEscrowAmount(cushion);
    const ownerEscrowBalance = this.normalizeEscrowOwnerEscrowAmount(result.escrowBankBalance);
    return {
      ...result,
      cushion: nextCushion,
      escrowBankBalance: ownerEscrowBalance,
      transfer: this.calculateEscrowTransferAmount(ownerEscrowBalance, result.totals.e2, nextCushion)
    };
  }

  normalizeEscrowOwnerEscrowAmount(value: number): number {
    return this.roundFinancialReportAmount(Math.abs(Number(value) || 0));
  }

  calculateEscrowTransferAmount(escrowBankBalance: number, e2Total: number, cushion: number): number {
    const ownerEscrow = this.normalizeEscrowOwnerEscrowAmount(escrowBankBalance);
    const e2 = this.roundFinancialReportAmount(Number(e2Total) || 0);
    const ownerEscrowReserve = this.normalizeEscrowOwnerEscrowAmount(cushion);
    return this.roundFinancialReportAmount(ownerEscrow - (e2 + ownerEscrowReserve));
  }

  filterEscrowReportByProperty(report: EscrowReportResult, propertyId?: string | null): EscrowReportResult {
    const selectedPropertyId = (propertyId || '').trim();
    if (!selectedPropertyId) {
      return report;
    }

    const rows = (report.rows || []).filter(row => (row.propertyId || '').trim() === selectedPropertyId);
    const totals = rows.reduce(
      (acc, row) => ({
        arBalance: this.roundFinancialReportAmount(acc.arBalance + row.arBalance),
        prepaids: this.roundFinancialReportAmount(acc.prepaids + row.prepaids),
        notCollected: this.roundFinancialReportAmount(acc.notCollected + row.notCollected),
        total: this.roundFinancialReportAmount(acc.total + row.total),
        e2: this.roundFinancialReportAmount(acc.e2 + row.e2)
      }),
      { arBalance: 0, prepaids: 0, notCollected: 0, total: 0, e2: 0 }
    );

    const ownerEscrowBalance = this.normalizeEscrowOwnerEscrowAmount(report.escrowBankBalance);
    const cushion = this.normalizeEscrowOwnerEscrowAmount(report.cushion);

    return {
      ...report,
      rows,
      totals,
      escrowBankBalance: ownerEscrowBalance,
      cushion,
      transfer: this.calculateEscrowTransferAmount(ownerEscrowBalance, totals.e2, cushion)
    };
  }

  mapEscrowReportToPrintableDocument(result: EscrowReportResult): PrintableReportDocument {
    const columns: PrintableReportDocument['columns'] = [
      { label: 'Property', align: 'left' },
      { label: 'Owner', align: 'left' },
      { label: 'AP Balance', align: 'right' },
      { label: 'PrePaids', align: 'right' },
      { label: 'Not Collected', align: 'right' },
      { label: 'Total', align: 'right' },
      { label: 'E2', align: 'right' }
    ];
    const formatAmount = (value: number) => this.formatter.currencyUsd(value);
    const rows: PrintableReportRow[] = (result.rows || []).map(row => ({
      kind: 'line',
      cells: [
        row.propertyCode,
        row.ownerName,
        formatAmount(row.arBalance),
        formatAmount(row.prepaids),
        formatAmount(row.notCollected),
        formatAmount(row.total),
        formatAmount(row.e2)
      ]
    }));

    if (rows.length > 0) {
      rows.push({
        kind: 'total',
        cells: [
          'Totals',
          '',
          formatAmount(result.totals.arBalance),
          formatAmount(result.totals.prepaids),
          formatAmount(result.totals.notCollected),
          formatAmount(result.totals.total),
          formatAmount(result.totals.e2)
        ]
      });
    }

    rows.push(
      {
        kind: 'summary',
        cells: ['Cushion', '', '', '', '', '', formatAmount(result.cushion)]
      },
      {
        kind: 'summary',
        cells: [result.escrowBankAccountLabel || 'Escrow Owners', '', '', '', '', '', formatAmount(result.escrowBankBalance)]
      },
      {
        kind: 'summary',
        cells: ['Transfer', '', '', '', '', '', formatAmount(result.transfer)]
      }
    );

    return {
      title: result.reportTitle,
      subtitleLines: [result.entityLineLabel, result.periodLabel].filter(line => !!line?.trim()),
      columns,
      rows
    };
  }

  mapEscrowReportResponse(raw: Record<string, unknown>): EscrowReportResult {
    const rowsRaw = raw['rows'] ?? raw['Rows'] ?? [];
    const rows = Array.isArray(rowsRaw)
      ? rowsRaw.map(row => this.mapEscrowReportRow(row as Record<string, unknown>))
      : [];
    rows.sort((left, right) =>
      this.propertySortService.compare(left.propertyCode, right.propertyCode)
      || left.ownerName.localeCompare(right.ownerName, undefined, { sensitivity: 'base' })
    );
    const totalsRaw = (raw['totals'] ?? raw['Totals'] ?? {}) as Record<string, unknown>;

    const totals = {
        arBalance: this.roundFinancialReportAmount(Number(totalsRaw['arBalance'] ?? totalsRaw['ArBalance'] ?? 0)),
        prepaids: this.roundFinancialReportAmount(Number(totalsRaw['prepaids'] ?? totalsRaw['Prepaids'] ?? 0)),
        notCollected: this.roundFinancialReportAmount(Number(totalsRaw['notCollected'] ?? totalsRaw['NotCollected'] ?? 0)),
        total: this.roundFinancialReportAmount(Number(totalsRaw['total'] ?? totalsRaw['Total'] ?? 0)),
        e2: this.roundFinancialReportAmount(Number(totalsRaw['e2'] ?? totalsRaw['E2'] ?? 0))
      };
    const cushion = this.normalizeEscrowOwnerEscrowAmount(Number(raw['cushion'] ?? raw['Cushion'] ?? 0));
    const escrowBankBalance = this.normalizeEscrowOwnerEscrowAmount(Number(raw['escrowBankBalance'] ?? raw['EscrowBankBalance'] ?? 0));

    return {
      reportTitle: String(raw['reportTitle'] ?? raw['ReportTitle'] ?? 'Escrow Report'),
      periodLabel: String(raw['periodLabel'] ?? raw['PeriodLabel'] ?? ''),
      entityLineLabel: (() => {
        const value = String(raw['entityLineLabel'] ?? raw['EntityLineLabel'] ?? '').trim();
        return value || null;
      })(),
      rows,
      totals,
      cushion,
      escrowBankBalance,
      escrowBankAccountLabel: String(raw['escrowBankAccountLabel'] ?? raw['EscrowBankAccountLabel'] ?? 'Escrow Owners').trim() || 'Escrow Owners',
      escrowOfficeBalances: this.mapEscrowOfficeBalances(raw['escrowOfficeBalances'] ?? raw['EscrowOfficeBalances']),
      transfer: this.calculateEscrowTransferAmount(escrowBankBalance, totals.e2, cushion)
    };
  }

  mapEscrowOfficeBalances(raw: unknown): EscrowOfficeBalance[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.map(item => {
      const balance = item as Record<string, unknown>;
      return {
        officeId: Number(balance['officeId'] ?? balance['OfficeId'] ?? 0),
        accountId: Number(balance['accountId'] ?? balance['AccountId'] ?? 0),
        accountNo: String(balance['accountNo'] ?? balance['AccountNo'] ?? '').trim(),
        accountName: String(balance['accountName'] ?? balance['AccountName'] ?? '').trim(),
        balance: this.normalizeEscrowOwnerEscrowAmount(Number(balance['balance'] ?? balance['Balance'] ?? 0))
      };
    });
  }

  mapEscrowReportRow(raw: Record<string, unknown>): EscrowReportRow {
    return {
      rowId: String(raw['rowId'] ?? raw['RowId'] ?? ''),
      ownerName: String(raw['ownerName'] ?? raw['OwnerName'] ?? '—'),
      propertyId: String(raw['propertyId'] ?? raw['PropertyId'] ?? ''),
      propertyCode: String(raw['propertyCode'] ?? raw['PropertyCode'] ?? '—'),
      officeId: Number(raw['officeId'] ?? raw['OfficeId'] ?? 0),
      arBalance: this.roundFinancialReportAmount(Number(raw['arBalance'] ?? raw['ArBalance'] ?? 0)),
      prepaids: this.roundFinancialReportAmount(Number(raw['prepaids'] ?? raw['Prepaids'] ?? 0)),
      notCollected: this.roundFinancialReportAmount(Number(raw['notCollected'] ?? raw['NotCollected'] ?? 0)),
      total: this.roundFinancialReportAmount(Number(raw['total'] ?? raw['Total'] ?? 0)),
      e2: this.roundFinancialReportAmount(Number(raw['e2'] ?? raw['E2'] ?? 0))
    };
  }

buildEscrowLastRecapAmountsByProperty(
    recapRows: JournalEntryRecapRowDisplay[]
  ): Map<string, { prepaids: number; notCollected: number }> {
    const byPropertyReservation = new Map<string, JournalEntryRecapRowDisplay>();
    (recapRows || []).forEach(row => {
      const propertyId = String(row.propertyId || '').trim();
      if (!propertyId) {
        return;
      }

      const reservationKey = String(row.reservationCode || row.reservationId || '').trim() || 'no-reservation';
      const key = `${propertyId}|${reservationKey}`;
      const existing = byPropertyReservation.get(key);
      if (!existing) {
        byPropertyReservation.set(key, row);
        return;
      }

      const existingPeriod = String(existing.accountingPeriod || '');
      const nextPeriod = String(row.accountingPeriod || '');
      const periodCompare = nextPeriod.localeCompare(existingPeriod, undefined, { sensitivity: 'base' });
      if (periodCompare > 0 || (periodCompare === 0 && (row.sortDateValue || 0) >= (existing.sortDateValue || 0))) {
        byPropertyReservation.set(key, row);
      }
    });

    const totals = new Map<string, { prepaids: number; notCollected: number }>();
    byPropertyReservation.forEach(row => {
      const propertyId = String(row.propertyId || '').trim();
      const existing = totals.get(propertyId) || { prepaids: 0, notCollected: 0 };
      totals.set(propertyId, {
        prepaids: this.roundFinancialReportAmount(existing.prepaids + (Number(row.prePaymentValue) || 0)),
        notCollected: this.roundFinancialReportAmount(existing.notCollected + (Number(row.unPaidValue) || 0))
      });
    });
    return totals;
  }

  //#region Drill-Down
  buildFinancialReportDrillDownContext(
    reportKind: FinancialReportKind,
    columnContext: FinancialReportColumnContext,
    scopedAccounts: ChartOfAccountResponse[],
    accountIdRemap: Map<number, number>,
    startDate: string | null,
    endDate: string | null
  ): FinancialReportDrillDownContext {
    return {
      reportKind,
      columnContext,
      scopedAccounts,
      accountIdRemap,
      startDate,
      endDate
    };
  }

  findFinancialReportTreeNode(nodes: FinancialReportTreeNode[], nodeId: string): FinancialReportTreeNode | null {
    for (const node of nodes || []) {
      if (node.nodeId === nodeId) {
        return node;
      }
      const childMatch = this.findFinancialReportTreeNode(node.childNodes, nodeId);
      if (childMatch) {
        return childMatch;
      }
    }
    return null;
  }

  collectFinancialReportAccountIdsFromTree(nodes: FinancialReportTreeNode[]): number[] {
    const accountIds = new Set<number>();
    const visit = (node: FinancialReportTreeNode) => {
      if (node.accountId != null) {
        accountIds.add(node.accountId);
      }
      node.childNodes.forEach(childNode => visit(childNode));
    };
    (nodes || []).forEach(node => visit(node));
    return [...accountIds];
  }

  resolveFinancialReportDrillDownSpec(
    node: FinancialReportTreeNode,
    reportKind: FinancialReportKind
  ): FinancialReportDrillDownSpec {
    if (node.drillDownSpec) {
      return node.drillDownSpec;
    }

    const accountIds = this.collectFinancialReportAccountIdsFromTree(node.childNodes);
    return {
      accountIds,
      mode: reportKind === 'balanceSheet' ? 'balance' : 'activity'
    };
  }

  expandFinancialReportAccountIdsForRemap(
    accountIds: Set<number>,
    accountIdRemap: Map<number, number>
  ): Set<number> {
    const expanded = new Set(accountIds);
    accountIdRemap.forEach((canonicalId, sourceId) => {
      if (expanded.has(canonicalId)) {
        expanded.add(sourceId);
      }
      if (expanded.has(sourceId)) {
        expanded.add(canonicalId);
      }
    });
    return expanded;
  }

  resolveFinancialReportDrillDownAccountIds(
    spec: FinancialReportDrillDownSpec,
    accounts: ChartOfAccountResponse[],
    accountIdRemap: Map<number, number>
  ): Set<number> {
    const allowed = new Set<number>();
    (spec.accountIds || []).forEach(accountId => allowed.add(accountId));
    if (spec.accountTypeIds?.length) {
      const allowedTypes = new Set(spec.accountTypeIds);
      accounts.forEach(account => {
        if (allowedTypes.has(account.accountTypeId)) {
          allowed.add(account.accountId);
        }
      });
    }
    if (spec.includeProfitLossActivity) {
      const profitLossTypes = new Set<number>(this.financialReportProfitLossAccountTypes);
      accounts.forEach(account => {
        if (profitLossTypes.has(account.accountTypeId)) {
          allowed.add(account.accountId);
        }
      });
    }
    return this.expandFinancialReportAccountIdsForRemap(allowed, accountIdRemap);
  }

  isFinancialReportProfitLossAccountType(accountTypeId: number | undefined): boolean {
    return accountTypeId !== undefined
      && this.financialReportProfitLossAccountTypes.includes(accountTypeId as AccountType);
  }

  isFinancialReportDrillDownLineInDateScope(
    line: JournalEntryLineSearchResponse,
    spec: FinancialReportDrillDownSpec,
    accounts: ChartOfAccountResponse[],
    startDate: string | null,
    endDate: string | null
  ): boolean {
    const accountTypeId = accounts.find(account => account.accountId === line.chartOfAccountId)?.accountTypeId;
    const isProfitLossAccount = this.isFinancialReportProfitLossAccountType(accountTypeId);

    if (spec.includeProfitLossActivity && isProfitLossAccount) {
      return this.isJournalEntryLineInDateRange(line.transactionDate, startDate, endDate);
    }
    if (spec.mode === 'balance') {
      return this.isJournalEntryLineOnOrBeforeDate(line.transactionDate, endDate);
    }
    return this.isJournalEntryLineInDateRange(line.transactionDate, startDate, endDate);
  }

  isFinancialReportDrillDownLineInColumn(
    line: JournalEntryLineSearchResponse,
    columnId: string,
    context: FinancialReportDrillDownContext,
    spec: FinancialReportDrillDownSpec
  ): boolean {
    if (columnId === FINANCIAL_REPORT_TOTAL_COLUMN_ID) {
      return true;
    }

    const { columnContext, scopedAccounts, endDate } = context;
    const accountTypeId = scopedAccounts.find(account => account.accountId === line.chartOfAccountId)?.accountTypeId;
    const isProfitLossAccount = this.isFinancialReportProfitLossAccountType(accountTypeId);
    const column = columnContext.columns.find(item => item.columnId === columnId);

    if (columnContext.isTimeBased && columnContext.balanceSheet) {
      if (isProfitLossAccount && (spec.includeProfitLossActivity || spec.mode === 'activity')) {
        if (!column) {
          return false;
        }
        // Net Income YTD: accounting-year start through this column's as-of end.
        return this.isJournalEntryLineInDateRange(
          line.transactionDate,
          context.startDate,
          column.periodEnd || endDate
        );
      }
      if (spec.mode === 'balance') {
        if (!column) {
          return false;
        }
        return this.isJournalEntryLineOnOrBeforeDate(line.transactionDate, column.periodEnd || endDate);
      }
    }

    if (columnContext.isTimeBased) {
      if (!column) {
        return false;
      }
      return this.resolveFinancialReportTimePeriodColumnId(line.transactionDate, [column]) === columnId;
    }

    return this.resolveFinancialReportLineColumnId(line, columnContext, scopedAccounts) === columnId;
  }

  filterFinancialReportDrillDownLines(
    lines: JournalEntryLineSearchResponse[],
    nodeId: string,
    columnId: string,
    context: FinancialReportDrillDownContext,
    sections: FinancialReportTreeNode[]
  ): JournalEntryLineSearchResponse[] {
    const node = this.findFinancialReportTreeNode(sections, nodeId);
    if (!node) {
      return [];
    }

    const spec = this.resolveFinancialReportDrillDownSpec(node, context.reportKind);
    const allowedAccountIds = this.resolveFinancialReportDrillDownAccountIds(
      spec,
      context.scopedAccounts,
      context.accountIdRemap
    );
    if (allowedAccountIds.size === 0) {
      return [];
    }

    return (lines || []).filter(line => {
      if (!allowedAccountIds.has(line.chartOfAccountId)) {
        return false;
      }
      const accountTypeId = context.scopedAccounts.find(account => account.accountId === line.chartOfAccountId)?.accountTypeId;
      if (this.shouldExcludeRetainedEarningsCloseFromProfitLossActivity(line, accountTypeId)) {
        return false;
      }
      if (!this.isFinancialReportDrillDownLineInDateScope(
        line,
        spec,
        context.scopedAccounts,
        context.startDate,
        context.endDate
      )) {
        return false;
      }
      return this.isFinancialReportDrillDownLineInColumn(line, columnId, context, spec);
    });
  }

  getFinancialReportDrillDownColumnLabel(
    columnId: string,
    reportResult: FinancialReportResult
  ): string {
    if (columnId === FINANCIAL_REPORT_TOTAL_COLUMN_ID) {
      return 'Total';
    }
    return reportResult.columns.find(column => column.columnId === columnId)?.label || columnId;
  }
  //#endregion

  //#region AR Aging Report Mapping
  buildArAgingReport(request: ArAgingReportBuildRequest): ArAgingReportResult {
    const asOfDate = request.asOfDate || this.utility.todayAsCalendarDateString();
    const bucketDefinitions = buildArAgingBucketDefinitions(
      request.intervalDays ?? 30,
      request.throughDays !== undefined ? request.throughDays : 90
    );
    const bucketIds = bucketDefinitions.map(bucket => bucket.id);
    const contactNameByContactId = request.contactNameByContactId || new Map<string, string>();
    const contactsByContactId = request.contactsByContactId || new Map<string, ContactResponse>();
    const reservationsByReservationId = request.reservationsByReservationId || new Map<string, ReservationCodeResponse>();
    const paymentTermsByContactId = request.paymentTermsByContactId || new Map<string, number | null>();
    const invoiceDetails = this.buildArAgingInvoiceDetailsFromJournalLines(
      request.lines || [],
      asOfDate,
      request.propertyCodeByPropertyId,
      paymentTermsByContactId,
      contactNameByContactId,
      bucketDefinitions,
      contactsByContactId,
      reservationsByReservationId
    ).sort((a, b) => compareArAgingInvoiceSortKeys(a, b));

    const customerRows = sortArAgingCustomerRows(
      this.buildArAgingCustomerRows(invoiceDetails, bucketIds),
      request.sortBy ?? 'default'
    );
    const totals = createEmptyArAgingBucketAmounts(bucketIds);
    invoiceDetails.forEach(invoice => {
      totals[invoice.bucketId] = this.roundFinancialReportAmount((totals[invoice.bucketId] || 0) + invoice.balanceDue);
    });
    const grandTotal = bucketIds.reduce(
      (sum, bucketId) => this.roundFinancialReportAmount(sum + (totals[bucketId] || 0)),
      0
    );

    return {
      reportTitle: 'A/R Aging Summary',
      periodLabel: `As of ${this.buildArAgingAsOfLabel(asOfDate)}`,
      entityLineLabel: this.buildReportEntityLine(request.companyName, request.officeName) || null,
      bucketColumns: bucketDefinitions.map(bucket => ({ id: bucket.id, label: bucket.label })),
      customerRows,
      totals,
      grandTotal,
      invoiceDetails
    };
  }

  buildArAgingCustomerRows(invoiceDetails: ArAgingInvoiceDetail[], bucketIds: ArAgingBucketId[]): ArAgingCustomerRow[] {
    const rowsByCustomer = new Map<string, ArAgingCustomerRow>();
    invoiceDetails.forEach(invoice => {
      let row = rowsByCustomer.get(invoice.customerKey);
      if (!row) {
        row = {
          customerKey: invoice.customerKey,
          customerLabel: invoice.customerLabel,
          companySortKey: invoice.companySortKey,
          contactSortKey: invoice.contactSortKey,
          contactId: invoice.contactId,
          bucketAmounts: createEmptyArAgingBucketAmounts(bucketIds),
          total: 0,
          reservationRows: [],
          invoices: []
        };
        rowsByCustomer.set(invoice.customerKey, row);
      } else {
        const nextCompanySortKey = (invoice.companySortKey || invoice.customerLabel || '').trim();
        const currentCompanySortKey = (row.companySortKey || row.customerLabel || '').trim();
        if (nextCompanySortKey.length > currentCompanySortKey.length) {
          row.companySortKey = invoice.companySortKey || nextCompanySortKey;
          row.customerLabel = invoice.customerLabel || nextCompanySortKey;
        }
      }
      row.bucketAmounts[invoice.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[invoice.bucketId] || 0) + invoice.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + invoice.balanceDue);
      row.invoices.push(invoice);
    });

    rowsByCustomer.forEach(row => {
      row.reservationRows = this.buildArAgingReservationRows(row.invoices, bucketIds);
    });

    return Array.from(rowsByCustomer.values()).sort((a, b) => compareArAgingCustomerSortKeys(a, b));
  }

  buildArAgingReservationRows(invoices: ArAgingInvoiceDetail[], bucketIds: ArAgingBucketId[]): ArAgingReservationRow[] {
    const rowsByReservation = new Map<string, ArAgingReservationRow>();
    invoices.forEach(invoice => {
      let row = rowsByReservation.get(invoice.reservationKey);
      if (!row) {
        row = {
          reservationKey: invoice.reservationKey,
          reservationId: invoice.reservationId ?? null,
          reservationLabel: invoice.reservationLabel,
          bucketAmounts: createEmptyArAgingBucketAmounts(bucketIds),
          total: 0,
          invoices: []
        };
        rowsByReservation.set(invoice.reservationKey, row);
      }
      row.bucketAmounts[invoice.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[invoice.bucketId] || 0) + invoice.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + invoice.balanceDue);
      row.invoices.push(invoice);
    });

    return Array.from(rowsByReservation.values()).sort((a, b) =>
      a.reservationLabel.localeCompare(b.reservationLabel, undefined, { numeric: true, sensitivity: 'base' })
    );
  }

  buildArAgingReservationKey(invoice: InvoiceResponse): string {
    const reservationId = String(invoice.reservationId ?? '').trim();
    if (reservationId) {
      return reservationId;
    }

    const reservationCode = String(invoice.reservationCode ?? '').trim();
    if (reservationCode) {
      return reservationCode;
    }

    return `invoice:${invoice.invoiceId}`;
  }

  buildArAgingReservationLabelSource(
    reservation: ReservationResponse,
    invoice?: InvoiceResponse
  ): ReservationCodeResponse {
    const primaryContactId = (reservation.contactIds || []).find(id => String(id || '').trim().length > 0) ?? '';
    return {
      reservationId: reservation.reservationId,
      reservationCode: reservation.reservationCode,
      propertyId: reservation.propertyId,
      propertyCode: String(invoice?.propertyCode ?? '').trim(),
      officeId: reservation.officeId,
      officeName: reservation.officeName,
      contactId: primaryContactId,
      contactName: reservation.contactName ?? '',
      companyId: reservation.companyId ?? null,
      companyName: reservation.companyName ?? null,
      tenantName: reservation.tenantName ?? '',
      reservationTypeId: reservation.reservationTypeId,
      reservationStatusId: reservation.reservationStatusId,
      arrivalDate: reservation.arrivalDate,
      departureDate: reservation.departureDate,
      isActive: reservation.isActive
    };
  }

  buildArAgingReservationLabel(
    invoice: InvoiceResponse,
    contactsByContactId: ReadonlyMap<string, ContactResponse> = new Map<string, ContactResponse>(),
    reservationsByReservationId: ReadonlyMap<string, ReservationCodeResponse> = new Map()
  ): string {
    const reservationId = (invoice.reservationId || '').trim();
    const reservation = reservationId ? reservationsByReservationId.get(reservationId) : null;
    const reservationContext = reservation ?? this.buildArAgingReservationStub(invoice);
    const contact = this.resolveArAgingResponsibleContact(invoice, contactsByContactId, reservation);

    try {
      const reservationLabel = this.utility.getReservationDropdownLabel(reservationContext, contact ?? null).trim();
      if (reservationLabel) {
        return reservationLabel;
      }
    } catch {
      // Fall back to invoice fields when reservation label helpers cannot resolve a value.
    }

    const reservationCode = String(invoice.reservationCode ?? '').trim();
    const tenantName = String(invoice.contactName || invoice.responsibleParty || '').trim();
    if (reservationCode && tenantName) {
      return `${reservationCode} ${tenantName}`;
    }

    return reservationCode || tenantName || invoice.invoiceCode || 'Unknown';
  }

  buildArAgingReservationStub(invoice: InvoiceResponse): ReservationCodeResponse {
    return {
      reservationId: String(invoice.reservationId ?? ''),
      reservationCode: String(invoice.reservationCode ?? ''),
      propertyId: String(invoice.propertyId ?? ''),
      propertyCode: String(invoice.propertyCode ?? ''),
      officeId: invoice.officeId,
      officeName: invoice.officeName ?? '',
      contactId: String(invoice.contactId ?? ''),
      contactName: invoice.contactName ?? '',
      companyId: invoice.companyId ?? null,
      companyName: invoice.companyName ?? null,
      tenantName: invoice.contactName ?? '',
      reservationTypeId: 0,
      reservationStatusId: 0,
      arrivalDate: '',
      departureDate: '',
      isActive: true
    };
  }

  buildArAgingJeInvoiceStub(
    lot: {
      journalEntryLineId: string;
      transactionDate: string;
      contactId: string | null;
      contactName: string;
      reservationId: string | null;
      reservationCode: string | null;
      propertyCode: string | null;
      sourceCode: string | null;
      journalEntryCode: string;
      officeId: number;
    },
    reservation: ReservationCodeResponse | null | undefined
  ): InvoiceResponse {
    return {
      invoiceId: lot.journalEntryLineId,
      organizationId: '',
      officeId: lot.officeId,
      officeName: '',
      invoiceCode: lot.sourceCode || lot.journalEntryCode || lot.journalEntryLineId,
      reservationId: lot.reservationId,
      reservationCode: lot.reservationCode ?? reservation?.reservationCode ?? null,
      propertyId: reservation?.propertyId ?? null,
      propertyCode: lot.propertyCode,
      contactId: lot.contactId ?? reservation?.contactId ?? null,
      contactName: lot.contactName || reservation?.contactName || reservation?.tenantName || null,
      companyId: reservation?.companyId ?? null,
      companyName: reservation?.companyName ?? null,
      responsibleParty: lot.contactName || null,
      startDate: lot.transactionDate,
      endDate: lot.transactionDate,
      invoiceDate: lot.transactionDate,
      dueDate: lot.transactionDate,
      accountingPeriod: lot.transactionDate,
      totalAmount: 0,
      paidAmount: 0,
      ledgerLines: [],
      isActive: true,
      createdOn: '',
      createdBy: '',
      modifiedOn: '',
      modifiedBy: ''
    };
  }

  resolveArAgingResponsibleContact(
    invoice: InvoiceResponse,
    contactsByContactId: ReadonlyMap<string, ContactResponse>,
    reservation: ReservationCodeResponse | null | undefined
  ): ContactResponse | undefined {
    const reservationContext = reservation ?? this.buildArAgingReservationStub(invoice);
    const reservationTypeId = Number(reservationContext.reservationTypeId);
    if (reservationTypeId === ReservationType.Corporate || reservationTypeId === ReservationType.Platform) {
      const companyId = String(reservationContext.companyId ?? invoice.companyId ?? '').trim();
      if (companyId) {
        return contactsByContactId.get(companyId);
      }
    }

    const contactId = String(invoice.contactId ?? reservationContext.contactId ?? '').trim();
    return contactId ? contactsByContactId.get(contactId) : undefined;
  }

  buildArAgingCustomerLabel(
    invoice: InvoiceResponse,
    contactsByContactId: ReadonlyMap<string, ContactResponse>,
    reservationsByReservationId: ReadonlyMap<string, ReservationCodeResponse>,
    contactNameByContactId: ReadonlyMap<string, string> = new Map<string, string>()
  ): string {
    const reservationId = (invoice.reservationId || '').trim();
    const reservation = reservationId ? reservationsByReservationId.get(reservationId) : null;
    const contact = this.resolveArAgingResponsibleContact(invoice, contactsByContactId, reservation);

    if (contact) {
      const reservationContext = reservation ?? this.buildArAgingReservationStub(invoice);
      const responsibleParty = this.utility.getResponsibleParty(reservationContext, contact).trim();
      if (responsibleParty) {
        return responsibleParty;
      }
    }

    const contactId = (contact?.contactId || invoice.contactId || '').trim();
    return (invoice.responsibleParty || '').trim()
      || (invoice.contactName || '').trim()
      || (invoice.companyName || '').trim()
      || (contactId ? (contactNameByContactId.get(contactId) || '').trim() : '')
      || 'Unknown Customer';
  }

  buildArAgingCustomerGrouping(
    invoice: InvoiceResponse,
    contactsByContactId: ReadonlyMap<string, ContactResponse>,
    reservationsByReservationId: ReadonlyMap<string, ReservationCodeResponse>,
    contactNameByContactId: ReadonlyMap<string, string> = new Map<string, string>()
  ): Pick<ArAgingInvoiceDetail, 'customerKey' | 'customerLabel' | 'companySortKey' | 'contactSortKey' | 'contactId'> {
    const reservationId = (invoice.reservationId || '').trim();
    const reservation = reservationId ? reservationsByReservationId.get(reservationId) : null;
    const responsibleContact = this.resolveArAgingResponsibleContact(invoice, contactsByContactId, reservation);
    const customerLabel = this.buildArAgingCustomerLabel(
      invoice,
      contactsByContactId,
      reservationsByReservationId,
      contactNameByContactId
    );
    const groupContext: ArAgingCustomerGroupContext = {
      invoice,
      reservation,
      responsibleContact,
      customerLabel
    };
    const customerKey = buildArAgingCustomerGroupKey(groupContext);
    const resolvedCompanyName = resolveArAgingCompanyName(groupContext);
    const companySortKey = isArAgingCompanyCustomer(groupContext)
      ? (resolvedCompanyName || buildArAgingCompanySortKey(invoice, customerLabel))
      : buildArAgingCompanySortKey(invoice, customerLabel);
    const contactSortKey = isArAgingCompanyCustomer(groupContext)
      ? companySortKey
      : buildArAgingContactSortKey(invoice);
    const contactId = (responsibleContact?.contactId || invoice.contactId || '').trim() || null;
    const displayLabel = isArAgingCompanyCustomer(groupContext)
      ? (companySortKey || customerLabel)
      : customerLabel;

    return {
      customerKey,
      customerLabel: displayLabel,
      companySortKey,
      contactSortKey,
      contactId
    };
  }

  buildArAgingInvoiceDetail(
    invoice: InvoiceResponse,
    asOfDate: string,
    costCodes: CostCodesResponse[],
    bucketDefinitions: ArAgingBucketDefinition[],
    contactNameByContactId: ReadonlyMap<string, string> = new Map<string, string>(),
    contactsByContactId: ReadonlyMap<string, ContactResponse> = new Map<string, ContactResponse>(),
    reservationsByReservationId: ReadonlyMap<string, ReservationCodeResponse> = new Map()
  ): ArAgingInvoiceDetail | null {
    if (!invoice.isActive) {
      return null;
    }

    const invoiceDate = this.toDateOnlyJsonString(invoice.invoiceDate);
    if (invoiceDate && invoiceDate > asOfDate) {
      return null;
    }

    const balanceDue = this.getArAgingInvoiceBalanceDue(invoice, asOfDate, costCodes);
    if (balanceDue <= 0.005) {
      return null;
    }

    const dueDate = this.toDateOnlyJsonString(invoice.dueDate) || invoiceDate || asOfDate;
    const daysPastDue = this.getArAgingDaysPastDue(asOfDate, dueDate);
    const customerGrouping = this.buildArAgingCustomerGrouping(
      invoice,
      contactsByContactId,
      reservationsByReservationId,
      contactNameByContactId
    );

    return {
      invoiceId: invoice.invoiceId,
      invoiceCode: invoice.invoiceCode,
      customerKey: customerGrouping.customerKey,
      customerLabel: customerGrouping.customerLabel,
      companySortKey: customerGrouping.companySortKey,
      contactSortKey: customerGrouping.contactSortKey,
      contactId: customerGrouping.contactId,
      reservationKey: this.buildArAgingReservationKey(invoice),
      reservationId: invoice.reservationId,
      reservationLabel: this.buildArAgingReservationLabel(invoice, contactsByContactId, reservationsByReservationId),
      invoiceDate: invoiceDate || asOfDate,
      dueDate,
      daysPastDue,
      balanceDue,
      bucketId: resolveArAgingBucketId(daysPastDue, bucketDefinitions),
      reservationCode: invoice.reservationCode,
      propertyCode: invoice.propertyCode,
      officeId: invoice.officeId
    };
  }

  getArAgingInvoiceBalanceDue(
    invoice: InvoiceResponse,
    asOfDate: string,
    costCodes: CostCodesResponse[]
  ): number {
    const ledgerLines = Array.isArray(invoice.ledgerLines) ? invoice.ledgerLines : [];
    const totalAmount = Number(invoice.totalAmount || 0);
    const paidAmount = ledgerLines.length > 0
      ? this.getArAgingPaidAmountFromLedgerLines(ledgerLines, invoice.officeId, costCodes, asOfDate)
      : Number(invoice.paidAmount || 0);

    return this.roundFinancialReportAmount(totalAmount - paidAmount);
  }

  getArAgingPaidAmountFromLedgerLines(
    ledgerLines: LedgerLineResponse[],
    officeId: number,
    costCodes: CostCodesResponse[],
    asOfDate: string
  ): number {
    return ledgerLines.reduce((sum, line) => {
      const lineDate = this.toDateOnlyJsonString(line.ledgerLineDate);
      if (lineDate && lineDate > asOfDate) {
        return sum;
      }

      if (!this.isArAgingPaymentLine(line, officeId, costCodes)) {
        return sum;
      }

      const amount = Number(line.amount || 0);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);
  }

  isArAgingPaymentLine(
    line: LedgerLineResponse,
    officeId: number,
    costCodes: CostCodesResponse[]
  ): boolean {
    if (line.transactionTypeId === TransactionType.Payment) {
      return true;
    }

    const costCodeId = line.costCodeId;
    if (costCodeId == null) {
      return false;
    }

    const matchingCostCode = costCodes.find(
      costCode => costCode.costCodeId === costCodeId && costCode.officeId === officeId
    ) ?? costCodes.find(costCode => costCode.costCodeId === costCodeId);
    return matchingCostCode?.transactionTypeId === TransactionType.Payment;
  }

  getArAgingDaysPastDue(asOfDate: string, dueDate: string): number {
    const asOf = this.utility.parseDateOnlyStringToDate(asOfDate);
    const due = this.utility.parseDateOnlyStringToDate(dueDate);
    if (!asOf || !due) {
      return 0;
    }
    const diffMs = asOf.getTime() - due.getTime();
    return Math.floor(diffMs / 86400000);
  }

  buildArAgingInvoiceDetailsFromJournalLines(
    lines: JournalEntryLineSearchResponse[],
    asOfDate: string,
    propertyCodeByPropertyId: ReadonlyMap<string, string>,
    paymentTermsByContactId: ReadonlyMap<string, number | null>,
    contactNameByContactId: ReadonlyMap<string, string>,
    bucketDefinitions: ArAgingBucketDefinition[],
    contactsByContactId: ReadonlyMap<string, ContactResponse> = new Map<string, ContactResponse>(),
    reservationsByReservationId: ReadonlyMap<string, ReservationCodeResponse> = new Map()
  ): ArAgingInvoiceDetail[] {
    type ArLot = {
      journalEntryLineId: string;
      transactionDate: string;
      remaining: number;
      contactId: string | null;
      contactName: string;
      reservationId: string | null;
      reservationCode: string | null;
      reservationLabel: string;
      reservationKey: string;
      propertyCode: string | null;
      sourceCode: string | null;
      sourceTypeId: number | null;
      sourceId: string | null;
      journalEntryCode: string;
      officeId: number;
    };

    const linesByGroup = new Map<string, JournalEntryLineSearchResponse[]>();
    (lines || []).forEach(line => {
      const transactionDate = this.toDateOnlyJsonString(line.transactionDate);
      if (!transactionDate || transactionDate > asOfDate) {
        return;
      }

      const reservationId = (line.reservationId || '').trim() || 'no-reservation';
      const reservation = reservationId !== 'no-reservation'
        ? reservationsByReservationId.get(reservationId) ?? null
        : null;
      const invoiceStub = this.buildArAgingJeInvoiceStub({
        journalEntryLineId: line.journalEntryLineId,
        transactionDate,
        contactId: (line.contactId || '').trim() || null,
        contactName: (line.contactName || '').trim(),
        reservationId: reservationId !== 'no-reservation' ? reservationId : null,
        reservationCode: (line.reservationCode || '').trim() || null,
        propertyCode: (line.propertyCode || '').trim() || null,
        sourceCode: (line.sourceCode || '').trim() || null,
        journalEntryCode: (line.journalEntryCode || '').trim() || line.journalEntryLineId,
        officeId: Number(line.officeId) || 0
      }, reservation);
      const customerGroupKey = this.buildArAgingCustomerGrouping(
        invoiceStub,
        contactsByContactId,
        reservationsByReservationId,
        contactNameByContactId
      ).customerKey;
      const groupKey = `${customerGroupKey}|${reservationId}`;
      const bucket = linesByGroup.get(groupKey) ?? [];
      bucket.push(line);
      linesByGroup.set(groupKey, bucket);
    });

    const invoiceDetails: ArAgingInvoiceDetail[] = [];
    linesByGroup.forEach(groupLines => {
      const sortedLines = groupLines.slice().sort((left, right) => {
        const leftDate = this.toDateOnlyJsonString(left.transactionDate) || '';
        const rightDate = this.toDateOnlyJsonString(right.transactionDate) || '';
        const dateCompare = leftDate.localeCompare(rightDate);
        if (dateCompare !== 0) {
          return dateCompare;
        }

        const codeCompare = (left.journalEntryCode || '').localeCompare(right.journalEntryCode || '', undefined, { numeric: true, sensitivity: 'base' });
        if (codeCompare !== 0) {
          return codeCompare;
        }

        return (left.journalEntryLineId || '').localeCompare(right.journalEntryLineId || '', undefined, { sensitivity: 'base' });
      });

      const lots: ArLot[] = [];
      sortedLines.forEach(line => {
        const transactionDate = this.toDateOnlyJsonString(line.transactionDate) || asOfDate;
        const amount = this.roundFinancialReportAmount(Number(line.debit || 0) - Number(line.credit || 0));
        if (Math.abs(amount) <= 0.005) {
          return;
        }

        const contactId = (line.contactId || '').trim() || null;
        const contactName = (line.contactName || '').trim()
          || (contactId ? (contactNameByContactId.get(contactId) || '').trim() : '')
          || 'Unknown Customer';
        const reservationId = (line.reservationId || '').trim() || null;
        const reservationCode = (line.reservationCode || '').trim() || null;
        const reservationKey = reservationId || reservationCode || `line:${line.journalEntryLineId}`;
        const propertyId = (line.propertyId || '').trim() || null;
        const propertyCode = propertyId
          ? (propertyCodeByPropertyId.get(propertyId) || line.propertyCode || null)
          : (line.propertyCode || null);
        const sourceCode = (line.sourceCode || '').trim() || null;
        const sourceTypeId = Number(line.sourceTypeId);
        const sourceId = (line.sourceId || '').trim() || null;
        const journalEntryCode = (line.journalEntryCode || '').trim() || sourceCode || line.journalEntryLineId;

        if (amount > 0.005) {
          let debit = amount;
          while (debit > 0.005 && lots.length > 0 && lots[0].remaining < -0.005) {
            const lot = lots[0];
            const take = Math.min(-lot.remaining, debit);
            lot.remaining = this.roundFinancialReportAmount(lot.remaining + take);
            debit = this.roundFinancialReportAmount(debit - take);
            if (Math.abs(lot.remaining) <= 0.005) {
              lots.shift();
            }
          }

          if (debit > 0.005) {
            lots.push({
              journalEntryLineId: line.journalEntryLineId,
              transactionDate,
              remaining: debit,
              contactId,
              contactName,
              reservationId,
              reservationCode,
              reservationLabel: '',
              reservationKey,
              propertyCode,
              sourceCode,
              sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
              sourceId,
              journalEntryCode,
              officeId: Number(line.officeId) || 0
            });
          }
          return;
        }

        let apply = this.roundFinancialReportAmount(-amount);
        while (apply > 0.005 && lots.length > 0 && lots[0].remaining > 0.005) {
          const lot = lots[0];
          const take = Math.min(lot.remaining, apply);
          lot.remaining = this.roundFinancialReportAmount(lot.remaining - take);
          apply = this.roundFinancialReportAmount(apply - take);
          if (lot.remaining <= 0.005) {
            lots.shift();
          }
        }

        if (apply > 0.005) {
          lots.push({
            journalEntryLineId: line.journalEntryLineId,
            transactionDate,
            remaining: this.roundFinancialReportAmount(-apply),
            contactId,
            contactName,
            reservationId,
            reservationCode,
            reservationLabel: '',
            reservationKey,
            propertyCode,
            sourceCode,
            sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
            sourceId,
            journalEntryCode,
            officeId: Number(line.officeId) || 0
          });
        }
      });

      lots.forEach(lot => {
        if (Math.abs(lot.remaining) <= 0.005) {
          return;
        }

        const reservation = lot.reservationId ? reservationsByReservationId.get(lot.reservationId) : null;
        const invoiceStub = this.buildArAgingJeInvoiceStub(lot, reservation);
        const customerGrouping = this.buildArAgingCustomerGrouping(
          invoiceStub,
          contactsByContactId,
          reservationsByReservationId,
          contactNameByContactId
        );
        const reservationLabel = this.buildArAgingReservationLabel(
          invoiceStub,
          contactsByContactId,
          reservationsByReservationId
        );
        const paymentTermsId = customerGrouping.contactId ? (paymentTermsByContactId.get(customerGrouping.contactId) ?? null) : null;
        const dueDate = this.addOwnerApAgingTermsToDate(lot.transactionDate, paymentTermsId);
        const daysPastDue = this.getArAgingDaysPastDue(asOfDate, dueDate);

        invoiceDetails.push({
          invoiceId: lot.journalEntryLineId,
          invoiceCode: lot.sourceCode || lot.journalEntryCode,
          customerKey: customerGrouping.customerKey,
          customerLabel: customerGrouping.customerLabel,
          companySortKey: customerGrouping.companySortKey,
          contactSortKey: customerGrouping.contactSortKey,
          contactId: customerGrouping.contactId,
          reservationKey: lot.reservationKey,
          reservationId: lot.reservationId,
          reservationLabel,
          invoiceDate: lot.transactionDate,
          dueDate,
          daysPastDue,
          balanceDue: lot.remaining,
          bucketId: resolveArAgingBucketId(daysPastDue, bucketDefinitions),
          reservationCode: lot.reservationCode,
          propertyCode: lot.propertyCode,
          officeId: lot.officeId,
          sourceTypeId: lot.sourceTypeId,
          sourceId: lot.sourceId
        });
      });
    });

    return invoiceDetails;
  }

  buildArAgingJeDetailReport(request: ArAgingJeDetailBuildRequest): ArAgingDetailReportResult {
    const transactionRows: ArAgingDetailRow[] = [];

    request.invoiceDetails.forEach(detail => {
      if (request.bucketFilter && detail.bucketId !== request.bucketFilter) {
        return;
      }

      transactionRows.push({
        rowId: `ar-je:${detail.invoiceId}`,
        kind: 'transaction',
        label: null,
        bucketId: detail.bucketId,
        transactionType: null,
        transactionDate: detail.invoiceDate,
        num: null,
        referenceNo: detail.invoiceCode,
        name: detail.customerLabel,
        terms: 'Due on receipt',
        dueDate: detail.dueDate,
        classLabel: detail.propertyCode?.trim() || 'Company',
        aging: detail.daysPastDue,
        openBalance: this.roundFinancialReportAmount(detail.balanceDue),
        invoiceId: detail.invoiceId,
        officeId: detail.officeId,
        sourceTypeId: detail.sourceTypeId ?? null,
        sourceId: detail.sourceId ?? null,
        reservationId: detail.reservationId ?? null
      });
    });

    transactionRows.sort((a, b) =>
      (a.transactionDate || '').localeCompare(b.transactionDate || '')
      || (a.referenceNo || '').localeCompare(b.referenceNo || '', undefined, { numeric: true, sensitivity: 'base' })
      || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
    );

    const reportTotal = transactionRows.reduce(
      (sum, row) => this.roundFinancialReportAmount(sum + Number(row.openBalance || 0)),
      0
    );
    const rows: ArAgingDetailRow[] = [];
    if (transactionRows.length > 0) {
      rows.push({
        rowId: 'ar-aging-total',
        kind: 'bucketTotal',
        label: (request.scopeLabel || '').trim() || 'Customer',
        bucketId: request.bucketFilter,
        transactionType: null,
        transactionDate: null,
        num: null,
        referenceNo: null,
        name: null,
        terms: null,
        dueDate: null,
        classLabel: null,
        aging: null,
        openBalance: reportTotal,
        invoiceId: null
      });
      rows.push(...transactionRows);
    }

    return {
      reportTitle: 'AR Aging Detail',
      periodLabel: `As of ${this.buildArAgingAsOfLabel(request.asOfDate)}`,
      entityLineLabel: this.buildReportEntityLine(request.companyName, request.officeName) || null,
      scopeLabel: request.scopeLabel,
      rows,
      reportTotal
    };
  }

  buildArAgingAsOfLabel(asOfDate: string): string {
    const parsed = this.utility.parseDateOnlyStringToDate(asOfDate);
    if (!parsed) {
      return asOfDate;
    }
    return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
  //#endregion

  //#region AP Aging Report Mapping
  getContactDisplayName(contact: Pick<ContactResponse, 'companyName' | 'fullName' | 'displayName' | 'firstName' | 'lastName'> | null | undefined): string {
    if (!contact) {
      return '';
    }

    const companyName = (contact.companyName || '').trim();
    if (companyName) {
      return companyName;
    }

    const fullName = (contact.fullName || contact.displayName || '').trim();
    if (fullName) {
      return fullName;
    }

    return `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim();
  }

  buildContactDisplayNameById(contacts: ContactResponse[] | null | undefined): Map<string, string> {
    const namesById = new Map<string, string>();
    (contacts || []).forEach(contact => {
      const contactId = String(contact.contactId || '').trim();
      const displayName = this.getContactDisplayName(contact);
      if (contactId && displayName) {
        namesById.set(contactId, displayName);
      }
    });
    return namesById;
  }

  buildOwnerApAgingReport(request: OwnerApAgingReportBuildRequest): ApAgingReportResult {
    const asOfDate = request.asOfDate || this.utility.todayAsCalendarDateString();
    const bucketDefinitions = buildApAgingBucketDefinitions(
      request.intervalDays ?? 30,
      request.throughDays !== undefined ? request.throughDays : 90
    );
    const bucketIds = bucketDefinitions.map(bucket => bucket.id);
    const billDetails = this.buildOwnerApAgingBillDetails(
      request.lines || [],
      asOfDate,
      request.propertyCodeByPropertyId,
      request.paymentTermsByContactId || new Map<string, number | null>(),
      request.contactNameByContactId || new Map<string, string>(),
      bucketDefinitions,
      request.ownerIdByPropertyId
    ).sort((a, b) => compareApAgingBillSortKeys(a, b));

    const vendorRows = sortApAgingVendorRows(
      this.buildOwnerApAgingPropertyFirstVendorRows(billDetails, bucketIds),
      request.sortBy ?? 'default'
    );
    const officeRows = this.buildOwnerApAgingOfficeRows(
      billDetails,
      bucketIds,
      request.sortBy ?? 'default',
      request.officeNameByOfficeId || new Map<number, string>()
    );
    const totals = createEmptyApAgingBucketAmounts(bucketIds);
    billDetails.forEach(bill => {
      totals[bill.bucketId] = this.roundFinancialReportAmount((totals[bill.bucketId] || 0) + bill.balanceDue);
    });
    const grandTotal = bucketIds.reduce(
      (sum, bucketId) => this.roundFinancialReportAmount(sum + (totals[bucketId] || 0)),
      0
    );

    return {
      reportTitle: (request.reportTitle || '').trim() || 'Owner A/P Aging Summary',
      periodLabel: `As of ${this.buildArAgingAsOfLabel(asOfDate)}`,
      entityLineLabel: this.buildReportEntityLine(request.companyName, request.officeName) || null,
      layoutMode: 'propertyOwner',
      bucketColumns: bucketDefinitions.map(bucket => ({ id: bucket.id, label: bucket.label })),
      officeRows,
      vendorRows,
      totals,
      grandTotal,
      billDetails
    };
  }

  buildOwnerApAgingBillDetails(
    lines: JournalEntryLineSearchResponse[],
    asOfDate: string,
    propertyCodeByPropertyId: ReadonlyMap<string, string>,
    paymentTermsByContactId: ReadonlyMap<string, number | null>,
    contactNameByContactId: ReadonlyMap<string, string>,
    bucketDefinitions: ApAgingBucketDefinition[],
    ownerIdByPropertyId?: ReadonlyMap<string, string>
  ): ApAgingBillDetail[] {
    type OwnerApLot = {
      journalEntryLineId: string;
      journalEntryId: string | null;
      transactionDate: string;
      remaining: number;
      contactId: string | null;
      contactName: string;
      propertyId: string | null;
      propertyCode: string | null;
      sourceCode: string | null;
      sourceTypeId: number | null;
      sourceId: string | null;
      reservationId: string | null;
      journalEntryCode: string;
      officeId: number;
      memo: string | null;
    };

    const linesByProperty = new Map<string, JournalEntryLineSearchResponse[]>();
    (lines || []).forEach(line => {
      const transactionDate = this.toDateOnlyJsonString(line.transactionDate);
      if (!transactionDate || transactionDate > asOfDate) {
        return;
      }

      const propertyId = (line.propertyId || '').trim() || null;
      const propertyKey = propertyId || 'no-property';
      const bucket = linesByProperty.get(propertyKey) ?? [];
      bucket.push(line);
      linesByProperty.set(propertyKey, bucket);
    });

    const billDetails: ApAgingBillDetail[] = [];
    linesByProperty.forEach((propertyLines, propertyKey) => {
      const sortedLines = propertyLines.slice().sort((left, right) => {
        const leftDate = this.toDateOnlyJsonString(left.transactionDate) || '';
        const rightDate = this.toDateOnlyJsonString(right.transactionDate) || '';
        const dateCompare = leftDate.localeCompare(rightDate);
        if (dateCompare !== 0) {
          return dateCompare;
        }

        const codeCompare = (left.journalEntryCode || '').localeCompare(right.journalEntryCode || '', undefined, { numeric: true, sensitivity: 'base' });
        if (codeCompare !== 0) {
          return codeCompare;
        }

        return (left.journalEntryLineId || '').localeCompare(right.journalEntryLineId || '', undefined, { sensitivity: 'base' });
      });

      const lots: OwnerApLot[] = [];
      sortedLines.forEach(line => {
        const transactionDate = this.toDateOnlyJsonString(line.transactionDate) || asOfDate;
        const amount = this.roundFinancialReportAmount(Number(line.credit || 0) - Number(line.debit || 0));
        if (Math.abs(amount) <= 0.005) {
          return;
        }

        const propertyId = (line.propertyId || '').trim() || null;
        const propertyCode = propertyId
          ? (propertyCodeByPropertyId.get(propertyId) || line.propertyCode || null)
          : (line.propertyCode || null);
        let contactId = (line.contactId || '').trim() || null;
        if (!contactId && propertyId && ownerIdByPropertyId?.size) {
          contactId = (ownerIdByPropertyId.get(propertyId) || '').trim() || null;
        }
        const contactName = (line.contactName || '').trim()
          || (contactId ? (contactNameByContactId.get(contactId) || '').trim() : '')
          || 'Unknown Owner';
        const sourceCode = (line.sourceCode || '').trim() || null;
        const sourceTypeId = Number(line.sourceTypeId);
        const sourceId = (line.sourceId || '').trim() || null;
        const reservationId = (line.reservationId || '').trim() || null;
        const journalEntryCode = (line.journalEntryCode || '').trim() || sourceCode || line.journalEntryLineId;
        const journalEntryId = (line.journalEntryId || '').trim() || null;
        const memo = (line.journalEntryMemo || line.memo || '').trim() || null;

        if (amount > 0.005) {
          let credit = amount;
          while (credit > 0.005 && lots.length > 0 && lots[0].remaining < -0.005) {
            const lot = lots[0];
            const take = Math.min(-lot.remaining, credit);
            lot.remaining = this.roundFinancialReportAmount(lot.remaining + take);
            credit = this.roundFinancialReportAmount(credit - take);
            if (Math.abs(lot.remaining) <= 0.005) {
              lots.shift();
            }
          }

          if (credit > 0.005) {
            lots.push({
              journalEntryLineId: line.journalEntryLineId,
              journalEntryId,
              transactionDate,
              remaining: credit,
              contactId,
              contactName,
              propertyId,
              propertyCode,
              sourceCode,
              sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
              sourceId,
              reservationId,
              journalEntryCode,
              officeId: Number(line.officeId) || 0,
              memo
            });
          }
          return;
        }

        let apply = this.roundFinancialReportAmount(-amount);
        while (apply > 0.005 && lots.length > 0 && lots[0].remaining > 0.005) {
          const lot = lots[0];
          const take = Math.min(lot.remaining, apply);
          lot.remaining = this.roundFinancialReportAmount(lot.remaining - take);
          apply = this.roundFinancialReportAmount(apply - take);
          if (lot.remaining <= 0.005) {
            lots.shift();
          }
        }

        // Unmatched debit (overpayment / prepaid) remains as an open negative A/P balance.
        if (apply > 0.005) {
          lots.push({
            journalEntryLineId: line.journalEntryLineId,
            journalEntryId,
            transactionDate,
            remaining: this.roundFinancialReportAmount(-apply),
            contactId,
            contactName,
            propertyId,
            propertyCode,
            sourceCode,
            sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
            sourceId,
            reservationId,
            journalEntryCode,
            officeId: Number(line.officeId) || 0,
            memo
          });
        }
      });

      lots.forEach(lot => {
        if (Math.abs(lot.remaining) <= 0.005) {
          return;
        }

        const vendorId = lot.contactId;
        const vendorLabel = (lot.contactName || '').trim()
          || (vendorId ? (contactNameByContactId.get(vendorId) || '').trim() : '')
          || 'Unknown Owner';
        const vendorSortKey = vendorLabel;
        const vendorKey = `${vendorId || ''}|${vendorSortKey.toLowerCase()}`;
        const propertyId = lot.propertyId;
        const propertyCode = lot.propertyCode;
        const propertyLabel = propertyId ? (propertyCode || propertyId) : 'Company';
        const paymentTermsId = vendorId ? (paymentTermsByContactId.get(vendorId) ?? null) : null;
        const termsLabel = getTermType(paymentTermsId) || 'Due on receipt';
        const dueDate = this.addOwnerApAgingTermsToDate(lot.transactionDate, paymentTermsId);
        const daysPastDue = this.getArAgingDaysPastDue(asOfDate, dueDate);

        billDetails.push({
          receiptId: lot.journalEntryLineId,
          receiptCode: lot.sourceCode || lot.journalEntryCode,
          vendorKey,
          vendorLabel,
          vendorSortKey,
          vendorId,
          propertyKey,
          propertyId,
          propertyLabel,
          propertyCode,
          receiptDate: lot.transactionDate,
          dueDate,
          daysPastDue,
          balanceDue: lot.remaining,
          bucketId: resolveApAgingBucketId(daysPastDue, bucketDefinitions),
          billNumber: lot.memo,
          termsLabel,
          officeId: lot.officeId,
          sourceTypeId: lot.sourceTypeId,
          sourceId: lot.sourceId,
          reservationId: lot.reservationId
        });
      });
    });

    return billDetails;
  }

  buildStandardApAgingBillDetailsFromJournalLines(
    lines: JournalEntryLineSearchResponse[],
    asOfDate: string,
    propertyCodeByPropertyId: ReadonlyMap<string, string>,
    paymentTermsByContactId: ReadonlyMap<string, number | null>,
    contactNameByContactId: ReadonlyMap<string, string>,
    bucketDefinitions: ApAgingBucketDefinition[]
  ): ApAgingBillDetail[] {
    type ApLot = {
      journalEntryLineId: string;
      journalEntryId: string | null;
      transactionDate: string;
      remaining: number;
      contactId: string | null;
      contactName: string;
      propertyId: string | null;
      propertyCode: string | null;
      propertyKey: string;
      sourceCode: string | null;
      sourceTypeId: number | null;
      sourceId: string | null;
      reservationId: string | null;
      journalEntryCode: string;
      officeId: number;
      memo: string | null;
    };

    const linesByGroup = new Map<string, JournalEntryLineSearchResponse[]>();
    (lines || []).forEach(line => {
      const transactionDate = this.toDateOnlyJsonString(line.transactionDate);
      if (!transactionDate || transactionDate > asOfDate) {
        return;
      }

      const contactId = (line.contactId || '').trim() || 'no-contact';
      const propertyId = (line.propertyId || '').trim() || 'no-property';
      const groupKey = `${contactId}|${propertyId}`;
      const bucket = linesByGroup.get(groupKey) ?? [];
      bucket.push(line);
      linesByGroup.set(groupKey, bucket);
    });

    const billDetails: ApAgingBillDetail[] = [];
    linesByGroup.forEach(groupLines => {
      const sortedLines = groupLines.slice().sort((left, right) => {
        const leftDate = this.toDateOnlyJsonString(left.transactionDate) || '';
        const rightDate = this.toDateOnlyJsonString(right.transactionDate) || '';
        const dateCompare = leftDate.localeCompare(rightDate);
        if (dateCompare !== 0) {
          return dateCompare;
        }

        const codeCompare = (left.journalEntryCode || '').localeCompare(right.journalEntryCode || '', undefined, { numeric: true, sensitivity: 'base' });
        if (codeCompare !== 0) {
          return codeCompare;
        }

        return (left.journalEntryLineId || '').localeCompare(right.journalEntryLineId || '', undefined, { sensitivity: 'base' });
      });

      const lots: ApLot[] = [];
      sortedLines.forEach(line => {
        const transactionDate = this.toDateOnlyJsonString(line.transactionDate) || asOfDate;
        const amount = this.roundFinancialReportAmount(Number(line.credit || 0) - Number(line.debit || 0));
        if (Math.abs(amount) <= 0.005) {
          return;
        }

        const propertyId = (line.propertyId || '').trim() || null;
        const propertyKey = propertyId || 'no-property';
        const propertyCode = propertyId
          ? (propertyCodeByPropertyId.get(propertyId) || line.propertyCode || null)
          : (line.propertyCode || null);
        const contactId = (line.contactId || '').trim() || null;
        const contactName = (line.contactName || '').trim()
          || (contactId ? (contactNameByContactId.get(contactId) || '').trim() : '')
          || 'Unknown Vendor';
        const sourceCode = (line.sourceCode || '').trim() || null;
        const sourceTypeId = Number(line.sourceTypeId);
        const sourceId = (line.sourceId || '').trim() || null;
        const reservationId = (line.reservationId || '').trim() || null;
        const journalEntryCode = (line.journalEntryCode || '').trim() || sourceCode || line.journalEntryLineId;
        const journalEntryId = (line.journalEntryId || '').trim() || null;
        const memo = (line.journalEntryMemo || line.memo || '').trim() || null;

        if (amount > 0.005) {
          let credit = amount;
          while (credit > 0.005 && lots.length > 0 && lots[0].remaining < -0.005) {
            const lot = lots[0];
            const take = Math.min(-lot.remaining, credit);
            lot.remaining = this.roundFinancialReportAmount(lot.remaining + take);
            credit = this.roundFinancialReportAmount(credit - take);
            if (Math.abs(lot.remaining) <= 0.005) {
              lots.shift();
            }
          }

          if (credit > 0.005) {
            lots.push({
              journalEntryLineId: line.journalEntryLineId,
              journalEntryId,
              transactionDate,
              remaining: credit,
              contactId,
              contactName,
              propertyId,
              propertyCode,
              propertyKey,
              sourceCode,
              sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
              sourceId,
              reservationId,
              journalEntryCode,
              officeId: Number(line.officeId) || 0,
              memo
            });
          }
          return;
        }

        let apply = this.roundFinancialReportAmount(-amount);
        while (apply > 0.005 && lots.length > 0 && lots[0].remaining > 0.005) {
          const lot = lots[0];
          const take = Math.min(lot.remaining, apply);
          lot.remaining = this.roundFinancialReportAmount(lot.remaining - take);
          apply = this.roundFinancialReportAmount(apply - take);
          if (lot.remaining <= 0.005) {
            lots.shift();
          }
        }

        if (apply > 0.005) {
          lots.push({
            journalEntryLineId: line.journalEntryLineId,
            journalEntryId,
            transactionDate,
            remaining: this.roundFinancialReportAmount(-apply),
            contactId,
            contactName,
            propertyId,
            propertyCode,
            propertyKey,
            sourceCode,
            sourceTypeId: Number.isFinite(sourceTypeId) && sourceTypeId > 0 ? sourceTypeId : null,
            sourceId,
            reservationId,
            journalEntryCode,
            officeId: Number(line.officeId) || 0,
            memo
          });
        }
      });

      lots.forEach(lot => {
        if (Math.abs(lot.remaining) <= 0.005) {
          return;
        }

        const vendorId = lot.contactId;
        const vendorLabel = (lot.contactName || '').trim()
          || (vendorId ? (contactNameByContactId.get(vendorId) || '').trim() : '')
          || 'Unknown Vendor';
        const vendorSortKey = vendorLabel;
        const vendorKey = `${vendorId || ''}|${vendorSortKey.toLowerCase()}`;
        const propertyId = lot.propertyId;
        const propertyCode = lot.propertyCode;
        const propertyLabel = propertyId ? (propertyCode || propertyId) : 'Company';
        const paymentTermsId = vendorId ? (paymentTermsByContactId.get(vendorId) ?? null) : null;
        const termsLabel = getTermType(paymentTermsId) || 'Due on receipt';
        const dueDate = this.addOwnerApAgingTermsToDate(lot.transactionDate, paymentTermsId);
        const daysPastDue = this.getArAgingDaysPastDue(asOfDate, dueDate);

        billDetails.push({
          receiptId: lot.journalEntryLineId,
          receiptCode: lot.sourceCode || lot.journalEntryCode,
          vendorKey,
          vendorLabel,
          vendorSortKey,
          vendorId,
          propertyKey: lot.propertyKey,
          propertyId,
          propertyLabel,
          propertyCode,
          receiptDate: lot.transactionDate,
          dueDate,
          daysPastDue,
          balanceDue: lot.remaining,
          bucketId: resolveApAgingBucketId(daysPastDue, bucketDefinitions),
          billNumber: lot.memo,
          termsLabel,
          officeId: lot.officeId,
          sourceTypeId: lot.sourceTypeId,
          sourceId: lot.sourceId,
          reservationId: lot.reservationId,
          journalEntryId: lot.journalEntryId,
          journalEntryLineId: lot.journalEntryLineId
        });
      });
    });

    return billDetails;
  }

  addOwnerApAgingTermsToDate(transactionDate: string, paymentTermsId: number | null | undefined): string {
    const termDays = getPaymentTermDays(paymentTermsId);
    if (termDays <= 0) {
      return transactionDate;
    }

    const [year, month, day] = transactionDate.split('-').map(Number);
    if (!year || !month || !day) {
      return transactionDate;
    }

    const parsed = new Date(year, month - 1, day);
    if (isNaN(parsed.getTime())) {
      return transactionDate;
    }

    const due = this.utility.addCalendarDaysToDate(parsed, termDays);
    return this.toDateOnlyJsonString(due) || transactionDate;
  }

  buildOwnerApAgingDetailReport(request: Omit<ApAgingDetailBuildRequest, 'receiptsById'>): ApAgingDetailReportResult {
    const transactionRows: ApAgingDetailRow[] = [];

    request.billDetails.forEach(detail => {
      if (request.bucketFilter && detail.bucketId !== request.bucketFilter) {
        return;
      }

      transactionRows.push({
        rowId: `owner-ap:${detail.receiptId}`,
        kind: 'transaction',
        label: null,
        bucketId: detail.bucketId,
        transactionType: null,
        transactionDate: detail.receiptDate,
        num: null,
        referenceNo: detail.receiptCode,
        name: detail.vendorLabel,
        terms: detail.termsLabel || 'Due on receipt',
        dueDate: detail.dueDate,
        classLabel: detail.propertyId
          ? ((detail.propertyCode || '').trim() || detail.propertyId)
          : 'Company',
        aging: detail.daysPastDue,
        openBalance: this.roundFinancialReportAmount(detail.balanceDue),
        receiptId: null,
        invoiceId: null,
        officeId: detail.officeId,
        sourceTypeId: detail.sourceTypeId ?? null,
        sourceId: detail.sourceId ?? null,
        reservationId: detail.reservationId ?? null,
        journalEntryId: detail.journalEntryId ?? null,
        journalEntryLineId: detail.journalEntryLineId ?? detail.receiptId ?? null
      });
    });

    transactionRows.sort((a, b) =>
      (a.transactionDate || '').localeCompare(b.transactionDate || '')
      || (a.referenceNo || '').localeCompare(b.referenceNo || '', undefined, { numeric: true, sensitivity: 'base' })
      || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
    );

    const reportTotal = transactionRows.reduce(
      (sum, row) => this.roundFinancialReportAmount(sum + Number(row.openBalance || 0)),
      0
    );
    const rows: ApAgingDetailRow[] = [];
    if (transactionRows.length > 0) {
      rows.push({
        rowId: 'owner-ap-total',
        kind: 'bucketTotal',
        label: (request.scopeLabel || '').trim() || 'Owner',
        bucketId: request.bucketFilter,
        transactionType: null,
        transactionDate: null,
        num: null,
        referenceNo: null,
        name: null,
        terms: null,
        dueDate: null,
        classLabel: null,
        aging: null,
        openBalance: reportTotal,
        receiptId: null
      });
      rows.push(...transactionRows);
    }

    return {
      reportTitle: 'Owner AP Aging Detail',
      periodLabel: `As of ${this.buildArAgingAsOfLabel(request.asOfDate)}`,
      entityLineLabel: this.buildReportEntityLine(request.companyName, request.officeName) || null,
      scopeLabel: request.scopeLabel,
      rows,
      reportTotal
    };
  }

  buildStandardApAgingJeDetailReport(request: Omit<ApAgingDetailBuildRequest, 'receiptsById'>): ApAgingDetailReportResult {
    const ownerStyle = this.buildOwnerApAgingDetailReport(request);
    return {
      ...ownerStyle,
      reportTitle: 'AP Aging Detail',
      rows: ownerStyle.rows.map(row => ({
        ...row,
        rowId: row.rowId.startsWith('owner-ap') ? row.rowId.replace('owner-ap', 'ap-je') : row.rowId
      }))
    };
  }

  buildApAgingReport(request: ApAgingReportBuildRequest): ApAgingReportResult {
    const asOfDate = request.asOfDate || this.utility.todayAsCalendarDateString();
    const bucketDefinitions = buildApAgingBucketDefinitions(
      request.intervalDays ?? 30,
      request.throughDays !== undefined ? request.throughDays : 90
    );
    const bucketIds = bucketDefinitions.map(bucket => bucket.id);
    const contactNameByContactId = request.contactNameByContactId || new Map<string, string>();
    const paymentTermsByContactId = request.paymentTermsByContactId || new Map<string, number | null>();
    const billDetails = this.buildStandardApAgingBillDetailsFromJournalLines(
      request.lines || [],
      asOfDate,
      request.propertyCodeByPropertyId,
      paymentTermsByContactId,
      contactNameByContactId,
      bucketDefinitions
    ).sort((a, b) => compareApAgingBillSortKeys(a, b));

    const vendorRows = sortApAgingVendorRows(
      this.buildApAgingVendorRows(billDetails, bucketIds),
      request.sortBy ?? 'default'
    );
    const totals = createEmptyApAgingBucketAmounts(bucketIds);
    billDetails.forEach(bill => {
      totals[bill.bucketId] = this.roundFinancialReportAmount((totals[bill.bucketId] || 0) + bill.balanceDue);
    });
    const grandTotal = bucketIds.reduce(
      (sum, bucketId) => this.roundFinancialReportAmount(sum + (totals[bucketId] || 0)),
      0
    );

    return {
      reportTitle: (request.reportTitle || '').trim() || 'A/P Aging Summary',
      periodLabel: `As of ${this.buildArAgingAsOfLabel(asOfDate)}`,
      entityLineLabel: this.buildReportEntityLine(request.companyName, request.officeName) || null,
      bucketColumns: bucketDefinitions.map(bucket => ({ id: bucket.id, label: bucket.label })),
      vendorRows,
      totals,
      grandTotal,
      billDetails
    };
  }

  buildOwnerApAgingPropertyFirstVendorRows(billDetails: ApAgingBillDetail[], bucketIds: ApAgingBucketId[]): ApAgingVendorRow[] {
    const rowsByProperty = new Map<string, ApAgingVendorRow>();
    billDetails.forEach(bill => {
      let row = rowsByProperty.get(bill.propertyKey);
      if (!row) {
        row = {
          vendorKey: bill.propertyKey,
          vendorLabel: bill.propertyLabel,
          vendorSortKey: (bill.propertyCode || bill.propertyLabel || bill.propertyKey).trim(),
          vendorId: bill.propertyId,
          bucketAmounts: createEmptyApAgingBucketAmounts(bucketIds),
          total: 0,
          propertyRows: [],
          bills: []
        };
        rowsByProperty.set(bill.propertyKey, row);
      }
      row.bucketAmounts[bill.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[bill.bucketId] || 0) + bill.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + bill.balanceDue);
      row.bills.push(bill);
    });

    rowsByProperty.forEach(row => {
      row.propertyRows = this.buildOwnerApAgingOwnerRows(row.bills, bucketIds);
    });

    return Array.from(rowsByProperty.values());
  }

  buildOwnerApAgingOwnerRows(bills: ApAgingBillDetail[], bucketIds: ApAgingBucketId[]): ApAgingPropertyRow[] {
    const rowsByOwner = new Map<string, ApAgingPropertyRow>();
    bills.forEach(bill => {
      let row = rowsByOwner.get(bill.vendorKey);
      if (!row) {
        row = {
          propertyKey: bill.vendorKey,
          propertyId: bill.vendorId,
          propertyLabel: bill.vendorLabel,
          propertyCode: null,
          bucketAmounts: createEmptyApAgingBucketAmounts(bucketIds),
          total: 0,
          bills: []
        };
        rowsByOwner.set(bill.vendorKey, row);
      }
      row.bucketAmounts[bill.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[bill.bucketId] || 0) + bill.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + bill.balanceDue);
      row.bills.push(bill);
    });

    return Array.from(rowsByOwner.values()).sort((a, b) =>
      a.propertyLabel.localeCompare(b.propertyLabel, undefined, { sensitivity: 'base' })
    );
  }

  buildOwnerApAgingOfficeRows(
    billDetails: ApAgingBillDetail[],
    bucketIds: ApAgingBucketId[],
    sortBy: ApAgingSortBy,
    officeNameByOfficeId: ReadonlyMap<number, string>
  ): ApAgingOfficeRow[] {
    const billsByOffice = new Map<number, ApAgingBillDetail[]>();
    (billDetails || []).forEach(bill => {
      const officeId = Number(bill.officeId) || 0;
      const bucket = billsByOffice.get(officeId) ?? [];
      bucket.push(bill);
      billsByOffice.set(officeId, bucket);
    });

    return Array.from(billsByOffice.entries())
      .map(([officeId, bills]) => {
        const vendorRows = sortApAgingVendorRows(
          this.buildOwnerApAgingPropertyFirstVendorRows(bills, bucketIds),
          sortBy
        );
        const bucketAmounts = createEmptyApAgingBucketAmounts(bucketIds);
        bills.forEach(bill => {
          bucketAmounts[bill.bucketId] = this.roundFinancialReportAmount((bucketAmounts[bill.bucketId] || 0) + bill.balanceDue);
        });
        const total = bucketIds.reduce(
          (sum, bucketId) => this.roundFinancialReportAmount(sum + (bucketAmounts[bucketId] || 0)),
          0
        );
        const officeName = (officeNameByOfficeId.get(officeId) || '').trim() || `Office ${officeId}`;

        return {
          officeId,
          officeName,
          officeKey: `office:${officeId}`,
          bucketAmounts,
          total,
          vendorRows
        };
      })
      .sort((left, right) => left.officeName.localeCompare(right.officeName, undefined, { sensitivity: 'base' }));
  }

  buildApAgingVendorRows(billDetails: ApAgingBillDetail[], bucketIds: ApAgingBucketId[]): ApAgingVendorRow[] {
    const rowsByVendor = new Map<string, ApAgingVendorRow>();
    billDetails.forEach(bill => {
      let row = rowsByVendor.get(bill.vendorKey);
      if (!row) {
        row = {
          vendorKey: bill.vendorKey,
          vendorLabel: bill.vendorLabel,
          vendorSortKey: bill.vendorSortKey,
          vendorId: bill.vendorId,
          bucketAmounts: createEmptyApAgingBucketAmounts(bucketIds),
          total: 0,
          propertyRows: [],
          bills: []
        };
        rowsByVendor.set(bill.vendorKey, row);
      }
      row.bucketAmounts[bill.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[bill.bucketId] || 0) + bill.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + bill.balanceDue);
      row.bills.push(bill);
    });

    rowsByVendor.forEach(row => {
      row.propertyRows = this.buildApAgingPropertyRows(row.bills, bucketIds);
    });

    return Array.from(rowsByVendor.values()).sort((a, b) => compareApAgingVendorSortKeys(a, b));
  }

  buildApAgingPropertyRows(bills: ApAgingBillDetail[], bucketIds: ApAgingBucketId[]): ApAgingPropertyRow[] {
    const rowsByProperty = new Map<string, ApAgingPropertyRow>();
    bills.forEach(bill => {
      let row = rowsByProperty.get(bill.propertyKey);
      if (!row) {
        row = {
          propertyKey: bill.propertyKey,
          propertyId: bill.propertyId,
          propertyLabel: bill.propertyLabel,
          propertyCode: bill.propertyCode,
          bucketAmounts: createEmptyApAgingBucketAmounts(bucketIds),
          total: 0,
          bills: []
        };
        rowsByProperty.set(bill.propertyKey, row);
      }
      row.bucketAmounts[bill.bucketId] = this.roundFinancialReportAmount((row.bucketAmounts[bill.bucketId] || 0) + bill.balanceDue);
      row.total = this.roundFinancialReportAmount(row.total + bill.balanceDue);
      row.bills.push(bill);
    });

    return Array.from(rowsByProperty.values()).sort((a, b) =>
      a.propertyLabel.localeCompare(b.propertyLabel, undefined, { numeric: true, sensitivity: 'base' })
    );
  }

  buildApAgingBillDetail(
    receipt: ReceiptResponse,
    asOfDate: string,
    propertyCodeByPropertyId: ReadonlyMap<string, string>,
    bucketDefinitions: ApAgingBucketDefinition[],
    contactNameByContactId: ReadonlyMap<string, string> = new Map<string, string>(),
    paymentTermsByContactId: ReadonlyMap<string, number | null> = new Map<string, number | null>()
  ): ApAgingBillDetail | null {
    if (!receipt.isActive) {
      return null;
    }

    const receiptDate = this.toDateOnlyJsonString(receipt.receiptDate);
    if (receiptDate && receiptDate > asOfDate) {
      return null;
    }

    const balanceDue = this.getApAgingBillBalanceDue(receipt, asOfDate);
    if (balanceDue <= 0.005) {
      return null;
    }

    const vendorId = (receipt.vendorId || '').trim() || null;
    const vendorLabel = (receipt.vendorName || '').trim()
      || (vendorId ? (contactNameByContactId.get(vendorId) || '').trim() : '')
      || 'Unknown Vendor';
    const vendorSortKey = vendorLabel;
    const vendorKey = `${vendorId || ''}|${vendorSortKey.toLowerCase()}`;
    const propertyId = (receipt.propertyIds?.[0] || '').trim() || null;
    const propertyCode = propertyId ? (propertyCodeByPropertyId.get(propertyId) || null) : null;
    const propertyKey = propertyId || 'no-property';
    const propertyLabel = propertyId ? (propertyCode || propertyId) : 'Company';
    const paymentTermsId = vendorId ? (paymentTermsByContactId.get(vendorId) ?? null) : null;
    const termsLabel = getTermType(paymentTermsId) || 'Due on receipt';
    const dueDate = this.toDateOnlyJsonString(receipt.dueDate)
      || this.addOwnerApAgingTermsToDate(receiptDate || asOfDate, paymentTermsId);
    const daysPastDue = this.getArAgingDaysPastDue(asOfDate, dueDate);

    return {
      receiptId: receipt.receiptId,
      receiptCode: receipt.receiptCode,
      vendorKey,
      vendorLabel,
      vendorSortKey,
      vendorId,
      propertyKey,
      propertyId,
      propertyLabel,
      propertyCode,
      receiptDate: receiptDate || asOfDate,
      dueDate,
      daysPastDue,
      balanceDue,
      bucketId: resolveApAgingBucketId(daysPastDue, bucketDefinitions),
      billNumber: receipt.billNumber?.trim() || null,
      termsLabel,
      officeId: receipt.officeId
    };
  }

  getApAgingBillBalanceDue(receipt: ReceiptResponse, asOfDate: string): number {
    const totalAmount = Number(receipt.amount || 0);
    const paidAmount = Number(receipt.paidAmount || 0);
    const paidDate = this.toDateOnlyJsonString(receipt.paidDate);
    const effectivePaidAmount = paidDate && paidDate > asOfDate ? 0 : paidAmount;
    return this.roundFinancialReportAmount(totalAmount - effectivePaidAmount);
  }

  mapApAgingReportToPrintableDocument(result: ApAgingReportResult): PrintableReportDocument {
    const bucketIds = (result.bucketColumns || []).map(column => column.id);
    const isPropertyOwnerLayout = result.layoutMode === 'propertyOwner';
    const columns: PrintableReportDocument['columns'] = isPropertyOwnerLayout
      ? [
        { label: 'Office / Property', align: 'left' },
        { label: 'Owner', align: 'left' },
        ...(result.bucketColumns || []).map(column => ({ label: column.label, align: 'right' as const })),
        { label: 'Total', align: 'right' }
      ]
      : [
        { label: 'Vendor', align: 'left' },
        ...(result.bucketColumns || []).map(column => ({ label: column.label, align: 'right' as const })),
        { label: 'Total', align: 'right' }
      ];
    const rows: PrintableReportRow[] = isPropertyOwnerLayout
      ? (result.officeRows || []).flatMap(officeRow => {
        const officeLine: PrintableReportRow = {
          kind: 'line',
          cells: [
            officeRow.officeName,
            '',
            ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(officeRow.bucketAmounts[bucketId])),
            this.formatter.currencyUsd(officeRow.total)
          ]
        };
        const propertyOwnerLines = (officeRow.vendorRows || []).flatMap(propertyRow =>
          (propertyRow.propertyRows || []).map(ownerRow => ({
            kind: 'line' as const,
            cells: [
              propertyRow.vendorLabel,
              ownerRow.propertyLabel,
              ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(ownerRow.bucketAmounts[bucketId])),
              this.formatter.currencyUsd(ownerRow.total)
            ]
          }))
        );
        return [officeLine, ...propertyOwnerLines];
      })
      : (result.vendorRows || []).map(vendor => ({
        kind: 'line',
        cells: [
          vendor.vendorLabel,
          ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(vendor.bucketAmounts[bucketId])),
          this.formatter.currencyUsd(vendor.total)
        ]
      }));

    rows.push({
      kind: 'total',
      cells: isPropertyOwnerLayout
        ? [
          'Total',
          '',
          ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(result.totals[bucketId])),
          this.formatter.currencyUsd(result.grandTotal)
        ]
        : [
          'Total',
          ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(result.totals[bucketId])),
          this.formatter.currencyUsd(result.grandTotal)
        ]
    });

    return {
      title: result.reportTitle,
      subtitleLines: [result.entityLineLabel, result.periodLabel].filter(line => !!line?.trim()),
      columns,
      rows
    };
  }

getApAgingBillPaidAmountForDetail(receipt: ReceiptResponse, asOfDate: string): number {
    const paidAmount = Number(receipt.paidAmount || 0);
    if (paidAmount <= 0.005) {
      return 0;
    }

    const paidDate = this.toDateOnlyJsonString(receipt.paidDate);
    if (paidDate && paidDate > asOfDate) {
      return 0;
    }

    return paidAmount;
  }
  //#endregion

  //#region Accounting Rent Roll Mapping
  mapRentRollRowsFromAgreements(
    propertyAgreements: RentRollPropertyAgreement[],
    dateRange: { startDate: string | null; endDate: string | null }
  ): RentRollRow[] {
    const range = this.resolveRentRollRange(dateRange);
    return (propertyAgreements || [])
      .flatMap(propertyAgreement => this.mapRentRollRowsFromAgreement(propertyAgreement, range.startDate, range.endDate))
      .sort((left, right) =>
        this.propertySortService.compare(left.propertyCode, right.propertyCode)
        || String(left.billDate || '').localeCompare(String(right.billDate || ''), undefined, { sensitivity: 'base' })
        || left.vendorName.localeCompare(right.vendorName, undefined, { sensitivity: 'base' })
        || left.terms.localeCompare(right.terms, undefined, { sensitivity: 'base' })
      );
  }

  mapRentRollRowsFromAgreement(propertyAgreement: RentRollPropertyAgreement, rangeStartDate: Date, rangeEndDate: Date): RentRollRow[] {
    const propertyId = String(propertyAgreement?.propertyId || '').trim();
    const propertyCode = String(propertyAgreement?.propertyCode || '').trim();
    const officeId = Number.isFinite(Number(propertyAgreement?.officeId)) ? Number(propertyAgreement?.officeId) : null;
    return (propertyAgreement?.agreementLines || [])
      .flatMap(line => this.mapRentRollRowsForLine(propertyId, propertyCode, officeId, line, rangeStartDate, rangeEndDate))
      .filter((line): line is RentRollRow => !!line);
  }

  mapRentRollRowsForLine(
    propertyId: string,
    propertyCode: string,
    officeId: number | null,
    line: PropertyAgreementLineResponse | null | undefined,
    rangeStartDate: Date,
    rangeEndDate: Date
  ): RentRollRow[] {
    const monthlyAmount = Number(line?.monthly || 0);
    const dailyAmount = Number(line?.daily || 0);
    const depositAmount = Number(line?.deposit || 0);
    const oneTimeAmount = Number(line?.oneTime || 0);
    const hasMonthlyAmount = Number.isFinite(monthlyAmount) && monthlyAmount > 0;
    const hasDailyAmount = Number.isFinite(dailyAmount) && dailyAmount > 0;
    const hasDepositAmount = Number.isFinite(depositAmount) && depositAmount > 0;
    const hasOneTimeAmount = Number.isFinite(oneTimeAmount) && oneTimeAmount > 0;
    const hasOneTimeCharges = hasDepositAmount || hasOneTimeAmount;
    if (!hasMonthlyAmount && !hasDailyAmount && !hasOneTimeCharges) {
      return [];
    }

    const startDateRaw = String(line?.startDate || '').trim() || null;
    const startDate = this.utility.parseDateOnlyStringToDate(startDateRaw) || null;
    const endDate = this.utility.parseDateOnlyStringToDate(line?.endDate) || null;

    // A daily rate is billed by calendar month: the start month on the start date, then the 1st of each month,
    // each for the days the line covers that month (e.g. 10/15-12/14 bills 10/15-10/31, 11/01-11/30, 12/01-12/14).
    if (!hasMonthlyAmount && hasDailyAmount) {
      return this.buildRentRollDailyBillDates(rangeStartDate, rangeEndDate, startDate, endDate)
        .map(billDate => this.mapRentRollRow(
          propertyId,
          propertyCode,
          officeId,
          line,
          billDate,
          0,
          dailyAmount,
          hasDepositAmount ? depositAmount : 0,
          hasOneTimeAmount ? oneTimeAmount : 0,
          startDate
        ))
        .filter((row): row is RentRollRow => !!row);
    }

    const billDayOfMonth = this.resolveRentRollBillDay(startDateRaw, startDate);
    const occurrences = this.buildRentRollOccurrenceDates(rangeStartDate, rangeEndDate, billDayOfMonth);

    return occurrences
      .filter(occurrenceDate => this.shouldIncludeRentRollOccurrence(occurrenceDate, startDate, endDate, hasOneTimeCharges))
      .map(occurrenceDate => this.mapRentRollRow(
        propertyId,
        propertyCode,
        officeId,
        line,
        occurrenceDate,
        hasMonthlyAmount ? monthlyAmount : 0,
        hasDailyAmount ? dailyAmount : 0,
        hasDepositAmount ? depositAmount : 0,
        hasOneTimeAmount ? oneTimeAmount : 0,
        startDate
      ))
      .filter((row): row is RentRollRow => !!row);
  }

  mapRentRollRow(
    propertyId: string,
    propertyCode: string,
    officeId: number | null,
    line: PropertyAgreementLineResponse | null | undefined,
    occurrenceDate: Date,
    monthlyAmount: number,
    dailyAmount: number,
    depositAmount: number,
    oneTimeAmount: number,
    startDate: Date | null
  ): RentRollRow | null {
    const daysInOccurrenceMonth = new Date(occurrenceDate.getFullYear(), occurrenceDate.getMonth() + 1, 0).getDate();
    const isRent = !!line?.isRent;
    const serviceDaysInOccurrenceMonth = this.getServiceDaysInOccurrenceMonth(occurrenceDate, startDate, this.utility.parseDateOnlyStringToDate(line?.endDate) || null);
    const recurringAmount = this.calculateRentRollRecurringAmount({
      isRent,
      monthlyAmount,
      dailyAmount,
      daysInOccurrenceMonth,
      serviceDaysInOccurrenceMonth,
      startDate,
      endDate: this.utility.parseDateOnlyStringToDate(line?.endDate) || null,
      occurrenceDate
    });
    const includeOneTimeCharges = this.isSameYearMonth(occurrenceDate, startDate);
    const occurrenceDepositAmount = includeOneTimeCharges ? depositAmount : 0;
    const occurrenceOneTimeAmount = includeOneTimeCharges ? oneTimeAmount : 0;
    const totalAmount = recurringAmount + occurrenceDepositAmount + occurrenceOneTimeAmount;
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return null;
    }

    return {
      propertyId,
      propertyCode,
      officeId,
      agreementLineId: line?.agreementLineId ?? null,
      billDate: this.utility.formatDateOnlyForApi(occurrenceDate),
      title: String(line?.title || '').trim(),
      vendorId: String(line?.vendorId || '').trim() || null,
      vendorName: String(line?.vendorName || '').trim(),
      bankCardId: Number(line?.bankCardId) > 0 ? Number(line.bankCardId) : null,
      terms: String(line?.terms || '').trim(),
      chartOfAccountId: Number.isFinite(Number(line?.chartOfAccountId)) && Number(line?.chartOfAccountId) > 0
        ? Number(line?.chartOfAccountId)
        : null,
      startDate: line?.startDate ?? null,
      endDate: line?.endDate ?? null,
      depositAmount: occurrenceDepositAmount,
      oneTimeAmount: occurrenceOneTimeAmount,
      monthlyAmount: Number.isFinite(monthlyAmount) && monthlyAmount > 0 ? monthlyAmount : 0,
      dailyAmount: Number.isFinite(dailyAmount) && dailyAmount > 0 ? dailyAmount : 0,
      totalAmount: this.roundFinancialReportAmount(totalAmount),
      currencyId: Number(line?.currencyId ?? Currency.Usd),
      isRent,
      receiptTypeId: Number(line?.receiptTypeId ?? ReceiptType.Company),
      notes: String(line?.notes || '').trim()
    };
  }

  calculateRentRollRecurringAmount(args: {
    isRent: boolean;
    monthlyAmount: number;
    dailyAmount: number;
    daysInOccurrenceMonth: number;
    serviceDaysInOccurrenceMonth: number;
    startDate: Date | null;
    endDate: Date | null;
    occurrenceDate: Date;
  }): number {
    const {
      isRent,
      monthlyAmount,
      dailyAmount,
      serviceDaysInOccurrenceMonth,
      startDate,
      endDate,
      occurrenceDate
    } = args;

    if (monthlyAmount > 0) {
      if (!isRent) {
        return monthlyAmount;
      }
      const monthStart = this.getMonthStart(occurrenceDate);
      const monthEnd = this.getMonthEnd(occurrenceDate);
      const isFullMonthService = (!startDate || startDate.getTime() <= monthStart.getTime())
        && (!endDate || endDate.getTime() >= monthEnd.getTime());
      if (isFullMonthService) {
        return monthlyAmount;
      }
      if (serviceDaysInOccurrenceMonth <= 0) {
        return 0;
      }
      return monthlyAmount * (serviceDaysInOccurrenceMonth / 30);
    }

    if (dailyAmount > 0) {
      // Billed for the days the line covers in the month (start and end day included), rent or not.
      return dailyAmount * Math.max(serviceDaysInOccurrenceMonth, 0);
    }

    return 0;
  }

  getMonthStart(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  getMonthEnd(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
  }

  getServiceDaysInOccurrenceMonth(occurrenceDate: Date, startDate: Date | null, endDate: Date | null): number {
    const monthStart = this.getMonthStart(occurrenceDate);
    const monthEnd = this.getMonthEnd(occurrenceDate);
    const effectiveStart = startDate && startDate.getTime() > monthStart.getTime() ? startDate : monthStart;
    const effectiveEnd = endDate && endDate.getTime() < monthEnd.getTime() ? endDate : monthEnd;
    if (effectiveEnd.getTime() < effectiveStart.getTime()) {
      return 0;
    }
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.floor((effectiveEnd.getTime() - effectiveStart.getTime()) / msPerDay) + 1;
  }

  resolveRentRollRange(dateRange: { startDate: string | null; endDate: string | null }): { startDate: Date; endDate: Date } {
    const now = new Date();
    const fallbackStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const fallbackEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const parsedStart = this.utility.parseDateOnlyStringToDate(dateRange?.startDate) || fallbackStart;
    const parsedEnd = this.utility.parseDateOnlyStringToDate(dateRange?.endDate) || parsedStart || fallbackEnd;
    const startDate = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate());
    const endDate = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate());
    if (startDate.getTime() <= endDate.getTime()) {
      return { startDate, endDate };
    }
    return { startDate: endDate, endDate: startDate };
  }

  resolveRentRollBillDay(startDateRaw: string | null, startDate: Date | null): number {
    const dayFromString = this.extractDayOfMonthFromCalendarString(startDateRaw);
    const dayOfMonth = dayFromString ?? startDate?.getDate() ?? 1;
    if (!Number.isFinite(dayOfMonth) || dayOfMonth < 1) {
      return 1;
    }
    if (dayOfMonth > 31) {
      return 31;
    }
    return dayOfMonth;
  }

  extractDayOfMonthFromCalendarString(value: string | null): number | null {
    const raw = String(value || '').trim();
    if (!raw) {
      return null;
    }
    const datePart = raw.split('T')[0]?.split(' ')[0] ?? '';
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    if (isoMatch) {
      const day = Number(isoMatch[3]);
      return Number.isFinite(day) && day >= 1 && day <= 31 ? day : null;
    }
    const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(datePart);
    if (usMatch) {
      const day = Number(usMatch[2]);
      return Number.isFinite(day) && day >= 1 && day <= 31 ? day : null;
    }
    return null;
  }

  /**
   * Bill dates for a daily-rate line: one per calendar month in the range that the line covers. The start month bills
   * on the start date; every later month bills on the 1st.
   */
  buildRentRollDailyBillDates(rangeStartDate: Date, rangeEndDate: Date, startDate: Date | null, endDate: Date | null): Date[] {
    const dates: Date[] = [];
    let month = new Date(rangeStartDate.getFullYear(), rangeStartDate.getMonth(), 1);
    const lastMonth = new Date(rangeEndDate.getFullYear(), rangeEndDate.getMonth(), 1);
    while (month.getTime() <= lastMonth.getTime()) {
      const monthEnd = this.getMonthEnd(month);
      const coversMonth = (!startDate || startDate.getTime() <= monthEnd.getTime())
        && (!endDate || endDate.getTime() >= month.getTime());
      if (coversMonth) {
        dates.push(startDate && this.isSameYearMonth(month, startDate) ? new Date(startDate.getTime()) : new Date(month.getTime()));
      }
      month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    }
    return dates;
  }

  buildRentRollOccurrenceDates(rangeStartDate: Date, rangeEndDate: Date, billDayOfMonth: number): Date[] {
    const dates: Date[] = [];
    let year = rangeStartDate.getFullYear();
    let month = rangeStartDate.getMonth();
    const endYear = rangeEndDate.getFullYear();
    const endMonth = rangeEndDate.getMonth();

    while (year < endYear || (year === endYear && month <= endMonth)) {
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const day = Math.min(billDayOfMonth, daysInMonth);
      dates.push(new Date(year, month, day));
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }

    return dates;
  }

  shouldIncludeRentRollOccurrence(
    occurrenceDate: Date,
    startDate: Date | null,
    endDate: Date | null,
    hasOneTimeCharges: boolean
  ): boolean {
    if (startDate && occurrenceDate.getTime() < startDate.getTime()) {
      return false;
    }
    if (endDate && occurrenceDate.getTime() > endDate.getTime()) {
      return false;
    }
    if (hasOneTimeCharges && !this.isSameYearMonth(occurrenceDate, startDate)) {
      return false;
    }
    return true;
  }

  isSameYearMonth(left: Date | null, right: Date | null): boolean {
    if (!left || !right) {
      return false;
    }
    return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
  }

  sumRentRollTotal(rows: RentRollRow[]): number {
    return (rows || []).reduce((sum, row) => this.roundFinancialReportAmount(sum + Number(row?.totalAmount || 0)), 0);
  }
  //#endregion

  //#region Report-Entity-Line
  /** Report header line: organization then office. An organization marked Single Office shows the organization alone. */
  buildReportEntityLine(companyName: string | null | undefined, officeName: string | null | undefined): string {
    const company = (companyName || '').trim();
    const office = (officeName || '').trim();
    if (company && this.isSingleOfficeOrganization(company)) {
      return company;
    }

    return [company, office].filter(label => !!label).join(' ');
  }

  /** True when the organization with this name is marked Single Office. */
  isSingleOfficeOrganization(companyName: string): boolean {
    return this.organizationListService.getOrganizationsValue().some(organization => organization.singleOffice && (organization.name || '').trim() === companyName);
  }
  //#endregion

  //#region Reconcile-Account-Report
  buildReconcileAccountReport(request: ReconcileAccountReportBuildRequest): ReconcileAccountReportResult {
    const statementDate = String(request.statementDate || '').trim();
    const accountNo = String(request.account?.accountNo || '').trim();
    const accountName = String(request.account?.name || '').trim();
    const accountLabel = accountNo && accountName ? `${accountNo} · ${accountName}` : accountNo || accountName;
    const periodEndingLabel = statementDate ? this.formatter.formatDateString(statementDate) : '';
    const entityLine = this.buildReportEntityLine(request.companyName, request.officeName);
    const periodLine = periodEndingLabel
      ? `${accountLabel}, Period Ending ${periodEndingLabel}`
      : accountLabel;
    const reportTitle = request.view === 'detail' ? 'Reconciliation Detail' : 'Reconciliation Summary';

    const periodStartDate = String(request.periodStartDate || '').trim();
    const eligibleLines = (request.lines ?? [])
      .filter(line => {
        const transactionDate = String(line.transactionDate || '').trim();
        if (periodStartDate && transactionDate && transactionDate < periodStartDate) {
          return false;
        }
        return !statementDate || !transactionDate || transactionDate <= statementDate;
      })
      .map(line => ({
        line,
        amount: this.getReconcileAccountLineAmount(line),
        isCleared: this.isReconcileReportLineCleared(line)
      }));

    const compareReconcileLines = (
      left: { line: JournalEntryLineSearchResponse },
      right: { line: JournalEntryLineSearchResponse }
    ): number => {
      const leftDate = String(left.line.transactionDate || '').trim();
      const rightDate = String(right.line.transactionDate || '').trim();
      if (leftDate !== rightDate) {
        return leftDate.localeCompare(rightDate);
      }

      return String(left.line.journalEntryCode || '').localeCompare(String(right.line.journalEntryCode || ''));
    };

    const clearedLines = eligibleLines.filter(item => item.isCleared).sort(compareReconcileLines);
    const unclearedLines = eligibleLines.filter(item => !item.isCleared).sort(compareReconcileLines);

    const clearedPayments = clearedLines.filter(item => item.amount < 0);
    const clearedDeposits = clearedLines.filter(item => item.amount > 0);
    const unclearedPayments = unclearedLines.filter(item => item.amount < 0);
    const unclearedDeposits = unclearedLines.filter(item => item.amount > 0);

    const sumAmounts = (items: { amount: number }[]): number =>
      this.roundFinancialReportAmount(items.reduce((sum, item) => sum + Number(item.amount || 0), 0));

    const clearedPaymentsTotal = sumAmounts(clearedPayments);
    const clearedDepositsTotal = sumAmounts(clearedDeposits);
    const totalClearedTransactions = this.roundFinancialReportAmount(clearedPaymentsTotal + clearedDepositsTotal);
    const beginningBalance = this.roundFinancialReportAmount(Number(request.beginningBalance || 0));
    const clearedBalance = this.roundFinancialReportAmount(beginningBalance + totalClearedTransactions);

    const unclearedPaymentsTotal = sumAmounts(unclearedPayments);
    const unclearedDepositsTotal = sumAmounts(unclearedDeposits);
    const totalUnclearedTransactions = this.roundFinancialReportAmount(unclearedPaymentsTotal + unclearedDepositsTotal);
    const registerBalance = this.roundFinancialReportAmount(clearedBalance + totalUnclearedTransactions);
    const endingBalance = this.roundFinancialReportAmount(Number(request.endingBalance ?? registerBalance));

    const registerBalanceLabel = periodEndingLabel
      ? `Register Balance as of ${periodEndingLabel}`
      : 'Register Balance';

    const rows: ReconcileAccountReportRow[] = [];
    if (request.view === 'detail') {
      rows.push({
        rowId: 'detail-columns',
        rowKind: 'columnHeader',
        label: 'Type',
        type: 'Date',
        date: 'Num',
        num: 'Name',
        name: 'Clr',
        clr: 'Amount',
        amount: null,
        balance: null
      });
    }

    rows.push({
      rowId: 'beginning-balance',
      rowKind: 'beginning',
      label: 'Beginning Balance',
      balance: beginningBalance,
      amount: request.view === 'detail' ? null : beginningBalance
    });

    rows.push({
      rowId: 'section-cleared',
      rowKind: 'section',
      label: 'Cleared Transactions',
      depth: 0
    });

    let clearedRunningBalance = beginningBalance;

    clearedRunningBalance = this.appendReconcileAccountSubsectionRows(rows, {
      view: request.view,
      sectionKey: 'cleared-deposits',
      subsectionLabel: `Deposits and Credits - ${clearedDeposits.length} items`,
      lines: clearedDeposits,
      totalLabel: 'Total Deposits and Credits',
      includeRunningBalance: true,
      startingBalance: clearedRunningBalance
    });

    this.appendReconcileAccountSubsectionRows(rows, {
      view: request.view,
      sectionKey: 'cleared-payments',
      subsectionLabel: `Checks and Payments - ${clearedPayments.length} items`,
      lines: clearedPayments,
      totalLabel: 'Total Checks and Payments',
      includeRunningBalance: true,
      startingBalance: clearedRunningBalance
    });

    rows.push({
      rowId: 'total-cleared-transactions',
      rowKind: 'total',
      label: 'Total Cleared Transactions',
      amount: totalClearedTransactions,
      balance: request.view === 'detail' ? totalClearedTransactions : null,
      depth: 0
    });

    rows.push({
      rowId: 'cleared-balance',
      rowKind: 'summary',
      label: 'Cleared Balance',
      amount: request.view === 'detail' ? totalClearedTransactions : clearedBalance,
      balance: clearedBalance,
      depth: 0
    });

    rows.push({
      rowId: 'section-uncleared',
      rowKind: 'section',
      label: 'Uncleared Transactions',
      depth: 0
    });

    let unclearedRunningBalance = clearedBalance;

    if (unclearedDeposits.length > 0) {
      unclearedRunningBalance = this.appendReconcileAccountSubsectionRows(rows, {
        view: request.view,
        sectionKey: 'uncleared-deposits',
        subsectionLabel: `Deposits and Credits - ${unclearedDeposits.length} items`,
        lines: unclearedDeposits,
        totalLabel: 'Total Deposits and Credits',
        includeRunningBalance: true,
        startingBalance: unclearedRunningBalance
      });
    }

    if (unclearedPayments.length > 0) {
      this.appendReconcileAccountSubsectionRows(rows, {
        view: request.view,
        sectionKey: 'uncleared-payments',
        subsectionLabel: `Checks and Payments - ${unclearedPayments.length} items`,
        lines: unclearedPayments,
        totalLabel: 'Total Checks and Payments',
        includeRunningBalance: true,
        startingBalance: unclearedRunningBalance
      });
    }

    rows.push({
      rowId: 'total-uncleared-transactions',
      rowKind: 'total',
      label: 'Total Uncleared Transactions',
      amount: totalUnclearedTransactions,
      balance: request.view === 'detail' ? totalUnclearedTransactions : null,
      depth: 0
    });

    rows.push({
      rowId: 'register-balance',
      rowKind: 'summary',
      label: registerBalanceLabel,
      amount: request.view === 'detail'
        ? this.roundFinancialReportAmount(totalClearedTransactions + totalUnclearedTransactions)
        : registerBalance,
      balance: registerBalance,
      depth: 0
    });

    rows.push({
      rowId: 'ending-balance',
      rowKind: 'ending',
      label: 'Ending Balance',
      amount: request.view === 'detail'
        ? this.roundFinancialReportAmount(totalClearedTransactions + totalUnclearedTransactions)
        : endingBalance,
      balance: endingBalance,
      depth: 0
    });

    return {
      reportTitle,
      entityLine,
      periodLine,
      view: request.view,
      rows
    };
  }

appendReconcileAccountSubsectionRows(
    rows: ReconcileAccountReportRow[],
    params: {
      view: ReconcileAccountReportView;
      sectionKey: string;
      subsectionLabel: string;
      lines: { line: JournalEntryLineSearchResponse; amount: number; isCleared: boolean }[];
      totalLabel: string;
      includeRunningBalance: boolean;
      startingBalance?: number;
    }
  ): number {
    const startingBalance = this.roundFinancialReportAmount(Number(params.startingBalance ?? 0));

    if (params.lines.length === 0) {
      return startingBalance;
    }

    const subsectionTotal = this.roundFinancialReportAmount(
      params.lines.reduce((sum, item) => sum + Number(item.amount || 0), 0)
    );

    if (params.view === 'summary') {
      rows.push({
        rowId: `${params.sectionKey}-summary`,
        rowKind: 'subsection',
        label: params.subsectionLabel,
        amount: subsectionTotal,
        depth: 1
      });
      return startingBalance;
    }

    rows.push({
      rowId: `${params.sectionKey}-header`,
      rowKind: 'subsection',
      label: params.subsectionLabel,
      depth: 1
    });

    let runningBalance = startingBalance;
    params.lines.forEach((item, index) => {
      runningBalance = this.roundFinancialReportAmount(runningBalance + item.amount);
      const line = item.line;
      rows.push({
        rowId: `${params.sectionKey}-line-${line.journalEntryLineId || index}`,
        rowKind: 'line',
        type: getSourceTypeLabel(line.sourceTypeId, SourceTypeLabels),
        date: this.formatter.formatDateString(String(line.transactionDate || '')),
        num: this.resolveJournalEntryLineSourceDisplay(line),
        name: String(line.contactName || '').trim(),
        clr: item.isCleared ? 'X' : '',
        amount: item.amount,
        balance: params.includeRunningBalance ? runningBalance : null,
        depth: 2
      });
    });

    rows.push({
      rowId: `${params.sectionKey}-total`,
      rowKind: 'total',
      label: params.totalLabel,
      amount: subsectionTotal,
      balance: params.includeRunningBalance ? runningBalance : null,
      depth: 1
    });

    return runningBalance;
  }

getReconcileAccountLineAmount(line: JournalEntryLineSearchResponse): number {
    const debit = Number(line.debit || 0);
    const credit = Number(line.credit || 0);
    if (debit > 0) {
      return this.roundFinancialReportAmount(debit);
    }
    if (credit > 0) {
      return this.roundFinancialReportAmount(-credit);
    }
    return 0;
  }

isReconcileReportLineCleared(line: JournalEntryLineSearchResponse): boolean {
    if (line.clearedOn) {
      return true;
    }
    return line.isCleared === true;
  }

  mapReconcileAccountReportToPrintableDocument(result: ReconcileAccountReportResult): PrintableReportDocument {
    const subtitleLines = [result.entityLine, result.periodLine].filter(line => !!line?.trim());
    if (result.view === 'detail') {
      return {
        title: result.reportTitle,
        subtitleLines,
        columns: [
          { label: 'Type', align: 'left' },
          { label: 'Date', align: 'left' },
          { label: 'Num', align: 'left' },
          { label: 'Name', align: 'left' },
          { label: 'Clr', align: 'center' },
          { label: 'Amount', align: 'right' },
          { label: 'Balance', align: 'right' }
        ],
        rows: (result.rows || [])
          .filter(row => row.rowKind !== 'columnHeader')
          .map(row => this.mapReconcileAccountDetailPrintableRow(row))
      };
    }

    return {
      title: result.reportTitle,
      subtitleLines,
      columns: [
        { label: '', align: 'left' },
        { label: 'Amount', align: 'right' }
      ],
      rows: (result.rows || []).map(row => this.mapReconcileAccountSummaryPrintableRow(row))
    };
  }

mapReconcileAccountSummaryPrintableRow(row: ReconcileAccountReportRow): PrintableReportRow {
    const kind = this.mapReconcileAccountPrintableRowKind(row.rowKind);
    const amountDisplay = this.formatReconcileAccountSummaryPrintableAmount(row);
    return {
      kind,
      cells: [row.label || '', amountDisplay],
      indent: row.depth
    };
  }

mapReconcileAccountDetailPrintableRow(row: ReconcileAccountReportRow): PrintableReportRow {
    const kind = this.mapReconcileAccountPrintableRowKind(row.rowKind);
    if (row.rowKind === 'line') {
      return {
        kind,
        cells: [
          row.type || '',
          row.date || '',
          row.num || '',
          row.name || '',
          row.clr || '',
          this.formatReconcileAccountPrintableAmount(row.amount),
          this.formatReconcileAccountPrintableAmount(row.balance)
        ]
      };
    }

    return {
      kind,
      cells: [
        row.label || '',
        '',
        '',
        '',
        '',
        this.formatReconcileAccountPrintableAmount(row.amount),
        this.formatReconcileAccountPrintableAmount(row.balance)
      ],
      indent: row.depth
    };
  }

mapReconcileAccountPrintableRowKind(
    rowKind: ReconcileAccountReportRow['rowKind']
  ): PrintableReportRowKind {
    if (rowKind === 'section') {
      return 'section';
    }
    if (rowKind === 'subsection') {
      return 'subsection';
    }
    if (rowKind === 'line') {
      return 'line';
    }
    if (rowKind === 'total' || rowKind === 'beginning' || rowKind === 'ending') {
      return rowKind === 'beginning' ? 'summary' : 'total';
    }
    return 'summary';
  }

formatReconcileAccountSummaryPrintableAmount(row: ReconcileAccountReportRow): string {
    if (row.amount != null && Number.isFinite(row.amount)) {
      return this.formatter.currencyUsd(row.amount);
    }
    if (row.balance != null && Number.isFinite(row.balance)) {
      return this.formatter.currencyUsd(row.balance);
    }
    return '';
  }

formatReconcileAccountPrintableAmount(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) {
      return '';
    }
    return this.formatter.currencyUsd(value);
  }

  mapFinancialReportToPrintableDocument(result: FinancialReportResult, entityLine: string): PrintableReportDocument {
    const amountColumnIds = this.getFinancialReportPrintableAmountColumnIds(result);
    const columns: PrintableReportDocument['columns'] = [
      { label: '', align: 'left' },
      ...amountColumnIds.map(columnId => ({
        label: this.getFinancialReportPrintableColumnLabel(result, columnId),
        align: 'right' as const
      }))
    ];
    const rows: PrintableReportRow[] = [];
    (result.sections || []).forEach(section => this.appendFinancialReportPrintableRows(section, amountColumnIds, rows));

    return {
      title: result.reportTitle,
      subtitleLines: [entityLine, result.periodLabel].filter(line => !!line?.trim()),
      columns,
      rows
    };
  }

  mapArAgingReportToPrintableDocument(result: ArAgingReportResult): PrintableReportDocument {
    const bucketIds = (result.bucketColumns || []).map(column => column.id);
    const columns: PrintableReportDocument['columns'] = [
      { label: 'Customer', align: 'left' },
      ...(result.bucketColumns || []).map(column => ({ label: column.label, align: 'right' as const })),
      { label: 'Total', align: 'right' }
    ];
    const rows: PrintableReportRow[] = (result.customerRows || []).map(customer => ({
      kind: 'line',
      cells: [
        customer.customerLabel,
        ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(customer.bucketAmounts[bucketId])),
        this.formatter.currencyUsd(customer.total)
      ]
    }));

    rows.push({
      kind: 'total',
      cells: [
        'Total',
        ...bucketIds.map(bucketId => this.formatArAgingPrintableBucketAmount(result.totals[bucketId])),
        this.formatter.currencyUsd(result.grandTotal)
      ]
    });

    return {
      title: result.reportTitle,
      subtitleLines: [result.entityLineLabel, result.periodLabel].filter(line => !!line?.trim()),
      columns,
      rows
    };
  }

getFinancialReportPrintableAmountColumnIds(result: FinancialReportResult): string[] {
    const columnIds = (result.columns || []).map(column => column.columnId);
    if (result.showTotalColumn) {
      columnIds.push(FINANCIAL_REPORT_TOTAL_COLUMN_ID);
    }
    return columnIds;
  }

getFinancialReportPrintableColumnLabel(result: FinancialReportResult, columnId: string): string {
    if (columnId === FINANCIAL_REPORT_TOTAL_COLUMN_ID) {
      return 'Total';
    }
    return result.columns.find(column => column.columnId === columnId)?.label || columnId;
  }

appendFinancialReportPrintableRows(
    node: FinancialReportTreeNode,
    amountColumnIds: string[],
    rows: PrintableReportRow[]
  ): void {
    const hasChildren = node.childNodes.length > 0;
    const hideSectionAmounts = hasChildren && node.rowKind === 'section';
    rows.push({
      kind: this.mapFinancialReportPrintableRowKind(node.rowKind, node.depth),
      cells: [
        node.label,
        ...amountColumnIds.map(columnId => hideSectionAmounts
          ? ''
          : this.formatFinancialReportPrintableAmount(node.columnAmounts[columnId]))
      ],
      indent: node.depth
    });

    node.childNodes.forEach(childNode => this.appendFinancialReportPrintableRows(childNode, amountColumnIds, rows));
  }

mapFinancialReportPrintableRowKind(
    rowKind: FinancialReportTreeNode['rowKind'],
    depth: number
  ): PrintableReportRowKind {
    if (rowKind === 'section') {
      return depth > 0 ? 'subsection' : 'section';
    }
    if (rowKind === 'account') {
      return 'line';
    }
    if (rowKind === 'total') {
      return 'total';
    }
    return 'summary';
  }

formatFinancialReportPrintableAmount(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) {
      return '';
    }
    return this.formatter.currencyUsd(value);
  }

formatArAgingPrintableBucketAmount(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value) || Math.abs(value) <= 0.005) {
      return '';
    }
    return this.formatter.currencyUsd(value);
  }
  //#endregion

  //#region Helper/Format Functions
  toDateOnlyJsonString(value: unknown): string | null {
    return this.utility.toDateOnlyJsonString(value);
  }

  toBooleanValue(value: unknown): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value === 1;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'y') {
        return true;
      }
      if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'n') {
        return false;
      }
    }
    return false;
  }

  isViewableInBrowser(contentType: string, fileExtension: string): boolean {
    if (!contentType && !fileExtension) {
      return false;
    }

    const ext = fileExtension?.toLowerCase() || '';
    const mimeType = contentType?.toLowerCase() || '';

    // PDFs - always viewable
    if (mimeType === 'application/pdf' || ext === 'pdf') {
      return true;
    }

    // Images - viewable
    if (mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
      return true;
    }

    // HTML - viewable
    if (mimeType === 'text/html' || ext === 'html' || ext === 'htm') {
      return true;
    }

    // Text files - viewable
    if (mimeType.startsWith('text/') || ext === 'txt') {
      return true;
    }

    // Office documents and other binary formats - not viewable in browser
    return false;
  }

  toBooleanFlag(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true';
  }
  //#endregion

  //#region Number Reports
  /** Number transaction (card or ACH) to its report row, with the RentAll payment recorded for it. */
  mapPaymentGatewayTransactionReportRow(raw: PaymentGatewayTransactionReportRowResponse): PaymentGatewayTransactionReportDisplayRow {
    const amountValue = Number(raw.amount) || 0;
    const surchargeValue = Number(raw.surcharge) || 0;
    const accountType = this.mapNumberAccountType(raw.cardType);
    const last4 = (raw.accountLast4 || '').trim();
    const hasPayment = !!raw.paymentId;
    const paymentDeleted = hasPayment && raw.paymentIsActive === false;
    return {
      txId: String(raw.txId ?? ''),
      kind: raw.kind || '',
      txType: raw.txType || '',
      txStatus: raw.status || '',
      txStatusTextColor: getNumberTransactionStatusColor(raw.status),
      createdOn: this.formatter.formatDateTimeOffsetAsDateTime(raw.createdOn),
      settledOn: this.formatter.formatDateTimeOffsetAsDateOnly(raw.settledOn),
      amount: '$' + this.formatter.currency(amountValue),
      amountValue,
      surcharge: surchargeValue ? '$' + this.formatter.currency(surchargeValue) : '',
      surchargeValue,
      accountHolder: raw.accountHolder || '',
      account: [accountType, last4 ? `\u2022${last4}` : ''].filter(part => !!part).join(' '),
      approvalCode: raw.approvalCode || '',
      batchNo: raw.batchNo > 0 ? String(raw.batchNo) : '',
      returnReason: raw.returnReason || '',
      returnStatus: raw.resolvedOn ? 'Resolved' : 'Unresolved',
      returnStatusTextColor: NumberAchReturnStatusLegend[raw.resolvedOn ? 1 : 0].color,
      resolvedOn: this.formatter.formatDateTimeOffsetAsDateOnly(raw.resolvedOn),
      paymentCode: !hasPayment ? 'Not in RentAll' : paymentDeleted ? `${raw.paymentCode} (deleted)` : (raw.paymentCode || ''),
      paymentDate: raw.paymentDate ? this.formatter.formatDateString(raw.paymentDate) : '',
      invoiceCodes: raw.invoiceCodes || '',
      needsAttention: !hasPayment || paymentDeleted
    };
  }

  /** Number settlement batch to its report row. */
  mapPaymentGatewaySettlementReportRow(raw: PaymentGatewaySettlementReportRowResponse): PaymentGatewaySettlementReportDisplayRow {
    const amountValue = Number(raw.amount) || 0;
    // Number's batch code: "A" is approved (settled); anything else did not settle.
    const approved = (raw.code || '').trim().toUpperCase() === 'A';
    return {
      batchNo: String(raw.batchNo ?? ''),
      createdOn: this.formatter.formatDateTimeOffsetAsDateTime(raw.createdOn),
      finishedOn: this.formatter.formatDateTimeOffsetAsDateTime(raw.finishedOn),
      records: String(raw.records ?? 0),
      amount: '$' + this.formatter.currency(amountValue),
      amountValue,
      batchStatus: approved ? 'Approved' : 'Failed',
      batchStatusTextColor: NumberSettlementStatusLegend[approved ? 0 : 1].color,
      settleResponse: raw.settleResponse || ''
    };
  }

  /** Number's card type codes (VI, MC...) and ACH account types (PersonalChecking...) as staff read them. */
  mapNumberAccountType(value: string | null | undefined): string {
    const code = (value || '').trim();
    const cards: Record<string, string> = { VI: 'Visa', MC: 'Mastercard', AX: 'Amex', AM: 'Amex', DS: 'Discover', DI: 'Discover', DC: 'Diners' };
    return cards[code.toUpperCase()] ?? code.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  //#endregion

  //#region Number Message Log Mapping
  /** A Number Message Log row as email-ready text: what the View dialog shows and Copy puts on the clipboard. */
  mapNumberMessageLogToViewText(row: NumberMessageLogResponse): string {
    const time = this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || row.createdOn;
    return [
      row.action,
      `Time: ${time}`,
      `${row.method} ${row.url}`.trim(),
      '',
      'Request:',
      this.mapNumberLogBodyToPrettyText(row.request),
      `Status: ${row.statusCode ?? ''}   ElapsedMs: ${row.elapsedMs ?? ''}`,
      '',
      'Response:',
      this.mapNumberLogBodyToPrettyText(row.response)
    ].join('\n');
  }

  /** A Number error from the Accounting Error log as email-ready text: the error, then the request and the response. */
  mapAccountingErrorLogToNumberViewText(row: AccountingErrorLogResponse): string {
    const time = this.formatter.formatDateTimeOffsetAsDateTime(row.createdOn) || row.createdOn;
    return [
      row.trigger,
      `Time: ${time}`,
      `Error: ${row.message}`,
      '',
      'Request:',
      this.mapNumberLogBodyToPrettyText(row.request),
      '',
      'Response:',
      this.mapNumberLogBodyToPrettyText(row.response)
    ].join('\n');
  }

  mapNumberLogBodyToPrettyText(body: string | null): string {
    if (!body) {
      return '(none)';
    }
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  }
  //#endregion
}
