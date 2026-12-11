import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, finalize, take, takeUntil } from 'rxjs';
import { MaterialModule } from '../../../../material.module';
import { AuthService } from '../../../../services/auth.service';
import { CommonService } from '../../../../services/common.service';
import { UtilityService } from '../../../../services/utility.service';
import { OrganizationType } from '../../../organizations/models/organization-enum';
import { OrganizationService } from '../../../organizations/services/organization.service';
import { USER_GUIDE_PDF_URL, USER_GUIDE_WELCOME_URL } from '../../../organizations/models/user-guide.model';
import { UserGroups } from '../../../users/models/user-enums';
import { filterNavItemsForPartner, getUserGuideNavItems } from '../../access/role-access';
import { buildUserGuideTocAccessContext, buildUserGuideTocTree, expandUserGuideTocAncestors, flattenVisibleUserGuideToc, UserGuideTocNode } from '../user-guide-toc-registry';

@Component({
  standalone: true,
  selector: 'app-help-guide-page',
  imports: [MaterialModule],
  templateUrl: './help-guide-page.component.html',
  styleUrl: './help-guide-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HelpGuidePageComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private commonService = inject(CommonService);
  private organizationService = inject(OrganizationService);
  private utilityService = inject(UtilityService);
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef);

  tocTree: UserGuideTocNode[] = [];
  expandedTocIds = new Set<string>();
  selectedTocId = USER_GUIDE_WELCOME_URL;
  selectedTitle = 'Welcome';
  articleHtml: SafeHtml | null = null;
  isPageMissing = false;

  isPageReady = false;
  itemsToLoad$ = new BehaviorSubject<Set<string>>(new Set(['userGuidePage']));
  destroy$ = new Subject<void>();

  //#region Help Guide
  ngOnInit(): void {
    this.tocTree = this.buildTocTree();
    this.itemsToLoad$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.isPageReady = items.size === 0;
      this.markViewForCheck();
    });
    this.selectTopic(this.getInitialTopicUrl());
  }

  getInitialTopicUrl(): string {
    return this.route.snapshot.queryParamMap.get('topic') || USER_GUIDE_WELCOME_URL;
  }

  selectTopic(url: string): void {
    const resolvedUrl = url === 'dashboard-staff' || url === 'dashboard-owner' ? 'dashboard' : url;
    const match = this.findTocNodeById(resolvedUrl) ?? this.findTocNodeById(USER_GUIDE_WELCOME_URL);
    if (match) {
      this.applyTocSelection(match, true);
    }
    this.loadUserGuidePage(this.selectedTocId);
  }

  onTocClick(node: UserGuideTocNode): void {
    if (node.children?.length) {
      if (this.expandedTocIds.has(node.id)) {
        this.collapseTocBranch(node.id);
      } else {
        this.expandedTocIds.clear();
        expandUserGuideTocAncestors(this.tocTree, node.id, this.expandedTocIds);
        this.expandedTocIds.add(node.id);
      }
    } else {
      this.expandedTocIds.clear();
      expandUserGuideTocAncestors(this.tocTree, node.id, this.expandedTocIds);
    }
    this.applyTocSelection(node, false);
    this.loadUserGuidePage(node.id);
  }

  onArticleClick(event: MouseEvent): void {
    const href = (event.target as HTMLElement | null)?.closest('a')?.getAttribute('href') || '';
    const pagePath = href.split('#')[0];
    if (!pagePath.endsWith('.md') || /^[a-z]+:/i.test(pagePath)) {
      return;
    }
    event.preventDefault();
    const topic = new URL(pagePath, `https://guide/${this.selectedTocId}`).pathname.replace(/^\//, '').replace(/\.md$/, '');
    this.selectTopic(topic);
  }

  downloadPdf(): void {
    window.open(USER_GUIDE_PDF_URL, '_blank', 'noopener');
  }

  closePage(): void {
    window.close();
  }
  //#endregion

  //#region Data Load Methods
  loadUserGuidePage(topic: string): void {
    this.utilityService.addLoadItem(this.itemsToLoad$, 'userGuidePage');
    this.organizationService.getUserGuidePage(topic).pipe(take(1), finalize(() => { this.utilityService.removeLoadItemFromSet(this.itemsToLoad$, 'userGuidePage'); })).subscribe({
      next: page => {
        this.articleHtml = this.sanitizer.bypassSecurityTrustHtml(page.html);
        this.isPageMissing = false;
      },
      error: () => {
        this.articleHtml = null;
        this.isPageMissing = true;
      }
    });
  }
  //#endregion

  //#region Table Of Contents Methods
  buildTocTree(): UserGuideTocNode[] {
    let navItems = getUserGuideNavItems(this.authService.getUser()?.userGroups as Array<string | number> | undefined);
    if (!this.authService.hasRole(UserGroups.SuperAdmin) && Number(this.commonService.getOrganizationTypeId()) === OrganizationType.Partner) {
      navItems = filterNavItemsForPartner(navItems, this.authService.getUser()?.userGroups as Array<string | number> | undefined);
    }
    return buildUserGuideTocTree(navItems, buildUserGuideTocAccessContext(this.authService, this.commonService), USER_GUIDE_WELCOME_URL);
  }

  get visibleTocRows(): { node: UserGuideTocNode; depth: number }[] {
    return flattenVisibleUserGuideToc(this.tocTree, this.expandedTocIds);
  }

  isTocExpanded(nodeId: string): boolean {
    return this.expandedTocIds.has(nodeId);
  }

  getTocIndent(depth: number): number {
    if (depth === 0) {
      return 8;
    }
    if (depth === 1) {
      return 36;
    }
    return 60 + (depth - 2) * 20;
  }

  showAccountingExpandChevron(node: UserGuideTocNode): boolean {
    return !!node.children?.length && node.id.startsWith('accounting/');
  }

  applyTocSelection(node: UserGuideTocNode, expandPath: boolean): void {
    if (expandPath) {
      this.expandedTocIds.clear();
      expandUserGuideTocAncestors(this.tocTree, node.id, this.expandedTocIds);
      if (node.children?.length) {
        this.expandedTocIds.add(node.id);
      }
    }
    this.selectedTitle = node.displayName;
    this.selectedTocId = node.id;
  }

  collapseTocBranch(nodeId: string): void {
    for (const id of [...this.expandedTocIds]) {
      if (id === nodeId || id.startsWith(`${nodeId}/`)) {
        this.expandedTocIds.delete(id);
      }
    }
  }

  findTocNodeById(nodeId: string, nodes: UserGuideTocNode[] = this.tocTree): UserGuideTocNode | undefined {
    for (const node of nodes) {
      if (node.id === nodeId) {
        return node;
      }
      if (node.children?.length) {
        const match = this.findTocNodeById(nodeId, node.children);
        if (match) {
          return match;
        }
      }
    }
    return undefined;
  }
  //#endregion

  //#region Utility Methods
  markViewForCheck(): void {
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
  //#endregion
}
