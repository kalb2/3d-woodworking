import type { FurnitureProject } from '../../types/furniture.ts';
import {
  COMMUNITY_DESC_MAX,
  COMMUNITY_TITLE_MAX,
  type PlanPreviewSnapshot,
  type ReportReason,
  REPORT_REASONS,
} from './types.ts';

const URL_PATTERN = /\b(https?:\/\/|www\.)\S+/i;

/** Small blocklist; rejects obvious slurs and spam phrases in titles/descriptions. */
const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'porn',
  'xxx',
  'onlyfans',
];

function normalizedText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

export function containsBlockedWord(text: string): boolean {
  const normalized = ` ${normalizedText(text)} `;
  return BLOCKED_WORDS.some((word) => normalized.includes(` ${word} `));
}

export function containsUrl(text: string): boolean {
  return URL_PATTERN.test(text);
}

export function validatePlanText(title: string, description: string): string | null {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) return 'Add a title for this plan.';
  if (trimmedTitle.length > COMMUNITY_TITLE_MAX) {
    return `Title must be ${COMMUNITY_TITLE_MAX} characters or fewer.`;
  }
  const trimmedDesc = description.trim();
  if (trimmedDesc.length > COMMUNITY_DESC_MAX) {
    return `Description must be ${COMMUNITY_DESC_MAX} characters or fewer.`;
  }
  if (containsUrl(trimmedTitle) || containsUrl(trimmedDesc)) {
    return 'Titles and descriptions cannot include web links.';
  }
  if (containsBlockedWord(trimmedTitle) || containsBlockedWord(trimmedDesc)) {
    return 'That text is not allowed in Community.';
  }
  return null;
}

export function validateReportReason(reason: string): reason is ReportReason {
  return (REPORT_REASONS as readonly string[]).includes(reason);
}

export function buildPreviewFromProject(project: Pick<FurnitureProject, 'objects' | 'unit'>): PlanPreviewSnapshot {
  return { objectCount: project.objects.length, unit: project.unit };
}