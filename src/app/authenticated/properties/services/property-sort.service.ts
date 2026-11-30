import { Injectable, inject } from '@angular/core';
import { OfficeService } from '../../organizations/services/office.service';
import { comparePropertyCodes, comparePropertyCodesText } from '../models/property.model';

/**
 * Orders property lists by code using the office setting Sort Properties Numerically. A list sorts numerically only
 * when every office in it has the setting; otherwise it sorts as plain text.
 */
@Injectable({
  providedIn: 'root'
})
export class PropertySortService {
  private officeService = inject(OfficeService);
  // Filled by PropertyService as property lists load, so lists that only carry codes can find their offices.
  private officeIdByCode = new Map<string, number>();

  registerPropertyOffices(properties: readonly { propertyCode?: string | null; officeId?: number | null }[] | null | undefined): void {
    for (const property of properties ?? []) {
      const code = String(property.propertyCode || '').trim().toLocaleLowerCase();
      const officeId = Number(property.officeId);
      if (code && Number.isFinite(officeId) && officeId > 0) {
        this.officeIdByCode.set(code, officeId);
      }
    }
  }

  usesNumericSort(officeIds?: Iterable<number | null | undefined>): boolean {
    const offices = this.officeService.getAllOfficesValue() || [];
    const ids = new Set<number>();
    for (const officeId of officeIds ?? []) {
      const id = Number(officeId);
      if (Number.isFinite(id) && id > 0) {
        ids.add(id);
      }
    }
    const listed = ids.size > 0 ? offices.filter(office => ids.has(office.officeId)) : offices;
    return listed.length > 0 && listed.every(office => !!office.sortPropertiesNumerically);
  }

  compareCodes(officeIds?: Iterable<number | null | undefined>): (left: string | null | undefined, right: string | null | undefined) => number {
    return this.usesNumericSort(officeIds) ? comparePropertyCodes : comparePropertyCodesText;
  }

  /** Two codes: numeric when both codes' offices sort numerically (codes not yet known use all offices). */
  compare = (left: string | null | undefined, right: string | null | undefined): number => {
    const ids = [left, right]
      .map(code => this.officeIdByCode.get(String(code || '').trim().toLocaleLowerCase()))
      .filter((id): id is number => !!id);
    return this.compareCodes(ids)(left, right);
  };

  /** For lists that only have property codes: the offices are found from the codes. */
  compareCodesFor(propertyCodes: Iterable<string | null | undefined>): (left: string | null | undefined, right: string | null | undefined) => number {
    const officeIds: number[] = [];
    for (const code of propertyCodes) {
      const officeId = this.officeIdByCode.get(String(code || '').trim().toLocaleLowerCase());
      if (officeId) {
        officeIds.push(officeId);
      }
    }
    return this.compareCodes(officeIds);
  }

  sortByCode<T>(items: readonly T[] | null | undefined, code: (item: T) => string | null | undefined, officeId?: (item: T) => number | null | undefined): T[] {
    const list = [...(items ?? [])];
    const compare = this.compareCodes(officeId ? list.map(officeId) : undefined);
    return list.sort((left, right) => compare(code(left), code(right)));
  }
}
