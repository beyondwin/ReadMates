import { useState } from "react";
import { Button, DocumentPanel, EmptyState, LockedState, TextArea } from "@readmates/design-system";
import { ReaderGallery } from "./reader-gallery";
import { componentDocs } from "./docs-data";

function QuestionPreview() {
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState(false);
  return (
    <div className="example">
      <TextArea label="모임 질문" value={draft} rows={3} placeholder="함께 이야기해 보고 싶은 장면이 있나요?"
        onChange={event => { setDraft(event.target.value); setPreview(false); }} />
      <Button variant="primary" disabled={!draft.trim()} onClick={() => setPreview(true)}>미리 보기</Button>
      {preview && <DocumentPanel title="질문 미리 보기" meta="예시 · 저장되지 않음">{draft}</DocumentPanel>}
    </div>
  );
}

export function App() {
  return (
    <main className="componentBook nr-reader">
      <ReaderGallery />
      <section className="examples" aria-labelledby="states">
        <h2 id="states">입력과 화면 상태</h2>
        <div>
          <QuestionPreview />
          <div>
            <EmptyState title="아직 모임 기록이 없어요" description="첫 모임을 마치면 이곳에서 함께 읽은 책을 다시 볼 수 있어요." />
            <LockedState title="가입을 신청했어요" description="호스트가 승인하면 이번 모임을 준비할 수 있어요." reason="pending" />
          </div>
        </div>
      </section>
      <section className="reference" aria-labelledby="catalog">
        <h2 id="catalog">공통 부품</h2>
        <dl>{componentDocs.map(([name, label, description]) => (
          <div key={name}><dt>{label}<code>{name}</code></dt><dd>{description}</dd></div>
        ))}</dl>
      </section>
    </main>
  );
}
