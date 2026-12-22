import { describe, expect, it } from "vitest";
import { feedbackTemplate, reviewBlocker } from "./record-composition";

const entry = {membershipId:"one",authorDisplayName:"가을",text:"함께 읽은 문장"};
const draft = {
  visibility:"MEMBER", publicationSummary:"책방 이야기",
  highlights:[entry], oneLineReviews:[entry],
  feedbackDocument:{fileName:"feedback.md",markdown:"작성한 피드백"},
};

describe("반영 전 확인", () => {
  it("게스트 공개와 사이트 게시 모두 준비된 원고만 허용한다", () => {
    expect(reviewBlocker(draft)).toBeNull();
    expect(reviewBlocker({...draft,visibility:"PUBLIC"})).toBeNull();
    expect(reviewBlocker({...draft,visibility:"HOST_ONLY"})).toContain("정식 멤버만");
    expect(reviewBlocker({...draft,publicationSummary:"  "})).toContain("공개 요약");
    expect(reviewBlocker({...draft,highlights:[]})).toContain("하이라이트");
    expect(reviewBlocker({...draft,highlights:Array(7).fill(entry)})).toContain("하이라이트");
    expect(reviewBlocker({...draft,oneLineReviews:[]})).toContain("한줄평");
    expect(reviewBlocker({...draft,highlights:[{...entry,text:" "}]})).toContain("빈 하이라이트");
  });

  it("같은 이름으로 두 참여자의 글을 섞지 않는다", () => {
    expect(reviewBlocker({...draft,oneLineReviews:[{...entry,membershipId:"two"}]})).toContain("동명이인");
  });

  it("작성 중인 양식은 저장할 수 있지만 빈칸이 있으면 반영하지 않는다", () => {
    const feedback = feedbackTemplate({sessionNumber:12,bookTitle:"골목 서점",date:"2026-11-01",attendees:[]});
    expect(feedback.title).toBe("독서모임 12차 피드백");
    expect(feedback.markdown).toContain("골목 서점 · 2026-11-01");
    expect(reviewBlocker({...draft, feedbackDocument:{fileName:"12.md", ...feedback}})).toContain("양식");
  });
});
