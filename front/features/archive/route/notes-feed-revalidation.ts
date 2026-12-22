import type { ShouldRevalidateFunctionArgs } from "react-router";

export function notesFeedShouldRevalidate({ currentUrl, currentParams, nextUrl, nextParams, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  // A retry keeps the URL; filter and view changes do not.
  const retried = defaultShouldRevalidate === true && currentUrl.href === nextUrl.href;
  return retried
    || currentParams?.clubSlug !== nextParams?.clubSlug
    || currentUrl.searchParams.get("sessionId") !== nextUrl.searchParams.get("sessionId");
}
