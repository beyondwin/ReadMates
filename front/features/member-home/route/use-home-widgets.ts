import { useState } from "react";
import { useRevalidator } from "react-router";
import { isReadmatesApiError } from "@/shared/api/errors";
import type { MemberHomeRetryHandlers, MemberHomeWidgetKey } from "../model/member-home-read-view";
import { loadHomeWidget, type MemberHomeRouteData } from "./member-home-data";

export function useHomeWidgets(source: MemberHomeRouteData, clubSlug?: string) {
  const revalidator = useRevalidator();
  const [recovered, setRecovered] = useState<{ source: MemberHomeRouteData; data: MemberHomeRouteData }>();
  const data = recovered?.source === source ? recovered.data : source;
  const onRetry: MemberHomeRetryHandlers = {};
  for (const key of Object.keys(data.widgetErrors ?? {}) as MemberHomeWidgetKey[]) {
    onRetry[key] = async () => {
      try {
        const patch = await loadHomeWidget(key, clubSlug);
        setRecovered(previous => {
          const latest = previous?.source === source ? previous.data : source;
          const widgetErrors = { ...latest.widgetErrors };
          delete widgetErrors[key];
          return { source, data: { ...latest, ...patch, widgetErrors } };
        });
      } catch (reason) {
        if (isReadmatesApiError(reason) && reason.status === 403) await revalidator.revalidate();
        throw reason;
      }
    };
  }
  return { data, onRetry };
}
