export enum SectionId {
  Resume = 'resume',
}

/** The tabs at the top of the resume column, in display order. */
export enum ResumeTab {
  Entrepreneurship = 'entrepreneurship',
  Portfolio = 'portfolio',
  Experience = 'experience',
}

export const RESUME_TABS: readonly { id: ResumeTab }[] = [
  { id: ResumeTab.Entrepreneurship },
  { id: ResumeTab.Portfolio },
  { id: ResumeTab.Experience },
];

export interface NavigationController {
  readonly activeTab: ResumeTab;
  select(tab: ResumeTab): void;
  key(key: string, index: number): boolean;
  destroy(): void;
}
