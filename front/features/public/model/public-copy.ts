export const PUBLIC_INTRODUCTION_FALLBACK = "공개 소개가 아직 준비되지 않았습니다.";
export const PUBLIC_TAGLINE_FALLBACK = "공개 기록";
export const PUBLIC_MEMBERSHIP_NOTE =
  "읽는사이는 초대 기반 모임입니다. 기록은 누구나 읽을 수 있고, 참여 권한은 초대 수락 또는 호스트 승인 뒤 열립니다.";

export const READING_SAI_CADENCE = "온라인 · 격주 수요일 · 20:00–22:00";

// Only the original introduction gets the new wording. Preserve edits made by the club.
const previousIntroduction =
  "초대받은 멤버들이 매달 한 권의 책을 읽고, 질문과 감상과 대화를 조용히 쌓아갑니다.";

export function readingSaiIntroduction(about: string) {
  return about === previousIntroduction
    ? "두 주에 한 번, 화면 너머로 만나요. 각자 질문 두 개를 준비하고 같은 책을 어디서 다르게 읽었는지 이야기해요."
    : about;
}
