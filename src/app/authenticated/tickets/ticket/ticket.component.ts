import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY, Subject, catchError, concatMap, defer, finalize, firstValueFrom, take, takeUntil, tap } from 'rxjs';
import { CommonMessage, CommonTimeouts } from '../../../enums/common-message-enum';
import { PartialResultToast } from '../../../services/single-error-toastr.service';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { ImageOptimizationFailedError, UtilityService } from '../../../services/utility.service';
import { AgentResponse, filterAgentsByOffice } from '../../organizations/models/agent.model';
import { OfficeResponse } from '../../organizations/models/office.model';
import { AgentService } from '../../organizations/services/agent.service';
import { OfficeService } from '../../organizations/services/office.service';
import { TerminologyService } from '../../organizations/services/terminology.service';
import { AddAlertDialogComponent } from '../../shared/modals/add-alert-dialog/add-alert-dialog.component';
import { AddAlertDialogData } from '../../shared/models/dialog.model';
import { GenericModalComponent } from '../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../shared/modals/generic/models/generic-modal-data';
import { PropertyListResponse, PropertyResponse } from '../../properties/models/property.model';
import { PropertyService } from '../../properties/services/property.service';
import { ReservationResponse } from '../../reservations/models/reservation-model';
import { ReservationService } from '../../reservations/services/reservation.service';
import { canBeAssignedTicket, hasCompanyRole } from '../../shared/access/role-access';
import { ReceiptService } from '../../maintenance/services/receipt.service';
import { UserResponse } from '../../users/models/user.model';
import { UserService } from '../../users/services/user.service';
import { FormatterService } from '../../../services/formatter-service';
import { ReceiptResponse } from '../../maintenance/models/receipt.model';
import { WorkOrderResponse } from '../../maintenance/models/work-order.model';
import { WorkOrderService } from '../../maintenance/services/work-order.service';
import { TicketStateType, getTicketStateTypes } from '../models/ticket-enum';
import { TicketNoteRequest, TicketResponse, TicketRequest } from '../models/ticket-models';
import { TicketService } from '../services/ticket.service';
import { TicketPrintService } from '../services/ticket-print.service';
import { TicketReceiptDialogComponent } from './ticket-receipt-dialog.component';
import { TicketWorkOrderDialogComponent } from './ticket-work-order-dialog.component';
import { PropertySortService } from '../../properties/services/property-sort.service';

@Component({
  standalone: true,
  selector: 'app-ticket',
  imports: [CommonModule, MaterialModule, FormsModule, ReactiveFormsModule],
  templateUrl: './ticket.component.html',
  styleUrl: './ticket.component.scss'
})
export class TicketComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {
  @Input() id: string | number | null = null;
  @Input() embeddedInSettings: boolean = false;
  @Input() selectedPropertyIdFromShell: string | null = null;
  @Input() selectedOfficeIdFromShell: number | null = null;
  @Input() selectedReservationIdFromShell: string | null = null;
  @Input() defaultIsForRentAll = false;
  @Output() backEvent = new EventEmitter<void>();
  @Output() savedEvent = new EventEmitter<void>();
  @Output() propertySelectionChange = new EventEmitter<{ propertyId: string | null; officeId: number | null; reservationId: string | null }>();
  @Output() officeSelectionInvalidOnSave = new EventEmitter<void>();
  @ViewChild('descriptionEditor') set descriptionEditorRef(value: ElementRef<HTMLDivElement> | undefined) {
    this.descriptionEditor = value;
    this.syncDescriptionEditorFromForm();
  }
  @ViewChild('stepsToReproduceEditor') set stepsToReproduceEditorRef(value: ElementRef<HTMLDivElement> | undefined) {
    this.stepsToReproduceEditor = value;
    this.syncStepsToReproduceEditorFromForm();
  }
  @ViewChild('noteEditor') set noteEditorRef(value: ElementRef<HTMLDivElement> | undefined) {
    this.noteEditor = value;
    this.syncNoteEditorFromForm();
  }

  private fb = inject(FormBuilder);

  private propertySortService = inject(PropertySortService);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private authService = inject(AuthService);
  private utilityService = inject(UtilityService);
  private ticketService = inject(TicketService);
  private dialog = inject(MatDialog);
  private agentService = inject(AgentService);
  private terminologyService = inject(TerminologyService);
  private officeService = inject(OfficeService);
  private propertyService = inject(PropertyService);
  private reservationService = inject(ReservationService);
  private receiptService = inject(ReceiptService);
  private workOrderService = inject(WorkOrderService);
  private userService = inject(UserService);
  private formatterService = inject(FormatterService);
  private ticketPrintService = inject(TicketPrintService);
  private cdr = inject(ChangeDetectorRef);
  private host = inject(ElementRef<HTMLElement>);
  private sanitizer = inject(DomSanitizer);

  isSubmitting: boolean = false;
  isAddMode: boolean = false;
  isAdmin = false;
  form: FormGroup;
  descriptionEditor?: ElementRef<HTMLDivElement>;
  stepsToReproduceEditor?: ElementRef<HTMLDivElement>;
  noteEditor?: ElementRef<HTMLDivElement>;
  imageDragTarget: 'description' | 'steps' | 'note' | null = null;
  ticketImageObjectUrls = new Map<string, string>();

  organizationId = '';
  ticket: TicketResponse | null = null;
  currentAssignee: string | null = null;
  currentTicketStateTypeId: number = TicketStateType.caseCreated;
  ticketCodeDisplay = '';
  ticketStateTypes = getTicketStateTypes();

  properties: PropertyListResponse[] = [];
  offices: OfficeResponse[] = [];
  users: UserResponse[] = [];
  agents: AgentResponse[] = [];
  assigneeOptions: { userId: string; displayName: string; startsStaff?: boolean }[] = [];
  reservationAgentOptions: { agentId: string; displayName: string }[] = [];
  agentFieldLabel = 'Agent';
  selectAgentLabel = 'Select Agent';
  selectedPropertyOfficeId: number | null = null;
  communicationStatusLabels: Record<string, string> = {
    needPermissionToEnter: 'Need Permission to Enter',
    permissionGranted: 'Permission Granted',
    ownerContacted: 'Owner Contacted',
    confirmedWithTenant: 'Confirmed with Tenant',
    followedUpWithOwner: 'Followed Up with Owner',
    workOrderCompleted: 'Work Order Completed'
  };
  communicationCheckboxStates: Record<string, boolean> = {};

  isApplyingShellPropertySelection = false;
  reservationAgentSyncKey: string | null = null;
  selectedReservationCodeForAudit: string | null = null;
  pendingTicketComments: { noteText: string; createdOn: string; author: string }[] = [];
  commentPersistQueue$ = new Subject<{ noteText: string; errorMessage: string }>();

