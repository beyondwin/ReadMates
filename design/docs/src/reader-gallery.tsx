import { useState } from "react";
import { ReaderAction, ReaderIcon, ReaderPortrait, readerIconNames, type ReaderIconName } from "@readmates/design-system";
import "./reader-gallery.css";

type Example = readonly [ReaderIconName, string, string, string];
const journeys: { role: string; heading: string; actions: Example[] }[] = [
  { role: "게스트", heading: "처음 온 독자에게", actions: [
    ["book", "이번 모임", "둘러보기", "클럽에서 게스트 열람을 허용한 내용만 보여 줍니다. 모임에 참여하려면 초대가 필요합니다."],
    ["library", "공개 기록", "읽기", "공개 사이트에는 게시를 마치고 공개를 허용한 기록만 나옵니다. 게스트 열람과 별개입니다."],
  ] },
  { role: "둘러보기 멤버", heading: "읽을 수 있는 것부터", actions: [
    ["list", "모임 기록", "열람", "로그인한 둘러보기 멤버에게 허용된 기록을 보여 줍니다. 이전에 남긴 답변은 읽기 전용입니다."],
    ["lock", "노트 쓰기", "참여 권한 필요", "작성할 수 없는 이유를 설명하고 읽던 곳을 유지합니다."],
  ] },
  { role: "멤버", heading: "이번 모임을 준비해요", actions: [
    ["calendar", "참석 의사", "미정", "모임 전에 참여할 계획을 답합니다. 실제 출석은 모임을 진행한 호스트가 확인합니다."],
    ["pen", "읽기 노트", "이어서 쓰기", "다시 열었을 때 작성하던 글을 이어 가고, 공유할 대상을 확인한 뒤 제출합니다."],
    ["talk", "함께 읽기", "노트 보기", "다른 사람의 노트를 읽고 내 기록으로 돌아올 수 있게 합니다."],
  ] },
  { role: "호스트", heading: "모임을 여는 사람에게", actions: [
    ["people", "출석 확인", "모임 당일", "참석 의사와 실제 출석을 구분합니다. 상태를 바꿀 때 누구의 출석인지 이름을 함께 보여 줍니다."],
    ["star", "AI 피드백", "초안 검토", "생성한 초안은 호스트가 검토합니다. 저장과 게시를 서로 다른 단계로 표시합니다."],
    ["book", "마감·기록", "공개 범위 확인", "게스트가 읽을 수 있는 내용과 공개 사이트에 게시할 기록을 각각 확인합니다."],
  ] },
  { role: "플랫폼 운영자", heading: "어느 클럽의 일인가요?", actions: [
    ["letter", "알림 발송", "대상 확인", "전체 집계와 재처리 대상을 구분합니다. 클럽이 달라지면 사유와 확인을 초기화합니다."],
    ["lock", "지원 권한", "이력 확인", "권한 발급과 취소는 소유자만 할 수 있습니다. 대상, 클럽, 사유, 만료 시각을 함께 확인합니다."],
    ["list", "감사 기록", "결과 확인", "결과가 없을 때와 조회에 실패했을 때를 구분하고, 실패한 조회에는 재시도를 제공합니다."],
  ] },
];

export function ReaderGallery() {
  const [selected, setSelected] = useState(2);
  const [step, setStep] = useState(0);
  const current = journeys[selected];
  const action = current.actions[step];
  return (
    <section id="reader" className={"reader-gallery nr-reader" + (selected === 4 ? " nr-admin" : "")} aria-label="역할별 구성 요소">
      <header><h1>다음 사람</h1><span>ReadMates　 /　 구성 요소</span></header>
      <div className="reader-gallery__portraits" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <ReaderPortrait key={index} index={index} className={index === selected ? "is-highlighted" : ""} />)}
      </div>
      <div className="reader-gallery__roles" role="group" aria-label="역할 선택">
        {journeys.map(({ role }, index) => <button key={role} type="button" aria-pressed={index === selected}
          onClick={() => { setStep(0); setSelected(index); }}>{role}</button>)}
      </div>
      <div className="reader-gallery__scenario">
        <div>
          <h2>{current.heading}</h2>
          {current.actions.map(([icon, label, detail], index) => (
            <button className="reader-gallery__action" type="button" key={label} aria-pressed={index === step}
              onClick={() => setStep(index)}>
              <ReaderAction icon={icon} detail={detail}>{label}</ReaderAction>
            </button>
          ))}
        </div>
        <div className="reader-gallery__note" aria-live="polite">
          <ReaderIcon name={action[0]} size={32} />
          <h3>{action[1]}</h3>
          <p>{action[3]}</p>
        </div>
      </div>
      <details open id="icons">
        <summary>아이콘 {readerIconNames.length}종</summary>
        <ul>{readerIconNames.map(name => <li key={name}><ReaderIcon name={name} size={24}/><code>{name}</code></li>)}</ul>
      </details>
      <p>그림은 장면을 구분하는 장식입니다. 사람과 행동은 이름과 동사로 구분하고, 아이콘만 쓰는 버튼에도 읽을 수 있는 이름을 붙입니다.</p>
    </section>
  );
}
