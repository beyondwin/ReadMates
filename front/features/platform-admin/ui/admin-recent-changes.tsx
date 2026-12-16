import { Link } from "react-router";
import { useContext } from "react";
import { AdminClubNames } from "./admin-club-names";
import { type AdminAuditLedgerPage, adminAuditTitle, labelAdminAuditActorRole, labelAdminAuditOutcome } from "../model/platform-admin-audit-model";
import { formatOperationTime } from "../model/platform-admin-operations-model";

export function AdminRecentChanges({ page, failed }: { page?: AdminAuditLedgerPage; failed: boolean }) {
  const clubs = useContext(AdminClubNames);
  return (
    <section className="nr-admin-priorities" aria-label="최근 변경">
      <header>
        <h2>최근 변경</h2>
        <Link to="/admin/audit">감사 기록 →</Link>
      </header>
      {failed ? (
        <p>최근 변경을 불러오지 못했어요.</p>
      ) : !page ? (
        <p role="status">최근 변경을 불러오는 중입니다.</p>
      ) : (
          <>
            {page.summary.sourceUnavailableCount > 0 ? (
              <p>일부 기록을 불러오지 못했어요.</p>
            ) : (
              !page.items.length && <p>최근 7일 동안 변경된 기록이 없어요.</p>
            )}
            {page.items.slice(0, 3).map((item) => (
              <Link key={item.id} to="/admin/audit">
                <div>
                  <strong>{adminAuditTitle(item)}</strong>
                  <br />
                  {item.target.clubId ? (clubs.get(item.target.clubId) ?? "클럽") : "플랫폼"}
                </div>
                <span>
                  {labelAdminAuditActorRole(item.actor.role)} · {labelAdminAuditOutcome(item.outcome)}
                  <br />
                  <time dateTime={item.occurredAt}>{formatOperationTime(item.occurredAt)}</time>
                </span>
              </Link>
            ))}
          </>
      )}
    </section>
  );
}
