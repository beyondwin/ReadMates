import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";

import { RouterProvider } from "react-router/dom";
import "@/src/styles/globals.css";
import "@/src/styles/reader.css";
import { LivingArchivePreviewRouteLifetime } from "@/features/public/route/living-archive-preview-route-lifetime";
import { AuthProvider } from "./app/auth-context";
import { createReadmatesRouter } from "./app/router";

const { router, queryClient, takeInitialAuth } = createReadmatesRouter();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider takeInitialAuth={takeInitialAuth}>
        <LivingArchivePreviewRouteLifetime router={router} />
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
