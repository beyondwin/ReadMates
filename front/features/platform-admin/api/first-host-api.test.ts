import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmHost, fetchHostStatus, previewHost } from "./first-host-api";

const command = {version: "current", reason: "EXPIRED", action: "INVITE", email: "reader@example.com", name: "가을"} as const;
const review = {clubId: "walk", name: "가을", slug: "slow-walk", clubName: "느린 산책",
  email: command.email, action: command.action, confirmation: "reviewed"};

function reply(value: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(value)));
}

describe("첫 호스트 복구 응답", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("조회할 수 없는 상태를 미지정으로 해석하지 않는다", async () => {
    reply({clubId: "walk", state: null, actions: ["INVITE"]});
    await expect(fetchHostStatus("walk")).rejects.toThrow();
  });

  it.each([{clubId:"other"}, {email:"other@example.com"}, {action:"ASSIGN"}, {confirmation:""}])(
    "검토한 요청과 호환되지 않는 확인값을 거절한다 %o", async mismatch => {
      reply({...review, ...mismatch});
      await expect(previewHost("walk", command)).rejects.toThrow();
    },
  );

  it("확정 응답이 다른 클럽을 가리키면 성공으로 표시하지 않는다", async () => {
    reply({clubId:"other", action:"INVITE"});
    await expect(confirmHost("walk", {...command, confirmation: review.confirmation})).rejects.toThrow();
  });
});
