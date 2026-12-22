import { ReaderClubName } from "@/shared/ui/reader-club";
import { useContext, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { ReaderIcon } from "@readmates/design-system";
import { canSelect, choiceChange, comparisonKey, validatedBooks, maxCandidates, type Poll, type PollAction } from "../model/ballot";
import { PollHeading } from "./poll-heading";
import "./book-poll.css";

export type PollLink = ComponentType<{ to: string; state?: unknown; children: ReactNode }>;
type Controls = { busy: boolean; onChange: (action: PollAction) => Promise<boolean> };
type Props = Controls & {
  host: boolean;
  poll: Poll | null | undefined;
  warning: string;
  clubSlug?: string;
  Link: PollLink;
  onRefresh: () => void;
};

function NewPoll({ busy, onChange }: Controls) {
  const [fields, setFields] = useState([1, 2]);
  const [problem, setProblem] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (name: string) => String(data.get(name) ?? "");
    const books = validatedBooks(fields.map((i) => ({ title: get("title" + i), author: get("author" + i) })));
    const readingDate = get("readingDate");
    const end = get("deadline");
    const deadline = new Date(end + ":00+09:00");
    if (!books) return setProblem("제목과 저자를 모두 쓰고 중복된 후보는 한 번만 넣어 주세요.");
    if (!(deadline.getTime() > Date.now()) || end.slice(0, 10) > readingDate) {
      return setProblem("지금부터 독서 예정일 사이에 투표를 마감해 주세요.");
    }
    setProblem("");
    onChange({ type: "create", readingDate, deadline: deadline.toISOString(), books });
  }
  return (
    <form onSubmit={submit}>
      <h2>투표 열기</h2>
      <div className="poll-pair">
        <label>
          독서 예정일
          <input name="readingDate" type="date" required />
        </label>
        <label>
          투표 마감 · 한국 시간
          <input name="deadline" type="datetime-local" required />
        </label>
      </div>
      {fields.map((i, n) => (
        <fieldset key={i}>
          <legend>후보 {n + 1}</legend>
          <div className="poll-pair">
            <label>
              책 제목
              <input name={"title" + i} maxLength={255} required />
            </label>
            <label>
              저자
              <input name={"author" + i} maxLength={255} required />
            </label>
          </div>
          {fields.length > 2 && (
            <button type="button" onClick={() => setFields(fields.filter((v) => v !== i))}>
              후보 {n + 1} 삭제
            </button>
          )}
        </fieldset>
      ))}
      {fields.length < maxCandidates && (
        <button type="button" onClick={() => setFields([...fields, Math.max(...fields) + 1])}>
          + 후보 추가
        </button>
      )}
      <p>멤버도 마감 전까지 책을 추천할 수 있어요. 후보는 모두 여덟 권까지예요. 마감 후 한 권을 직접 골라 주세요.</p>
      {problem && <p role="alert">{problem}</p>}
      <button disabled={busy} className="nr-write">
        투표 시작
      </button>
    </form>
  );
}

