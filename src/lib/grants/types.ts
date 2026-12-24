import type { AreaFilter } from "./areas";

export type GrantKind = "topic" | "cascade" | "external" | "eit";
export type PortalStatus = "forthcoming" | "open" | "closed";

export interface GrantDocument {
  title: string;
  url: string;
}

/** A grant as the app stores it. `null` means the portal does not publish the value. */
export interface Grant {
  /** `${kind}-${key}` in lower case, matches /^[a-z0-9._-]+$/ */
  id: string;
  kind: GrantKind;
  identifier: string;
  title: string;
  callTitle: string | null;
  programmeId: string | null;
  actionTypes: string[];
  keywords: string[];
  portalStatus: PortalStatus;
  /** YYYY-MM-DD */
  opensOn: string | null;
  /** YYYY-MM-DD, ascending */
  deadlines: string[];
  continuous: boolean;
  twoStage: boolean;
  budgetEur: number | null;
  minContributionEur: number | null;
  maxContributionEur: number | null;
  expectedGrants: number | null;
  /** Already sanitised */
  descriptionHtml: string;
  /** Already sanitised */
  conditionsHtml: string;
  documents: GrantDocument[];
  portalUrl: string;
}

export interface GrantQuery {
  text?: string;
  programmeId?: string;
  /** Grants with no programme, or one that is not in this list */
  programmeNotIn?: string[];
  kind?: GrantKind;
  /** `all` is the same as none. */
  area?: AreaFilter | "all";
  status?: "open" | "forthcoming";
  /** Of the next deadline: YYYY-MM, or what is not in the months of the timeline */
  month?: string;
  /** newest: opensOn descending; budget: descending; unknown values last in every sort */
  sort?: "deadline" | "budget" | "newest";
  page?: number;
}

export interface PortalResult {
  grants: Grant[];
  /** Every row with a current deadline or none, also when its detail failed */
  seenIds: string[];
  /** Every search row arrived */
  complete: boolean;
  /**
   * The search did not answer, so only topics were read, from the portal's file of this date and
   * time. `null` when the search answered.
   */
  topicsFrom: string | null;
  /** Rows without a usable id */
  unreadable: number;
  failedDetails: number;
  errors: string[];
}

/** What the website of EIT lists. */
export interface EitResult {
  grants: Grant[];
  /** Every readable row with a current deadline or none, also when its page failed */
  listed: Pick<Grant, "id" | "title" | "deadlines">[];
  /** Every row could be read, and there are no more */
  complete: boolean;
  /** So much is missing that the site has probably changed */
  broken: boolean;
  errors: string[];
}
