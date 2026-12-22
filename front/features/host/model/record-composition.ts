import type { HostSessionDetailResponse } from "./host-view-types";

export type RecordMeeting = Pick<HostSessionDetailResponse, "sessionNumber" | "bookTitle" | "date" | "attendees">;
type Entry = { membershipId: string; authorDisplayName: string; text: string };
type RecordContent = {
  visibility: string;
  publicationSummary: string;
  highlights: Entry[];
  oneLineReviews: Entry[];
  feedbackDocument: { fileName: string; markdown: string };
};

export function reviewBlocker(snapshot: RecordContent) {
  if (snapshot.visibility === "HOST_ONLY") return "반영하려면 ‘정식 멤버만’ 또는 ‘게스트 공개’를 선택하세요.";
  if (!snapshot.publicationSummary.trim()) return "공개 요약을 입력하세요.";
  if (!snapshot.highlights.length || snapshot.highlights.length > 6) return "하이라이트를 1~6개 남겨 주세요.";
  if (!snapshot.oneLineReviews.length) return "한줄평을 한 개 이상 남겨 주세요.";
  const authors = new Map<string, string>();
  for (const entry of [...snapshot.highlights, ...snapshot.oneLineReviews]) {
    if (!entry.text.trim()) return "빈 하이라이트나 한줄평을 채우거나 삭제하세요.";
    const name = entry.authorDisplayName.trim();
    if (authors.has(name) && authors.get(name) !== entry.membershipId) return "동명이인은 한 번에 한 명의 글만 반영할 수 있습니다.";
    authors.set(name, entry.membershipId);
  }
  const { fileName, markdown } = snapshot.feedbackDocument;
  if (!/\.(md|txt)$/i.test(fileName.trim())) return "피드백 파일 이름은 .md 또는 .txt로 끝나야 합니다.";
  if (!markdown.trim()) return "피드백 문서를 작성하세요. 빈 문서에는 양식을 넣을 수 있습니다.";
  if (/⟦[^⟧]*⟧/.test(markdown)) return "피드백 양식에서 ⟦ ⟧로 표시한 부분을 모두 채워 주세요.";
  return null;
}

export function feedbackTemplate(meeting: RecordMeeting) {
  const title = `독서모임 ${meeting.sessionNumber}차 피드백`;
  const book = meeting.bookTitle.replace(/[\r\n]+/g, " ");
  return { title, markdown: `<!-- readmates-feedback:v2 -->

# ${title}

${book} · ${meeting.date}

## 메타

- 일시: ${meeting.date}
- 책: ${book}

## 관찰자 노트

⟦함께 나눈 이야기⟧

## 참여자별 피드백

### 01. ⟦이름⟧

역할: 독서모임 참여자

#### 참여 스타일

⟦대화에 참여한 방식⟧

#### 실질 기여

- ⟦대화를 넓힌 질문이나 해석⟧

#### 문제점과 자기모순

##### 1. ⟦다시 짚을 대목⟧

- 핵심: ⟦논점⟧
- 근거: ⟦근거가 된 대화⟧
- 해석: ⟦다른 관점⟧

#### 실천 과제

1. ⟦다음 모임에서 시도할 일⟧

#### 드러난 한 문장

> ⟦참여자의 한 문장⟧

맥락: ⟦문장이 나온 장면⟧

주석: ⟦이 문장의 의미⟧
` };
}