export function BookPollPage({ poll, host, clubSlug, Link, busy, warning, onRefresh, onChange }: Props) {
  const club = useContext(ReaderClubName);
  const [confirm, setConfirm] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const selected = poll?.books.find((b) => b.position === poll.selected);
  const counts = poll?.books.map((b) => b.votes) ?? [];
  const total = counts.reduce((sum, n) => sum + n, 0);
  const choosing = host && poll?.closed && !selected;
  const lower = pick !== null && counts[pick - 1] < Math.max(...counts);
  return (
    <main className="book-poll nr-notebook">
      {club && <p className="eyebrow">{club}</p>}
      <h1 className="h1">다음 책 고르기</h1>
      {warning && (
        <div role="alert">
          <p>{warning}</p>
          <button type="button" onClick={onRefresh}>
            다시 확인
          </button>
        </div>
      )}
      {poll === undefined && !warning && <p role="status">투표를 불러오고 있어요.</p>}
      {poll === null && (host ? <NewPoll busy={busy} onChange={onChange} /> : <p>아직 열린 투표가 없어요.</p>)}
      {poll && (
        <>
          <PollHeading poll={poll} busy={busy} onChange={onChange} warning={warning} />
          <p className="poll-hint">
            {poll.closed
              ? selected
                ? "함께 읽을 책이 정해졌어요."
                : choosing
                  ? "결과를 보고 한 권을 골라 주세요."
                  : "투표가 끝났어요. 호스트가 읽을 책을 고르고 있어요."
              : "한 권을 골라 주세요. 같은 책을 누르면 투표가 취소돼요."}
          </p>
          <div className="poll-list" aria-busy={busy}>
            {poll.books.map((book) => {
              const marked = (poll.closed ? (poll.selected ?? pick) : poll.myVote) === book.position;
              const row = (
                <>
                  <span>
                    <b>{book.title}</b>
                    <small
                      className={
                        (selected && marked) || poll.books.some((b) => b.position !== book.position && comparisonKey(b.title) === comparisonKey(book.title))
                          ? undefined
                          : "rm-sr-only"
                      }
                    >
                      {book.author}
                    </small>
                  </span>
                  <strong>
                    {marked && (selected ? "선정 · " : "내 선택 · ")}
                    {book.votes}표
                  </strong>
                  <i aria-hidden="true" style={{ width: (100 * book.votes) / (total || 1) + "%" }} />
                </>
              );
              if (poll.closed && !choosing)
                return (
                  <div key={book.position} data-selected={marked}>
                    {row}
                  </div>
                );
              return (
                <button
                  key={book.position}
                  disabled={busy}
                  aria-pressed={marked}
                  onClick={() =>
                    choosing
                      ? setPick(book.position)
                      : onChange({ type: "vote", id: poll.id, position: choiceChange(poll.myVote, book.position) })
                  }
                >
                  {row}
                </button>
              );
            })}
          </div>
          <p role="status">
            {total}표 ·{" "}
            {poll.closed
              ? "마감"
              : new Date(poll.deadline).toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                  month: "long",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                }) + " 마감 (한국 시간)"}
          </p>
          {!poll.closed && <p>선택한 사람의 이름은 공개하지 않아요. 인원이 적으면 표 수로 짐작할 수 있어요.</p>}
          {host &&
            !poll.closed &&
            (confirm ? (
              <section>
                <p>지금 마감하면 추천과 투표가 끝나요. 개인별 선택은 지우고 합계만 남겨요.</p>
                <button onClick={() => setConfirm(false)}>계속 받기</button>
                <button className="nr-write" disabled={busy} onClick={() => onChange({ type: "close", id: poll.id })}>
                  지금 마감
                </button>
              </section>
            ) : (
              <button onClick={() => setConfirm(true)}>투표 마감하기</button>
            ))}
          {choosing && (
            <>
              {lower && (
                <label>
                  최다 득표 대신 이 책을 고른 이유 · 멤버에게 공개
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required />
                </label>
              )}
              <button
                className="nr-write"
                disabled={busy || !canSelect(counts, pick, reason)}
                onClick={() =>
                  pick && onChange({ type: "select", id: poll.id, position: pick, reason: lower ? reason : "" })
                }
              >
                이 책으로 결정
              </button>
            </>
          )}
          {selected && poll.meetingDate && (host || poll.currentMeeting) && (
            <p className="poll-meeting-date">
              모임 날짜 <time dateTime={poll.meetingDate}>{poll.meetingDate.replaceAll("-", ". ")}</time>
            </p>
          )}
          {selected && !host && (poll.currentMeeting ? (
            <Link to="/app/session/current">
              이번 모임에서 참석 여부 확인 <ReaderIcon name="next" size={18} />
            </Link>
          ) : <p className="poll-hint">투표와 참석 신청은 별개예요. 모임이 열리면 이번 모임에서 참석 여부를 알려 주세요.</p>)}
          {selected && poll.reason && <p>선정 이유 · {poll.reason}</p>}
          {selected && host && (
            <>
              {poll.hostSessionId ? (
                <Link to={`/app/host/sessions/${encodeURIComponent(poll.hostSessionId)}/edit`}>
                  이 투표로 만든 모임 보기 <ReaderIcon name="next" size={18} />
                </Link>
              ) : (
                <>
                  <p className="poll-hint">책 제목과 저자를 가져와요. 모임 날짜는 다음 화면에서 정하세요.</p>
                  <Link
                    to="/app/host/sessions/new"
                    state={{ pollBook: {
                      title: selected.title, author: selected.author, clubSlug, pollId: poll.id, readingDate: poll.readingDate,
                    } }}
                  >
                    다음 모임에 입력 <ReaderIcon name="next" size={18} />
                  </Link>
                </>
              )}
              <details>
                <summary>새 투표 열기</summary>
                <NewPoll busy={busy} onChange={onChange} />
              </details>
            </>
          )}
        </>
      )}
      <footer>
        <Link to="/app/archive">
          <ReaderIcon name="next" size={18} /> 모임 기록
        </Link>
      </footer>
    </main>
  );
}
