import { AUTH_WINDOW_MS } from '../rateLimit.ts';

/** Published plans per signed-in account in the sliding window. */
export const COMMUNITY_PUBLISH_MAX_PER_WINDOW = 10;
/** Reports per actor (account id or IP) in the sliding window. */
export const COMMUNITY_REPORT_MAX_PER_WINDOW = 20;

export function publishAccountBucket(accountId: string): string {
  return `community:publish:account:${accountId}`;
}

export function reportActorBucket(actorKey: string): string {
  return `community:report:actor:${actorKey}`;
}

export { AUTH_WINDOW_MS as COMMUNITY_RATE_WINDOW_MS };