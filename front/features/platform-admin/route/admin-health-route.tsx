import { AdminPageHeading } from "../ui/admin-page-heading";
import { useQuery } from "@tanstack/react-query";
import { platformAdminHealthSnapshotQuery } from "@/features/platform-admin/queries/platform-admin-health-queries";
import { AdminHealthGrid } from "@/features/platform-admin/ui/admin-health-grid";

export function AdminHealthRoute() {
  const query = useQuery(platformAdminHealthSnapshotQuery());

  return (
    <section className="admin-health" aria-labelledby="admin-health-title">
      <AdminPageHeading id="admin-health-title" title="서비스 상태" generatedAt={query.data?.generatedAt} />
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
