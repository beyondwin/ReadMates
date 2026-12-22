import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  episodeElapsed,
  queueCoverage,
  type OperationHistoryEvent,
  type AdminOperationsView,
  type QueueCoverage,
} from "@/features/platform-admin/model/platform-admin-operations-model";
import { AdminOperationsInspector } from "./admin-operations-inspector";
import { AdminOperationsQueue } from "./admin-operations-queue";

type Props = {
  view: AdminOperationsView;
  history: readonly OperationHistoryEvent[];
  lifecycleControls: ReactNode;
  detailLoading?: boolean;
  detailUnavailable?: boolean;
  permissionDenied?: boolean;
  coverage?: QueueCoverage;
  filtered?: boolean;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  loadMoreFailed?: boolean;
  mobileSelection?: { caseId: string | null; onBack: () => void };
  onSelectCase: (caseId: string) => void;
  onLoadMore?: () => void;
};

export function AdminOperationMobileDetail({
  view,
  history,
  lifecycleControls,
  detailLoading = false,
  detailUnavailable = false,
  permissionDenied = false,
  coverage = queueCoverage(view.sources),
  filtered = false,
  hasNextPage = false,
  loadingMore = false,
  loadMoreFailed = false,
  mobileSelection,
  onSelectCase,
  onLoadMore,
}: Props) {
  const [localCaseId, setDetailCaseId] = useState<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSelectionRef = useRef(false);
  const listScrollPositionRef = useRef<{ left: number; top: number } | null>(null);
  const detailCaseId = mobileSelection ? mobileSelection.caseId : localCaseId;
  const showDetail = detailCaseId !== null && view.selectedCase?.id === detailCaseId;

  useEffect(() => {
    if (showDetail) backButtonRef.current?.focus({ preventScroll: true });
  }, [showDetail]);

  useEffect(() => {
    if (showDetail || !restoreSelectionRef.current) return;
    restoreSelectionRef.current = false;
    const selectedRow = listContainerRef.current
      ?.querySelector<HTMLElement>('[data-scroll-marker="selected"]');
    (selectedRow ?? listContainerRef.current)?.focus({ preventScroll: true });
    selectedRow?.scrollIntoView?.({ block: "nearest" });
    // A detail opened by its address has no earlier list position to restore.
    if (listScrollPositionRef.current) window.scrollTo({ behavior: "auto", ...listScrollPositionRef.current });
  }, [showDetail]);

  if (showDetail && view.selectedCase) {
    return (
      <div className="admin-operation-mobile-detail">
        <button
          ref={backButtonRef}
          aria-label="목록으로"
          type="button"
          className="btn btn-secondary admin-operation-mobile-detail__back admin-operation-control--touch"
          onClick={() => {
            restoreSelectionRef.current = true;
            if (mobileSelection) mobileSelection.onBack();
            else setDetailCaseId(null);
          }}
        >
          목록으로
        </button>
        <AdminOperationsInspector
          selectedCase={view.selectedCase}
          elapsed={episodeElapsed(view, history)}
          history={history}
          lifecycleControls={lifecycleControls}
          detailLoading={detailLoading}
          detailUnavailable={detailUnavailable}
          permissionDenied={permissionDenied}
        />
      </div>
    );
  }

  return (
    <div ref={listContainerRef} tabIndex={-1} className="admin-operation-mobile-detail">
      <AdminOperationsQueue
        coverage={coverage}
        filtered={filtered}
        loadMoreFailed={loadMoreFailed}
        items={view.items}
        selectedCaseId={view.selectedCaseId}
        onSelectCase={(caseId) => {
          listScrollPositionRef.current = { left: window.scrollX, top: window.scrollY };
          onSelectCase(caseId);
          if (!mobileSelection) setDetailCaseId(caseId);
        }}
        hasNextPage={hasNextPage}
        loadingMore={loadingMore}
        onLoadMore={onLoadMore}
      />
    </div>
  );
}
