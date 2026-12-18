import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";
import { beforeEach, vi } from "vitest";

// Lazy route modules load through coverage instrumentation; under a busy parallel run
// the first findBy* can need more than the 1s default. Tests still fail if text never appears.
configure({ asyncUtilTimeout: 3000 });

beforeEach(() => {
  Object.defineProperty(window, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
});
