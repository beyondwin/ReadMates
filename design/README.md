# ReadMates 디자인

[다음 사람 · 통합 시안](next-reader/README.md)에서 역할별 화면과 문서를 열 수 있다. [리뉴얼 플랜](next-reader/ROADMAP.md)은 첫 호스트 초대가 만료된 클럽을 복구하는 흐름부터 다룬다.

| 확인할 것 | 기준 |
| --- | --- |
| 역할별 화면, 동선, 제안 | [통합 시안](next-reader/README.md)에서 `node design/next-reader/build.cjs`로 검토본 하나를 생성한다. |
| 호스트·멤버 화면 개편 제안 | [작업 화면 시안](workspace-redesign/README.md)에서 아직 채택하지 않은 화면 43개와 조사표를 연다. `node design/workspace-redesign/build.mjs`로 생성한다. |
| 색·글자·상태·용어 | [디자인과 용어](next-reader/DESIGN.md)에 기준을 두고 제품에서 실제로 그리는 값은 [스타일](system/src/styles.css)을 따른다. |
| 재사용 UI | [디자인 시스템](system/src/index.ts)은 `@readmates/design-system`의 공개 부품과 타입을 정의한다. |
| 부품 동작 | [React 갤러리](docs/src/app.tsx)는 패키지를 직접 사용한다. 역할별 작업, 독자 초상, 아이콘, 질문 미리 보기, 빈 상태와 권한 제한을 확인한다. |

제품은 재사용 UI를 패키지에서 가져온다. 한 화면에서만 쓰는 조합은 `front/features/*/ui`에 둔다. 공통 부품을 변경하면 작은 화면, 키보드와 오류 예시도 함께 확인한다. 샘플에는 가상 독자와 공개 가능한 예시만 사용한다.

## 개발과 검증

저장소 루트에서 Node 24를 사용한다. 설치가 필요하면 `corepack pnpm install --frozen-lockfile`을 실행한다. Corepack이 PATH에 없으면 `npx --yes corepack@0.35.0 pnpm`을 사용한다.

```sh
corepack pnpm --dir design/docs exec vite --host 127.0.0.1 --port 5174 --strictPort
```

브라우저에서 `http://127.0.0.1:5174/#reader`를 열어 역할과 작업을 선택한다. 실제 시안 검토는 [통합 시안](next-reader/README.md)에서 진행한다.

```sh
corepack pnpm design:check
corepack pnpm --dir design/docs exec tsc --noEmit
corepack pnpm --dir front lint
corepack pnpm --dir front typecheck
corepack pnpm --dir front test
corepack pnpm --dir front build
```
