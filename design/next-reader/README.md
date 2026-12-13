# ReadMates · 다음 사람

확정 B의 공개 홈부터 플랫폼 관리까지 한 파일에서 탐색하는 인터랙티브 시안이다. 제품 원칙은 저장소의 [PRODUCT.md](../../PRODUCT.md)를 따른다. 이 폴더에는 검토할 화면과 기능 제안, 구현 시 확인할 근거를 둔다.

## 하나의 시안 열기

저장소 루트에서 Node 24와 설치된 워크스페이스 의존성을 사용한다. 처음 준비할 때는 `corepack pnpm install --frozen-lockfile`을 실행한다.

```sh
node design/next-reader/build.cjs
```

생성된 `.tmp/next-reader/index.html`을 브라우저로 연다. 별도 서버나 계정이 필요 없다. 기본 목차에서 역할별로 이동하고, 상단 ‘시안 목차’로 돌아온다. 문서의 `#화면이름`은 이 파일 안의 위치다. 제품 주소와 혼용하지 않는다.

**먼저 볼 흐름** — ‘오늘의 운영’ → 느린 산책의 ‘첫 호스트 지정’ → 처리 사유 확인 → 대상 확인 → 초대 또는 지정 → 감사 기록. 우측 상단에서 운영 역할을 바꾼다. 다른 관리자가 먼저 처리한 경우와 확인 취소도 검토한다.

새로고침하면 변경이 초기화된다. 시안은 가상 데이터만 사용하며 실제 발송·생성·권한 부여를 하지 않는다. ‘제안’이 있는 화면에는 미확정 동작이 포함된다. 로그인·저장·공개·AI 등 제품 동작의 근거는 제품 테스트와 실제 응답에서 확인한다.

## 문서 찾기

| 문서 | 확인할 내용 |
| --- | --- |
| [B 시안 이식 플랜](PARITY-PLAN.md) | P0~P9의 화면별 기준과 비교 절차 |
| [리뉴얼 플랜](ROADMAP.md) | 우선순위, 의존성, 완료 기준과 첫 구현 단위 |
| [플랫폼 운영 설계](ADMIN.md) | 첫 호스트 복구, 관리자 역할, 오류와 동시 처리 |
| [역할별 여정](JOURNEYS.md) | 익명 방문부터 모임 운영, 피드백과 공개까지 |
| [기능 점검표](FEATURE-AUDIT.md) | 유지·개선·통합·제외할 항목과 근거 |
| [디자인과 용어](DESIGN.md) | 시각 기준, 부품, 상태, 한국어 용어 |
| [이식 현황과 검증](IMPLEMENTATION.md) | 화면별 제품 진입점, 권한 경계, 구현 위치와 검사 |

## 갱신과 확인

화면은 `src/`에서, 문서는 위 Markdown에서 수정한 뒤 다시 빌드한다. [문서 조립](documents.cjs)은 제목·문단·표·강조·코드·화면 식별자를 지원한다. 코드 근거 링크는 저장소 문서에서 열며 독립 파일에서는 이름만 표시한다. [아이콘 원본](../system/src/components/reader-ink.ts)은 앱과 시안이 공유한다. 문서 삽화는 디자인 패키지에서 가져온다. [독자 초상 목록](../../front/shared/ui/book-club-avatar.ts)과 `front/public/assets/reader`의 그림은 앱과 시안이 공유한다. [패키지 갤러리](../README.md)는 실제 React 부품의 검사용이다.

```sh
node design/next-reader/verify.cjs
node design/next-reader/rhythm.cjs
AXE=1 node design/next-reader/proof.cjs full
```

검사에는 Playwright Chromium이 필요하다. 캡처와 치수는 `.tmp/reader-check/`에 저장한다. 검토본은 `index.html` 하나만 생성한다. 책 표지는 [출처 목록](covers.json)의 로컬 검토용 캐시가 있을 때 사용하며, 없으면 제목을 그린 임시 표지를 넣는다. 본문 글꼴과 워드마크의 라이선스는 [Pretendard](assets/pretendard.LICENSE), [Oleo Script](assets/oleoscript.LICENSE)를 확인한다. 외부 배포 전에는 표지 사용 범위를 별도로 확인한다.
