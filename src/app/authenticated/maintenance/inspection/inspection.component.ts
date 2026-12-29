import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterUrl } from '../../../app.routes';
import { Subject, catchError, finalize, forkJoin, map, of, switchMap, take, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { CommonMessage } from '../../../enums/common-message-enum';
import { MaterialModule } from '../../../material.module';
import { AuthService } from '../../../services/auth.service';
import { MappingService } from '../../../services/mapping.service';
import { ConfigService } from '../../../services/config.service';
import { PropertyResponse } from '../../properties/models/property.model';
import { DocumentType } from '../../documents/models/document-enum';
import { EmailType } from '../../email/models/email-enum';
import { EmailCreateDraftService } from '../../email/services/email-create-draft.service';
import { DocumentResponse, GenerateDocumentFromHtmlDto } from '../../documents/models/document.model';
import { DocumentService } from '../../documents/services/document.service';
import { GenericModalComponent } from '../../shared/modals/generic/generic-modal.component';
import { GenericModalData } from '../../shared/modals/generic/models/generic-modal-data';
import { ImageViewDialogComponent } from '../../shared/modals/image-view-dialog/image-view-dialog.component';
import { ImageViewDialogData } from '../../shared/modals/image-view-dialog/image-view-dialog-data';
import { ChecklistItem, ChecklistSection, ChecklistTemplateItem, INSPECTION_SECTIONS, SavedChecklistSection } from '../models/checklist-sections';
import { getInspectionType, getInspectionTypeFileSegment, getInspectionTypes, InspectionType } from '../models/maintenance-enums';
import { ChecklistIssueEntry, ChecklistMode, ChecklistType, InspectionRequest, InspectionResponse } from '../models/inspection.model';
import { MaintenanceRequest, MaintenanceResponse } from '../models/maintenance.model';
import { InspectionService } from '../services/inspection.service';
import { MaintenanceService } from '../services/maintenance.service';
import { PhotoRequest, PhotoResponse } from '../../documents/models/photo.model';
import { InspectionPhotoService } from '../services/inspection-photo.service';
import { UtilityService } from '../../../services/utility.service';
import { JwtUser } from '../../../public/login/models/jwt';
import { DialogMissingCountComponent } from './dialog-missing-count.component';
import { DialogChecklistIssuesComponent } from './dialog-checklist-issues.component';
import { UserGroups } from '../../users/models/user-enums';
import { UnsavedChangesDialogService } from '../../shared/modals/unsaved-changes/unsaved-changes-dialog.service';
import { PartialResultToast } from '../../../services/single-error-toastr.service';

@Component({
  standalone: true,
  selector: 'app-inspection',
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './inspection.component.html',
  styleUrl: './inspection.component.scss'
})
export class InspectionComponent implements OnChanges, OnDestroy, OnInit {

  @Input() property: PropertyResponse | null = null;
  @Input() templateJson: string | null = null;
  @Input() answersJson: string | null = null;
  /** When `mode` is readonly (e.g. dialog), optional type from the parent when API context is not loaded. */
  @Input() readonlyInspectionTypeId: number | null = null;
  @Input() mode: ChecklistMode = 'answer';
  @Input() checklistType: ChecklistType = 'inspection';
  /** Set by maintenance-shell title bar when embedding; required with Move-In / Move-Out inspection types. */
  @Input() titleBarReservationId: string | null = null;
  @Input() titleBarReservationDisplayText: string | null = null;
  /** True when the maintenance shell Inspection tab is active (drives title-bar reservation sync). */
  @Input() shellTabActive = false;
  @Input() saveRequestToken = 0;
  @Input() discardRequestToken = 0;
  @Output() inspectionSubmitted = new EventEmitter<void>();
  /** Emits persisted `activeInspection.reservationId` after load/save/patch so the maintenance shell title bar stays in sync. */
  @Output() titleBarReservationSync = new EventEmitter<string | null>();
  @Output() titleBarReservationUiChange = new EventEmitter<{ required: boolean; showError: boolean }>();
  @Output() unsavedChangesChange = new EventEmitter<boolean>();
  @Output() saveRequestCompleted = new EventEmitter<{ token: number; success: boolean }>();

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private documentService = inject(DocumentService);
  protected utilityService = inject(UtilityService);
  private inspectionPhotoService = inject(InspectionPhotoService);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  protected maintenanceService = inject(MaintenanceService);
  private inspectionService = inject(InspectionService);
  private mappingService = inject(MappingService);
  private configService = inject(ConfigService);
  private cdr = inject(ChangeDetectorRef);
  private unsavedChangesDialogService = inject(UnsavedChangesDialogService);
  private emailCreateDraftService = inject(EmailCreateDraftService);
  private router = inject(Router);

  inspectionTypeOptions = getInspectionTypes();
  inspectionTypeIdControl = new FormControl<number>(InspectionType.MoveOut, { nonNullable: true });
  shellReservationFieldTouched = false;
  formOutputBindingVersion$ = new Subject<void>();

  /** Cache of documentId -> blob URL for photos loaded via download API (private blob storage). */
  maxSourceImageBytes = 20 * 1024 * 1024; // 20 MB
  maxUploadedImageBytes = 1.5 * 1024 * 1024; // 1.5 MB target
  maxImageDimension = 1920;
  photoBlobUrlCache = new Map<string, string>();

  form: FormGroup;
  hasInitialized = false;
  activeMode: ChecklistMode = 'template';
  /** Extra confirmation before entering Template mode; starts locked. */
  isTemplateModeLocked = true;
  activeInspection: InspectionResponse | null = null;
  isSavingTemplateInternal: boolean = false;
  isSavingAnswersInternal: boolean = false;

  lastPropertyIdLoaded: string | null = null;
  draftLookupVersion = 0;
  propertyInspectionsCache: InspectionResponse[] = [];
  maintenanceRecord: MaintenanceResponse | null = null;

  inspectorName: string = '';
  todayDate: string = '';
  user: JwtUser | null = null;
  isAdmin = false;
  sectionTemplates: ChecklistSection[] = INSPECTION_SECTIONS;
  sections: ChecklistSection[] = [];
  sectionSetCounts: Record<string, number> = {};
  sectionSetItems: Record<string, ChecklistItem[][]> = {};
  nextItemId = 0;
  selectionModeOptions: Array<{ value: 'allRequired' | 'exactlyOne' | 'atLeastOne'; label: string }> = [
    { value: 'allRequired', label: 'All Required' },
    { value: 'exactlyOne', label: 'Exactly One' },
    { value: 'atLeastOne', label: 'At Least One' }
  ];

  isServiceError: boolean = false;
  destroy$ = new Subject<void>();

  //#region Checklist
  ngOnInit(): void {
    this.user = this.authService.getUser();
    this.isAdmin = this.authService.isAdmin() || this.authService.hasRole(UserGroups.PropertyManagerAdmin);
    this.todayDate = new Date().toLocaleDateString();
    this.inspectorName = `${this.user?.firstName || ''} ${this.user?.lastName || ''}`.trim() || 'Unknown User';
    this.sectionTemplates = INSPECTION_SECTIONS;
    this.activeMode = this.mode;

    this.initializeChecklistState();
    this.syncPropertyDrivenSections();
    this.loadChecklistContext();
    this.hasInitialized = true;

    this.inspectionTypeIdControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(type => {
      if (this.isReadonlyMode || this.isTemplateMode) {
        return;
      }
      if (type === InspectionType.Online) {
        this.shellReservationFieldTouched = false;
        this.titleBarReservationSync.emit(null);
      }
      if (this.hasInitialized) {
        this.applyDraftForCurrentInspectionType();
      }
      this.emitShellStateOutputs();
      this.cdr.markForCheck();
    });

    this.emitShellStateOutputs();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['saveRequestToken'] && !changes['saveRequestToken'].firstChange) {
      void this.saveChecklistDataAndWait().then(success =>
        this.saveRequestCompleted.emit({ token: this.saveRequestToken, success }));
    }

    if (changes['discardRequestToken'] && !changes['discardRequestToken'].firstChange) {
      this.discardUnsavedChanges();
      this.emitShellStateOutputs();
    }

    if (changes['shellTabActive']?.currentValue === true) {
      this.emitTitleBarReservationSync();
      this.emitShellStateOutputs();
      const propertyId = this.property?.propertyId ?? null;
      if (propertyId && !this.isReadonlyMode && !this.isTemplateMode) {
        this.loadChecklistAnswers(propertyId);
      }
    }

    if (!this.hasInitialized) {
      return;
    }

    if (changes['answersJson']) {
      const answersJson = this.answersJson?.trim() ?? '';
      if (answersJson.length > 0) {
        this.applySavedAnswersJson(answersJson);
      }
    }

    if (changes['property']) {
      const propertyId = this.property?.propertyId ?? null;
      const propertyReferenceChanged = !changes['property'].firstChange
        && changes['property'].previousValue !== changes['property'].currentValue;
      if (propertyId && (propertyId !== this.lastPropertyIdLoaded || propertyReferenceChanged)) {
        this.initializeChecklistState();
        this.syncPropertyDrivenSections();
        this.loadChecklistContext();
      }
    }

    if (changes['mode']) {
      this.activeMode = this.mode;
      this.applyModeState();
    }

    if (this.hasInitialized && changes['readonlyInspectionTypeId'] && this.isReadonlyMode) {
      this.patchInspectionTypeFromContext();
    }

    if (this.hasInitialized && changes['titleBarReservationId'] && this.hasShellReservationSelected) {
      this.shellReservationFieldTouched = false;
      this.emitShellStateOutputs();
      this.cdr.markForCheck();
    }

    if (changes['titleBarReservationId'] || changes['property']) {
      this.emitShellStateOutputs();
    }
  }

  emitShellStateOutputs(): void {
    this.unsavedChangesChange.emit(this.hasUnsavedChanges());
    this.titleBarReservationUiChange.emit({
      required: this.titleBarReservationRequired,
      showError: this.showTitleBarReservationError
    });
  }

  bindFormShellStateOutputs(): void {
    this.formOutputBindingVersion$.next();
    if (!this.form) {
      return;
    }
    this.form.valueChanges.pipe(
      takeUntil(this.formOutputBindingVersion$),
      takeUntil(this.destroy$)
    ).subscribe(() => this.emitShellStateOutputs());
    this.form.statusChanges.pipe(
      takeUntil(this.formOutputBindingVersion$),
      takeUntil(this.destroy$)
    ).subscribe(() => this.emitShellStateOutputs());
  }

  initializeChecklistState(): void {
    this.sections = this.sectionTemplates.map(section => ({
      ...section,
      selectionMode: section.selectionMode ?? 'allRequired',
      items: [...section.items]
    }));
    this.sectionSetCounts = {};
    this.sectionSetItems = {};
    this.form = this.fb.group({});

    this.sections.forEach(section => {
      this.sectionSetCounts[section.key] = 1;
      this.sectionSetItems[section.key] = [
        section.items.map(itemText => this.createChecklistItem(itemText))
      ];
      this.addControlsForSet(section.key, 0);
    });

    this.applyModeState();
    this.bindFormShellStateOutputs();
    this.emitShellStateOutputs();
  }
  //#endregion

  //#region Checklist Template Manipulation
  parseSavedSections(rawChecklistJson: string): SavedChecklistSection[] | null {
    try {
      let checklistRoot = JSON.parse(rawChecklistJson) as {
        sections?: SavedChecklistSection[];
        inspectionCheckList?: string;
      };

      if (typeof checklistRoot.inspectionCheckList === 'string') {
        checklistRoot = JSON.parse(checklistRoot.inspectionCheckList) as { sections?: SavedChecklistSection[] };
      }

      const rawSections = Array.isArray(checklistRoot.sections) ? checklistRoot.sections : [];
      const validSections = rawSections.filter(section => typeof section?.key === 'string' && Array.isArray(section.sets));

      return validSections.length > 0 ? validSections : null;
    } catch {
      return null;
    }
  }

  applySavedChecklistJson(rawChecklistJson: string): boolean {
    const parsedSections = this.parseSavedSections(rawChecklistJson);
    if (!parsedSections || parsedSections.length === 0) {
      return false;
    }

    const templateByKey = new Map(this.sectionTemplates.map(section => [section.key, section]));

    this.sections = [];
    this.sectionSetCounts = {};
    this.sectionSetItems = {};
    this.form = this.fb.group({});

    parsedSections.forEach(savedSection => {
      const templateSection = templateByKey.get(savedSection.key);
      const title = savedSection.title || templateSection?.title || savedSection.key;
      const hint = templateSection?.hint;
      const baseItems = templateSection?.items || [];

      const sets = (savedSection.sets && savedSection.sets.length > 0)
        ? savedSection.sets
        : [baseItems.map(item => ({
          text: item.text,
          requiresPhoto: item.requiresPhoto,
          requiresCount: item.requiresCount ?? false,
          count: item.count ?? null,
          photoPath: null,
          checked: false,
          isEditable: this.getDefaultItemEditable(),
          issue: null,
          hasIssue: false
        }))];

      this.sections.push({
        key: savedSection.key,
        title,
        hint,
        selectionMode: savedSection.selectionMode ?? templateSection?.selectionMode ?? 'allRequired',
        items: [...baseItems]
      });

      this.sectionSetCounts[savedSection.key] = sets.length;
      this.sectionSetItems[savedSection.key] = sets.map(setItems => {
        const isAnswerOnlySet = setItems.every(item => !item.text);
        if (isAnswerOnlySet) {
          const templateItemsForSet = baseItems.length > 0 ? baseItems : [];
          return templateItemsForSet.map((item, index) => {
            const saved = setItems[index];
            const state = this.savedCheckboxState(saved);
            return this.createChecklistItem(
              item,
              this.getDefaultItemEditable(),
              state.on,
              saved && typeof saved === 'object' ? saved.photoPath ?? null : null,
              saved && typeof saved === 'object' ? saved.documentId || null : null,
              saved && typeof saved === 'object' ? saved.count ?? item.count ?? null : item.count ?? null,
              saved && typeof saved === 'object' ? saved.issue ?? null : null,
              state.red
            );
          });
        }

        return setItems.map(item => {
          const state = this.savedCheckboxState(item);
          return this.createChecklistItem(
            {
              text: item.text,
              requiresPhoto: item.requiresPhoto,
              requiresCount: item.requiresCount ?? baseItems.find(templateItem => templateItem.text === item.text)?.requiresCount ?? false
            },
            item.isEditable === true,
            state.on,
            item.photoPath ?? null,
            item.documentId || null,
            item.count ?? null,
            item.issue ?? null,
            state.red
          );
        });
      });

      for (let repeatIndex = 0; repeatIndex < sets.length; repeatIndex += 1) {
        this.addControlsForSet(savedSection.key, repeatIndex);
      }

      const notesControl = this.form.get(this.notesControlName(savedSection.key));
      if (notesControl) {
        notesControl.setValue(savedSection.notes || '');
      }
    });

    this.applyModeState();
    this.setDraftCheckboxesOn();
    return true;
  }

  savedCheckboxState(item: { checked?: boolean; hasIssue?: boolean } | boolean | null | undefined): { on: boolean; red: boolean } {
    if (item === true) {
      return { on: true, red: false };
    }
    if (typeof item !== 'object' || item === null || item.checked !== true) {
      return { on: false, red: false };
    }
    return { on: true, red: item.hasIssue === true };
  }

  setDraftCheckboxesOn(): { found: number; green: number; red: number; setOn: number } {
    let found = 0;
    let green = 0;
    let red = 0;
    let setOn = 0;
    this.sections.forEach(section => {
      this.getRepeatIndexes(section.key).forEach(repeatIndex => {
        this.getSetItems(section.key, repeatIndex).forEach(item => {
          if (item.checked !== true) {
            return;
          }
          found += 1;
          if (item.hasIssue === true) {
            red += 1;
          } else {
            green += 1;
          }
          const control = this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id));
          if (!control) {
            return;
          }
          control.setValue(true, { emitEvent: false });
          setOn += 1;
        });
      });
    });
    return { found, green, red, setOn };
  }

  buildChecklistTemplateJson(): string {
    const payload = {
      sections: this.sections.map(section => ({
        key: section.key,
        title: section.title,
        selectionMode: section.selectionMode ?? 'allRequired',
        notes: this.form.get(this.notesControlName(section.key))?.value || '',
        sets: this.getRepeatIndexes(section.key).map(repeatIndex =>
          this.getSetItems(section.key, repeatIndex).map(item => ({
            text: item.text,
            requiresPhoto: item.requiresPhoto,
            requiresCount: item.requiresCount,
            count: item.requiresCount
              ? this.getCountValue(section.key, repeatIndex, item.id)
              : null,
            isEditable: item.isEditable,
            photoPath: item.photoPath ?? null,
            issue: item.issue ?? null,
            hasIssue: item.hasIssue === true
          }))
        )
      }))
    };

    return JSON.stringify(payload);
  }

  buildDefaultTemplateJson(sections: ChecklistSection[], defaultIsEditable: boolean): string {
    const payload = {
      sections: sections.map(section => ({
        key: section.key,
        title: section.title,
        selectionMode: section.selectionMode ?? 'allRequired',
        notes: '',
        sets: [
          section.items.map(item => ({
            text: item.text,
            requiresPhoto: item.requiresPhoto,
            requiresCount: false,
            count: null,
            isEditable: defaultIsEditable,
            photoPath: null as string | null,
            issue: null as string | null,
            hasIssue: false
          }))
        ]
      }))
    };
    return JSON.stringify(payload);
  }

  upsertMaintenanceTemplate(checklistJson: string) {
    if (!this.property) {
      return of(null);
    }

    return this.maintenanceService.getByPropertyId(this.property.propertyId).pipe(take(1),
      switchMap((latest) => {
        const existing = latest ?? this.maintenanceRecord ?? null;
        const payload: MaintenanceRequest = {
          maintenanceId: existing?.maintenanceId,
          organizationId: existing?.organizationId ?? this.user?.organizationId ?? this.property!.organizationId,
          officeId: existing?.officeId ?? this.property!.officeId,
          officeName: existing?.officeName ?? this.property!.officeName ?? '',
          propertyId: this.property!.propertyId,
          inspectionCheckList: checklistJson,
          notes: existing?.notes ?? null,
          isActive: existing?.isActive ?? true
        };

        return payload.maintenanceId
          ? this.maintenanceService.updateMaintenance(payload)
          : this.maintenanceService.createMaintenance({ ...payload, maintenanceId: undefined });
      })
    );
  }

  saveTemplate(onComplete?: (saved: boolean) => void): void {
    if (!this.property) {
      onComplete?.(false);
      return;
    }

    const checklistJson = this.buildChecklistTemplateJson();
    const emptyAnswersJson = this.buildEmptyChecklistAnswersJson();
    this.isSavingTemplateInternal = true;
    this.isServiceError = false;
    this.syncInspectionTypeIdControlDisabledForSave();

    this.upsertMaintenanceTemplate(checklistJson).pipe(take(1),
      switchMap((savedMaintenance) => {
        this.maintenanceRecord = savedMaintenance;
        const createDraftPayload: InspectionRequest = {
          organizationId: savedMaintenance.organizationId || this.user?.organizationId || this.property?.organizationId || '',
          officeId: savedMaintenance.officeId || this.property.officeId,
          propertyId: this.property!.propertyId,
          maintenanceId: savedMaintenance.maintenanceId || '',
          inspectionTypeId: this.inspectionTypeIdControl.value,
          inspectionCheckList: emptyAnswersJson,
          documentPath: null,
          isActive: true,
          reservationId: this.reservationIdForInspectionPayload(undefined)
        };
        return this.inspectionService.createInspection(createDraftPayload).pipe(take(1),
          map((savedInspectionResponse) => ({ savedMaintenance, savedInspectionResponse }))
        );
      }),
      finalize(() => {
        this.isSavingTemplateInternal = false;
        this.syncInspectionTypeIdControlDisabledForSave();
      })
    ).subscribe({
      next: ({ savedMaintenance, savedInspectionResponse }: { savedMaintenance: MaintenanceResponse; savedInspectionResponse: InspectionResponse }) => {
        this.maintenanceRecord = savedMaintenance;
        this.activeInspection = this.mappingService.mapInspection(savedInspectionResponse);
        this.patchInspectionTypeFromContext();
        this.activeMode = 'answer';
        this.isTemplateModeLocked = true;
        this.applyModeState();
        this.applySavedAnswersJson(this.activeInspection.inspectionCheckList || emptyAnswersJson);
        this.captureSavedStateSignature();
        this.toastr.success('Template saved successfully', CommonMessage.Success);
        onComplete?.(true);
      },
      error: () => {
        this.isServiceError = true;
        this.toastr.error('The inspection draft could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
        onComplete?.(false);
      }
    });
  }

  createMaintenanceWithDefaultTemplate(propertyId: string): void {
    if (!this.property) {
      return;
    }

    const payload: MaintenanceRequest = {
      organizationId: this.property.organizationId ?? this.user?.organizationId ?? '',
      officeId: this.property.officeId ?? 0,
      officeName: this.property.officeName ?? '',
      propertyId,
      inspectionCheckList: this.buildDefaultTemplateJson(INSPECTION_SECTIONS, false),
      notes: null,
      isActive: true
    };

    this.maintenanceService.createMaintenance(payload).pipe(take(1)).subscribe({
      next: (saved) => {
        this.maintenanceRecord = saved;
        const savedTemplateJson = saved?.inspectionCheckList?.trim() ?? '';
        if (savedTemplateJson.length > 0) {
          this.applySavedChecklistJson(savedTemplateJson);
        }
        this.activeMode = 'template';
        this.isTemplateModeLocked = false;
        this.applyModeState();
        this.loadChecklistAnswers(propertyId);
      },
      error: () => {
        this.maintenanceRecord = null;
      }
    });
  }

  applySavedAnswersJson(rawChecklistJson: string): boolean {
    try {
      let parsedRoot = JSON.parse(rawChecklistJson) as {
        sections?: Array<{
          key?: string;
          title?: string;
          selectionMode?: 'allRequired' | 'exactlyOne' | 'atLeastOne';
          notes?: string;
          sets?: Array<Array<{ text?: string; checked?: boolean; photoPath?: string | null; documentId?: string | null; count?: number | null; requiresCount?: boolean; issue?: string | null; hasIssue?: boolean } | boolean>>;
        }>;
        inspectionCheckList?: string;
      };

      const nestedChecklistJson = typeof parsedRoot.inspectionCheckList === 'string'
        ? parsedRoot.inspectionCheckList
        : null;
      if (nestedChecklistJson) {
        parsedRoot = JSON.parse(nestedChecklistJson) as {
          sections?: Array<{
            key?: string;
            title?: string;
            selectionMode?: 'allRequired' | 'exactlyOne' | 'atLeastOne';
            notes?: string;
            sets?: Array<Array<{ text?: string; checked?: boolean; photoPath?: string | null; documentId?: string | null; count?: number | null; requiresCount?: boolean; issue?: string | null; hasIssue?: boolean } | boolean>>;
          }>;
        };
      }

      const rawSections = Array.isArray(parsedRoot.sections) ? parsedRoot.sections : [];
      if (rawSections.length === 0) {
        return false;
      }

      let hasAppliedAnswers = false;
      rawSections.forEach(sectionObject => {
        const section = this.findSectionForSavedAnswers(sectionObject);
        if (!section) {
          return;
        }
        if (sectionObject.selectionMode === 'allRequired' || sectionObject.selectionMode === 'exactlyOne' || sectionObject.selectionMode === 'atLeastOne') {
          section.selectionMode = sectionObject.selectionMode;
        }

        const sectionSets = Array.isArray(sectionObject.sets) ? sectionObject.sets : [];
        if (sectionSets.length === 0) {
          return;
        }

        const targetSetCount = Math.max(1, sectionSets.length);
        this.syncSectionSetCount(section.key, targetSetCount);

        for (let repeatIndex = 0; repeatIndex < targetSetCount; repeatIndex += 1) {
          const answerSet = Array.isArray(sectionSets[repeatIndex]) ? sectionSets[repeatIndex] : [];
          const setItems = this.getSetItems(section.key, repeatIndex);
          const unusedAnswers = answerSet.map(value => ({ value, used: false }));
          setItems.forEach((item, itemIndex) => {
            const control = this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id));
            if (!control) {
              return;
            }

            const itemText = item.text.trim();
            let match = itemText
              ? unusedAnswers.find(answer => !answer.used && this.savedAnswerText(answer.value) === itemText)
              : undefined;
            if (!match) {
              const byIndex = unusedAnswers[itemIndex];
              if (byIndex && !byIndex.used && !this.savedAnswerText(byIndex.value)) {
                match = byIndex;
              }
            }
            if (match) {
              match.used = true;
            }
            this.applySavedAnswerToItem(section.key, repeatIndex, item, match?.value);
          });
        }

        const notesControl = this.form.get(this.notesControlName(section.key));
        if (notesControl && typeof sectionObject.notes === 'string') {
          notesControl.setValue(sectionObject.notes, { emitEvent: false });
        }

        hasAppliedAnswers = true;
      });

      if (hasAppliedAnswers) {
        this.loadPhotoBlobUrls();
      }
      return hasAppliedAnswers;
    } catch {
      return false;
    }
  }

  findSectionForSavedAnswers(sectionObject: { key?: string; title?: string }): ChecklistSection | undefined {
    const sectionKey = typeof sectionObject.key === 'string' ? sectionObject.key.trim() : '';
    const byKey = sectionKey ? this.sections.find(section => section.key === sectionKey) : undefined;
    if (byKey) {
      return byKey;
    }
    const title = typeof sectionObject.title === 'string' ? sectionObject.title.trim() : '';
    if (!title) {
      return undefined;
    }
    return this.sections.find(section => section.title.trim() === title);
  }

  savedAnswerText(answerValue: { text?: string } | boolean | undefined): string {
    if (typeof answerValue !== 'object' || answerValue === null || typeof answerValue.text !== 'string') {
      return '';
    }
    return answerValue.text.trim();
  }

  applySavedAnswerToItem(
    sectionKey: string,
    repeatIndex: number,
    item: ChecklistItem,
    answerValue: { checked?: boolean; photoPath?: string | null; documentId?: string | null; count?: number | null; issue?: string | null; hasIssue?: boolean } | boolean | undefined
  ): void {
    const control = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id));
    if (!control) {
      return;
    }
    const isChecked = typeof answerValue === 'boolean' ? answerValue === true : answerValue?.checked === true;
    item.photoPath = typeof answerValue === 'object' && answerValue !== null && typeof answerValue.photoPath === 'string' ? answerValue.photoPath : null;
    item.documentId = typeof answerValue === 'object' && answerValue !== null && typeof answerValue.documentId === 'string' ? answerValue.documentId : null;
    item.count = typeof answerValue === 'object' && answerValue !== null && typeof answerValue.count === 'number' ? answerValue.count : null;
    const rawIssue = typeof answerValue === 'object' && answerValue !== null && typeof answerValue.issue === 'string' ? answerValue.issue : null;
    item.issue = rawIssue;
    item.hasIssue = typeof answerValue === 'object' && answerValue !== null && typeof answerValue.hasIssue === 'boolean'
      ? answerValue.hasIssue
      : !!(rawIssue && rawIssue.trim().length > 0);
    item.checked = isChecked;
    const countControl = this.form.get(this.countControlNameById(sectionKey, repeatIndex, item.id));
    if (countControl) {
      countControl.setValue(item.count, { emitEvent: false });
    }
    const issueControl = this.form.get(this.issueControlNameById(sectionKey, repeatIndex, item.id));
    if (issueControl) {
      issueControl.setValue(item.issue ?? '', { emitEvent: false });
    }
    control.setValue(isChecked, { emitEvent: false });
  }

  loadPhotoBlobUrls(): void {
    const documentIdsToLoad = new Set<string>();
    Object.values(this.sectionSetItems).forEach(sets => {
      sets.forEach(items => {
        items.forEach(item => {
          if (item.documentId && this.isLikelyGuid(item.documentId) && !item.displayDataUrl && !this.photoBlobUrlCache.has(item.documentId)) {
            documentIdsToLoad.add(item.documentId);
          }
        });
      });
    });
    documentIdsToLoad.forEach(photoId => {
      this.inspectionPhotoService.getPhotoByGuid(photoId).pipe(take(1)).subscribe({
        next: (response: PhotoResponse) => {
          let viewUrl: string | null = null;
          if (response.fileDetails?.file) {
            const contentType = response.fileDetails.contentType || 'image/jpeg';
            viewUrl = `data:${contentType};base64,${response.fileDetails.file}`;
          } else if (response.fileDetails?.dataUrl) {
            viewUrl = response.fileDetails.dataUrl;
          } else if (response.photoPath) {
            viewUrl = this.normalizePhotoPath(response.photoPath);
          }
          if (viewUrl) {
            this.photoBlobUrlCache.set(photoId, viewUrl);
            this.cdr.markForCheck();
          }
        },
        error: () => {}
      });
    });
  }
  //#endregion

  //#region CheckList Top Buttons
  isSectionCountedAsSingleUnit(section: ChecklistSection): boolean {
    return section.selectionMode === 'exactlyOne' || section.selectionMode === 'atLeastOne';
  }

  isSelectionModeSectionComplete(section: ChecklistSection): boolean {
    for (let repeatIndex = 0; repeatIndex < this.getSetCount(section.key); repeatIndex += 1) {
      const setItems = this.getSetItems(section.key, repeatIndex);
      if (!setItems.length) {
        return false;
      }

      const checkedItems = setItems.filter(item =>
        !!this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id))?.value
      );
      if (checkedItems.some(item => item.hasIssue === true)) {
        return false;
      }

      if (section.selectionMode === 'exactlyOne') {
        if (checkedItems.length !== 1) {
          return false;
        }
      } else if (section.selectionMode === 'atLeastOne') {
        if (checkedItems.length < 1) {
          return false;
        }
      }

      const allCheckedItemsHaveValidCount = checkedItems.every(item => {
        if (!item.requiresCount) {
          return true;
        }
        const countValue = this.getCountValue(section.key, repeatIndex, item.id);
        return typeof countValue === 'number' && !Number.isNaN(countValue);
      });
      if (!allCheckedItemsHaveValidCount) {
        return false;
      }
    }

    return true;
  }

  clearAll(): void {
    const applyLocalClear = (): void => {
      const patch: Record<string, unknown> = {};
      this.sections.forEach(section => {
        patch[this.notesControlName(section.key)] = '';
        for (let repeatIndex = 0; repeatIndex < this.getSetCount(section.key); repeatIndex += 1) {
          this.getSetItems(section.key, repeatIndex).forEach(item => {
            patch[this.itemControlNameById(section.key, repeatIndex, item.id)] = false;
            patch[this.countControlNameById(section.key, repeatIndex, item.id)] = null;
            patch[this.issueControlNameById(section.key, repeatIndex, item.id)] = '';
            item.count = null;
            item.photoPath = null;
            item.documentId = null;
            item.displayDataUrl = null;
            item.issue = null;
            item.hasIssue = false;
          });
        }
      });
      this.form.patchValue(patch, { emitEvent: false });
      this.photoBlobUrlCache.clear();
    };
    const autoSaveClearedInspection = (): void => {
      if (this.isReadonlyMode || this.isTemplateMode || this.isSavingInProgress) {
        return;
      }
      this.saveAnswersData(false);
    };

    this.deleteChecklistPhotoDocuments().pipe(take(1)).subscribe({
      next: () => {
        applyLocalClear();
        autoSaveClearedInspection();
      },
      error: () => {
        applyLocalClear();
        this.toastr.error('Some photos could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        autoSaveClearedInspection();
      }
    });
  }

  resetChecklist(): void {
    this.initializeChecklistState();
    this.applyModeState();
  }
  //#endregion

  //#region Saving Methods
  reservationIdForInspectionPayload(serverReservation: string | null | undefined): string | null {
    if (this.inspectionTypeIdControl.value === InspectionType.Online) {
      return null;
    }
    const shell = this.titleBarReservationId?.trim();
    if (shell) {
      return shell;
    }
    if (serverReservation != null && String(serverReservation).trim() !== '') {
      return String(serverReservation).trim();
    }
    return null;
  }

  validateShellReservationForSubmit(): boolean {
    return this.validateReservationForMoveInspection();
  }

  validateReservationForMoveInspection(): boolean {
    if (this.isReadonlyMode || this.isTemplateMode) {
      return true;
    }
    const inspectionType = this.inspectionTypeIdControl.value;
    if (inspectionType !== InspectionType.MoveIn && inspectionType !== InspectionType.MoveOut) {
      return true;
    }
    if (this.hasShellReservationSelected) {
      return true;
    }
    this.shellReservationFieldTouched = true;
    this.emitShellStateOutputs();
    this.cdr.markForCheck();
    this.toastr.error('Please select a reservation for Move-In and Move-Out inspections.', CommonMessage.Error);
    return false;
  }

  inspectionDraftDocumentPath(): string {
    return this.utilityService.generateInspectionDraftFileName(
      this.property?.propertyCode,
      getInspectionTypeFileSegment(this.inspectionTypeIdControl.value)
    );
  }

  inspectionDraftJsonFileName(): string {
    return this.inspectionDraftDocumentPath().replace(/\.pdf$/i, '.json');
  }

  finishInspectionSave(submitInspection: boolean, checklistJson: string, complete: (saved: boolean) => void): void {
    if (submitInspection) {
      this.toastr.success('Inspection submitted successfully', CommonMessage.Success);
      this.activeInspection = null;
      this.handleInspectionSubmitted();
      complete(true);
      return;
    }

    const officeId = this.maintenanceRecord?.officeId || this.property?.officeId;
    const propertyId = this.property?.propertyId;
    if (!officeId || !propertyId) {
      this.isServiceError = true;
      this.toastr.error('The inspection was saved, but the draft was not updated. Please contact your administrator.', CommonMessage.Error, PartialResultToast);
      complete(false);
      return;
    }

    const jsonFileName = this.inspectionDraftJsonFileName();
    const draftName = jsonFileName.replace(/\.json$/i, '');
    this.documentService.upsertDocumentByName({
      fileName: draftName,
      officeId,
      propertyId,
      reservationId: this.reservationIdForInspectionPayload(this.activeInspection?.reservationId),
      documentTypeId: DocumentType.Inspection,
      fileDetails: {
        file: this.draftChecklistBase64(checklistJson),
        fileName: jsonFileName,
        contentType: 'application/json'
      }
    }).pipe(take(1)).subscribe({
      next: () => {
        this.toastr.success('Inspection saved successfully', CommonMessage.Success);
        complete(true);
      },
      error: () => {
        this.isServiceError = true;
        this.toastr.error('The inspection was saved, but the draft was not updated. Please contact your administrator.', CommonMessage.Error, PartialResultToast);
        complete(false);
      }
    });
  }

  draftChecklistBase64(checklistJson: string): string {
    const bytes = new TextEncoder().encode(checklistJson);
    let binary = '';
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  deleteInspectionDraftDocument() {
    const officeId = this.maintenanceRecord?.officeId || this.property?.officeId;
    const propertyId = this.property?.propertyId;
    if (!officeId || !propertyId) {
      return of(void 0);
    }

    const draftFileName = this.inspectionDraftDocumentPath().replace(/\.pdf$/i, '');
    return this.documentService.getDocuments({
      officeIds: [officeId],
      propertyId,
      documentTypeIds: DocumentType.Inspection
    }).pipe(
      take(1),
      switchMap(documents => {
        const draftDocument = (documents || []).find(doc =>
          String(doc.fileName ?? '').trim().toLowerCase() === draftFileName.toLowerCase()
        );
        if (!draftDocument?.documentId) {
          return of(void 0);
        }
        return this.documentService.deleteDocument(draftDocument.documentId).pipe(map(() => void 0));
      }),
      catchError(() => of(void 0))
    );
  }

  handleInspectionSubmitted(): void {
    this.inspectionSubmitted.emit();
  }

  syncInspectionTypeIdControlDisabledForSave(): void {
    if (this.isSavingTemplateInternal || this.isSavingAnswersInternal) {
      this.inspectionTypeIdControl.disable({ emitEvent: false });
    } else {
      this.inspectionTypeIdControl.enable({ emitEvent: false });
    }
  }

  captureSavedStateSignature(): void {
    this.form?.markAsPristine();
    this.form?.markAsUntouched();
    this.inspectionTypeIdControl.markAsPristine();
    this.emitShellStateOutputs();
  }

  patchInspectionTypeFromContext(): void {
    const id =
      (this.isReadonlyMode ? this.readonlyInspectionTypeId : null) ??
      this.activeInspection?.inspectionTypeId ??
      InspectionType.MoveOut;
    this.inspectionTypeIdControl.setValue(id, { emitEvent: false });
    this.inspectionTypeIdControl.markAsPristine();
    if (this.hasReservationResolved) {
      this.shellReservationFieldTouched = false;
    }
    this.emitTitleBarReservationSync();
    this.emitShellStateOutputs();
  }

  emitTitleBarReservationSync(): void {
    const rid = (this.activeInspection?.reservationId || '').trim();
    this.titleBarReservationSync.emit(rid.length > 0 ? rid : null);
  }

  markTemplateChanged(): void {
    if (!this.isTemplateMode || !this.form) {
      return;
    }
    this.form.markAsDirty();
    this.emitShellStateOutputs();
  }

  hasUnsavedChanges(): boolean {
    if (this.isReadonlyMode || this.isSavingInProgress || !this.form) {
      return false;
    }
    if (!this.isTemplateMode && this.inspectionTypeIdControl.dirty) {
      return true;
    }
    if (!this.isTemplateMode && this.titleBarReservationDirty) {
      return true;
    }
    return this.form.dirty;
  }

  async confirmNavigationWithUnsavedChanges(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) {
      return true;
    }
    const action = await this.unsavedChangesDialogService.confirmLeaveOrSave();
    if (action === 'save') {
      return this.saveChecklistDataAndWait();
    }
    this.discardUnsavedChanges();
    return true;
  }

  @HostListener('window:beforeunload', ['$event'])
  handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) {
      return;
    }
    event.preventDefault();
    event.returnValue = '';
  }

  discardUnsavedChanges(): void {
    if (this.isTemplateMode) {
      const savedTemplateJson = this.maintenanceRecord?.inspectionCheckList?.trim() ?? '';
      if (savedTemplateJson.length > 0) {
        this.applySavedChecklistJson(savedTemplateJson);
      } else {
        this.resetChecklist();
      }
      this.captureSavedStateSignature();
      return;
    }

    const draft = this.getDraftInspectionForType(
      this.propertyInspectionsCache,
      this.inspectionTypeIdControl.value
    );
    this.activeInspection = draft;
    const savedAnswersJson = draft?.inspectionCheckList?.trim() ?? '';
    if (savedAnswersJson.length > 0) {
      this.applySavedAnswersJson(savedAnswersJson);
    } else {
      this.applySavedAnswersJson(this.buildEmptyChecklistAnswersJson());
    }
    if (draft?.reservationId) {
      this.titleBarReservationSync.emit(draft.reservationId);
    } else if (this.inspectionTypeIdControl.value === InspectionType.Online) {
      this.titleBarReservationSync.emit(null);
    }
    this.captureSavedStateSignature();
    this.emitShellStateOutputs();
  }

  saveChecklistData(submitRequested: boolean = false, onComplete?: (saved: boolean) => void): void {
    if (this.isReadonlyMode) {
      onComplete?.(false);
      return;
    }

    if (this.isTemplateMode) {
      this.saveTemplate(onComplete);
      return;
    }

    if (!this.validateReservationForMoveInspection()) {
      onComplete?.(false);
      return;
    }

    this.saveAnswersData(submitRequested, onComplete);
  }

  saveChecklistDataAndWait(submitRequested: boolean = false): Promise<boolean> {
    return new Promise(resolve => this.saveChecklistData(submitRequested, resolve));
  }

  buildChecklistAnswersJson(): string {
    const payload = {
      sections: this.sections.map(section => ({
        key: section.key,
        title: section.title,
        selectionMode: section.selectionMode ?? 'allRequired',
        notes: this.form.get(this.notesControlName(section.key))?.value || '',
        sets: this.getRepeatIndexes(section.key).map(repeatIndex =>
          this.getSetItems(section.key, repeatIndex).map(item =>
            ({
              text: item.text,
              requiresPhoto: item.requiresPhoto,
              requiresCount: item.requiresCount,
              count: item.requiresCount
                ? this.getCountValue(section.key, repeatIndex, item.id)
                : null,
              checked: !!this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id))?.value,
              photoPath: item.photoPath ?? null,
              documentId: item.documentId ?? null,
              issue: item.issue ?? null,
              hasIssue: item.hasIssue === true
            })
          )
        )
      }))
    };

    return JSON.stringify(payload);
  }

  buildEmptyChecklistAnswersJson(): string {
    const payload = {
      sections: this.sections.map(section => ({
        key: section.key,
        title: section.title,
        selectionMode: section.selectionMode ?? 'allRequired',
        notes: '',
        sets: this.getRepeatIndexes(section.key).map(repeatIndex =>
          this.getSetItems(section.key, repeatIndex).map(item => ({
            text: item.text,
            requiresPhoto: item.requiresPhoto,
            requiresCount: item.requiresCount,
            count: null,
            checked: false,
            photoPath: null,
            documentId: null,
            issue: null,
            hasIssue: false
          }))
        )
      }))
    };

    return JSON.stringify(payload);
  }

  /** Delete individual checklist photos via photo API (same as we use getPhotoByGuid to load them). */
  deleteChecklistPhotoDocuments() {
    const photoIds = Array.from(new Set(
      this.sections
        .flatMap(section => this.getRepeatIndexes(section.key)
          .flatMap(repeatIndex => this.getSetItems(section.key, repeatIndex)))
        .map(item => item.documentId ?? null)
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    ));

    if (photoIds.length === 0) {
      return of(void 0);
    }

    return forkJoin(
      photoIds.map(photoId => this.inspectionPhotoService.deletePhoto(photoId).pipe(take(1)))
    ).pipe(map(() => void 0));
  }

  saveAnswersData(submitRequested: boolean = false, onComplete?: (saved: boolean) => void): void {
    let hasCompleted = false;
    const complete = (saved: boolean): void => {
      if (hasCompleted) {
        return;
      }
      hasCompleted = true;
      this.cdr.markForCheck();
      onComplete?.(saved);
    };

    const inspectionChecklistJson = this.buildChecklistAnswersJson();
    if (!this.property) {
      complete(false);
      return;
    }
    if (!this.maintenanceRecord?.maintenanceId) {
      this.toastr.error('The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
      complete(false);
      return;
    }

    const shouldSubmitInspection = submitRequested && this.isChecklistFullyComplete(inspectionChecklistJson);
    if (shouldSubmitInspection && !this.validateShellReservationForSubmit()) {
      complete(false);
      return;
    }

    this.isSavingAnswersInternal = true;
    this.isServiceError = false;
    this.syncInspectionTypeIdControlDisabledForSave();

    const persistInspection = (generatedDocumentPath: string | null): void => {
      const resolvedDocumentPath = generatedDocumentPath
        ?? (shouldSubmitInspection ? null : this.inspectionDraftJsonFileName());
      if (this.activeInspection) {
        this.inspectionService.getInspectionById(this.activeInspection.inspectionId).pipe(take(1)).subscribe({
          next: (latestInspection) => {
            const updatePayload: InspectionRequest = {
              inspectionId: latestInspection.inspectionId,
              organizationId: latestInspection.organizationId,
              officeId: latestInspection.officeId,
              propertyId: latestInspection.propertyId,
              reservationId: this.reservationIdForInspectionPayload(latestInspection.reservationId),
              maintenanceId: latestInspection.maintenanceId,
              inspectionTypeId: this.inspectionTypeIdControl.value,
              inspectionCheckList: inspectionChecklistJson,
              documentPath: resolvedDocumentPath,
              isActive: !shouldSubmitInspection
            };

            this.inspectionService.updateInspection(updatePayload).pipe(take(1), finalize(() => {
              this.isSavingAnswersInternal = false;
              this.syncInspectionTypeIdControlDisabledForSave();
            })).subscribe({
              next: (savedInspectionResponse: InspectionResponse) => {
                const savedInspection = this.mappingService.mapInspection(savedInspectionResponse);
                this.activeInspection = savedInspection;
                this.upsertPropertyInspectionCache(savedInspection);
                this.patchInspectionTypeFromContext();
                this.captureSavedStateSignature();
                this.finishInspectionSave(shouldSubmitInspection, inspectionChecklistJson, complete);
              },
              error: (_err: HttpErrorResponse) => {
                this.isServiceError = true;
                this.toastr.error(shouldSubmitInspection ? 'The inspection could not be submitted. Please try again later, or contact your administrator.' : 'The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
                complete(false);
              }
            });
          },
          error: () => {
            // Fallback to current in-memory inspection model if latest fetch fails.
            const updatePayload: InspectionRequest = {
              inspectionId: this.activeInspection!.inspectionId,
              organizationId: this.activeInspection!.organizationId,
              officeId: this.activeInspection!.officeId,
              propertyId: this.activeInspection!.propertyId,
              reservationId: this.reservationIdForInspectionPayload(this.activeInspection!.reservationId),
              maintenanceId: this.activeInspection!.maintenanceId,
              inspectionTypeId: this.inspectionTypeIdControl.value,
              inspectionCheckList: inspectionChecklistJson,
              documentPath: resolvedDocumentPath,
              isActive: !shouldSubmitInspection
            };
            this.inspectionService.updateInspection(updatePayload).pipe(take(1), finalize(() => {
              this.isSavingAnswersInternal = false;
              this.syncInspectionTypeIdControlDisabledForSave();
            })).subscribe({
              next: (savedInspectionResponse: InspectionResponse) => {
                const savedInspection = this.mappingService.mapInspection(savedInspectionResponse);
                this.activeInspection = savedInspection;
                this.upsertPropertyInspectionCache(savedInspection);
                this.patchInspectionTypeFromContext();
                this.captureSavedStateSignature();
                this.finishInspectionSave(shouldSubmitInspection, inspectionChecklistJson, complete);
              },
              error: (_err: HttpErrorResponse) => {
                this.isServiceError = true;
                this.toastr.error(shouldSubmitInspection ? 'The inspection could not be submitted. Please try again later, or contact your administrator.' : 'The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
                complete(false);
              }
            });
          }
        });
        return;
      }

      const createPayload: InspectionRequest = {
        organizationId: this.maintenanceRecord?.organizationId || this.user?.organizationId || this.property?.organizationId || '',
        officeId: this.maintenanceRecord?.officeId || this.property.officeId,
        propertyId: this.property.propertyId,
        maintenanceId: this.maintenanceRecord?.maintenanceId || '',
        inspectionTypeId: this.inspectionTypeIdControl.value,
        inspectionCheckList: inspectionChecklistJson,
        documentPath: resolvedDocumentPath,
        isActive: shouldSubmitInspection ? false : true,
        reservationId: this.reservationIdForInspectionPayload(this.activeInspection?.reservationId)
      };
      if (!createPayload.organizationId || !createPayload.officeId || !createPayload.maintenanceId) {
        this.isSavingAnswersInternal = false;
        this.syncInspectionTypeIdControlDisabledForSave();
        this.isServiceError = true;
        this.toastr.error('The inspection could not be saved. Please refresh the page and try again.', CommonMessage.Error);
        complete(false);
        return;
      }
      this.inspectionService.getInspectionsByPropertyId(createPayload.propertyId).pipe(take(1)).subscribe({
        next: (existingInspections) => {
          const existingActiveInspection = this.getDraftInspectionForType(
            existingInspections || [],
            this.inspectionTypeIdControl.value
          );
          if (existingActiveInspection) {
            const updatePayload: InspectionRequest = {
              inspectionId: existingActiveInspection.inspectionId,
              organizationId: existingActiveInspection.organizationId,
              officeId: existingActiveInspection.officeId,
              propertyId: existingActiveInspection.propertyId,
              reservationId: this.reservationIdForInspectionPayload(existingActiveInspection.reservationId),
              maintenanceId: existingActiveInspection.maintenanceId,
              inspectionTypeId: this.inspectionTypeIdControl.value,
              inspectionCheckList: inspectionChecklistJson,
              documentPath: resolvedDocumentPath,
              isActive: !shouldSubmitInspection
            };
            this.inspectionService.updateInspection(updatePayload).pipe(take(1), finalize(() => {
              this.isSavingAnswersInternal = false;
              this.syncInspectionTypeIdControlDisabledForSave();
            })).subscribe({
              next: (savedInspectionResponse: InspectionResponse) => {
                const savedInspection = this.mappingService.mapInspection(savedInspectionResponse);
                this.activeInspection = savedInspection;
                this.upsertPropertyInspectionCache(savedInspection);
                this.patchInspectionTypeFromContext();
                this.captureSavedStateSignature();
                this.finishInspectionSave(shouldSubmitInspection, inspectionChecklistJson, complete);
              },
              error: (_err: HttpErrorResponse) => {
                this.isServiceError = true;
                this.toastr.error(shouldSubmitInspection ? 'The inspection could not be submitted. Please try again later, or contact your administrator.' : 'The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
                complete(false);
              }
            });
            return;
          }

          this.inspectionService.createInspection(createPayload).pipe(take(1), finalize(() => {
            this.isSavingAnswersInternal = false;
            this.syncInspectionTypeIdControlDisabledForSave();
          })).subscribe({
            next: (savedInspectionResponse: InspectionResponse) => {
              const savedInspection = this.mappingService.mapInspection(savedInspectionResponse);
              this.activeInspection = savedInspection;
              this.upsertPropertyInspectionCache(savedInspection);
              this.patchInspectionTypeFromContext();
              this.captureSavedStateSignature();
              this.finishInspectionSave(shouldSubmitInspection, inspectionChecklistJson, complete);
            },
            error: (_err: HttpErrorResponse) => {
              this.isServiceError = true;
              this.toastr.error(shouldSubmitInspection ? 'The inspection could not be submitted. Please try again later, or contact your administrator.' : 'The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
              complete(false);
            }
          });
        },
        error: () => {
          this.inspectionService.createInspection(createPayload).pipe(take(1), finalize(() => {
            this.isSavingAnswersInternal = false;
            this.syncInspectionTypeIdControlDisabledForSave();
          })).subscribe({
            next: (savedInspectionResponse: InspectionResponse) => {
              const savedInspection = this.mappingService.mapInspection(savedInspectionResponse);
              this.activeInspection = savedInspection;
              this.upsertPropertyInspectionCache(savedInspection);
              this.patchInspectionTypeFromContext();
              this.captureSavedStateSignature();
              this.finishInspectionSave(shouldSubmitInspection, inspectionChecklistJson, complete);
            },
            error: (_err: HttpErrorResponse) => {
              this.isServiceError = true;
              this.toastr.error(shouldSubmitInspection ? 'The inspection could not be submitted. Please try again later, or contact your administrator.' : 'The inspection could not be saved. Please try again later, or contact your administrator.', CommonMessage.Error);
              complete(false);
            }
          });
        }
      });
    };

    if (!shouldSubmitInspection) {
      persistInspection(null);
      return;
    }

    const organizationId =
      this.maintenanceRecord?.organizationId || this.user?.organizationId || this.property.organizationId || '';
    const officeId = this.maintenanceRecord?.officeId || this.property.officeId;
    const fileName = shouldSubmitInspection
      ? this.utilityService.generateDocumentFileName(
        'inspection',
        this.property.propertyCode,
        this.reservationDisplayTextForSubmittedPdf() || undefined,
        getInspectionType(this.inspectionTypeIdControl.value) || undefined
      )
      : this.inspectionDraftDocumentPath();

    const inspectionDto = this.buildChecklistGenerateDto(
      organizationId,
      officeId,
      this.property.propertyId,
      fileName,
      shouldSubmitInspection ? 'Inspection Checklist' : 'Inspection Checklist (Draft)',
      DocumentType.Inspection
    );
    if (!inspectionDto) {
      this.isSavingAnswersInternal = false;
      this.syncInspectionTypeIdControlDisabledForSave();
      this.isServiceError = true;
      this.toastr.error('The inspection document could not be created. Please try again later, or contact your administrator.', CommonMessage.Error);
      complete(false);
      return;
    }

    const generateDocument$ = shouldSubmitInspection
      ? this.deleteInspectionDraftDocument().pipe(switchMap(() => this.documentService.generate(inspectionDto)))
      : this.documentService.generate(inspectionDto);

    generateDocument$.pipe(take(1)).subscribe({
      next: (documentResponse: DocumentResponse) => {
        const documentPath = documentResponse.documentPath || null;
        if (shouldSubmitInspection) {
          this.deleteChecklistPhotoDocuments().pipe(take(1)).subscribe({
            next: () => persistInspection(documentPath),
            error: () => persistInspection(documentPath)
          });
          return;
        }
        persistInspection(documentPath);
      },
      error: (_err: HttpErrorResponse) => {
        this.isSavingAnswersInternal = false;
        this.syncInspectionTypeIdControlDisabledForSave();
        this.isServiceError = true;
        this.toastr.error(
          shouldSubmitInspection ? 'The inspection document could not be created. Please try again later, or contact your administrator.' : 'The inspection draft could not be saved. Please try again later, or contact your administrator.',
          CommonMessage.Error
        );
        complete(false);
      }
    });
  }
  //#endregion

  //#region Data Load Methods
  loadChecklistContext(): void {
    const propertyId = this.property?.propertyId ?? null;
    if (!propertyId) {
      this.lastPropertyIdLoaded = null;
      this.maintenanceRecord = null;
      return;
    }

    this.lastPropertyIdLoaded = propertyId;
    this.propertyInspectionsCache = [];

    const providedTemplateJson = this.templateJson?.trim() ?? '';
    if (providedTemplateJson.length > 0) {
      this.applySavedChecklistJson(providedTemplateJson);
    }

    this.maintenanceService.getByPropertyId(propertyId).pipe(take(1)).subscribe({
      next: (maintenance) => {
        if (maintenance) {
          this.maintenanceRecord = maintenance;
          if (providedTemplateJson.length === 0) {
            const maintenanceTemplateJson = maintenance.inspectionCheckList?.trim() ?? '';
            if (maintenanceTemplateJson.length > 0) {
              this.applySavedChecklistJson(maintenanceTemplateJson);
            }
          }
        } else {
          const hasLocalMaintenanceForProperty =
            this.maintenanceRecord?.propertyId === propertyId
            && typeof this.maintenanceRecord?.maintenanceId === 'string'
            && this.maintenanceRecord.maintenanceId.trim().length > 0;
          if (!hasLocalMaintenanceForProperty) {
            this.createMaintenanceWithDefaultTemplate(propertyId);
          }
        }
        this.loadChecklistAnswers(propertyId);
        this.cdr.markForCheck();
      },
      error: () => {
        this.maintenanceRecord = null;
        this.loadChecklistAnswers(propertyId);
        this.cdr.markForCheck();
      }
    });
  }

  loadChecklistAnswers(propertyId: string): void {
    const answersProvided = (this.answersJson?.trim() ?? '').length > 0;
    if (answersProvided) {
      const providedAnswersJson = this.answersJson!.trim();
      this.applySavedAnswersJson(providedAnswersJson);
      this.patchInspectionTypeFromContext();
      this.captureSavedStateSignature();
      return;
    }

    this.inspectionService.getInspectionsByPropertyId(propertyId).pipe(take(1)).subscribe({
      next: (result) => {
        this.propertyInspectionsCache = (result || []).map(item => this.mappingService.mapInspection(item));
        this.preselectInspectionTypeFromActiveDraft();
        this.applyDraftForCurrentInspectionType();
        this.cdr.markForCheck();
      },
      error: () => {
        this.propertyInspectionsCache = [];
        this.activeInspection = null;
        this.applySavedAnswersJson(this.buildEmptyChecklistAnswersJson());
        this.captureSavedStateSignature();
        this.cdr.markForCheck();
      }
    });
  }

  applyDraftForCurrentInspectionType(): void {
    if (this.isReadonlyMode || this.isTemplateMode) {
      return;
    }

    const inspectionTypeId = this.inspectionTypeIdControl.value;
    const officeId = this.maintenanceRecord?.officeId || this.property?.officeId;
    const propertyId = this.property?.propertyId;
    const propertyCode = this.property?.propertyCode;
    const lookupVersion = ++this.draftLookupVersion;
    const inspection = this.getLatestInspectionForType(this.propertyInspectionsCache, inspectionTypeId);
    const showBlankChecklist = (): void => {
      if (lookupVersion !== this.draftLookupVersion) {
        return;
      }
      this.activeInspection = inspection;
      this.applySavedAnswersJson(this.buildEmptyChecklistAnswersJson());
      this.captureSavedStateSignature();
      this.emitShellStateOutputs();
      this.cdr.markForCheck();
    };
    if (this.checklistHasSavedValues(inspection?.inspectionCheckList ?? '')) {
      this.applyMatchedInspectionDraft(inspection);
      this.cdr.markForCheck();
      return;
    }
    if (!officeId || !propertyId || !propertyCode) {
      showBlankChecklist();
      return;
    }

    let documentsRequest;
    try {
      documentsRequest = this.documentService.getDocuments({ officeIds: [officeId], propertyId, documentTypeIds: DocumentType.Inspection }).pipe(take(1), catchError(() => of([] as DocumentResponse[])));
    } catch {
      showBlankChecklist();
      return;
    }

    documentsRequest.subscribe({
      next: documents => {
        if (lookupVersion !== this.draftLookupVersion || this.property?.propertyId !== propertyId || this.inspectionTypeIdControl.value !== inspectionTypeId) {
          return;
        }
        const documentList = documents || [];
        const draftDocument = this.findPropertyCodeDraftDocument(
          documentList,
          propertyCode,
          getInspectionTypeFileSegment(inspectionTypeId)
        );
        if (!draftDocument?.documentId) {
          showBlankChecklist();
          return;
        }
        this.documentService.getDocumentByGuid(draftDocument.documentId).pipe(take(1)).subscribe({
          next: document => {
            if (lookupVersion !== this.draftLookupVersion || this.inspectionTypeIdControl.value !== inspectionTypeId) {
              return;
            }
            const draftJson = this.draftFileText(document.fileDetails?.file);
            if (!this.checklistHasSavedValues(draftJson)) {
              showBlankChecklist();
              return;
            }
            const hydrated = inspection ? { ...inspection, inspectionCheckList: draftJson } : null;
            if (hydrated) {
              this.applyMatchedInspectionDraft(hydrated, false);
            } else {
              this.activeInspection = null;
              this.applySavedChecklistJson(draftJson);
              this.setDraftCheckboxesOn();
              this.loadPhotoBlobUrls();
              this.captureSavedStateSignature();
              this.emitShellStateOutputs();
            }
            this.cdr.markForCheck();
          },
          error: () => {
            showBlankChecklist();
          }
        });
      },
      error: () => {
        showBlankChecklist();
      }
    });
  }

  checklistHasSavedValues(rawChecklistJson: string): boolean {
    const trimmed = rawChecklistJson.trim();
    if (!trimmed) {
      return false;
    }
    try {
      let root = JSON.parse(trimmed) as { sections?: unknown; inspectionCheckList?: string };
      if (typeof root.inspectionCheckList === 'string') {
        root = JSON.parse(root.inspectionCheckList) as { sections?: unknown };
      }
      const sections = Array.isArray(root.sections) ? root.sections : [];
      return sections.some(section => {
        const sectionRecord = section as { notes?: string; sets?: unknown };
        if (typeof sectionRecord.notes === 'string' && sectionRecord.notes.trim().length > 0) {
          return true;
        }
        const sets = Array.isArray(sectionRecord.sets) ? sectionRecord.sets : [];
        return sets.some(set => Array.isArray(set) && set.some(item => {
          if (item === true) {
            return true;
          }
          if (!item || typeof item !== 'object') {
            return false;
          }
          const answer = item as { checked?: boolean; documentId?: string | null; photoPath?: string | null; issue?: string | null };
          if (answer.checked === true) {
            return true;
          }
          if (typeof answer.documentId === 'string' && answer.documentId.trim().length > 0) {
            return true;
          }
          if (typeof answer.photoPath === 'string' && answer.photoPath.trim().length > 0) {
            return true;
          }
          return typeof answer.issue === 'string' && answer.issue.trim().length > 0;
        }));
      });
    } catch {
      return false;
    }
  }

  draftFileText(file: string | null | undefined): string {
    const raw = String(file ?? '').trim();
    if (!raw) {
      return '';
    }
    if (raw.startsWith('{') || raw.startsWith('[')) {
      return raw;
    }
    try {
      const payload = raw.includes(',') ? raw.slice(raw.indexOf(',') + 1) : raw;
      const binary = atob(payload);
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch {
      return '';
    }
  }

  findPropertyCodeDraftDocument(documents: DocumentResponse[], propertyCode: string, typeSegment: string): DocumentResponse | null {
    const code = this.utilityService.sanitizeFileNameSegment(propertyCode).toLowerCase();
    if (!code) {
      return null;
    }
    const pattern = new RegExp(`^${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_.+_draft$`, 'i');
    const expected = `${code}_${typeSegment.toLowerCase()}_draft`;
    const matches = documents.filter(doc => pattern.test(this.normalizeDraftFileName(doc.fileName)));
    return matches.find(doc => this.normalizeDraftFileName(doc.fileName) === expected) ?? null;
  }

  normalizeDraftFileName(fileName: string | null | undefined): string {
    return String(fileName ?? '').trim().toLowerCase().replace(/\.(pdf|json)$/i, '');
  }

  getLatestInspectionForType(inspections: InspectionResponse[], inspectionTypeId: number): InspectionResponse | null {
    const typed = inspections.filter(inspection => inspection.inspectionTypeId === inspectionTypeId);
    if (typed.length === 0) {
      return null;
    }
    return typed.reduce((latest, current) => {
      const latestTimestamp = Date.parse(latest.modifiedOn || '');
      const currentTimestamp = Date.parse(current.modifiedOn || '');
      if (Number.isNaN(currentTimestamp)) {
        return latest;
      }
      if (Number.isNaN(latestTimestamp)) {
        return current;
      }
      return currentTimestamp > latestTimestamp ? current : latest;
    });
  }

  getInspectionForDraftDocument(inspections: InspectionResponse[], document: DocumentResponse): InspectionResponse | null {
    const path = String(document.documentPath ?? '').trim().toLowerCase();
    const fileName = this.normalizeDraftFileName(document.fileName);
    const matches = inspections.filter(inspection => {
      const inspectionPath = String(inspection.documentPath ?? '').trim().toLowerCase();
      if (!inspectionPath) {
        return false;
      }
      if (path && inspectionPath === path) {
        return true;
      }
      return fileName.length > 0 && inspectionPath.includes(fileName);
    });
    if (matches.length === 0) {
      return null;
    }
    return matches.reduce((latest, current) => {
      const latestTimestamp = Date.parse(latest.modifiedOn || '');
      const currentTimestamp = Date.parse(current.modifiedOn || '');
      if (Number.isNaN(currentTimestamp)) {
        return latest;
      }
      if (Number.isNaN(latestTimestamp)) {
        return current;
      }
      return currentTimestamp > latestTimestamp ? current : latest;
    });
  }

  pickInspectionForDraftDocument(
    inspections: InspectionResponse[],
    document: DocumentResponse,
    inspectionTypeId: number
  ): InspectionResponse | null {
    const pathMatch = this.getInspectionForDraftDocument(inspections, document);
    if ((pathMatch?.inspectionCheckList ?? '').trim().length > 0) {
      return pathMatch;
    }
    const withChecklist = this.getLatestInspectionForType(
      inspections.filter(inspection => (inspection.inspectionCheckList ?? '').trim().length > 0),
      inspectionTypeId
    );
    return withChecklist ?? pathMatch ?? this.getLatestInspectionForType(inspections, inspectionTypeId);
  }

  applyMatchedInspectionDraft(draft: InspectionResponse | null, blankWhenMissing = true): void {
    this.activeInspection = draft;
    const answersJson = draft?.inspectionCheckList?.trim() ?? '';
    if (answersJson.length > 0) {
      const rebuiltFromDraft = this.applySavedChecklistJson(answersJson);
      if (rebuiltFromDraft) {
        this.setDraftCheckboxesOn();
        this.loadPhotoBlobUrls();
      } else {
        this.applySavedAnswersJson(answersJson);
      }
    } else if (blankWhenMissing) {
      this.applySavedAnswersJson(this.buildEmptyChecklistAnswersJson());
    }
    if (draft?.reservationId) {
      this.titleBarReservationSync.emit(draft.reservationId);
    } else if (this.inspectionTypeIdControl.value === InspectionType.Online) {
      this.titleBarReservationSync.emit(null);
    }
    this.captureSavedStateSignature();
    this.emitShellStateOutputs();
  }

  preselectInspectionTypeFromActiveDraft(): void {
    if (this.isReadonlyMode || this.isTemplateMode) {
      return;
    }

    const activeDraft = this.getLatestActiveDraftInspection(this.propertyInspectionsCache);
    if (!activeDraft) {
      return;
    }

    this.inspectionTypeIdControl.setValue(activeDraft.inspectionTypeId, { emitEvent: false });
  }

  getLatestActiveDraftInspection(inspections: InspectionResponse[]): InspectionResponse | null {
    const activeInspections = inspections.filter(inspection => this.mappingService.toBooleanFlag(inspection.isActive));
    if (activeInspections.length === 0) {
      return null;
    }

    return activeInspections.reduce((latest, current) => {
      const latestTimestamp = Date.parse(latest.modifiedOn || '');
      const currentTimestamp = Date.parse(current.modifiedOn || '');

      if (Number.isNaN(currentTimestamp)) {
        return latest;
      }
      if (Number.isNaN(latestTimestamp)) {
        return current;
      }

      return currentTimestamp > latestTimestamp ? current : latest;
    });
  }

  upsertPropertyInspectionCache(inspection: InspectionResponse): void {
    const index = this.propertyInspectionsCache.findIndex(
      item => item.inspectionId === inspection.inspectionId
    );
    if (index >= 0) {
      this.propertyInspectionsCache[index] = inspection;
      return;
    }
    this.propertyInspectionsCache.push(inspection);
  }

  getDraftInspectionForType(
    inspections: InspectionResponse[],
    inspectionTypeId: number
  ): InspectionResponse | null {
    const activeInspections = inspections.filter(
      inspection => this.mappingService.toBooleanFlag(inspection.isActive) && inspection.inspectionTypeId === inspectionTypeId
    );
    if (activeInspections.length === 0) {
      return null;
    }

    return activeInspections.reduce((latest, current) => {
      const latestTimestamp = Date.parse(latest.modifiedOn || '');
      const currentTimestamp = Date.parse(current.modifiedOn || '');

      if (Number.isNaN(currentTimestamp)) {
        return latest;
      }
      if (Number.isNaN(latestTimestamp)) {
        return current;
      }

      return currentTimestamp > latestTimestamp ? current : latest;
    });
  }
  //#endregion

  //#region Document Building
  buildChecklistGenerateDto(
    organizationId: string,
    officeId: number,
    propertyId: string,
    fileName: string,
    checklistTitle: string,
    documentType: DocumentType
  ): GenerateDocumentFromHtmlDto | null {
    if (!this.property) {
      return null;
    }

    const htmlContent = this.buildChecklistPdfHtml(checklistTitle);
    if (!htmlContent) {
      return null;
    }

    return {
      htmlContent,
      organizationId,
      officeId,
      officeName: this.property.officeName || this.maintenanceRecord?.officeName || '',
      propertyId,
      reservationId: this.reservationIdForInspectionPayload(this.activeInspection?.reservationId),
      documentTypeId: documentType,
      fileName,
      generatePdf: true
    };
  }

  buildChecklistPdfHtml(checklistTitle: string): string | null {
    try {
      if (!this.sections.length) {
        return null;
      }

      const sectionHtml = this.sections.map(section => {
        const sectionTitle = this.escapeHtml(section.title || section.key || 'Section');
        const repeatIndexes = this.getRepeatIndexes(section.key);
        const setHtml = repeatIndexes.map((_, setIndex) => {
          const setItems = this.getSetItems(section.key, setIndex);
          const rowHtml = setItems.map(item => {
            const label = this.escapeHtml(item.text || '');
            const isChecked = !!this.form.get(this.itemControlNameById(section.key, setIndex, item.id))?.value;
            const hasIssue = item.hasIssue === true;
            const issueRaw = String(this.form.get(this.issueControlNameById(section.key, setIndex, item.id))?.value ?? '').trim();
            const checkChar = isChecked ? '☑' : '☐';
            const checkClass = !isChecked ? 'check-neutral' : hasIssue ? 'check-bad' : 'check-good';
            const issueBlock =
              isChecked && hasIssue
                ? `<div class="issue-desc"><strong>Issue:</strong> ${issueRaw ? this.escapeHtml(issueRaw) : '—'}</div>`
                : '';
            const imageSrc = this.getItemPhotoSrc(item);
            const imageHtml = imageSrc
              ? `<div class="photo-wrap"><img src="${imageSrc}" alt="Line item photo" /></div>`
              : '';
            return `<li class="pdf-checklist-item"><div class="pdf-item-head"><span class="pdf-check-cell"><span class="check ${checkClass}">${checkChar}</span></span><span class="pdf-label-cell">${label}</span></div>${issueBlock}${imageHtml}</li>`;
          }).join('');

          const setLabel =
            this.getSetCount(section.key) <= 1 ? '' : this.getSetInstruction(section.key, setIndex).trim();
          const setHeadingHtml = setLabel
            ? `<h4 class="set-heading">${this.escapeHtml(setLabel)}</h4>`
            : '';
          return `<div class="set-wrap">${setHeadingHtml}<ul>${rowHtml}</ul></div>`;
        }).join('');

        const notes = this.form.get(this.notesControlName(section.key))?.value || '';
        const notesHtml = notes ? `<p><strong>Comments:</strong> ${this.escapeHtml(notes)}</p>` : '';
        return `<section class="checklist-section"><h3>${sectionTitle}</h3>${setHtml}${notesHtml}</section>`;
      }).join('');

      const documentTitle = this.escapeHtml(checklistTitle);
      const propertyName = this.escapeHtml(this.property?.propertyCode || this.property?.propertyId || 'Property');
      const p = this.property;
      let headerLines = '';
      if (p) {
        const officeName = this.escapeHtml(String(p.officeName ?? '').trim());
        const code = this.escapeHtml(String(p.propertyCode ?? p.propertyId ?? '').trim());
        const officePropLine: string[] = [];
        if (officeName) {
          officePropLine.push(`<strong>Office:</strong> ${officeName}`);
        }
        if (code) {
          officePropLine.push(`<strong>Property Code:</strong> ${code}`);
        }
        if (officePropLine.length) {
          headerLines += `<p class="header-office-property">${officePropLine.join('&nbsp;&nbsp;')}</p>`;
        }
        const addrParts: string[] = [];
        if (p.address1) addrParts.push(this.escapeHtml(String(p.address1)));
        if (p.address2) addrParts.push(this.escapeHtml(String(p.address2)));
        if (p.suite) addrParts.push(this.escapeHtml(String(p.suite)));
        const csz = [p.city, p.state, p.zip].filter(Boolean).map(v => String(v)).join(', ');
        if (csz) addrParts.push(this.escapeHtml(csz));
        if (addrParts.length) {
          headerLines += `<p><strong>Address:</strong> ${addrParts.join(', ')}</p>`;
        }
        const reservationText = this.reservationDisplayTextForSubmittedPdf();
        if (reservationText) {
          headerLines += `<p><strong>Reservation:</strong> ${this.escapeHtml(reservationText)}</p>`;
        }
        const inspectorDisplay = (this.inspectorName || '').trim() || 'Unknown User';
        const dateDisplay = new Date().toLocaleDateString();
        headerLines += `<p class="header-inspector-date"><strong>Inspector:</strong> ${this.escapeHtml(inspectorDisplay)}&nbsp;&nbsp;<strong>Date:</strong> ${this.escapeHtml(dateDisplay)}</p>`;
      }
      return `
        <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; font-size: 12px; color: #222; }
              h1.pdf-doc-title { font-size: 20px; text-align: left; margin: 0 0 12px 0; }
              .checklist-section { margin-top: 2.55em; }
              .checklist-section:first-of-type { margin-top: 2.35em; }
              .checklist-section > h3 { font-size: 15px; margin: 0 0 8px 0; text-decoration: underline; }
              h4.set-heading { font-size: 13px; margin: 10px 0 6px 0; }
              ul { padding-left: 16px; margin: 0; list-style: none; }
              .pdf-checklist-item { margin-bottom: 10px; }
              .pdf-item-head { display: flex; flex-direction: row; align-items: flex-start; gap: 6px; }
              .pdf-check-cell { flex: 0 0 1.15em; min-width: 1.15em; text-align: left; }
              .pdf-label-cell { flex: 1; min-width: 0; font-size: inherit; font-family: inherit; font-weight: normal; }
              .check { font-weight: 700; }
              .check-good { color: #2e7d32; }
              .check-bad { color: #c62828; }
              .check-neutral { color: #555; }
              .issue-desc { margin: 4px 0 0 0; padding: 0; font-size: inherit; font-family: inherit; font-weight: normal; color: #c62828; line-height: inherit; }
              .issue-desc strong { font-size: inherit; font-family: inherit; font-weight: normal; color: #c62828; }
              .header-office-property { margin: 0 0 6px 0; }
              .header-inspector-date { margin: 6px 0 0 0; }
              .photo-wrap { margin-top: 6px; }
              img { max-width: 320px; max-height: 240px; object-fit: contain; border: 1px solid #ddd; }
              .set-wrap { margin-bottom: 10px; }
            </style>
          </head>
          <body>
            <h1 class="pdf-doc-title">${documentTitle} - ${propertyName}</h1>
            ${headerLines}
            ${sectionHtml}
          </body>
        </html>
      `;
    } catch {
      return null;
    }
  }

   reservationDisplayTextForSubmittedPdf(): string {
    const fromTitleBar = (this.titleBarReservationDisplayText || '').trim();
    if (fromTitleBar.length > 0) {
      return fromTitleBar;
    }
    return (this.activeInspection?.reservationCode || '').trim();
  }

  escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }
  //#endregion

  //#region Item Controls
  isChecklistFullyComplete(checklistJson: string): boolean {
    try {
      const issuesBlockSubmit = this.inspectionTypeIdControl.value !== InspectionType.MoveOut;

      const root = JSON.parse(checklistJson) as {
        sections?: Array<{
          key?: string;
          selectionMode?: 'allRequired' | 'exactlyOne' | 'atLeastOne';
          sets?: Array<Array<{ checked?: boolean; requiresCount?: boolean; count?: number | null; hasIssue?: boolean; issue?: string | null; photoPath?: string | null; documentId?: string | null } | boolean>>;
        }>;
      };
      const sections = Array.isArray(root.sections) ? root.sections : [];
      if (sections.length === 0) {
        return false;
      }

      return sections.every(section => {
        if (!Array.isArray(section.sets)) {
          return false;
        }

        const selectionMode = this.sections.find(s => s.key === section.key)?.selectionMode ?? section.selectionMode ?? 'allRequired';
        if (selectionMode === 'exactlyOne') {
          return section.sets.every(set => {
            if (!Array.isArray(set) || set.length === 0) {
              return false;
            }

            const checkedItems = set.filter(item => typeof item === 'boolean' ? item === true : item?.checked === true);
            if (checkedItems.length !== 1) {
              return false;
            }

            const selectedItem = checkedItems[0];
            if (typeof selectedItem === 'boolean') {
              return true;
            }

            if (issuesBlockSubmit && selectedItem?.hasIssue === true) {
              return false;
            }
            if (selectedItem?.requiresCount === true) {
              return typeof selectedItem.count === 'number' && !Number.isNaN(selectedItem.count);
            }

            return true;
          });
        }

        if (selectionMode === 'atLeastOne') {
          return section.sets.every(set => {
            if (!Array.isArray(set) || set.length === 0) {
              return false;
            }

            const checkedItems = set.filter(item => typeof item === 'boolean' ? item === true : item?.checked === true);
            if (checkedItems.length < 1) {
              return false;
            }

            return checkedItems.every(checkedItem => {
              if (typeof checkedItem === 'boolean') {
                return true;
              }
              if (issuesBlockSubmit && checkedItem?.hasIssue === true) {
                return false;
              }
              if (checkedItem?.requiresCount === true) {
                return typeof checkedItem.count === 'number' && !Number.isNaN(checkedItem.count);
              }
              return true;
            });
          });
        }

        return section.sets.every(set =>
          Array.isArray(set)
          && set.every(item => {
            if (typeof item === 'boolean') {
              return item === true;
            }

            if (item?.checked !== true) {
              return false;
            }

            if (issuesBlockSubmit && item?.hasIssue === true) {
              return false;
            }
            if (item?.requiresCount === true) {
              return typeof item?.count === 'number' && !Number.isNaN(item.count);
            }

            return true;
          })
        );
      });
    } catch {
      return false;
    }
  }

  itemControlNameById(sectionKey: string, repeatIndex: number, itemId: string): string {
    return `${sectionKey}_${repeatIndex}_${itemId}`;
  }

  countControlNameById(sectionKey: string, repeatIndex: number, itemId: string): string {
    return `${sectionKey}_${repeatIndex}_${itemId}_count`;
  }

  issueControlNameById(sectionKey: string, repeatIndex: number, itemId: string): string {
    return `${sectionKey}_${repeatIndex}_${itemId}_issue`;
  }

  notesControlName(sectionKey: string): string {
    return `${sectionKey}_notes`;
  }
  //#endregion

  //#region Section Controls
  setSectionSelectionMode(sectionKey: string, mode: 'allRequired' | 'exactlyOne' | 'atLeastOne'): void {
    const section = this.sections.find(currentSection => currentSection.key === sectionKey);
    if (!section) {
      return;
    }

    section.selectionMode = mode;
    this.markTemplateChanged();
    if (mode !== 'exactlyOne') {
      return;
    }

    // Ensure existing data immediately conforms when switching to exactly-one mode.
    this.getRepeatIndexes(sectionKey).forEach(repeatIndex => {
      const checkedItems = this.getSetItems(sectionKey, repeatIndex).filter(item =>
        !!this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id))?.value
      );
      if (checkedItems.length <= 1) {
        return;
      }

      checkedItems.slice(1).forEach(item => {
        this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id))?.setValue(false, { emitEvent: false });
      });
    });
  }

  addSection(sectionIndex: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const section = this.sections[sectionIndex];
    if (!section) return;

    const newRepeatIndex = this.getSetCount(section.key);
    const newSetItems = section.items.map(itemText => this.createChecklistItem(itemText));
    this.sectionSetItems[section.key].push(newSetItems);
    this.addControlsForSet(section.key, newRepeatIndex);
    this.sectionSetCounts[section.key] = newRepeatIndex + 1;
    this.applyModeState();
    this.markTemplateChanged();
  }

  removeSection(sectionIndex: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const section = this.sections[sectionIndex];
    if (!section) return;

    const currentCount = this.getSetCount(section.key);

    if (currentCount <= 1) {
      this.removeAllControlsForSection(section);
      delete this.sectionSetCounts[section.key];
      delete this.sectionSetItems[section.key];
      this.sections.splice(sectionIndex, 1);
      this.markTemplateChanged();
      return;
    }

    const removeRepeatIndex = currentCount - 1;
    this.removeControlsForSet(section.key, removeRepeatIndex);
    this.sectionSetItems[section.key].pop();
    this.sectionSetCounts[section.key] = removeRepeatIndex;
    this.markTemplateChanged();
  }

  getRepeatIndexes(sectionKey: string): number[] {
    return Array.from({ length: this.getSetCount(sectionKey) }, (_value, index) => index);
  }

  getSetCount(sectionKey: string): number {
    return this.sectionSetCounts[sectionKey] || 1;
  }

  getSetItems(sectionKey: string, repeatIndex: number): ChecklistItem[] {
    return this.sectionSetItems[sectionKey]?.[repeatIndex] || [];
  }

  createChecklistItem(
    item: string | ChecklistTemplateItem,
    isEditable?: boolean,
    checked: boolean = false,
    photoPath: string | null = null,
    documentId: string | null = null,
    count: number | null = null,
    issue: string | null = null,
    hasIssue: boolean = false
  ): ChecklistItem {
    const id = `item_${this.nextItemId++}`;
    const templateItem = typeof item === 'string'
      ? { text: item, requiresPhoto: false, requiresCount: false, count: null }
      : item;
    return {
      id,
      text: templateItem.text,
      requiresPhoto: templateItem.requiresPhoto,
      requiresCount: templateItem.requiresCount ?? false,
      count: count ?? templateItem.count ?? null,
      photoPath,
      documentId,
      isEditable: isEditable ?? this.getDefaultItemEditable(),
      checked,
      issue,
      hasIssue
    };
  }
    
  getSetInstruction(sectionKey: string, repeatIndex: number): string {
    if (sectionKey === 'bedrooms') {
      return `Bedroom ${repeatIndex + 1}`;
    }
    if (sectionKey === 'bathrooms') {
      return `Bathroom ${repeatIndex + 1}`;
    }
    // Other sections (Living Room, Office, etc.): only show a set label when there is more than one set
    if (this.getSetCount(sectionKey) <= 1) {
      return '';
    }
    const section = this.sections.find(s => s.key === sectionKey);
    const title = section?.title ?? sectionKey;
    return `${title} ${repeatIndex + 1}`;
  }

  addControlsForSet(sectionKey: string, repeatIndex: number): void {
    this.getSetItems(sectionKey, repeatIndex).forEach(item => {
      this.form.addControl(this.itemControlNameById(sectionKey, repeatIndex, item.id), new FormControl(item.checked || false));
      this.form.addControl(this.countControlNameById(sectionKey, repeatIndex, item.id), new FormControl(item.count ?? null));
      this.form.addControl(this.issueControlNameById(sectionKey, repeatIndex, item.id), new FormControl(item.issue ?? ''));
    });
    if (!this.form.contains(this.notesControlName(sectionKey))) {
      this.form.addControl(this.notesControlName(sectionKey), new FormControl(''));
    }
  }

  removeControlsForSet(sectionKey: string, repeatIndex: number): void {
    this.getSetItems(sectionKey, repeatIndex).forEach(item => {
      this.form.removeControl(this.itemControlNameById(sectionKey, repeatIndex, item.id));
      this.form.removeControl(this.countControlNameById(sectionKey, repeatIndex, item.id));
      this.form.removeControl(this.issueControlNameById(sectionKey, repeatIndex, item.id));
    });
  }

  removeAllControlsForSection(section: ChecklistSection): void {
    const currentCount = this.getSetCount(section.key);
    for (let repeatIndex = 0; repeatIndex < currentCount; repeatIndex += 1) {
      this.removeControlsForSet(section.key, repeatIndex);
    }
    this.form.removeControl(this.notesControlName(section.key));
  }
    
  toSectionCount(value: number | null | undefined): number {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return 1;
    }
    return Math.max(1, Math.floor(value));
  }

  syncSectionSetCount(sectionKey: string, targetCount: number): void {
    const section = this.sections.find(s => s.key === sectionKey);
    if (!section) return;

    const currentCount = this.getSetCount(sectionKey);
    if (targetCount === currentCount) return;

    if (targetCount > currentCount) {
      for (let repeatIndex = currentCount; repeatIndex < targetCount; repeatIndex += 1) {
        const newSetItems = section.items.map(itemText => this.createChecklistItem(itemText));
        this.sectionSetItems[section.key].push(newSetItems);
        this.addControlsForSet(section.key, repeatIndex);
      }
    } else {
      for (let repeatIndex = currentCount - 1; repeatIndex >= targetCount; repeatIndex -= 1) {
        this.removeControlsForSet(section.key, repeatIndex);
        this.sectionSetItems[section.key].pop();
      }
    }

    this.sectionSetCounts[sectionKey] = targetCount;
  }
  //#endregion

  //#region Row Controls
  addRow(sectionKey: string, repeatIndex: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const setItems = this.getSetItems(sectionKey, repeatIndex);
    if (!setItems) return;

    const newItem = this.createChecklistItem('', true);
    setItems.push(newItem);
    this.form.addControl(this.itemControlNameById(sectionKey, repeatIndex, newItem.id), new FormControl(newItem.checked || false));
    this.form.addControl(this.countControlNameById(sectionKey, repeatIndex, newItem.id), new FormControl(newItem.count ?? null));
    this.form.addControl(this.issueControlNameById(sectionKey, repeatIndex, newItem.id), new FormControl(newItem.issue ?? ''));
    this.applyModeState();
    this.markTemplateChanged();
  }

  removeRow(sectionKey: string, repeatIndex: number, itemId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const setItems = this.getSetItems(sectionKey, repeatIndex);
    const itemIndex = setItems.findIndex(item => item.id === itemId);
    if (itemIndex < 0) return;

    setItems.splice(itemIndex, 1);
    this.form.removeControl(this.itemControlNameById(sectionKey, repeatIndex, itemId));
    this.form.removeControl(this.countControlNameById(sectionKey, repeatIndex, itemId));
    this.form.removeControl(this.issueControlNameById(sectionKey, repeatIndex, itemId));
    this.markTemplateChanged();
  }

  onTemplateItemDrop(sectionKey: string, repeatIndex: number, event: CdkDragDrop<ChecklistItem[]>): void {
    if (!this.isTemplateMode || event.previousIndex === event.currentIndex) {
      return;
    }

    const setItems = this.getSetItems(sectionKey, repeatIndex);
    moveItemInArray(setItems, event.previousIndex, event.currentIndex);
    this.markTemplateChanged();
    this.cdr.markForCheck();
  }

  stopTemplateRowDrag(event: Event): void {
    event.stopPropagation();
  }

  updateEditableRowText(item: ChecklistItem, value: string): void {
    item.text = value;
    this.markTemplateChanged();
  }

  onItemCheckChange(sectionKey: string, repeatIndex: number, item: ChecklistItem, event: { checked: boolean; source?: { checked: boolean } }): void {
    if (this.isTemplateMode || this.isReadonlyMode) {
      return;
    }
    const control = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id));
    if (!control) {
      return;
    }

    // Three-state cycle in answer mode:
    // unchecked -> checked green -> checked red -> unchecked
    if (event.checked) {
      // unchecked -> green
      this.setItemIssueState(sectionKey, repeatIndex, item, false);
      this.trySetItemCheckedTrue(sectionKey, repeatIndex, item);
      return;
    }

    if (item.hasIssue === true) {
      // red -> unchecked
      this.clearIssueStateAndPhoto(sectionKey, repeatIndex, item);
      control.setValue(false, { emitEvent: false });
      if (event.source) {
        event.source.checked = false;
      }
      return;
    }

    // green -> red (stay checked)
    this.setItemIssueState(sectionKey, repeatIndex, item, true);
    control.setValue(true, { emitEvent: false });
    if (event.source) {
      event.source.checked = true;
    }
  }

  trySetItemCheckedTrue(sectionKey: string, repeatIndex: number, item: ChecklistItem): void {
    const control = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id));
    if (!control) {
      return;
    }

    if (item.requiresCount) {
      const countValue = this.getCountValue(sectionKey, repeatIndex, item.id);
      if (countValue === null) {
        control?.setValue(false, { emitEvent: false });
        this.openMissingCountDialog().afterClosed().pipe(take(1)).subscribe((result: number | null | undefined) => {
          if (typeof result !== 'number' || Number.isNaN(result)) {
            return;
          }

          const countControl = this.form.get(this.countControlNameById(sectionKey, repeatIndex, item.id));
          countControl?.setValue(result, { emitEvent: false });
          item.count = result;
          control?.setValue(true, { emitEvent: false });
          this.applySelectionModeOnCheck(sectionKey, repeatIndex, item.id);
        });
        return;
      }
    }

    if (this.isPhotoRequiredForItem(item) && !this.getItemPhotoSrc(item)) {
      control?.setValue(false, { emitEvent: false });
      this.openPhotoUpload(sectionKey, repeatIndex, item.id);
      return;
    }

    control.setValue(true, { emitEvent: false });
    this.applySelectionModeOnCheck(sectionKey, repeatIndex, item.id);
  }

  applySelectionModeOnCheck(sectionKey: string, repeatIndex: number, selectedItemId: string): void {
    const section = this.sections.find(currentSection => currentSection.key === sectionKey);
    if (section?.selectionMode !== 'exactlyOne') {
      return;
    }
    this.getSetItems(sectionKey, repeatIndex).forEach(setItem => {
      if (setItem.id === selectedItemId) {
        return;
      }
      const otherControl = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, setItem.id));
      otherControl?.setValue(false, { emitEvent: false });
    });
  }

  setItemIssueState(sectionKey: string, repeatIndex: number, item: ChecklistItem, hasIssue: boolean): void {
    item.hasIssue = hasIssue;
    if (!hasIssue) {
      item.issue = null;
    } else if (item.issue == null) {
      item.issue = '';
    }
    const issueControl = this.form.get(this.issueControlNameById(sectionKey, repeatIndex, item.id));
    issueControl?.setValue(item.issue ?? '', { emitEvent: false });
  }

  clearIssueStateAndPhoto(sectionKey: string, repeatIndex: number, item: ChecklistItem): void {
    const photoIdToDelete = item.documentId;
    this.setItemIssueState(sectionKey, repeatIndex, item, false);
    item.photoPath = null;
    item.displayDataUrl = null;
    item.documentId = null;
    if (photoIdToDelete) {
      this.photoBlobUrlCache.delete(photoIdToDelete);
      this.inspectionPhotoService.deletePhoto(photoIdToDelete).pipe(take(1)).subscribe({
        error: () => {
          this.toastr.error('The photo could not be deleted. Please try again later, or contact your administrator.', CommonMessage.Error);
        }
      });
    }
  }

  updateItemIssue(sectionKey: string, repeatIndex: number, item: ChecklistItem, value: string): void {
    item.issue = value;
    item.hasIssue = true;
    const issueControl = this.form.get(this.issueControlNameById(sectionKey, repeatIndex, item.id));
    issueControl?.setValue(value, { emitEvent: false });
  }

  hasIssueText(value: string | null | undefined): boolean {
    return typeof value === 'string' && value.trim().length > 0;
  }

  isIssueTextMissing(sectionKey: string, repeatIndex: number, item: ChecklistItem): boolean {
    const isChecked = !!this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id))?.value;
    return isChecked && item.hasIssue === true && !this.hasIssueText(item.issue);
  }

  isPhotoRequiredForItem(item: ChecklistItem): boolean {
    return item.requiresPhoto || item.hasIssue === true;
  }

  getCheckboxStateClass(sectionKey: string, repeatIndex: number, item: ChecklistItem): string {
    const isChecked = !!this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id))?.value;
    if (!isChecked) {
      return '';
    }
    return item.hasIssue === true ? 'issue-checkbox-red' : 'issue-checkbox-green';
  }
  //#endregion

  //#region Dialog — Missing Count
  openMissingCountDialog() {
    return this.dialog.open(DialogMissingCountComponent, {
      width: '24rem'
    });
  }

  emailInspection(): void {
    if (!this.property || !this.validateReservationForMoveInspection()) {
      return;
    }
    const fromEmail = (this.user?.email || '').trim();
    const fromName = `${this.user?.firstName || ''} ${this.user?.lastName || ''}`.trim();
    if (!fromEmail || !fromName) {
      this.toastr.warning('Your email information is not available. Please contact your administrator.', CommonMessage.Error);
      return;
    }
    const organizationId = this.property.organizationId || this.user?.organizationId || '';
    const officeId = this.property.officeId;
    if (!organizationId || !officeId) {
      this.toastr.warning('Please select an office and try again.', CommonMessage.Error);
      return;
    }
    const html = this.buildChecklistPdfHtml('Inspection Checklist');
    if (!html) {
      this.toastr.error('The inspection email could not be created. Please try again later, or contact your administrator.', CommonMessage.Error);
      return;
    }
    const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/i);
    const fileName = this.utilityService.generateDocumentFileName(
      'inspection',
      this.property.propertyCode,
      this.reservationDisplayTextForSubmittedPdf() || undefined,
      getInspectionType(this.inspectionTypeIdControl.value) || undefined
    );
    this.emailCreateDraftService.setDraft({
      returnUrl: this.router.url,
      emailConfig: {
        subject: `Inspection - ${this.property.propertyCode || 'Property'}`,
        toEmail: '',
        toName: '',
        fromEmail,
        fromName,
        documentType: DocumentType.Inspection,
        emailType: EmailType.Inspection,
        plainTextContent: 'Please see the attached inspection.',
        htmlContent: '',
        fileDetails: {
          fileName,
          contentType: 'application/pdf',
          file: ''
        },
        errorMessage: 'The email could not be sent. Please try again later, or contact your administrator.'
      },
      documentConfig: {
        previewIframeHtml: html,
        previewIframeStyles: styleMatch?.[1] || '',
        organizationId,
        selectedOfficeId: officeId,
        selectedOfficeName: this.property.officeName || '',
        propertyId: this.property.propertyId,
        selectedReservationId: this.reservationIdForInspectionPayload(this.activeInspection?.reservationId),
        isDownloading: false
      }
    });
    void this.router.navigateByUrl(this.emailCreateUrl());
  }

  emailCreateUrl(): string {
    return RouterUrl.EmailCreate;
  }

  openIssuesDialog(): void {
    const fromName = `${this.user?.firstName || ''} ${this.user?.lastName || ''}`.trim() || 'RentAll User';
    const fromEmail = this.user?.email || '';
    const reservationFromShell = (this.titleBarReservationId || '').trim();
    const reservationFromInspection = (this.activeInspection?.reservationId || '').trim();
    const reservationId = reservationFromShell || reservationFromInspection || null;
    this.dialog.open(DialogChecklistIssuesComponent, {
      width: '55rem',
      maxWidth: '95vw',
      data: {
        issues: this.issueEntries,
        propertyCode: this.property?.propertyCode ?? this.property?.propertyId ?? null,
        dateText: this.todayDate,
        organizationId: this.property?.organizationId ?? this.user?.organizationId ?? null,
        officeId: this.property?.officeId ?? null,
        officeName: this.property?.officeName ?? null,
        propertyId: this.property?.propertyId ?? null,
        reservationId,
        fromEmail,
        fromName,
        toEmail: fromEmail,
        toName: fromName
      }
    });
  }

  openUploadFailedDialog(): void {
    const dialogData: GenericModalData = {
      title: 'Upload Failed',
      message: 'The photo could not be uploaded. Please try again later, or contact your administrator.',
      icon: 'error' as any,
      iconColor: 'warn',
      no: '',
      yes: 'OK',
      callback: (dialogRef) => dialogRef.close(true),
      useHTML: false
    };
    this.dialog.open(GenericModalComponent, {
      data: dialogData,
      width: '35rem'
    });
  }

  openPhotoPreview(item: ChecklistItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const imageSrc = this.getItemPhotoSrc(item);
    if (!imageSrc) {
      return;
    }

    const dialogData: ImageViewDialogData = {
      imageSrc,
      title: 'Photo Preview'
    };

    this.dialog.open(ImageViewDialogComponent, {
      data: dialogData,
      width: '60vw',
      height: '88vh',
      minWidth: '320px',
      minHeight: '320px',
      maxWidth: '60vw',
      maxHeight: '88vh',
      panelClass: 'image-view-dialog-panel'
    });
  }
  //#endregion

  //#region Photo controls
  toggleRequiresPhoto(item: ChecklistItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    item.requiresPhoto = !item.requiresPhoto;
    if (!item.requiresPhoto) {
      item.photoPath = null;
    }
    this.markTemplateChanged();
  }

  toggleRequiresCount(item: ChecklistItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    item.requiresCount = !item.requiresCount;
    if (!item.requiresCount) {
      item.count = null;
    }
    this.markTemplateChanged();
  }

  getCountValue(sectionKey: string, repeatIndex: number, itemId: string): number | null {
    const rawValue = this.form.get(this.countControlNameById(sectionKey, repeatIndex, itemId))?.value;
    if (rawValue === null || rawValue === undefined) {
      return null;
    }

    const stringValue = String(rawValue).trim();
    if (stringValue === '') {
      return null;
    }

    const parsed = Number(stringValue);
    return Number.isFinite(parsed) ? parsed : null;
  }

  photoInputId(sectionKey: string, repeatIndex: number, itemId: string): string {
    return `photo_input_${sectionKey}_${repeatIndex}_${itemId}`;
  }

  openPhotoUpload(sectionKey: string, repeatIndex: number, itemId: string, event?: Event | null): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const inputElement = document.getElementById(this.photoInputId(sectionKey, repeatIndex, itemId)) as HTMLInputElement | null;
    inputElement?.click();
  }

  async onPhotoSelected(sectionKey: string, repeatIndex: number, itemId: string, event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    const file = target.files && target.files.length > 0 ? target.files[0] : null;
    if (!file) {
      return;
    }

    const item = this.getSetItems(sectionKey, repeatIndex).find(currentItem => currentItem.id === itemId);
    if (!item) {
      return;
    }

    try {
      const optimizedImage = await this.optimizePhotoForUpload(file, sectionKey, repeatIndex, item.id);
      const photoRequest: PhotoRequest = {
        organizationId: this.property?.organizationId || this.user?.organizationId || '',
        officeId: this.property?.officeId || 0,
        maintenanceId: this.maintenanceRecord?.maintenanceId || null,
        fileDetails: {
          fileName: optimizedImage.fileName,
          contentType: optimizedImage.contentType,
          file: optimizedImage.base64,
          dataUrl: optimizedImage.dataUrl
        }
      };

      this.inspectionPhotoService.uploadPhoto(photoRequest).pipe(take(1)).subscribe({
        next: (photoResponse: PhotoResponse) => {
          item.photoPath = photoResponse.photoPath || null;
          item.documentId = photoResponse.photoId || null;
          item.displayDataUrl = optimizedImage.previewDataUrl;
          if (this.isPhotoRequiredForItem(item)) {
            const control = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id));
            control?.setValue(!!(item.photoPath || item.displayDataUrl));
          }
          this.form?.markAsDirty();
          this.emitShellStateOutputs();
          this.cdr.markForCheck();
        },
        error: () => {
          this.openUploadFailedDialog();
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The photo could not be used. Please choose a different photo.';
      this.toastr.error(message, CommonMessage.Error);
    } finally {
      target.value = '';
    }
  }

  deletePhoto(sectionKey: string, repeatIndex: number, itemId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const item = this.getSetItems(sectionKey, repeatIndex).find(currentItem => currentItem.id === itemId);
    if (!item) {
      return;
    }

    item.photoPath = null;
    item.displayDataUrl = null;
    item.documentId = null;
    if (this.isPhotoRequiredForItem(item)) {
      const control = this.form.get(this.itemControlNameById(sectionKey, repeatIndex, item.id));
      control?.setValue(false);
    }
  }

  getItemPhotoSrc(item: ChecklistItem): string | null {
    if (item.displayDataUrl) {
      return item.displayDataUrl;
    }
    if (item.documentId) {
      const cached = this.photoBlobUrlCache.get(item.documentId);
      if (cached) {
        return cached;
      }
    }
    if (item.photoPath && item.photoPath.trim().length > 0) {
      return this.normalizePhotoPath(item.photoPath);
    }
    return null;
  }

  normalizePhotoPath(photoPath: string | null | undefined): string | null {
    const rawPath = String(photoPath || '').trim();
    if (!rawPath) {
      return null;
    }

    if (rawPath.startsWith('data:') || rawPath.startsWith('blob:')) {
      return rawPath;
    }

    if (/^https?:\/\//i.test(rawPath)) {
      return this.isAllowedDirectPhotoUrl(rawPath) ? rawPath : null;
    }

    const apiUrl = this.configService.config().apiUrl || '';
    if (!apiUrl) {
      return rawPath;
    }

    const normalizedApiUrl = apiUrl.endsWith('/') ? apiUrl : `${apiUrl}/`;
    if (rawPath.startsWith('/')) {
      return `${normalizedApiUrl.replace(/\/$/, '')}${rawPath}`;
    }

    return `${normalizedApiUrl}${rawPath}`;
  }

  isAllowedDirectPhotoUrl(url: string): boolean {
    const value = String(url || '').trim();
    if (!value) {
      return false;
    }

    // Prevent unauthenticated direct fetches to private Azure Blob URLs.
    const isAzureBlobHost = /:\/\/[^/]*blob\.core\.windows\.net\//i.test(value);
    if (!isAzureBlobHost) {
      return true;
    }

    // Allow only signed blob URLs (SAS) when direct URL is used.
    return /[?&]sig=/i.test(value);
  }

  isLikelyGuid(value: string | null | undefined): boolean {
    const text = String(value || '').trim();
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text);
  }
  //#endregion

  //#region Photo Optimization
  async optimizePhotoForUpload(file: File, sectionKey: string, repeatIndex: number, itemId: string): Promise<{ dataUrl: string; base64: string; fileName: string; contentType: string; previewDataUrl: string }> {
    if (!file.type.startsWith('image/') && !this.utilityService.isHeicLikeFile(file)) {
      throw new Error('Only image uploads are supported for checklist photos.');
    }
    if (file.size > this.maxSourceImageBytes) {
      throw new Error('Image is too large. Maximum file size is 20 MB.');
    }

    const normalizedFile = await this.utilityService.convertHeicToJpegIfNeeded(file);
    const sourceDataUrl = await this.utilityService.fileToDataUrl(normalizedFile);
    const image = await this.loadImageElement(sourceDataUrl);
    const scaled = this.getScaledDimensions(image.naturalWidth || image.width, image.naturalHeight || image.height, this.maxImageDimension);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('The photo could not be used. Please choose a different photo.');
    }

    let width = scaled.width;
    let height = scaled.height;
    let bestBlob: Blob | null = null;
    const qualitySteps = [0.82, 0.74, 0.66, 0.58, 0.5];

    for (let pass = 0; pass < 4; pass += 1) {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      for (const quality of qualitySteps) {
        const blob = await this.canvasToBlob(canvas, 'image/jpeg', quality);
        if (!blob) {
          continue;
        }
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }
        if (blob.size <= this.maxUploadedImageBytes) {
          const dataUrl = await this.utilityService.blobToDataUrl(blob);
          const base64 = dataUrl.split(',')[1] || '';
          const fileName = this.buildCompressedPhotoName(file.name, sectionKey, repeatIndex, itemId);
          return {
            dataUrl,
            base64,
            fileName,
            contentType: 'image/jpeg',
            previewDataUrl: dataUrl
          };
        }
      }

      width = Math.max(640, Math.round(width * 0.8));
      height = Math.max(480, Math.round(height * 0.8));
    }

    if (bestBlob) {
      const dataUrl = await this.utilityService.blobToDataUrl(bestBlob);
      const base64 = dataUrl.split(',')[1] || '';
      const fileName = this.buildCompressedPhotoName(file.name, sectionKey, repeatIndex, itemId);
      return {
        dataUrl,
        base64,
        fileName,
        contentType: 'image/jpeg',
        previewDataUrl: dataUrl
      };
    }

    throw new Error('The photo could not be used. Please choose a different photo.');
  }

  buildCompressedPhotoName(originalName: string, sectionKey: string, repeatIndex: number, itemId: string): string {
    const baseName = (originalName || '').replace(/\.[^/.]+$/, '').trim();
    if (baseName.length > 0) {
      return `${baseName}.jpg`;
    }
    return `${sectionKey}-${repeatIndex + 1}-${itemId}.jpg`;
  }

  getScaledDimensions(width: number, height: number, maxDimension: number): { width: number; height: number } {
    if (width <= 0 || height <= 0) {
      return { width: maxDimension, height: maxDimension };
    }
    if (width <= maxDimension && height <= maxDimension) {
      return { width, height };
    }
    if (width > height) {
      const scale = maxDimension / width;
      return { width: maxDimension, height: Math.max(1, Math.round(height * scale)) };
    }
    const scale = maxDimension / height;
    return { width: Math.max(1, Math.round(width * scale)), height: maxDimension };
  }

  loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Selected file is not a valid image.'));
      image.src = dataUrl;
    });
  }

  canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
    return new Promise(resolve => {
      canvas.toBlob(blob => resolve(blob), mimeType, quality);
    });
  }
  //#endregion

  //#region Property Controls
  syncPropertyDrivenSections(): void {
    if (!this.property) {
      return;
    }
    this.syncSectionSetCount('bedrooms', this.toSectionCount(this.property.bedrooms));
    this.syncSectionSetCount('bathrooms', this.toSectionCount(this.property.bathrooms));
  }
  //#endregion

  //#region Form Mode Methods
  applyModeState(): void {
    if (!this.form) return;

    if (this.isReadonlyMode) {
      this.form.disable({ emitEvent: false });
      return;
    }

    this.form.enable({ emitEvent: false });

    // In template mode, disable only the checkbox controls so they can't be checked;
    if (this.isTemplateMode) {
      this.sections.forEach(section => {
        this.getRepeatIndexes(section.key).forEach(repeatIndex => {
          this.getSetItems(section.key, repeatIndex).forEach(item => {
            const ctrl = this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id));
            if (ctrl) ctrl.disable({ emitEvent: false });
            const countCtrl = this.form.get(this.countControlNameById(section.key, repeatIndex, item.id));
            if (countCtrl) countCtrl.disable({ emitEvent: false });
          });
        });
      });
    }
  }

  toggleTemplateModeLock(): void {
    if (this.isReadonlyMode || !this.isAdmin) return;
    this.isTemplateModeLocked = !this.isTemplateModeLocked;
  }

  toggleTemplateMode(): void {
    if (this.isReadonlyMode || !this.isAdmin) return;
    if (this.isTemplateMode) {
      this.activeMode = 'answer';
      this.isTemplateModeLocked = true;
    } else {
      if (this.isTemplateModeLocked) return;
      this.activeMode = 'template';
    }
    this.applyModeState();
  }

  getDefaultItemEditable(): boolean {
    return false;
  }
  //#endregion

  //#region Getter Methods
  get totalItems(): number {
    return this.sections.reduce((total, section) => {
      if (this.isSectionCountedAsSingleUnit(section)) {
        return total + 1;
      }
      return total + this.getRepeatIndexes(section.key).reduce((setTotal, repeatIndex) => {
        return setTotal + this.getSetItems(section.key, repeatIndex).length;
      }, 0);
    }, 0);
  }

  get completedCount(): number {
    let completed = 0;
    this.sections.forEach(section => {
      if (this.isSectionCountedAsSingleUnit(section)) {
        if (this.isSelectionModeSectionComplete(section)) {
          completed += 1;
        }
        return;
      }

      for (let repeatIndex = 0; repeatIndex < this.getSetCount(section.key); repeatIndex += 1) {
        this.getSetItems(section.key, repeatIndex).forEach(item => {
          if (this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id))?.value && item.hasIssue !== true) {
            completed += 1;
          }
        });
      }
    });
    return completed;
  }

  get errorsCount(): number {
    let errors = 0;
    this.sections.forEach(section => {
      for (let repeatIndex = 0; repeatIndex < this.getSetCount(section.key); repeatIndex += 1) {
        this.getSetItems(section.key, repeatIndex).forEach(item => {
          const isChecked = !!this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id))?.value;
          if (isChecked && item.hasIssue === true) {
            errors += 1;
          }
        });
      }
    });
    return errors;
  }

  get issueEntries(): ChecklistIssueEntry[] {
    const issues: ChecklistIssueEntry[] = [];
    this.sections.forEach(section => {
      for (let repeatIndex = 0; repeatIndex < this.getSetCount(section.key); repeatIndex += 1) {
        this.getSetItems(section.key, repeatIndex).forEach(item => {
          const isChecked = !!this.form.get(this.itemControlNameById(section.key, repeatIndex, item.id))?.value;
          if (!isChecked || item.hasIssue !== true) {
            return;
          }
          issues.push({
            sectionTitle: section.title,
            setLabel: this.getSetInstruction(section.key, repeatIndex) || undefined,
            lineText: item.text || 'No line text provided',
            issueText: (item.issue || '').trim() || 'No issue text provided',
            photoSrc: this.getItemPhotoSrc(item)
          });
        });
      }
    });
    return issues;
  }

  get canSubmitInspection(): boolean {
    if (this.isTemplateMode || this.isReadonlyMode || !this.form || this.sections.length === 0) {
      return false;
    }
    return this.isChecklistFullyComplete(this.buildChecklistAnswersJson());
  }

  get isSavingInProgress(): boolean {
    return this.isSavingTemplateInternal || this.isSavingAnswersInternal;
  }

  get shellReservationRequired(): boolean {
    if (this.isReadonlyMode || this.isTemplateMode) {
      return false;
    }
    const t = this.inspectionTypeIdControl.value;
    if (t !== InspectionType.MoveIn && t !== InspectionType.MoveOut) {
      return false;
    }
    return this.canSubmitInspection;
  }

  get hasShellReservationSelected(): boolean {
    const id = this.titleBarReservationId;
    return id != null && String(id).trim().length > 0;
  }

  get hasReservationResolved(): boolean {
    if (this.hasShellReservationSelected) {
      return true;
    }
    const sid = this.activeInspection?.reservationId;
    return sid != null && String(sid).trim().length > 0;
  }

  get showTitleBarReservationError(): boolean {
    if (this.isReadonlyMode || this.isTemplateMode || this.hasShellReservationSelected) {
      return false;
    }
    const inspectionType = this.inspectionTypeIdControl.value;
    const moveInspection = inspectionType === InspectionType.MoveIn || inspectionType === InspectionType.MoveOut;
    return moveInspection && this.shellReservationFieldTouched;
  }

  get titleBarReservationRequired(): boolean {
    return this.shellReservationRequired;
  }

  get titleBarReservationDirty(): boolean {
    if (this.isReadonlyMode || this.isTemplateMode) {
      return false;
    }
    if (this.inspectionTypeIdControl.value === InspectionType.Online) {
      return false;
    }
    const shell = (this.titleBarReservationId || '').trim();
    const persisted = (this.activeInspection?.reservationId || '').trim();
    return shell !== persisted;
  }

  get propertyAddress(): string {
    if (!this.property) return 'N/A';

    const suitePart = String(this.property.suite ?? '').trim();
    const parts = [
      this.property.address1,
      this.property.address2,
      suitePart ? `#${suitePart.replace(/^#/, '')}` : '',
      this.property.city,
      this.property.state,
      this.property.zip
    ].map(part => String(part ?? '').trim()).filter(part => part.length > 0);

    return parts.length > 0 ? parts.join(', ') : 'N/A';
  }

  get alarmCodeDisplay(): string {
    return this.property?.alarmCode || 'N/A';
  }

  get keypadAccessCodesDisplay(): string {
    const codes = [
      this.property?.unitMstrCode,
      this.property?.bldgMstrCode,
      this.property?.bldgTenantCode,
      this.property?.mailRoomCode,
      this.property?.gateCode,
      this.property?.trashCode,
      this.property?.storageCode
    ].filter(Boolean);
    return codes.length > 0 ? codes.join(' / ') : 'N/A';
  }

  get wirelessNetworkIdDisplay(): string {
    return this.property?.internetNetwork || 'N/A';
  }

  get wirelessPasswordDisplay(): string {
    return this.property?.internetPassword || 'N/A';
  }

  get inspectionTypeReadonlyLabel(): string {
    if (!this.isReadonlyMode) {
      return '';
    }
    const id = this.readonlyInspectionTypeId ?? this.activeInspection?.inspectionTypeId;
    if (id === null || id === undefined) {
      return '';
    }
    return getInspectionType(id);
  }

  get isTemplateMode(): boolean {
    return this.activeMode === 'template';
  }

  get isReadonlyMode(): boolean {
    return this.activeMode === 'readonly';
  }
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {
    this.formOutputBindingVersion$.next();
    this.formOutputBindingVersion$.complete();
    this.destroy$.next();
    this.destroy$.complete();
    this.photoBlobUrlCache.forEach(url => {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    });
    this.photoBlobUrlCache.clear();
  }
  //#endregion
}
