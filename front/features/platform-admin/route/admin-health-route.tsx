import { useQuery } from "@tanstack/react-query";
import { platformAdminHealthSnapshotQuery } from "@/features/platform-admin/queries/platform-admin-health-queries";
import { AdminHealthGrid } from "@/features/platform-admin/ui/admin-health-grid";

export function AdminHealthRoute() {
  const query = useQuery(platformAdminHealthSnapshotQuery());

  return (
    <section className="admin-health" aria-labelledby="admin-health-title">
      <header className="admin-health__header">
        <h1 id="admin-health-title" className="h1 editorial">서비스 상태</h1>
        <p className="admin-health__lede">서비스, AI 작업, 알림과 배포 상태를 확인하세요.</p>
      </header>
      <AdminHealthGrid
        snapshot={query.data ?? null}
        loading={query.isLoading}
        error={query.isError}
        fetching={query.isFetching}
        onRefresh={() => void query.refetch()}
      />
    </section>
  );
}
