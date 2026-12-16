import { Link } from "./feedback-link";
import { useState } from "react";
import type { FeedbackDocumentView } from "../model/feedback-document-model";
import type { HostChoices, SpeakerLink, LinkDecision } from "../model/speaker-link";
import "./speaker-links.css";

type Person = FeedbackDocumentView["participants"][number];

export function PersonalSpeaker({
  person,
  link,
  busy,
  onShow,
  onDecide,
}: {
  person: Person;
  link: SpeakerLink;
  busy: boolean;
  onShow: () => void;
  onDecide: (action: LinkDecision) => void;
}) {
  const [review, setReview] = useState(false);
  if (link.status === "ACCEPTED")
    return (
      <section>
        <button type="button" onClick={onShow}>
          내 발언으로
        </button>
        <button type="button" disabled={busy} onClick={() => setReview(!review)}>
          연결 해제
        </button>
        <Link to="/app/me/reflections">대화의 변화</Link>
        {review && (
          <div>
            <p>연결을 지우면 이 발언으로 쓴 회고도 삭제돼요. 원래 발언은 문서에 남아요.</p>
            <button type="button" onClick={() => setReview(false)}>
              취소
            </button>
            <button type="button" disabled={busy} onClick={() => onDecide("REMOVE")}>
              연결 지우기
            </button>
          </div>
        )}
      </section>
    );
  return (
    <section>
      <p>호스트가 발언 연결을 제안했어요. 본인이 한 말인지 확인해 주세요.</p>
      <button type="button" aria-expanded={review} onClick={() => setReview(!review)}>
        발언 확인하기
      </button>
      {review && (
        <div>
          <strong>
            참여자 {person.number} · {person.name}
          </strong>
          <p>{person.revealingQuote?.quote || person.contributions[0] || person.style[0]}</p>
          <button type="button" onClick={onShow}>
            이 대목 읽기
          </button>
          <p>수락하면 이 문서에 나만 볼 수 있는 바로가기가 생겨요. 언제든 연결을 지울 수 있어요.</p>
          {link.expiresAt && (
            <p>
              {new Date(link.expiresAt).toLocaleDateString("ko-KR", {
                month: "long",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZone: "Asia/Seoul",
              })}
              까지 확인할 수 있어요. (한국 시간)
            </p>
          )}
          <button type="button" disabled={busy} onClick={() => onDecide("ACCEPT")}>
            내 발언으로 연결
          </button>
          <button type="button" disabled={busy} onClick={() => onDecide("DECLINE")}>
            연결하지 않기
          </button>
        </div>
      )}
    </section>
  );
}

export function SpeakerProposal({
  open,
  busy,
  participants,
  choices,
  onOpen,
  onShow,
  onPropose,
}: {
  open: boolean;
  busy: boolean;
  participants: Person[];
  choices?: HostChoices;
  onOpen: () => void;
  onShow: (n: number) => void;
  onPropose: (block: string, member: string) => void;
}) {
  const [block, setBlock] = useState("");
  const [member, setMember] = useState("");
  const people = participants.filter((p) => p.blockKey && !choices?.occupiedBlockKeys.includes(p.blockKey));
  const attendees = choices?.attendees.filter((a) => !choices.occupiedMembershipIds.includes(a.membershipId)) ?? [];
  const chosen = people.find((p) => p.blockKey === block);
  const ambiguous = (person: HostChoices["attendees"][number]) =>
    choices?.attendees.some(
      (other) =>
        other.membershipId !== person.membershipId &&
        other.displayName === person.displayName &&
        other.accountName === person.accountName,
    );
  const recipient = attendees.find((a) => a.membershipId === member && !ambiguous(a));
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          setBlock("");
          setMember("");
          onOpen();
        }}
      >
        발언 연결 제안
      </button>
      {open &&
        choices &&
        (people.length && attendees.length ? (
          <div>
            <p>문서 속 발언과 모임 참석자를 확인해 주세요. 확실하지 않으면 나중에 제안해도 돼요.</p>
            <label>
              문서 속 발언자
              <select
                disabled={busy}
                value={chosen ? block : ""}
                onChange={(e) => {
                  setBlock(e.target.value);
                  setMember("");
                }}
              >
                <option value="">발언자 선택</option>
                {people.map((p) => (
                  <option key={p.blockKey} value={p.blockKey}>
                    참여자 {p.number} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            {chosen && (
              <>
                <p>{chosen.revealingQuote?.quote || chosen.contributions[0] || chosen.style[0]}</p>
                <button type="button" onClick={() => onShow(chosen.number)}>
                  이 대목 읽기
                </button>
              </>
            )}
            <label>
              모임 참석자
              <select
                disabled={busy || !chosen}
                value={recipient ? member : ""}
                onChange={(e) => setMember(e.target.value)}
              >
                <option value="">참석자 선택</option>
                {attendees.map((a) => (
                  <option key={a.membershipId} value={a.membershipId} disabled={ambiguous(a)}>
                    {a.displayName}
                    {a.accountName && a.displayName !== a.accountName ? " · " + a.accountName : ""}
                  </option>
                ))}
              </select>
            </label>
            {attendees.some(ambiguous) && (
              <p>이름과 계정 이름이 모두 같은 참석자는 구분하기 어려워 선택할 수 없어요.</p>
            )}
            <p>제안은 7일 동안 유효해요. 상대방이 수락해야 연결돼요.</p>
            <button type="button" disabled={busy || !chosen || !recipient} onClick={() => onPropose(block, member)}>
              이 멤버에게 제안
            </button>
          </div>
        ) : (
          <p>지금은 연결을 제안할 수 있는 발언자와 참석자가 없어요.</p>
        ))}
    </section>
  );
}
