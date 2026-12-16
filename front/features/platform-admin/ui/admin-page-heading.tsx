import { useContext } from "react";
import { AdminOperationsTime } from "./admin-club-names";
import { formatOperationTime } from "../model/platform-admin-operations-model";

const calendar = new Intl.DateTimeFormat("ko-KR", {
  month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul",
});

export function AdminPageHeading({ id, title, generatedAt }: {
  id: string;
  title: string;
  generatedAt?: string;
}) {
  const operationsTime = useContext(AdminOperationsTime);
  const source = generatedAt ?? operationsTime;
  return (
    <header className="nr-admin-heading">
      <h1 id={id} className="h1 editorial">{title}</h1>
      {source && Number.isFinite(Date.parse(source)) && (
        <time dateTime={source} title={generatedAt ? "조회 자료 기준 시각" : "운영 신호 기준 시각"}>
          {!generatedAt && <span className="rm-sr-only">운영 신호 </span>}
          {calendar.format(new Date(source))} · {formatOperationTime(source)} 기준
        </time>
      )}
    </header>
  );
}
