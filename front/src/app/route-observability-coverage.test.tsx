import type { RouteObject } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "@/src/app/router";
import { sanitizeFrontendObservabilityEvent } from "@/shared/observability/frontend-observability-contracts";
import { normalizeFrontendRoutePattern } from "@/shared/observability/route-patterns";

/** Full paths of every route that can be the final match, without catch-alls. */
function matchablePaths(nodes: RouteObject[], parent = ""): string[] {
  return nodes.flatMap((route) => {
    if (route.path === "*") return [];
    const path = route.path?.startsWith("/")
      ? route.path
      : [parent.replace(/\/$/, ""), route.path].filter(Boolean).join("/");
    // A layout with a path also matches its own URL, even without an index child.
    const own = route.index || route.path !== undefined ? [path || "/"] : [];
    return [...own, ...matchablePaths(route.children ?? [], path)];
  });
}

const registeredPaths = [...new Set(matchablePaths(routes))].sort();

describe("route observability coverage", () => {
  it("finds the registered routes", () => {
    expect(registeredPaths.length).toBeGreaterThan(60);
    expect(registeredPaths).toEqual(
      expect.arrayContaining(["/", "/admin/clubs/:clubId", "/clubs/:clubSlug/app/me/reading"]),
    );
  });

  it.each(registeredPaths)("reports %s as its own pattern and keeps the event", (registeredPath) => {
    const url = registeredPath.replace(/:[A-Za-z]+/g, "123e4567-e89b-12d3-a456-426614174000");
    const routePattern = normalizeFrontendRoutePattern(url);

    expect(routePattern).toBe(registeredPath.replace(":clubSlug", ":slug"));
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "ROUTE_LOAD",
        routePattern,
        durationMs: 1,
        navigationType: "PUSH",
        result: "success",
      }),
    ).not.toBeNull();
  });
});
