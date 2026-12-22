import { FeedbackLinkControls } from "./feedback-link-controls";
import { useLoaderData, useLocation, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  feedbackDocumentQuery,
  hostFeedbackDocumentPreviewQuery,
} from "@/features/feedback/queries/feedback-queries";
import type { FeedbackDocumentRouteData } from "@/features/feedback/route/feedback-document-data";
import { readFeedbackReturnTarget } from "@/features/feedback/route/feedback-route-continuity";
import FeedbackDocumentPage, {
  FeedbackDocumentUnavailablePage,
} from "@/features/feedback/ui/feedback-document-page";


export function FeedbackDocumentRoute({
  printMode = false,
  hostPreview = false,
}: {
  printMode?: boolean;
  hostPreview?: boolean;
}) {
  const { sessionId, unavailableReason, reader } = useLoaderData() as FeedbackDocumentRouteData;
  const { clubSlug } = useParams();
  const documentQuery = useQuery({
    ...(hostPreview
      ? hostFeedbackDocumentPreviewQuery(sessionId ?? "", { clubSlug })
      : feedbackDocumentQuery(sessionId ?? "", { clubSlug })),
    enabled: Boolean(sessionId && !unavailableReason),
  });
  const result = unavailableReason
    ? { status: "unavailable" as const, reason: unavailableReason }
    : documentQuery.data;
  const location = useLocation();
  const returnTarget = readFeedbackReturnTarget(location.state);


  if (!unavailableReason && documentQuery.isError) throw documentQuery.error;

  if (!result) {
    return null;
  }

  return result.status === "ready" ? (
    <FeedbackDocumentPage
      key={JSON.stringify([clubSlug, sessionId, hostPreview])}
      document={result.document}
      renderLinks={!hostPreview && !printMode && reader && result.document.documentVersion && sessionId
        ? (showSpeaker) => (
          <FeedbackLinkControls
            key={JSON.stringify([reader.userId, reader.membershipId, clubSlug, sessionId, result.document.documentVersion, reader.host])}
            host={reader.host}
            clubSlug={clubSlug}
            document={result.document}
            showSpeaker={showSpeaker}
            onReload={() => { void documentQuery.refetch(); }}
          />
        ) : undefined}
      printMode={printMode}
      returnTarget={returnTarget}
      presentation={hostPreview ? "hostPreview" : "member"}
    />
  ) : (
    <FeedbackDocumentUnavailablePage
      reason={result.reason}
      onRetry={() => { void documentQuery.refetch(); }}
      printMode={printMode}
      returnTarget={returnTarget}
      presentation={hostPreview ? "hostPreview" : "member"}
    />
  );
}

export function FeedbackDocumentPrintRoute() {
  return <FeedbackDocumentRoute printMode />;
}

export function HostFeedbackDocumentPreviewRoute() {
  return <FeedbackDocumentRoute hostPreview />;
}