  isServiceError: boolean = false;
  isPageReady: boolean = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['ticket']));
  destroy$ = new Subject<void>();

  //#region Ticket
  ngOnInit(): void {
    this.organizationId = this.authService.getUser()?.organizationId?.trim() || '';
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.commentPersistQueue$.pipe(
      concatMap(({ noteText, errorMessage }) => this.persistAppendedTicketComment(noteText, errorMessage)),
      takeUntil(this.destroy$)
    ).subscribe();

    this.buildForm();
    this.isAdmin = this.authService.canViewRentAllTickets();
    this.setupCommunicationStatusCommentTracking();
    this.setupIsForRentAllTracking();
    this.loadProperties();
    this.loadOffices();
    this.loadUsers();
    this.loadAgents();
    this.terminologyService.terminologies$.pipe(takeUntil(this.destroy$)).subscribe(() => this.applyAgentFieldLabel());
    this.applyAgentFieldLabel();
    this.setupPropertySelectionSync();
    if (this.embeddedInSettings) {
      this.getTicket(this.id);
      return;
    }

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.getTicket(params.get('id'));
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['id'] && !changes['id'].firstChange) {
      this.getTicket(changes['id'].currentValue);
    }
    if (changes['selectedPropertyIdFromShell'] && !changes['selectedPropertyIdFromShell'].firstChange) {
      this.applyShellPropertySelection(changes['selectedPropertyIdFromShell'].currentValue ?? null);
    }
    if (changes['selectedOfficeIdFromShell'] && !changes['selectedOfficeIdFromShell'].firstChange) {
      this.refreshReservationAgentOptions();
      this.applyAgentFieldLabel();
    }
    if (changes['selectedReservationIdFromShell'] && !changes['selectedReservationIdFromShell'].firstChange) {
      this.syncReservationAgentFromSelectedReservation();
    }
  }

  ngAfterViewInit(): void {
    this.showTicketContentBeforePictures();
  }

  getTicket(id: string | number | null): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'ticket');
    this.isServiceError = false;
    this.isAddMode = id === 'new';

    if (this.isAddMode) {
      this.ticket = null;
      this.currentAssignee = null;
      this.currentTicketStateTypeId = TicketStateType.caseCreated;
      this.ticketCodeDisplay = '';
      this.resetForm();
      this.applyPropertySelection(this.selectedPropertyIdFromShell ?? null, true);
      this.emitPropertySelection();
      this.clearTicketLoading();
      return;
    }

    const ticketId = String(id ?? '').trim();
    if (!ticketId) {
      this.isServiceError = true;
      this.clearTicketLoading();
      return;
    }

    this.ticketService.getTicketById(ticketId).pipe(take(1), finalize(() => this.clearTicketLoading())).subscribe({
      next: (response) => {
        this.ticket = response;
        this.populateForm(response);
      },
      error: () => {
        const stateTicket = history.state?.['ticket'] as TicketResponse | undefined;
        if (stateTicket && String(stateTicket.ticketId) === ticketId) {
          this.ticket = stateTicket;
          this.populateForm(stateTicket);
          return;
        }

        this.isServiceError = true;
      }
    });
  }

  saveTicket(): void {
    if (this.isSubmitting) {
      return;
    }
    this.markFormInvalidFieldsAsTouchedAndDirty();
    const selectedPropertyIdControlValue = this.form.get('propertyId')?.value;
    const selectedPropertyId = selectedPropertyIdControlValue == null || String(selectedPropertyIdControlValue).trim() === '' ? null : String(selectedPropertyIdControlValue).trim();
    const selectedOfficeIdFromShell = this.selectedOfficeIdFromShell ?? null;
    const hasRequiredOfficeContext = !!selectedPropertyId || selectedOfficeIdFromShell != null;
    if (!hasRequiredOfficeContext) {
      this.officeSelectionInvalidOnSave.emit();
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      return;
    }
    this.syncStepsToReproduceRequired();
    this.form.updateValueAndValidity({ emitEvent: false });
    if (!this.form.valid || (this.showStepsToReproduceField && !this.editorHasContent(String(this.form.get('stepsToReproduce')?.value || '')))) {
      this.form.get('stepsToReproduce')?.setErrors(this.showStepsToReproduceField ? { required: true } : null);
      this.form.get('title')?.markAsTouched();
      this.form.get('description')?.markAsTouched();
      this.form.get('stepsToReproduce')?.markAsTouched();
      this.toastr.error('Please correct the highlighted fields before saving.', CommonMessage.Error);
      this.markViewForCheck();
      return;
    }

    const formValue = this.form.getRawValue();
    const existing = this.ticket;
    const user = this.authService.getUser();
    const isForRentAll = this.canUseForRentAll ? !!formValue.isForRentAll : false;
    const selectedProperty = selectedPropertyId ? this.properties.find(property => property.propertyId === selectedPropertyId) || null : null;
    const selectedReservationId = this.normalizeId(this.selectedReservationIdFromShell) ?? this.normalizeId(existing?.reservationId);
    const selectedOfficeId = selectedProperty?.officeId ?? this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? existing?.officeId ?? 0;
    const selectedAssigneeId = formValue.assigneeId ? String(formValue.assigneeId).trim() : null;
    const selectedAgentId = isForRentAll ? null : (formValue.reservationAgentId ? String(formValue.reservationAgentId).trim() : null);
    const previousAssigneeId = this.currentAssignee;
    const assigneeChanged = selectedAssigneeId !== previousAssigneeId;
    const areAllCommunicationCheckboxesChecked = isForRentAll || (!!formValue.needPermissionToEnter
      && !!formValue.permissionGranted
      && !!formValue.ownerContacted
      && !!formValue.confirmedWithTenant
      && !!formValue.followedUpWithOwner
      && !!formValue.workOrderCompleted);
    const ticketStateDecision = this.confirmTicketState({
      currentStateTypeId: Number(formValue.ticketStateTypeId ?? 0),
      previousStateTypeId: this.currentTicketStateTypeId,
      assigneeChanged: !this.isAddMode && assigneeChanged,
      currentAssigneeId: selectedAssigneeId,
      hasReservation: !!selectedReservationId,
      useStrictOnTickets: this.resolveUseStrictOnTickets(selectedOfficeId),
      areAllCommunicationCheckboxesChecked
    });
    if (!ticketStateDecision.isAllowed) {
      this.openCannotCloseDialog();
      return;
    }
    const ticketStateTypeId = ticketStateDecision.ticketStateTypeId;
    const assigneeIdForSave = ticketStateTypeId === TicketStateType.caseCreated ? null : selectedAssigneeId;
    const newNoteText = this.stripTicketImageSources(String(formValue.newNote || '')).trim();
    const existingNotes: TicketNoteRequest[] = (existing?.notes || []).map(note => ({
      ticketNoteId: note.ticketNoteId,
      ticketId: note.ticketId,
      note: note.note
    }));
    const auditChangeNotes = this.buildAuditChangeNotes(existing, {
      assigneeId: assigneeIdForSave,
      ticketStateTypeId,
      propertyId: selectedPropertyId,
      reservationId: selectedReservationId
    });
    const auditNoteRequests: TicketNoteRequest[] = auditChangeNotes.map(note => ({
      ticketId: existing?.ticketId ?? undefined,
      note
    }));
    const canAppendNewNote = !this.isAddMode && !!existing?.ticketId && this.editorHasContent(newNoteText);
    const appendedNotes = canAppendNewNote
      ? [...existingNotes, {
          ticketId: existing!.ticketId,
          note: newNoteText
        }, ...auditNoteRequests]
      : [...existingNotes, ...auditNoteRequests];

    const request: TicketRequest = {
      ticketId: existing?.ticketId ?? null,
      organizationId: user?.organizationId || existing?.organizationId || '',
      officeId: selectedOfficeId,
      propertyId: selectedPropertyId,
      assigneeId: assigneeIdForSave,
      agentId: selectedAgentId,
      reservationId: selectedReservationId,
      ticketCode: existing?.ticketCode ?? null,
      title: String(formValue.title || '').trim(),
      description: this.stripTicketImageSources(String(formValue.description || '')).trim(),
      stepsToReproduce: isForRentAll ? (this.stripTicketImageSources(String(formValue.stepsToReproduce || '')).trim() || null) : null,
      ticketStateTypeId,
      needPermissionToEnter: isForRentAll ? false : !!formValue.needPermissionToEnter,
      permissionGranted: isForRentAll ? false : !!formValue.permissionGranted,
      ownerContacted: isForRentAll ? false : !!formValue.ownerContacted,
      confirmedWithTenant: isForRentAll ? false : !!formValue.confirmedWithTenant,
      followedUpWithOwner: isForRentAll ? false : !!formValue.followedUpWithOwner,
      workOrderCompleted: isForRentAll ? false : !!formValue.workOrderCompleted,
      isForRentAll,
      notes: appendedNotes.length > 0 ? appendedNotes : null,
      isActive: !!formValue.isActive
    };

    this.isSubmitting = true;
    this.utilityService.addLoadItem(this.itemsToLoad$, 'ticketSave');
    const shouldCreateTicket = this.isAddMode;
    (shouldCreateTicket ? this.ticketService.createTicket(request) : this.ticketService.updateTicket(request)).pipe(take(1), finalize(() => { this.isSubmitting = false; this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ticketSave'); })).subscribe({
      next: (response) => {
        this.ticket = response;
        this.currentAssignee = this.normalizeId(response.assigneeId ?? null);
        this.currentTicketStateTypeId = Number(response.ticketStateTypeId ?? TicketStateType.caseCreated);
        this.ticketCodeDisplay = response.ticketCode || '';
        this.toastr.success(
          this.isAddMode ? 'Ticket created successfully' : 'Ticket updated successfully',
          CommonMessage.Success,
          { timeOut: CommonTimeouts.Success }
        );
        this.savedEvent.emit();
        this.backEvent.emit();
      },
      error: () => {
        this.toastr.error('The ticket could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
      }
    });
  }
  //#endregion

  //#region Form Methods
  buildForm(): void {
    this.form = this.fb.group({
      propertyId: new FormControl<string | null>(null),
      assigneeId: new FormControl<string | null>(null),
      reservationAgentId: new FormControl<string | null>(null),
      title: new FormControl('', [Validators.required]),
      description: new FormControl('', [control => this.editorHasContent(String(control.value || '')) ? null : { required: true }]),
      stepsToReproduce: new FormControl(''),
      newNote: new FormControl(''),
      ticketStateTypeId: new FormControl(0, [Validators.required]),
      needPermissionToEnter: new FormControl(false),
      permissionGranted: new FormControl(false),
      ownerContacted: new FormControl(false),
      confirmedWithTenant: new FormControl(false),
      followedUpWithOwner: new FormControl(false),
      workOrderCompleted: new FormControl(false),
      isForRentAll: new FormControl(false),
      isActive: new FormControl(true)
    });
  }

  populateForm(ticket: TicketResponse): void {
    this.ticketCodeDisplay = ticket.ticketCode || '';
    const ticketAssigneeId = (ticket as unknown as { assigneeId?: string | null }).assigneeId ?? null;
    this.currentAssignee = this.normalizeId(ticketAssigneeId);
    this.currentTicketStateTypeId = Number(ticket.ticketStateTypeId ?? TicketStateType.caseCreated);
    this.form.patchValue({
      propertyId: ticket.propertyId ?? null,
      assigneeId: ticketAssigneeId,
      reservationAgentId: ticket.agentId ?? null,
      title: ticket.title || '',
      description: ticket.description || '',
      stepsToReproduce: this.canUseForRentAll ? (ticket.stepsToReproduce || '') : '',
      newNote: '',
      ticketStateTypeId: ticket.ticketStateTypeId,
      needPermissionToEnter: !!ticket.needPermissionToEnter,
      permissionGranted: !!ticket.permissionGranted,
      ownerContacted: ticket.ownerContacted,
      confirmedWithTenant: ticket.confirmedWithTenant,
      followedUpWithOwner: ticket.followedUpWithOwner,
      workOrderCompleted: ticket.workOrderCompleted,
      isForRentAll: this.canUseForRentAll ? !!ticket.isForRentAll : false,
      isActive: ticket.isActive
    }, { emitEvent: false });
    this.selectedReservationCodeForAudit = this.normalizeText(ticket.reservationCode ?? null);
    this.applyPropertySelection(ticket.propertyId ?? null);
    this.emitPropertySelection();
    this.syncStepsToReproduceRequired();
    this.showTicketContentBeforePictures();
    setTimeout(() => this.showTicketContentBeforePictures());
  }

  resetForm(): void {
    this.currentAssignee = null;
    this.currentTicketStateTypeId = this.ticketStateTypes[0]?.value ?? TicketStateType.caseCreated;
    this.form.reset({
      propertyId: this.selectedPropertyIdFromShell ?? null,
      assigneeId: null,
      reservationAgentId: null,
      title: '',
      description: '',
      stepsToReproduce: '',
      newNote: '',
      ticketStateTypeId: this.ticketStateTypes[0]?.value ?? 0,
      needPermissionToEnter: false,
      permissionGranted: false,
      ownerContacted: false,
      confirmedWithTenant: false,
      followedUpWithOwner: false,
      workOrderCompleted: false,
      isForRentAll: !!this.defaultIsForRentAll,
      isActive: true
    }, { emitEvent: false });
    this.selectedReservationCodeForAudit = null;
    this.syncStepsToReproduceRequired();
    this.syncDescriptionEditorFromForm();
    this.syncStepsToReproduceEditorFromForm();
  }
  //#endregion

  //#region Form Response Methods
  get isForRentAllMode(): boolean {
    return !!this.form?.get('isForRentAll')?.value;
  }

  get showStepsToReproduceField(): boolean {
    return this.canUseForRentAll && this.isForRentAllMode;
  }

  get canUseForRentAll(): boolean {
    return this.isAdmin && this.defaultIsForRentAll;
  }

  get showForRentAllCheckbox(): boolean {
    return this.canUseForRentAll;
  }

  get showAssigneeAndAgentFields(): boolean {
    return !this.isForRentAllMode;
  }

  get showCommunicationStatusSection(): boolean {
    return !this.isForRentAllMode;
  }

  get lastModifiedDisplay(): string {
    const modifiedOn = (this.ticket as unknown as { ModifiedOn?: string | null; modifiedOn?: string | null } | null);
    const modifiedOnValue = modifiedOn?.ModifiedOn ?? modifiedOn?.modifiedOn ?? null;
    if (modifiedOnValue) {
      return this.formatterService.formatDateString(modifiedOnValue) || '';
    }
    if (this.isAddMode) {
      return this.formatterService.dateOnly(new Date()) || '';
    }
    return '';
  }

  onDescriptionInput(event: Event): void {
    this.onRichEditorInput(event, 'description');
  }

  onNoteInput(event: Event): void {
    this.onRichEditorInput(event, 'newNote');
  }

  onEditorDragEnter(event: DragEvent, target: 'description' | 'steps' | 'note'): void {
    if (!this.dragHasFiles(event)) {
      return;
    }
    event.preventDefault();
    this.imageDragTarget = target;
  }

  onEditorDragOver(event: DragEvent): void {
    if (!this.dragHasFiles(event)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  }

  onEditorDragLeave(target: 'description' | 'steps' | 'note'): void {
    if (this.imageDragTarget === target) {
      this.imageDragTarget = null;
    }
  }

  async onEditorDrop(event: DragEvent, editor: HTMLDivElement | undefined, controlName: string): Promise<void> {
    this.imageDragTarget = null;
    if (!this.dragHasFiles(event)) {
      return;
    }
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files || []).filter(file => this.isTicketImageFile(file));
    if (!files.length) {
      this.toastr.warning('Please drop a picture or screenshot.', 'Ticket');
      return;
    }
    if (editor) {
      this.placeCaretAtPoint(editor, event.clientX, event.clientY);
    }
    for (const file of files) {
      await this.insertTicketImage(editor, controlName, file);
    }
  }

  async onEditorPaste(event: ClipboardEvent, editor: HTMLDivElement | undefined, controlName: string): Promise<void> {
    const files = Array.from(event.clipboardData?.items || [])
      .filter(item => item.kind === 'file')
      .map(item => item.getAsFile())
      .filter((file): file is File => !!file && this.isTicketImageFile(file));
    if (!files.length) {
      return;
    }
    event.preventDefault();
    for (const file of files) {
      await this.insertTicketImage(editor, controlName, file);
    }
  }

  onTicketImageClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== 'IMG' || !target.classList.contains('ticket-inline-thumb')) {
      return;
    }
    const source = (target as HTMLImageElement).currentSrc || (target as HTMLImageElement).src;
    if (!source) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.openTicketImageInNewTab(source);
  }

  openTicketImageInNewTab(source: string): void {
    if (!source.startsWith('data:')) {
      window.open(source, '_blank');
      return;
    }
    void fetch(source)
      .then(response => response.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      });
  }

  noteHtml(note: string): SafeHtml {
    const value = String(note || '');
    if (value.includes('data-ticket-image-path')) {
      return this.sanitizer.bypassSecurityTrustHtml(value);
    }
    return this.sanitizer.bypassSecurityTrustHtml(this.escapeEditorHtml(value).replace(/\n/g, '<br>'));
  }

  onStepsToReproduceInput(event: Event): void {
    this.onRichEditorInput(event, 'stepsToReproduce');
  }

  applyDescriptionFormat(format: 'bold' | 'italic' | 'underline' | 'paragraph' | 'unorderedList'): void {
    this.applyRichEditorFormat(format, this.descriptionEditor, 'description');
  }

  applyStepsToReproduceFormat(format: 'bold' | 'italic' | 'underline' | 'paragraph' | 'unorderedList'): void {
    this.applyRichEditorFormat(format, this.stepsToReproduceEditor, 'stepsToReproduce');
  }

  onRichEditorInput(event: Event, controlName: string): void {
    const element = event.target as HTMLDivElement;
    const control = this.form.get(controlName);
    control?.setValue(element.innerHTML, { emitEvent: false });
    control?.markAsDirty();
    control?.markAsTouched();
  }

  applyRichEditorFormat(format: 'bold' | 'italic' | 'underline' | 'paragraph' | 'unorderedList', editorRef: ElementRef<HTMLDivElement> | undefined, controlName: string): void {
    const editor = editorRef?.nativeElement;
    if (!editor) {
      return;
    }

    editor.focus();
    if (format === 'paragraph') {
      const inserted = document.execCommand('insertParagraph', false);
      if (!inserted) {
        document.execCommand('insertHTML', false, '<p><br></p>');
      }
      this.form.get(controlName)?.setValue(editor.innerHTML);
      return;
    }

    if (format === 'unorderedList') {
      this.applyUnorderedListCommand(editor);
      this.form.get(controlName)?.setValue(editor.innerHTML);
      return;
    }

    document.execCommand(format, false);
    this.form.get(controlName)?.setValue(editor.innerHTML);
  }

  preventEditorToolbarMouseDown(event: MouseEvent): void {
    event.preventDefault();
  }

  applyUnorderedListCommand(editor: HTMLDivElement): void {
    editor.focus();
    const selection = window.getSelection();
    const selectedText = selection?.toString() || '';
    const listItems = selectedText
      .split(/\r?\n+/)
      .map(item => item.trim())
      .filter(item => !!item);
    if (listItems.length > 0) {
      const listHtml = `<ul>${listItems.map(item => `<li>${this.escapeEditorHtml(item)}</li>`).join('')}</ul>`;
      document.execCommand('insertHTML', false, listHtml);
      return;
    }

    if (!selection || selection.rangeCount === 0) {
      document.execCommand('insertHTML', false, '<ul><li><br></li></ul>');
      return;
    }

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) {
      return;
    }

    document.execCommand('insertHTML', false, '<ul><li><br></li></ul>');
  }

  editorHasContent(html: string): boolean {
    if (this.htmlToPlainText(html).trim()) {
      return true;
    }
    return /data-ticket-image-path=/i.test(html) || /<img\b/i.test(html);
  }

  dragHasFiles(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types || []).includes('Files');
  }

  isTicketImageFile(file: File): boolean {
    return (file.type || '').startsWith('image/') || this.utilityService.isHeicLikeFile(file);
  }

  getTicketImageOfficeId(): number | null {
    const officeId = Number(this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId ?? 0);
    return Number.isFinite(officeId) && officeId > 0 ? officeId : null;
  }

  placeCaretAtPoint(editor: HTMLElement, clientX: number, clientY: number): void {
    editor.focus();
    const selection = window.getSelection();
    if (!selection) {
      return;
    }
    const rangeFromPoint = (document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint?.(clientX, clientY);
    if (rangeFromPoint && editor.contains(rangeFromPoint.startContainer)) {
      selection.removeAllRanges();
      selection.addRange(rangeFromPoint);
      return;
    }
    const position = document.caretPositionFromPoint?.(clientX, clientY);
    const range = document.createRange();
    if (position && editor.contains(position.offsetNode)) {
      range.setStart(position.offsetNode, position.offset);
      range.collapse(true);
    } else {
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async insertTicketImage(editor: HTMLDivElement | undefined, controlName: string, file: File): Promise<void> {
    const officeId = this.getTicketImageOfficeId();
    if (!officeId) {
      this.toastr.warning('Please select an office before adding a picture.', 'Ticket');
      return;
    }
    if (!editor) {
      return;
    }
    try {
      const payload = await this.utilityService.buildOptimizedUploadPayload(file);
      const response = await firstValueFrom(this.ticketService.uploadTicketImage(officeId, payload.fileDetails));
      const imagePath = String(response?.imagePath || '').trim();
      if (!imagePath) {
        this.toastr.error('The picture could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
        return;
      }
      const preview = payload.fileDetails.dataUrl || '';
      const imageHtml = `<img class="ticket-inline-thumb" data-ticket-image-path="${this.escapeEditorHtml(imagePath)}" src="${preview}" alt="Ticket image">`;
      editor.focus();
      document.execCommand('insertHTML', false, imageHtml);
      this.form.get(controlName)?.setValue(editor.innerHTML);
      this.form.get(controlName)?.markAsDirty();
      this.markViewForCheck();
    } catch (error) {
      if (error instanceof ImageOptimizationFailedError) {
        this.toastr.error(this.utilityService.getImageCompressionFailureMessage(file.name), CommonMessage.Error);
        return;
      }
      this.toastr.error('The picture could not be added. Please try again later, or contact your administrator.', CommonMessage.Error);
    }
  }

  stripTicketImageSources(html: string): string {
    const value = String(html || '');
    if (!value.includes('data-ticket-image-path')) {
      return value;
    }
    const doc = new DOMParser().parseFromString(value, 'text/html');
    doc.querySelectorAll('img[data-ticket-image-path]').forEach(image => image.setAttribute('src', ''));
    return doc.body.innerHTML;
  }

  showTicketContentBeforePictures(): void {
    const descriptionReady = this.writeEditorHtmlWithoutPictures(this.descriptionEditor, 'description');
    const stepsReady = this.writeEditorHtmlWithoutPictures(this.stepsToReproduceEditor, 'stepsToReproduce');
    if (!descriptionReady && !stepsReady) {
      return;
    }
    setTimeout(() => void this.hydrateVisibleTicketImages());
  }

  writeEditorHtmlWithoutPictures(editorRef: ElementRef<HTMLDivElement> | undefined, controlName: string): boolean {
    const editor = editorRef?.nativeElement;
    if (!editor) {
      return false;
    }
    const value = String(this.form?.get(controlName)?.value ?? '');
    const nextHtml = this.stripTicketImageSources(value);
    if (editor.innerHTML !== nextHtml) {
      editor.innerHTML = nextHtml;
    }
    return true;
  }

  async hydrateVisibleTicketImages(): Promise<void> {
    const officeId = this.getTicketImageOfficeId();
    if (!officeId) {
      return;
    }
    const images = (this.host.nativeElement as HTMLElement).querySelectorAll<HTMLImageElement>('img[data-ticket-image-path]');
    for (const image of Array.from(images)) {
      const path = image.getAttribute('data-ticket-image-path') || '';
      const currentSrc = image.getAttribute('src') || '';
      if (!path || currentSrc.startsWith('data:') || currentSrc.startsWith('blob:')) {
        continue;
      }
      const cached = this.ticketImageObjectUrls.get(path);
      if (cached) {
        image.src = cached;
        continue;
      }
      if (image.dataset['ticketImageLoading'] === '1') {
        continue;
      }
      image.dataset['ticketImageLoading'] = '1';
      try {
        const blob = await firstValueFrom(this.ticketService.getTicketImage(path, officeId));
        const url = URL.createObjectURL(blob);
        this.ticketImageObjectUrls.set(path, url);
        image.src = url;
      } catch {
        image.dataset['ticketImageLoading'] = '';
      }
    }
  }

  escapeEditorHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  get ticketNotesDisplay(): { author: string; createdOn: string; note: string; linkedType: 'receipt' | 'workOrder' | null; linkedCode: string | null; linkedPrefix: string | null }[] {
    const persisted = (this.ticket?.notes || [])
      .filter(note => !!String(note.note || '').trim())
      .map(note => {
        const noteText = String(note.note || '').trim();
        const linked = this.parseLinkedTicketNote(noteText);
        return {
          author: String(note.createdByName || note.modifiedByName || note.createdBy || note.modifiedBy || '').trim() || 'Unknown',
          createdOn: this.formatterService.formatDateTimeString(note.createdOn) || '',
          createdOnRaw: String(note.createdOn || ''),
          note: noteText,
          linkedType: linked?.type ?? null,
          linkedCode: linked?.code ?? null,
          linkedPrefix: linked?.prefix ?? null
        };
      });
    const persistedNoteTexts = new Set(persisted.map(note => note.note));
    const pending = this.pendingTicketComments
      .filter(comment => !!comment.noteText.trim() && !persistedNoteTexts.has(comment.noteText))
      .map(comment => {
        const linked = this.parseLinkedTicketNote(comment.noteText);
        return {
          author: comment.author || 'Unknown',
          createdOn: this.formatterService.formatDateTimeString(comment.createdOn) || '',
          createdOnRaw: comment.createdOn,
          note: comment.noteText,
          linkedType: linked?.type ?? null,
          linkedCode: linked?.code ?? null,
          linkedPrefix: linked?.prefix ?? null
        };
      });

    return [...persisted, ...pending]
      .sort((a, b) => {
        const aTime = Date.parse(String(a.createdOnRaw || '')) || 0;
        const bTime = Date.parse(String(b.createdOnRaw || '')) || 0;
        return bTime - aTime;
      })
      .map(({ createdOnRaw, ...display }) => display);
  }

  onAssigneeChanged(): void {
    const assigneeControlValue = this.form.get('assigneeId')?.value;
    const currentAssigneeId = this.normalizeId(assigneeControlValue == null ? null : String(assigneeControlValue));
    const formValue = this.form.getRawValue();
    const reservationId = this.normalizeId(this.selectedReservationIdFromShell) ?? this.normalizeId(this.ticket?.reservationId);
    const stateDecision = this.confirmTicketState({
      currentStateTypeId: Number(this.form.get('ticketStateTypeId')?.value ?? TicketStateType.caseCreated),
      previousStateTypeId: this.currentTicketStateTypeId,
      assigneeChanged: currentAssigneeId !== this.currentAssignee,
      currentAssigneeId,
      hasReservation: !!reservationId,
      useStrictOnTickets: this.resolveUseStrictOnTickets(this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId),
      areAllCommunicationCheckboxesChecked: this.isForRentAllMode || (!!formValue.needPermissionToEnter
        && !!formValue.permissionGranted
        && !!formValue.ownerContacted
        && !!formValue.confirmedWithTenant
        && !!formValue.followedUpWithOwner
        && !!formValue.workOrderCompleted)
    });
    if (!stateDecision.isAllowed) {
      this.form.get('ticketStateTypeId')?.setValue(stateDecision.ticketStateTypeId, { emitEvent: false });
      this.currentTicketStateTypeId = stateDecision.ticketStateTypeId;
      this.openCannotCloseDialog();
      return;
    }
    if (Number(this.form.get('ticketStateTypeId')?.value ?? 0) !== stateDecision.ticketStateTypeId) {
      this.form.get('ticketStateTypeId')?.setValue(stateDecision.ticketStateTypeId, { emitEvent: false });
    }
    this.currentTicketStateTypeId = stateDecision.ticketStateTypeId;
  }

  onTicketStatusChanged(): void {
    const formValue = this.form.getRawValue();
    const isForRentAll = this.isForRentAllMode;
    const reservationId = this.normalizeId(this.selectedReservationIdFromShell) ?? this.normalizeId(this.ticket?.reservationId);
    const stateDecision = this.confirmTicketState({
      currentStateTypeId: Number(this.form.get('ticketStateTypeId')?.value ?? TicketStateType.caseCreated),
      previousStateTypeId: this.currentTicketStateTypeId,
      assigneeChanged: false,
      currentAssigneeId: this.normalizeId(this.form.get('assigneeId')?.value == null ? null : String(this.form.get('assigneeId')?.value)),
      hasReservation: !!reservationId,
      useStrictOnTickets: this.resolveUseStrictOnTickets(this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId),
      areAllCommunicationCheckboxesChecked: isForRentAll || (!!formValue.needPermissionToEnter
        && !!formValue.permissionGranted
        && !!formValue.ownerContacted
        && !!formValue.confirmedWithTenant
        && !!formValue.followedUpWithOwner
        && !!formValue.workOrderCompleted)
    });
    if (!stateDecision.isAllowed) {
      this.form.get('ticketStateTypeId')?.setValue(stateDecision.ticketStateTypeId, { emitEvent: false });
      this.currentTicketStateTypeId = stateDecision.ticketStateTypeId;
      this.openCannotCloseDialog();
      return;
    }
    if (stateDecision.ticketStateTypeId === TicketStateType.caseCreated && this.form.get('assigneeId')?.value != null) {
      this.form.get('assigneeId')?.setValue(null, { emitEvent: false });
    }
    if (Number(this.form.get('ticketStateTypeId')?.value ?? 0) !== stateDecision.ticketStateTypeId) {
      this.form.get('ticketStateTypeId')?.setValue(stateDecision.ticketStateTypeId, { emitEvent: false });
    }
    this.currentTicketStateTypeId = stateDecision.ticketStateTypeId;
  }

  setupCommunicationStatusCommentTracking(): void {
    const trackingControls = Object.keys(this.communicationStatusLabels);
    this.communicationCheckboxStates = trackingControls.reduce((acc, controlName) => {
      acc[controlName] = !!this.form.get(controlName)?.value;
      return acc;
    }, {} as Record<string, boolean>);

    trackingControls.forEach(controlName => {
      this.form.get(controlName)?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(value => {
        const isChecked = !!value;
        const wasChecked = !!this.communicationCheckboxStates[controlName];
        this.communicationCheckboxStates[controlName] = isChecked;
        if (!wasChecked && isChecked) {
          this.appendAutoCommentForCheckbox(controlName);
        }
      });
    });
  }

  setupIsForRentAllTracking(): void {
    this.form.get('isForRentAll')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(isForRentAll => {
      if (!!isForRentAll) {
        this.form.patchValue({
          reservationAgentId: null,
          needPermissionToEnter: false,
          permissionGranted: false,
          ownerContacted: false,
          confirmedWithTenant: false,
          followedUpWithOwner: false,
          workOrderCompleted: false
        }, { emitEvent: false });
      } else {
        this.form.get('stepsToReproduce')?.setValue(null, { emitEvent: false });
      }
      const assigneeBefore = this.form.get('assigneeId')?.value ?? null;
      this.refreshAssigneeOptions(true);
      const isClosed = Number(this.form.get('ticketStateTypeId')?.value) === TicketStateType.closed;
      if (!isClosed && (this.form.get('assigneeId')?.value ?? null) !== assigneeBefore) {
        this.onAssigneeChanged();
      }
      this.syncStepsToReproduceRequired();
      this.cdr.markForCheck();
      setTimeout(() => this.syncStepsToReproduceEditorFromForm());
    });
  }

  setupPropertySelectionSync(): void {
    this.form.get('propertyId')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(value => {
      if (this.isApplyingShellPropertySelection) {
        return;
      }
      const nextPropertyId = value == null || String(value).trim() === '' ? null : String(value);
      this.applyPropertySelection(nextPropertyId, true);
      this.emitPropertySelection();
    });
  }

  applyShellPropertySelection(propertyId: string | null): void {
    if (!this.form || !this.embeddedInSettings) {
      return;
    }
    const control = this.form.get('propertyId');
    const currentValue = control?.value == null || String(control.value).trim() === '' ? null : String(control.value);
    if (currentValue === propertyId) {
      return;
    }
    this.isApplyingShellPropertySelection = true;
    control?.setValue(propertyId, { emitEvent: false });
    this.applyPropertySelection(propertyId, true);
    this.isApplyingShellPropertySelection = false;
  }

  applyPropertySelection(propertyId: string | null, keepAssigneeIfValid: boolean = false): void {
    const normalizedPropertyId = propertyId == null || String(propertyId).trim() === '' ? null : String(propertyId);
    const property = this.properties.find(item => item.propertyId === normalizedPropertyId) || null;
    this.selectedPropertyOfficeId = property?.officeId ?? null;
    this.applyAgentFieldLabel();
    this.refreshAssigneeOptions(keepAssigneeIfValid);
    this.refreshReservationAgentOptions();
    this.syncReservationAgentFromSelectedReservation();
  }

  /** Offers only the users this kind of ticket can go to, plus the person it is already assigned to, so saving doesn't unassign it. Employees first, then staff. */
  refreshAssigneeOptions(keepAssigneeIfValid: boolean = false): void {
    const officeId = this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell;
    const ticketAssigneeId = this.normalizeId(this.ticket?.assigneeId ?? null);
    const scopedOfficeId = officeId === 0 ? null : officeId;
    this.assigneeOptions = (this.users || [])
      .filter(user => {
        if (!user.isActive) {
          return false;
        }
        const isSavedAssignee = user.userId === ticketAssigneeId && !!this.ticket?.isForRentAll === this.isForRentAllMode;
        if (!isSavedAssignee && !canBeAssignedTicket(user, this.isForRentAllMode)) {
          return false;
        }
        if (scopedOfficeId == null) {
          return true;
        }
        const normalizedOfficeAccess = (user.officeAccess || []).map(accessId => Number(accessId)).filter(accessId => !isNaN(accessId));
        return normalizedOfficeAccess.includes(scopedOfficeId);
      })
      .map(user => ({
        userId: user.userId,
        displayName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        isStaff: !hasCompanyRole(user.userGroups)
      }))
      .sort((a, b) => Number(a.isStaff) - Number(b.isStaff) || a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }))
      .map((option, index, options) => ({ ...option, startsStaff: option.isStaff && index > 0 && !options[index - 1].isStaff }));

    const currentAssigneeId = this.form.get('assigneeId')?.value == null ? null : String(this.form.get('assigneeId')?.value);
    const preferredAssigneeId = currentAssigneeId || ticketAssigneeId;
    const isPreferredAssigneeValid = !!preferredAssigneeId && this.assigneeOptions.some(option => option.userId === preferredAssigneeId);
    if (!keepAssigneeIfValid || !isPreferredAssigneeValid || currentAssigneeId !== preferredAssigneeId) {
      this.form.get('assigneeId')?.setValue(isPreferredAssigneeValid ? preferredAssigneeId : null, { emitEvent: false });
    }
  }

  normalizeId(value: string | null | undefined): string | null {
    const normalized = String(value || '').trim();
    return normalized.length > 0 ? normalized : null;
  }

  normalizeText(value: string | null | undefined): string | null {
    const normalized = String(value || '').trim();
    return normalized.length > 0 ? normalized : null;
  }

  getTicketOfficeIdForAgentFilter(): number | null {
    const officeId = this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId ?? null;
    const parsedOfficeId = Number(officeId);
    return Number.isFinite(parsedOfficeId) && parsedOfficeId > 0 ? parsedOfficeId : null;
  }

  appendAutoCommentForCheckbox(controlName: string): void {
    const label = this.communicationStatusLabels[controlName];
    if (!label) {
      return;
    }

    const autoComment = `${label}`;
    const currentComment = String(this.form.get('newNote')?.value || '');
    const separator = currentComment.trim().length > 0 ? '\n' : '';
    this.form.get('newNote')?.setValue(`${currentComment}${separator}${autoComment}`);
    this.syncNoteEditorFromForm();
  }

  buildAuditChangeNotes(
    existing: TicketResponse | null,
    next: { assigneeId: string | null; ticketStateTypeId: number; propertyId: string | null; reservationId: string | null }
  ): string[] {
    if (!existing || this.isAddMode) {
      return [];
    }

    const notes: string[] = [];
    const existingAssigneeId = this.normalizeId(existing.assigneeId ?? null);
    const nextAssigneeId = this.normalizeId(next.assigneeId);
    if (existingAssigneeId !== nextAssigneeId) {
      const before = this.resolveAssigneeDisplayName(existingAssigneeId, existing.assigneeName || existing.assignee || null);
      const after = this.resolveAssigneeDisplayName(nextAssigneeId, null);
      notes.push(`Assignee changed from ${before} to ${after}`);
    }

    const existingStatus = Number(existing.ticketStateTypeId ?? 0);
    const nextStatus = Number(next.ticketStateTypeId ?? 0);
    if (existingStatus !== nextStatus) {
      notes.push(`Ticket Status changed from ${this.getTicketStateLabel(existingStatus)} to ${this.getTicketStateLabel(nextStatus)}`);
    }

    const existingPropertyId = this.normalizeId(existing.propertyId ?? null);
    const nextPropertyId = this.normalizeId(next.propertyId);
    if (existingPropertyId !== nextPropertyId) {
      const before = this.resolvePropertyCode(existingPropertyId, existing.propertyCode || null);
      const after = this.resolvePropertyCode(nextPropertyId, null);
      notes.push(`Property Code changed from ${before} to ${after}`);
    }

    const existingReservationId = this.normalizeId(existing.reservationId ?? null);
    const nextReservationId = this.normalizeId(next.reservationId);
    if (existingReservationId !== nextReservationId) {
      const before = this.resolveReservationDisplay(existingReservationId, existing.reservationCode || null);
      const after = this.resolveReservationDisplay(nextReservationId, this.selectedReservationCodeForAudit);
      notes.push(`Reservation changed from ${before} to ${after}`);
    }

    return notes;
  }

  getTicketStateLabel(stateTypeId: number): string {
    return this.ticketStateTypes.find(state => state.value === stateTypeId)?.label || String(stateTypeId);
  }

  resolveAssigneeDisplayName(assigneeId: string | null, fallback: string | null): string {
    if (!assigneeId) {
      return 'Unassigned';
    }
    return this.assigneeOptions.find(option => this.normalizeId(option.userId) === assigneeId)?.displayName
      || (fallback && String(fallback).trim())
      || assigneeId;
  }

  resolvePropertyCode(propertyId: string | null, fallback: string | null): string {
    if (!propertyId) {
      return 'None';
    }
    return this.properties.find(property => this.normalizeId(property.propertyId) === propertyId)?.propertyCode
      || (fallback && String(fallback).trim())
      || propertyId;
  }

  resolveReservationDisplay(reservationId: string | null, fallback: string | null): string {
    if (!reservationId) {
      return 'None';
    }
    return this.normalizeText(fallback) || 'Unknown';
  }

  refreshReservationAgentOptions(): void {
    const scopedOfficeId = this.getTicketOfficeIdForAgentFilter();
    this.reservationAgentOptions = filterAgentsByOffice(this.agents, scopedOfficeId, { activeOnly: true })
      .map(agent => ({
        agentId: agent.agentId,
        displayName: String(agent.name || '').trim() || String(agent.agentCode || '').trim()
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));

    const currentReservationAgentId = this.form.get('reservationAgentId')?.value == null ? null : String(this.form.get('reservationAgentId')?.value);
    const normalizedCurrentReservationAgentId = this.normalizeId(currentReservationAgentId);
    const isCurrentReservationAgentValid = !!normalizedCurrentReservationAgentId
      && this.reservationAgentOptions.some(option => this.normalizeId(option.agentId) === normalizedCurrentReservationAgentId);
    if (!isCurrentReservationAgentValid && this.reservationAgentOptions.length > 0) {
      this.form.get('reservationAgentId')?.setValue(null, { emitEvent: false });
    }
  }

  syncReservationAgentFromSelectedReservation(): void {
    const reservationId = this.normalizeId(this.ticket?.reservationId ?? this.selectedReservationIdFromShell);
    const reservationAgentControl = this.form.get('reservationAgentId');

    if (!reservationId) {
      reservationAgentControl?.setValue(null, { emitEvent: false });
      this.reservationAgentSyncKey = null;
      this.selectedReservationCodeForAudit = null;
      return;
    }

    const officeId = this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId ?? null;
    const syncKey = `${reservationId}:${officeId ?? 'none'}`;
    if (this.reservationAgentSyncKey === syncKey) {
      return;
    }
    this.reservationAgentSyncKey = syncKey;

    this.reservationService.getReservationByGuid(reservationId).pipe(take(1)).subscribe({
      next: (reservation: ReservationResponse) => {
        this.selectedReservationCodeForAudit = this.normalizeText((reservation as unknown as { reservationCode?: string | null }).reservationCode ?? null);
        const reservationAgentId = this.normalizeId(reservation.agentId);
        const matchingAgent = reservationAgentId
          ? this.reservationAgentOptions.find(option => this.normalizeId(option.agentId) === reservationAgentId) || null
          : null;
        reservationAgentControl?.setValue(matchingAgent?.agentId ?? reservationAgentId ?? null, { emitEvent: false });
      },
      error: () => {
        this.selectedReservationCodeForAudit = null;
      }
    });
  }

  emitPropertySelection(): void {
    const propertyIdControlValue = this.form.get('propertyId')?.value;
    const propertyId = propertyIdControlValue == null || String(propertyIdControlValue).trim() === '' ? null : String(propertyIdControlValue);
    const reservationId = this.normalizeId(this.selectedReservationIdFromShell ?? this.ticket?.reservationId ?? null);
    const officeId = this.selectedPropertyOfficeId ?? this.ticket?.officeId ?? this.selectedOfficeIdFromShell ?? null;
    this.propertySelectionChange.emit({
      propertyId,
      officeId,
      reservationId
    });
  }
  //#endregion

  //#region Data Load Methods
  loadOffices(): void {
    this.officeService.ensureOfficesLoaded(this.organizationId).pipe(take(1)).subscribe({
      next: () => {
        this.officeService.getAllOffices().pipe(takeUntil(this.destroy$)).subscribe(offices => {
          this.offices = offices || [];
        });
      },
      error: () => {
        this.offices = [];
      }
    });
  }

  loadProperties(): void {
    this.propertyService.ensurePropertyListLoaded().pipe(take(1)).subscribe({
      next: () => {
        this.propertyService.getAllPropertyList().pipe(takeUntil(this.destroy$)).subscribe(properties => {
          this.properties = (properties || []).slice().sort((a, b) =>
            this.propertySortService.compare(a.propertyCode, b.propertyCode)
          );
          const selectedPropertyId = this.form?.get('propertyId')?.value == null ? this.selectedPropertyIdFromShell : String(this.form.get('propertyId')?.value);
          this.applyPropertySelection(selectedPropertyId);
        });
      },
      error: () => {
        this.properties = [];
      }
    });
  }

  loadUsers(): void {
    this.userService.getUsers().pipe(take(1)).subscribe({
      next: users => {
        this.users = users || [];
        const selectedPropertyId = this.form?.get('propertyId')?.value == null ? this.selectedPropertyIdFromShell : String(this.form.get('propertyId')?.value);
        this.applyPropertySelection(selectedPropertyId, true);
        const ticketAssigneeId = this.normalizeId(this.ticket?.assigneeId ?? null);
        const hasTicketAssignee = !!ticketAssigneeId && this.assigneeOptions.some(option => option.userId === ticketAssigneeId);
        if (hasTicketAssignee) {
          this.form.get('assigneeId')?.setValue(ticketAssigneeId, { emitEvent: false });
        }
      },
      error: () => {
        this.users = [];
      }
    });
  }

  loadAgents(): void {
    this.agentService.getAgents().pipe(take(1)).subscribe({
      next: agents => {
        this.agents = agents || [];
        this.reservationAgentSyncKey = null;
        this.refreshReservationAgentOptions();
        this.syncReservationAgentFromSelectedReservation();
      },
      error: () => {
        this.agents = [];
        this.refreshReservationAgentOptions();
      }
    });
  }
  //#endregion

  //#region Receipt Dialog
  openAddReceiptDialog(): void {
    const selectedPropertyIdControlValue = this.form.get('propertyId')?.value;
    const selectedPropertyId = selectedPropertyIdControlValue == null || String(selectedPropertyIdControlValue).trim() === ''
      ? null
      : String(selectedPropertyIdControlValue).trim();

    if (!selectedPropertyId) {
      this.toastr.warning('Please select a property before adding a receipt.', 'Missing Property');
      return;
    }

    this.propertyService.getPropertyByGuid(selectedPropertyId).pipe(take(1)).subscribe({
      next: (property: PropertyResponse) => {
        this.dialog.open(TicketReceiptDialogComponent, {
          width: '95vw',
          maxWidth: '1300px',
          maxHeight: '95vh',
          disableClose: true,
          panelClass: 'ticket-receipt-dialog-panel',
          data: {
            property,
            receiptId: 'new',
            ticketId: this.ticket?.ticketId ?? null,
            onCreated: (receipt: ReceiptResponse) => {
              const receiptNote = this.buildReceiptCreatedComment(receipt);
              this.appendTicketComment(receiptNote, 'The receipt was saved, but the ticket comment was not. Please add the comment to the ticket.');
            }
          }
        });
      },
      error: () => {
        this.toastr.error('The property could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }

  resolveReceiptCode(receipt: ReceiptResponse): string {
    return String(receipt.receiptCode || '').trim();
  }

  buildReceiptCreatedComment(receipt: ReceiptResponse): string {
    const description = this.normalizeText(receipt.description) || 'Receipt';
    const receiptCode = this.resolveReceiptCode(receipt);
    return `Receipt Created: ${description} ${receiptCode}`;
  }

  openReceiptFromComment(code: string): void {
    const selectedPropertyId = this.getSelectedPropertyIdForDialogs();
    if (!selectedPropertyId) {
      this.toastr.warning('Please select a property first.', 'Missing Property');
      return;
    }

    const normalizedCode = String(code || '').trim();
    if (!normalizedCode) {
      this.toastr.warning('The receipt in this comment could not be found.', 'Not Found');
      return;
    }

    const openDialog = (receiptId: string): void => {
      this.propertyService.getPropertyByGuid(selectedPropertyId).pipe(take(1)).subscribe({
        next: (property: PropertyResponse) => {
          this.dialog.open(TicketReceiptDialogComponent, {
            width: '95vw',
            maxWidth: '1300px',
            maxHeight: '95vh',
            disableClose: true,
            panelClass: 'ticket-receipt-dialog-panel',
            data: {
              property,
              ticketId: this.ticket?.ticketId ?? null,
              receiptId
            }
          });
        },
        error: () => {
          this.toastr.error('The property could not be loaded. Please try again later, or contact your administrator.', 'Error');
        }
      });
    };

    if (this.isReceiptGuid(normalizedCode)) {
      openDialog(normalizedCode);
      return;
    }

    const receiptCode = this.extractReceiptCodeFromCommentToken(normalizedCode);
    this.receiptService.getReceiptsByPropertyId(selectedPropertyId).pipe(take(1)).subscribe({
      next: receipts => {
        const match = (receipts || []).find(receipt => {
          const codeValue = String(receipt.receiptCode || '').trim();
          return codeValue.length > 0 && codeValue.localeCompare(receiptCode, undefined, { sensitivity: 'base' }) === 0;
        });
        if (!match?.receiptId) {
          this.toastr.warning('The receipt in this comment could not be found.', 'Not Found');
          return;
        }
        openDialog(match.receiptId);
      },
      error: () => {
        this.toastr.error('The receipts could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }

  isReceiptGuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '').trim());
  }

  extractReceiptCodeFromCommentToken(code: string): string {
    const normalized = String(code || '').trim();
    const noPrefixMatch = normalized.match(/^No:\s*(.+)$/i);
    if (noPrefixMatch?.[1]) {
      return noPrefixMatch[1].trim();
    }
    return normalized;
  }
  //#endregion

  //#region Work Order Dialog
  openAddWorkOrderDialog(): void {
    const selectedPropertyIdControlValue = this.form.get('propertyId')?.value;
    const selectedPropertyId = selectedPropertyIdControlValue == null || String(selectedPropertyIdControlValue).trim() === ''
      ? null
      : String(selectedPropertyIdControlValue).trim();

    if (!selectedPropertyId) {
      this.toastr.warning('Please select a property before adding a work order.', 'Missing Property');
      return;
    }

    this.propertyService.getPropertyByGuid(selectedPropertyId).pipe(take(1)).subscribe({
      next: (property: PropertyResponse) => {
        this.dialog.open(TicketWorkOrderDialogComponent, {
          width: '98vw',
          maxWidth: '1600px',
          maxHeight: '95vh',
          disableClose: true,
          panelClass: 'ticket-work-order-dialog-panel',
          data: {
            property,
            workOrderId: 'new',
            maintenanceId: this.ticket?.ticketId ?? null,
            initialTitle: this.getTicketTitleForWorkOrder(),
            initialDescription: this.getTicketDescriptionForWorkOrder(),
            initialReservationId: this.getTicketReservationIdForWorkOrder(),
            onCreated: (workOrder: WorkOrderResponse) => {
              const workOrderCode = this.resolveWorkOrderCode(workOrder);
              this.appendTicketComment(`Work Order Created: ${workOrderCode}`, 'The work order was saved, but the ticket comment was not. Please add the comment to the ticket.');
            }
          }
        });
      },
      error: () => {
        this.toastr.error('The property could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }

  resolveWorkOrderCode(workOrder: WorkOrderResponse): string {
    const workOrderCode = String(workOrder.workOrderCode || '').trim();
    if (workOrderCode) {
      return workOrderCode;
    }
    return String(workOrder.workOrderId || '').trim() || 'Unknown';
  }

  getTicketTitleForWorkOrder(): string {
    return String(this.form.get('title')?.value ?? this.ticket?.title ?? '').trim();
  }

  getTicketDescriptionForWorkOrder(): string {
    const rawDescription = String(this.form.get('description')?.value ?? this.ticket?.description ?? '').trim();
    return this.htmlToPlainText(rawDescription).slice(0, 2048);
  }

  getTicketReservationIdForWorkOrder(): string | null {
    return this.normalizeId(this.selectedReservationIdFromShell)
      ?? this.normalizeId(this.ticket?.reservationId);
  }

  htmlToPlainText(html: string): string {
    const value = (html || '').trim();
    if (!value) {
      return '';
    }
    if (!/<[a-z][\s\S]*>/i.test(value)) {
      return value;
    }

    const doc = new DOMParser().parseFromString(value, 'text/html');
    return (doc.body.textContent || doc.body.innerText || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r\n/g, '\n')
      .trim();
  }

  openWorkOrderFromComment(code: string): void {
    const selectedPropertyId = this.getSelectedPropertyIdForDialogs();
    if (!selectedPropertyId) {
      this.toastr.warning('Please select a property first.', 'Missing Property');
      return;
    }

    this.propertyService.getPropertyByGuid(selectedPropertyId).pipe(take(1)).subscribe({
      next: (property: PropertyResponse) => {
        this.workOrderService.getWorkOrdersByPropertyId(selectedPropertyId).pipe(take(1)).subscribe({
          next: (workOrders: WorkOrderResponse[]) => {
            const targetCode = String(code || '').trim();
            const matched = (workOrders || []).find(workOrder =>
              String(workOrder.workOrderCode || '').trim().toLowerCase() === targetCode.toLowerCase())
              || null;
            if (!matched?.workOrderId) {
              this.toastr.warning('The work order in this comment could not be found.', 'Not Found');
              return;
            }
            this.dialog.open(TicketWorkOrderDialogComponent, {
              width: '95vw',
              maxWidth: '1300px',
              maxHeight: '95vh',
              disableClose: true,
              panelClass: 'ticket-work-order-dialog-panel',
              data: {
                property,
                maintenanceId: this.ticket?.ticketId ?? null,
                workOrderId: matched.workOrderId
              }
            });
          },
          error: () => {
            this.toastr.error('The work orders could not be loaded. Please try again later, or contact your administrator.', 'Error');
          }
        });
      },
      error: () => {
        this.toastr.error('The property could not be loaded. Please try again later, or contact your administrator.', 'Error');
      }
    });
  }
  //#endregion

  //#region Dialog Support Methods
  openAddAlertDialog(): void {
    const dialogData: AddAlertDialogData = {
      officeId: this.ticket?.officeId ?? null,
      propertyId: this.ticket?.propertyId ?? null,
      reservationId: this.ticket?.reservationId ?? null,
      ticketId: this.ticket?.ticketId ?? null,
      source: 'reservation'
    };
    this.dialog.open(AddAlertDialogComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '95vh',
      panelClass: 'add-alert-dialog-panel',
      data: dialogData
    });
  }

  appendTicketComment(noteText: string, errorMessage: string): void {
    const trimmedNote = String(noteText || '').trim();
    if (!this.ticket?.ticketId || !trimmedNote) {
      return;
    }

    const user = this.authService.getUser();
    const author = String(`${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || '').trim() || 'You';
    this.pendingTicketComments = [
      ...this.pendingTicketComments,
      {
        noteText: trimmedNote,
        createdOn: new Date().toISOString(),
        author
      }
    ];
    this.cdr.markForCheck();
    this.commentPersistQueue$.next({ noteText: trimmedNote, errorMessage });
  }

  persistAppendedTicketComment(noteText: string, errorMessage: string) {
    return defer(() => {
      if (!this.ticket?.ticketId) {
        this.removePendingTicketComment(noteText);
        return EMPTY;
      }

      const user = this.authService.getUser();
      const existing = this.ticket;
      const existingNotes: TicketNoteRequest[] = (existing.notes || [])
        .filter(note => Number(note.ticketNoteId) > 0)
        .map(note => ({
          ticketNoteId: note.ticketNoteId,
          ticketId: note.ticketId,
          note: note.note
        }));

      const request: TicketRequest = {
        ticketId: existing.ticketId,
        organizationId: user?.organizationId || existing.organizationId || '',
        officeId: existing.officeId,
        propertyId: existing.propertyId,
        reservationId: existing.reservationId,
        assigneeId: existing.assigneeId ?? null,
        agentId: existing.agentId ?? null,
        ticketCode: existing.ticketCode,
        title: existing.title,
        description: existing.description,
        stepsToReproduce: existing.stepsToReproduce ?? null,
        ticketStateTypeId: existing.ticketStateTypeId,
        needPermissionToEnter: !!existing.needPermissionToEnter,
        permissionGranted: !!existing.permissionGranted,
        ownerContacted: !!existing.ownerContacted,
        confirmedWithTenant: !!existing.confirmedWithTenant,
        followedUpWithOwner: !!existing.followedUpWithOwner,
        workOrderCompleted: !!existing.workOrderCompleted,
        isForRentAll: !!existing.isForRentAll,
        notes: [...existingNotes, {
          ticketId: existing.ticketId,
          note: noteText
        }],
        isActive: !!existing.isActive
      };

      return this.ticketService.updateTicket(request).pipe(
        take(1),
        tap(response => {
          this.ticket = response;
          this.removePendingTicketComment(noteText);
          this.cdr.markForCheck();
        })
      );
    }).pipe(
      catchError(() => {
        this.removePendingTicketComment(noteText);
        this.toastr.error(errorMessage, 'Warning', PartialResultToast);
        this.cdr.markForCheck();
        return EMPTY;
      })
    );
  }

  removePendingTicketComment(noteText: string): void {
    const index = this.pendingTicketComments.findIndex(comment => comment.noteText === noteText);
    if (index < 0) {
      return;
    }
    this.pendingTicketComments = [
      ...this.pendingTicketComments.slice(0, index),
      ...this.pendingTicketComments.slice(index + 1)
    ];
  }

  parseLinkedTicketNote(noteText: string): { type: 'receipt' | 'workOrder'; code: string; prefix?: string | null } | null {
    const receiptPrefix = 'Receipt Created:';
    const workOrderPrefix = 'Work Order Created:';
    if (noteText.startsWith(receiptPrefix)) {
      const remainder = noteText.substring(receiptPrefix.length).trim();
      const noMatch = remainder.match(/^(.*?)(No:\s*\d+)\s*$/i);
      if (noMatch?.[2]) {
        const prefix = this.normalizeText(noMatch[1] || null);
        const code = noMatch[2].trim();
        return { type: 'receipt', code, prefix };
      }
      return remainder ? { type: 'receipt', code: remainder, prefix: null } : null;
    }
    if (noteText.startsWith(workOrderPrefix)) {
      const code = noteText.substring(workOrderPrefix.length).trim();
      return code ? { type: 'workOrder', code } : null;
    }
    return null;
  }

  onTicketCommentLinkClick(type: 'receipt' | 'workOrder', code: string): void {
    if (type === 'receipt') {
      this.openReceiptFromComment(code);
      return;
    }
    this.openWorkOrderFromComment(code);
  }

  getSelectedPropertyIdForDialogs(): string | null {
    const selectedPropertyIdControlValue = this.form.get('propertyId')?.value;
    const selectedPropertyId = selectedPropertyIdControlValue == null || String(selectedPropertyIdControlValue).trim() === ''
      ? null
      : String(selectedPropertyIdControlValue).trim();
    return selectedPropertyId ?? this.ticket?.propertyId ?? null;
  }

  openCannotCloseDialog(): void {
    const dialogData: GenericModalData = {
      title: 'Ticket Cannot Be Closed',
      message: 'This ticket cannot be closed until all tenant and owner communications have occurred and all work orders are completed.',
      icon: 'warning' as any,
      iconColor: 'accent',
      no: '',
      yes: 'OK',
      callback: (dialogRef, result) => dialogRef.close(result),
      useHTML: false,
      hideClose: false
    };
    this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });
  }

  resolveUseStrictOnTickets(officeId: number | null | undefined): boolean {
    const resolvedOfficeId = officeId == null ? 0 : officeId;
    if (resolvedOfficeId <= 0) {
      return false;
    }
    return this.offices.some(office => office.officeId === resolvedOfficeId && office.useStrictOnTickets === true);
  }

  confirmTicketState(params: {
    currentStateTypeId: number;
    previousStateTypeId?: number;
    assigneeChanged: boolean;
    currentAssigneeId: string | null;
    hasReservation: boolean;
    useStrictOnTickets: boolean;
    areAllCommunicationCheckboxesChecked: boolean;
  }): { ticketStateTypeId: number; isAllowed: boolean } {
    let resolvedStateTypeId = Number(params.currentStateTypeId ?? 0);

    if (params.assigneeChanged) {
      if (!params.currentAssigneeId) {
        resolvedStateTypeId = TicketStateType.caseCreated;
      } else {
        resolvedStateTypeId = TicketStateType.assigned;
      }
    }

    const isAttemptingClose = resolvedStateTypeId === TicketStateType.closed;
    if (isAttemptingClose && params.hasReservation && params.useStrictOnTickets && !params.areAllCommunicationCheckboxesChecked) {
      return {
        ticketStateTypeId: Number(params.previousStateTypeId ?? TicketStateType.caseCreated),
        isAllowed: false
      };
    }

    return {
      ticketStateTypeId: resolvedStateTypeId,
      isAllowed: true
    };
  }

  canDeactivate(): boolean {
    if (this.embeddedInSettings || !this.form || !this.form.dirty) {
      return true;
    }

    return window.confirm('You have unsaved changes. Are you sure you want to leave this page?');
  }

  markFormInvalidFieldsAsTouchedAndDirty(): void {
    this.form.markAllAsTouched();
    Object.keys(this.form.controls).forEach(controlName => {
      const control = this.form.get(controlName);
      control?.markAsDirty();
      control?.updateValueAndValidity({ emitEvent: false });
    });
  }
  //#endregion

  //#region Print
  onPrint(): void {
    if (this.isAddMode || !this.ticket) {
      this.toastr.warning('Please save the ticket before printing.', 'No Ticket');
      return;
    }

    this.syncDescriptionEditorFromForm();
    const formValue = this.form.getRawValue();
    const assigneeId = formValue.assigneeId == null ? null : String(formValue.assigneeId);
    const agentId = formValue.reservationAgentId == null ? null : String(formValue.reservationAgentId);

    this.ticketPrintService.printFromTicket(this.ticket, {
      title: String(formValue.title || ''),
      description: String(formValue.description || ''),
      ticketStateTypeId: Number(formValue.ticketStateTypeId ?? this.ticket.ticketStateTypeId ?? 0),
      assigneeName: this.resolveAssigneeDisplayName(this.normalizeId(assigneeId), this.ticket.assigneeName || this.ticket.assignee || null),
      agentName: this.reservationAgentOptions.find(option => this.normalizeId(option.agentId) === this.normalizeId(agentId))?.displayName
        || this.normalizeText(this.ticket.agentName ?? null)
        || 'None',
      isActive: !!formValue.isActive,
      isForRentAll: !!formValue.isForRentAll,
      stepsToReproduce: formValue.stepsToReproduce ? String(formValue.stepsToReproduce) : null,
      needPermissionToEnter: !!formValue.needPermissionToEnter,
      permissionGranted: !!formValue.permissionGranted,
      ownerContacted: !!formValue.ownerContacted,
      confirmedWithTenant: !!formValue.confirmedWithTenant,
      followedUpWithOwner: !!formValue.followedUpWithOwner,
      workOrderCompleted: !!formValue.workOrderCompleted,
      lastModifiedDisplay: this.lastModifiedDisplay
    });
  }
  //#endregion

  //#region Utility Methods
  isRequiredFieldInvalid(controlName: string): boolean {
    const control = this.form?.get(controlName);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  back(): void {
    this.backEvent.emit();
  }

  syncDescriptionEditorFromForm(): void {
    this.syncRichEditorFromForm(this.descriptionEditor, 'description');
  }

  syncNoteEditorFromForm(): void {
    this.syncRichEditorFromForm(this.noteEditor, 'newNote');
  }

  syncStepsToReproduceEditorFromForm(): void {
    this.syncRichEditorFromForm(this.stepsToReproduceEditor, 'stepsToReproduce');
  }

  syncRichEditorFromForm(editorRef: ElementRef<HTMLDivElement> | undefined, controlName: string): void {
    const editor = editorRef?.nativeElement;
    if (!editor) {
      return;
    }

    const value = this.form?.get(controlName)?.value ?? '';
    const nextHtml = typeof value === 'string' ? value : String(value);
    if (editor.innerHTML !== nextHtml) {
      editor.innerHTML = nextHtml;
    }
  }

  syncStepsToReproduceRequired(): void {
    const control = this.form?.get('stepsToReproduce');
    if (!control) {
      return;
    }

    if (this.showStepsToReproduceField) {
      control.setValidators([controlValue => this.editorHasContent(String(controlValue.value || '')) ? null : { required: true }]);
    } else {
      control.clearValidators();
    }
    control.updateValueAndValidity({ emitEvent: false });
  }

  clearTicketLoading(): void {
    this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'ticket');
    this.syncPageReadyFromLoadItems();
  }

  syncPageReadyFromLoadItems(): void {
    this.isPageReady = this.itemsToLoad$.value.size === 0;
    this.cdr.markForCheck();
  }

  applyAgentFieldLabel(): void {
    const officeId = Number(this.selectedPropertyOfficeId ?? this.selectedOfficeIdFromShell ?? this.ticket?.officeId ?? 0);
    const scopedOfficeId = officeId > 0 ? officeId : null;
    this.agentFieldLabel = this.terminologyService.labelFor('Agent', scopedOfficeId);
    this.selectAgentLabel = this.terminologyService.replaceAgent('Select Agent', scopedOfficeId);
    this.markViewForCheck();
  }

  markViewForCheck(): void {
    this.cdr.markForCheck();
  }
  
  ngOnDestroy(): void {
    this.ticketImageObjectUrls.forEach(url => URL.revokeObjectURL(url));
    this.ticketImageObjectUrls.clear();
    this.destroy$.next();
    this.destroy$.complete();
    this.itemsToLoad$.complete();
  }
  //#endregion
}
