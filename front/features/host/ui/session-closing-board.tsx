import { ReaderIcon } from "@readmates/design-system";
import "./host-meeting.css";
import type { AnchorHTMLAttributes, ComponentType, ReactNode } from "react";
import type { SessionClosingBoardView, SessionClosingTone } from "@/features/host/model/session-closing-model";

export type SessionClosingLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  children: ReactNode;
};

export type SessionClosingLinkComponent = ComponentType<SessionClosingLinkProps>;

type SessionClosingBoardProps = {
  view: SessionClosingBoardView;
  LinkComponent?: SessionClosingLinkComponent;
};

function PlainSessionClosingLink({ to, children, ...props }: SessionClosingLinkProps) {
  return (
    <a {...props} href={to}>
      {children}
    </a>
  );
}

export function SessionClosingBoard({ view, LinkComponent = PlainSessionClosingLink }: SessionClosingBoardProps) {
  const feedback = view.checklist.find((item) => item.id === "FEEDBACK_DOCUMENT_READY");
  const manuscript = view.checklist.find((item) => item.id === "PUBLIC_SHOWCASE_READY");
  function reviewRow(item: typeof feedback, label: string, destination?: string) {
    if (!item) return null;
    const copy = <><strong>{label}</strong><span>{item.stateLabel}{item.href && <ReaderIcon name="next" size={18} />}</span></>;
    return item.href
      ? <LinkComponent className="nr-review-step" to={destination ?? item.href}>{copy}</LinkComponent>
      : <div className="nr-review-step">{copy}</div>;
  }
  const feedbackRow = reviewRow(feedback, "AI 피드백 검토", view.feedbackReviewHref);
  // A finished review should not stand between a returning host and the next step.
  const feedbackAfterAction = feedback?.state === "DONE" && Boolean(view.primaryAction.href);
  return (
    <main className="rm-host-closing-board">
      <section className="page-header-compact">
        <div className="container">
          <div className="row-between rm-host-closing-board__header">
            <div>
              <div className="eyebrow">호스트</div>
              <h1 className="h1 editorial">마감과 공개</h1>
              <h2 className="nr-closing-book">
                {view.sessionNumber ? view.sessionNumber + "번째 모임" : view.title}
              </h2>
            </div>
          </div>
        </div>
      </section>

      <section className="container rm-host-closing-board__body">
        {!feedbackAfterAction && feedbackRow}
        <section className="rm-reading-desk rm-host-closing-board__primary" aria-label="이번 회차 다음 조치">
          <div className="rm-host-closing-board__primary-copy">
            <div className="nr-next-step">이번 회차 다음 조치</div>
            {view.sessionState !== "PUBLISHED" && (
              <p className="nr-exposure-note">
                {view.sessionState === "CLOSED" ? "모임을 마쳤어요." : "마감해도 기록이 자동으로 공개되지 않아요."}{" "}
                게스트 열람과 사이트 게시 설정을 각각 확인해 주세요.
              </p>
            )}
            {!view.primaryAction.href && <p className="h3 editorial">{view.primaryAction.label}</p>}
            <p className="body muted">{view.primaryAction.reason}</p>
          </div>
          {view.primaryAction.href ? (
            <LinkComponent className="btn btn-primary" to={view.primaryAction.href}>
              {view.primaryAction.label}
            </LinkComponent>
          ) : null}
        </section>

        {feedbackAfterAction && feedbackRow}
        {reviewRow(manuscript, "공개 원고 검토")}
        <section className="surface rm-host-closing-board__section" aria-label="마감 단계">
          <div className="eyebrow">마감 단계</div>
          <div className="nr-closing-status">
            <div>
              {view.sessionNumber && <h3>{view.title}</h3>}
              <span>{view.subtitle}</span>
            </div>
            <span className={badgeClass(view.statusTone)}>{view.statusLabel}</span>
          </div>
          <div className="rm-host-closing-board__checklist">
            {view.checklist.map((item) => (
              <article key={item.id} className="surface-quiet rm-host-closing-board__checklist-item">
                <div className="row-between rm-host-closing-board__checklist-row">
                  <strong>{item.label}</strong>
                  <span className={badgeClass(item.tone)}>{item.stateLabel}</span>
                </div>
                {item.state !== "DONE" && item.state !== "NOT_APPLICABLE" && (!item.href || item.href !== view.primaryAction.href) && (
                  <p className="small muted">{item.detail}</p>
                )}
                {item.href ? (
                  <LinkComponent className="small rm-host-closing-board__item-action" to={item.href}
                    aria-label={`${item.label} ${item.actionLabel}`}>
                    {item.actionLabel}
                  </LinkComponent>
                ) : (
                  <span className="small muted rm-host-closing-board__item-action">{item.actionLabel}</span>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="surface rm-host-closing-board__section" aria-label="열람 범위별 상태">
          <h2 className="nr-audience-title">누가 읽을 수 있나요?</h2>
          <div className="rm-host-closing-board__surfaces">
            {view.surfaces.map((surface) => (
              <article key={surface.id} className="surface-quiet rm-host-closing-board__surface">
                <div className="row-between rm-host-closing-board__surface-row">
                  <h2 className="h3 editorial">{surface.title}</h2>
                  <span className={badgeClass(surface.tone)}>{surface.tone === "ok" ? "확인됨" : surface.tone === "danger" ? "조치 필요" : "확인 필요"}</span>
                </div>
                <p className="body muted">{surface.detail}</p>
                {surface.href ? (
                  <LinkComponent className="btn btn-quiet btn-sm" to={surface.href}>
                    {surface.actionLabel}
                  </LinkComponent>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <details className="nr-host-extra">
          <summary>마감 내역</summary>
          <dl className="rm-host-closing-board__evidence">
            {view.evidence.map((item) => (
              <div key={item.label}>
                <dt className="tiny muted">{item.label}</dt>
                <dd className="body">{item.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
    </main>
  );
}

function badgeClass(tone: SessionClosingTone) {
  if (tone === "ok") return "badge badge-ok badge-dot";
  if (tone === "danger") return "badge badge-danger badge-dot";
  if (tone === "warn") return "badge badge-warn badge-dot";
  if (tone === "accent") return "badge badge-accent badge-dot";
  return "badge badge-dot";
}
