import { useDirectoryPreference } from "../queries/directory-queries";
import { DirectoryPanel } from "../ui/directory-panel";

export function DirectorySection({ slug }: { slug: string }) {
  const { query, change } = useDirectoryPreference(slug);
  const data = query.data;
  return (
    <section aria-label="클럽 소개 공개" className="container nr-directory-pref">
      <h2>클럽 소개 공개</h2>
      {query.isError ? (
        <p role="alert">
          공개 상태를 확인하지 못했어요.{" "}
          <button className="btn" onClick={() => void query.refetch()}>
            다시 확인
          </button>
        </p>
      ) : !data ? (
        <p role="status">공개 상태를 확인하고 있어요.</p>
      ) : (
        <DirectoryPanel
          key={data.version}
          {...data}
          saving={change.isPending}
          failed={change.isError}
          saved={change.data?.version === data.version}
          onConfirm={() => change.mutate({ listed: !data.listed, version: data.version })}
        />
      )}
    </section>
  );
}
