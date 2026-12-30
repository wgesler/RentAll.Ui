export function prepareMobileLineListSaveValidation(
  payload: { hasChanges: boolean; hasInvalidRows: boolean },
  setSaveValidationAttempted: (attempted: boolean) => void,
  markForCheck: () => void
): boolean {
  if (!payload.hasChanges) {
    return true;
  }
  if (payload.hasInvalidRows) {
    setSaveValidationAttempted(true);
    markForCheck();
    return false;
  }
  return true;
}

export function shouldShowMobileLineFieldError(saveValidationAttempted: boolean, isMissing: boolean): boolean {
  return saveValidationAttempted && isMissing;
}

export function runMobileLineListSave(
  payload: { hasChanges: boolean; hasInvalidRows: boolean },
  onSave: () => void,
  setSaveValidationAttempted: (attempted: boolean) => void,
  markForCheck: () => void
): void {
  if (!payload.hasChanges) {
    return;
  }
  if (payload.hasInvalidRows) {
    setSaveValidationAttempted(true);
    markForCheck();
    return;
  }
  setSaveValidationAttempted(false);
  onSave();
}

/** The saved rows, keeping each row's ID on the page and anything the user has not saved yet. New unsaved rows stay at the end. */
export function mergeMobileLineRows<T extends { rowId: number }>(
  savedRows: T[],
  previousRows: T[],
  unsavedRows: T[],
  getSavedId: (row: T) => number | undefined,
  nextRowId: () => number
): T[] {
  const merged = savedRows.map(row => {
    const savedId = getSavedId(row);
    const unsaved = unsavedRows.find(item => getSavedId(item) === savedId);
    return unsaved ?? { ...row, rowId: previousRows.find(item => getSavedId(item) === savedId)?.rowId ?? nextRowId() };
  });
  return [...merged, ...unsavedRows.filter(row => getSavedId(row) == null)];
}

/** Brings a card into view after the page draws it. New cards go at the end of the list, below the screen. */
export function scrollToMobileLine(host: HTMLElement, rowId: number): void {
  setTimeout(() => host.querySelector(`[data-row-id="${rowId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
}
