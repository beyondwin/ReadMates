import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  episodeElapsed,
  hasSourceIssue,
  type OperationHistoryEvent,
  type AdminOperationsView,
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
  hasNextPage?: boolean;
  loadingMore?: boolean;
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
  hasNextPage = false,
  loadingMore = false,
  mobileSelection,
  onSelectCase,
  onLoadMore,
}: Props) {
  const [localCaseId, setDetailCaseId] = useState<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSelectionRef = useRef(false);
  const listScrollPositionRef = useRef({ left: 0, top: 0 });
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
    window.scrollTo({
      behavior: "auto",
      left: listScrollPositionRef.current.left,
      top: listScrollPositionRef.current.top,
    });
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
        incomplete={hasSourceIssue(view.sources)}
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
