import { describe, expect, it } from "vitest";

import {
  FRONTEND_OBSERVABILITY_MAX_EVENTS,
  sanitizeFrontendObservabilityBatch,
  sanitizeFrontendObservabilityEvent,
} from "./frontend-observability-contracts";

describe("frontend observability event contracts", () => {
  it("keeps only low-cardinality route load fields", () => {
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "ROUTE_LOAD",
        routePattern: "/clubs/:slug/app/session/current",
        durationMs: 420.8,
        navigationType: "PUSH",
        result: "success",
        rawUrl: "/clubs/reading-sai/app/session/current?token=secret",
      }),
    ).toEqual({
      type: "ROUTE_LOAD",
      routePattern: "/clubs/:slug/app/session/current",
      durationMs: 421,
      navigationType: "PUSH",
      result: "success",
    });
  });

  it("sanitizes runtime errors to enum fields and short hashes", () => {
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "RUNTIME_ERROR",
        routePattern: "/admin",
        errorKind: "render",
        errorCode: "REACT_ROUTE_ERROR",
        messageHash: "abcdef1234567890",
        severity: "error",
        stack: "Error: private stack",
        email: "operator@example.com",
      }),
    ).toEqual({
      type: "RUNTIME_ERROR",
      routePattern: "/admin",
      errorKind: "render",
      errorCode: "REACT_ROUTE_ERROR",
      messageHash: "abcdef12",
      severity: "error",
    });
  });

  it.each([
    "/invite/raw-token-value",
    "/reset-password/raw-token-value",
    "/invite/member@example.com",
    "/clubs/:slug/app/sessions/123e4567-e89b-12d3-a456-426614174000",
    "/not-a-registered-page",
  ])("drops %s because only registered patterns may become a label", (routePattern) => {
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "ROUTE_LOAD",
        routePattern,
        durationMs: 1,
        navigationType: "LOAD",
        result: "success",
      }),
    ).toBeNull();
  });

  it("drops invalid or high-cardinality values", () => {
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "API_FAILURE",
        routePattern: "/clubs/reading-sai/app",
        apiGroup: "host-session",
        statusClass: "5xx",
        errorCode: "INTERNAL_ERROR",
      }),
    ).toBeNull();
    expect(
      sanitizeFrontendObservabilityEvent({
        type: "API_FAILURE",
        routePattern: "/clubs/:slug/app",
        apiGroup: "host-session",
        statusClass: "5xx",
        errorCode: "INTERNAL_ERROR",
      }),
    ).toEqual({
      type: "API_FAILURE",
      routePattern: "/clubs/:slug/app",
      apiGroup: "host-session",
      statusClass: "5xx",
      errorCode: "INTERNAL_ERROR",
    });
  });

  it("accepts the admin club detail pattern but no concrete club slug or id", () => {
    const routeLoad = (routePattern: string) =>
      sanitizeFrontendObservabilityEvent({
        type: "ROUTE_LOAD",
        routePattern,
        durationMs: 1,
        navigationType: "PUSH",
        result: "success",
      });

    expect(routeLoad("/admin/clubs/:clubId")).not.toBeNull();
    for (const unsafe of [
      "/admin/clubs/reading-sai",
      "/admin/clubs/123e4567-e89b-12d3-a456-426614174000",
      "/admin/clubs/:clubId/reading-sai",
      "/admin/clubs/:clubIdreading-sai",
      "/clubs/reading-sai/admin/clubs/:clubId",
      "/clubs/:clubId",
    ]) {
      expect(routeLoad(unsafe), unsafe).toBeNull();
    }
  });

  it("limits batches to twenty valid events", () => {
    const events = Array.from({ length: FRONTEND_OBSERVABILITY_MAX_EVENTS + 3 }, () => ({
      type: "ROUTE_LOAD",
      routePattern: "/app",
      durationMs: 100,
      navigationType: "POP",
      result: "success",
    }));
    expect(sanitizeFrontendObservabilityBatch(events).events).toHaveLength(FRONTEND_OBSERVABILITY_MAX_EVENTS);
  });
});
