export type ReviewsShowcaseConfig = {
  featuredOnly: boolean;
  maxCards: number;
  allowBuyerSubmit: boolean;
  showStarBreakdown: boolean;
  showSummaryScore: boolean;
  defaultStarFilter: 0 | 1 | 2 | 3 | 4 | 5;
  headingBadge: string;
  headingTitle: string;
  headingEmphasis: string;
  headingSubtitle: string;
};

export const DEFAULT_REVIEWS_SHOWCASE_CONFIG: ReviewsShowcaseConfig = {
  featuredOnly: false,
  maxCards: 6,
  allowBuyerSubmit: true,
  showStarBreakdown: true,
  showSummaryScore: true,
  defaultStarFilter: 0,
  headingBadge: "VERIFIED REVIEWS",
  headingTitle: "Real Impressions.",
  headingEmphasis: "Authentic Voices.",
  headingSubtitle:
    "Genuine ratings and feedback submitted by Flovexa customers after order delivery.",
};

export function normalizeReviewsShowcaseConfig(
  raw: unknown
): ReviewsShowcaseConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_REVIEWS_SHOWCASE_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const rawMax = Number(obj.maxCards);
  const maxCards =
    Number.isFinite(rawMax) && rawMax >= 2 && rawMax <= 24
      ? Math.round(rawMax)
      : DEFAULT_REVIEWS_SHOWCASE_CONFIG.maxCards;

  const rawStar = Number(obj.defaultStarFilter);
  const defaultStarFilter = (
    rawStar >= 0 && rawStar <= 5 && Number.isInteger(rawStar) ? rawStar : 0
  ) as 0 | 1 | 2 | 3 | 4 | 5;

  const cleanStr = (val: unknown, fallback: string, maxLen: number) =>
    typeof val === "string" && val.trim().length > 0
      ? val.trim().slice(0, maxLen)
      : fallback;

  return {
    featuredOnly:
      typeof obj.featuredOnly === "boolean"
        ? obj.featuredOnly
        : DEFAULT_REVIEWS_SHOWCASE_CONFIG.featuredOnly,
    maxCards,
    allowBuyerSubmit:
      typeof obj.allowBuyerSubmit === "boolean"
        ? obj.allowBuyerSubmit
        : DEFAULT_REVIEWS_SHOWCASE_CONFIG.allowBuyerSubmit,
    showStarBreakdown:
      typeof obj.showStarBreakdown === "boolean"
        ? obj.showStarBreakdown
        : DEFAULT_REVIEWS_SHOWCASE_CONFIG.showStarBreakdown,
    showSummaryScore:
      typeof obj.showSummaryScore === "boolean"
        ? obj.showSummaryScore
        : DEFAULT_REVIEWS_SHOWCASE_CONFIG.showSummaryScore,
    defaultStarFilter,
    headingBadge: cleanStr(
      obj.headingBadge,
      DEFAULT_REVIEWS_SHOWCASE_CONFIG.headingBadge,
      40
    ),
    headingTitle: cleanStr(
      obj.headingTitle,
      DEFAULT_REVIEWS_SHOWCASE_CONFIG.headingTitle,
      60
    ),
    headingEmphasis: cleanStr(
      obj.headingEmphasis,
      DEFAULT_REVIEWS_SHOWCASE_CONFIG.headingEmphasis,
      60
    ),
    headingSubtitle: cleanStr(
      obj.headingSubtitle,
      DEFAULT_REVIEWS_SHOWCASE_CONFIG.headingSubtitle,
      200
    ),
  };
}
