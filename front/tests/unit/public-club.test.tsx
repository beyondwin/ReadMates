import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PublicClub from "@/features/public/ui/public-club";
import type { PublicClubResponse } from "@/features/public/api/public-contracts";
import { buildCanonicalUrl, publicClubSlugFromPath, shouldNoIndex } from "@/features/public/model/public-url-policy";
import { PublicUrlPolicyHead } from "@/features/public/ui/public-url-policy-head";

afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
});

const publicClubFixture: PublicClubResponse = {
  clubName: "읽는사이",
  tagline: "함께 읽고 각자의 언어로 남기는 독서모임",
  about: "초대받은 멤버들이 매달 한 권의 책을 읽고, 질문과 감상과 대화를 조용히 쌓아갑니다.",
  stats: {
    sessions: 6,
    books: 6,
    members: 9,
  },
  recentSessions: [
    {
      sessionId: "00000000-0000-0000-0000-000000000306",
      sessionNumber: 6,
      bookTitle: "가난한 찰리의 연감",
      bookAuthor: "찰리 멍거",
      bookImageUrl: "https://image.aladin.co.kr/product/35068/81/cover500/8934911387_1.jpg",
      date: "2026-04-15",
      summary: "찰리 멍거의 투자 원칙과 다학문적 사고를 함께 다뤘습니다.",
      highlightCount: 3,
      oneLinerCount: 5,
    },
  ],
};

describe("public URL policy", () => {
  it("builds club-domain canonicals from scoped public routes", () => {
    expect(
      buildCanonicalUrl({
        host: "readmates.pages.dev",
        clubSlug: "reading-sai",
        path: "/clubs/reading-sai",
        primaryDomain: "example.test",
      }),
    ).toBe("https://reading-sai.example.test/");
  });

  it("marks Cloudflare Pages hosts as noindex", () => {
    expect(shouldNoIndex("readmates.pages.dev")).toBe(true);
    expect(shouldNoIndex("preview.readmates.pages.dev")).toBe(true);
    expect(shouldNoIndex("reading-sai.example.test")).toBe(false);
  });

  it("keeps legacy public routes canonicalized to the baseline club", () => {
    expect(publicClubSlugFromPath("/records")).toBe("reading-sai");
    expect(
      buildCanonicalUrl({
        host: "readmates.pages.dev",
        clubSlug: "reading-sai",
        path: "/records",
        primaryDomain: "example.test",
      }),
    ).toBe("https://reading-sai.example.test/records");
  });

  it("does not canonicalize private invite-token routes", () => {
    expect(publicClubSlugFromPath("/clubs/reading-sai/invite/raw-token")).toBeNull();
  });
});

describe("PublicClub", () => {
  it.each(["", "/clubs/reading-sai"])("keeps just the two welcome actions for %s/about", (base) => {
    render(<PublicClub data={publicClubFixture} publicBasePath={base} />);

    expect(screen.getByRole("heading", { level: 1, name: "읽는사이" })).toBeVisible();
    expect(screen.getByText("온라인 · 격주 수요일 · 20:00–22:00")).toBeVisible();
    expect(screen.getByText(publicClubFixture.tagline)).toBeVisible();
    expect(screen.getByText(/두 주에 한 번, 화면 너머로 만나요/)).toBeVisible();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAccessibleName("지난 이야기 읽기");
    expect(links[0]).toHaveAttribute("href", base + "/records");
    expect(links[1]).toHaveAccessibleName("게스트로 둘러보기");
    expect(links[1]).toHaveAttribute("href", "/clubs/reading-sai/app");
    expect(screen.queryByText("클럽 운영 정보")).not.toBeInTheDocument();
    expect(screen.queryByText(publicClubFixture.recentSessions[0].bookTitle)).not.toBeInTheDocument();
  });

  it("keeps an edited club introduction intact", () => {
    render(<PublicClub data={{ ...publicClubFixture, about: "이번 달에는 시를 읽습니다." }} />);
    expect(screen.getByText("이번 달에는 시를 읽습니다.")).toBeVisible();
  });

  it("uses the current club's public copy and both destinations without another club's schedule", () => {
    const club = { ...publicClubFixture, clubName: "산책", tagline: "봄의 문장", about: "금요일에 만나요." };
    render(<PublicClub data={club} publicBasePath="/clubs/walk" />);
    expect(screen.getByRole("heading", { name: club.clubName })).toBeVisible();
    expect(screen.getByText(club.tagline)).toBeVisible();
    expect(screen.getByText(club.about)).toBeVisible();
    expect(screen.queryByText(/격주 수요일/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "지난 이야기 읽기" })).toHaveAttribute("href", "/clubs/walk/records");
    expect(screen.getByRole("link", { name: "게스트로 둘러보기" })).toHaveAttribute("href", "/clubs/walk/app");
  });

  it("renders canonical and pages.dev noindex head tags without changing scoped links", () => {
    render(
      <>
        <PublicUrlPolicyHead host="readmates.pages.dev" path="/clubs/reading-sai/about" primaryDomain="example.test" />
        <PublicClub data={publicClubFixture} publicBasePath="/clubs/reading-sai" />
      </>,
    );

    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://reading-sai.example.test/about");
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    expect(screen.getByRole("link", { name: "지난 이야기 읽기" })).toHaveAttribute("href", "/clubs/reading-sai/records");
  });

  it("replaces public head tags when the public route changes", () => {
    const { rerender } = render(
      <PublicUrlPolicyHead host="readmates.pages.dev" path="/clubs/reading-sai" primaryDomain="example.test" />,
    );

    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://reading-sai.example.test/");

    rerender(<PublicUrlPolicyHead host="readmates.pages.dev" path="/clubs/reading-sai/records" primaryDomain="example.test" />);

    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://reading-sai.example.test/records");
    expect(document.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
  });

  it("does not render token-bearing canonical links for invite routes", () => {
    render(<PublicUrlPolicyHead host="readmates.pages.dev" path="/clubs/reading-sai/invite/raw-token" primaryDomain="example.test" />);

    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  });

  it("renders a neutral public introduction fallback when API about is blank", () => {
    const { container } = render(<PublicClub data={{ ...publicClubFixture, about: "   " }} />);

    expect(container).toHaveTextContent("공개 소개가 아직 준비되지 않았습니다.");
    expect(container).not.toHaveTextContent(
      "한 권의 책이 사람을 완전히 바꾼다고 믿지 않습니다. 그러나 책을 통해 지나가는 생각의 결이 천천히 변화를 만든다고 믿습니다.",
    );
  });
});
