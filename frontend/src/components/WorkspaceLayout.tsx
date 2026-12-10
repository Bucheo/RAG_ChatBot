// 문서가 하나 이상 업로드된 이후의 작업 화면: 좌측 문서 패널 + Q&A 채팅 패널
// 데이터시트를 누르거나 긴 답변을 열면 작업 영역 전체가 왼쪽으로 밀리고, 그 바깥 오른쪽에 PDF나 답변 전체를 보여준다
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { ChatMessage, SourceDocument } from "../types";
import { DocumentPanel, type DocFilter } from "./DocumentPanel";
import { ChatPanel } from "./ChatPanel";
import { AnswerPanel } from "./AnswerPanel";
import { PdfPanel } from "./PdfPanel";
import { isLongAnswer } from "../lib/longAnswer";

interface WorkspaceLayoutProps {
  /** 작업 영역 위에 놓이는 파일 추가 버튼과 검색창. 작업 영역과 함께 움직인다 */
  toolbar: ReactNode;
  documents: SourceDocument[];
  messages: ChatMessage[];
  isAnswering: boolean;
  hasReadyDocument: boolean;
  activeDocId: string | null;
  onSelectDocument: (docId: string) => void;
  onRemoveDocument: (docId: string) => void;
  onSend: (question: string) => void;
  filter: DocFilter;
  onFilterChange: (filter: DocFilter) => void;
  onToggleFavorite: (docId: string) => void;
  onRename: (docId: string, alias: string) => void;
}

export function WorkspaceLayout({
  toolbar,
  documents,
  messages,
  isAnswering,
  hasReadyDocument,
  activeDocId,
  onSelectDocument,
  onRemoveDocument,
  onSend,
  filter,
  onFilterChange,
  onToggleFavorite,
  onRename,
}: WorkspaceLayoutProps) {
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const wasAnswering = useRef(false);

  // 방금 도착한 답변이 길면 오른쪽 패널을 자동으로 연다
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (wasAnswering.current && !isAnswering && last?.role === "assistant" && isLongAnswer(last.content)) {
      setOpenMessageId(last.id);
    }
    wasAnswering.current = isAnswering;
  }, [isAnswering, messages]);

  // 다른 문서로 옮기면 그 대화에는 없는 메시지라 패널이 닫힌다
  const openIndex = messages.findIndex((m) => m.id === openMessageId);
  const openMessage = openIndex >= 0 ? messages[openIndex] : null;

  // 업로드 중인 문서(tmp-)는 아직 서버에 파일이 없다
  const pdfDocument = isPdfOpen ? documents.find((d) => d.id === activeDocId && !d.id.startsWith("tmp-")) : undefined;
  // 오른쪽 자리는 하나: 답변을 열어 둔 동안은 답변, 닫으면 다시 PDF
  const hasSidePanel = !!openMessage || !!pdfDocument;

  const selectDocument = (docId: string) => {
    onSelectDocument(docId);
    setOpenMessageId(null);
    setIsPdfOpen(true);
  };

  return (
    // 패널이 열려도 화면이 넓어도 양옆은 150px만 남긴다. 2rem은 좁은 화면용 좌우 여백
    <div className={`mx-auto flex w-full justify-center gap-4 ${hasSidePanel ? "px-4 lg:px-[150px]" : ""}`}>
      {/* 화면이 좁으면 작업 영역 대신 오른쪽 패널만 보여준다 */}
      <div className={`min-w-0 flex-col ${hasSidePanel ? "hidden flex-[3] lg:flex" : "flex w-full max-w-6xl"}`}>
        <div className="mb-3 flex items-center justify-between gap-3">{toolbar}</div>

        <div className="grid h-[calc(100vh-10.5rem)] min-h-[28rem] w-full grid-cols-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] overflow-hidden border-x border-ink-100 bg-white shadow-sm sm:grid-cols-[280px_minmax(0,1fr)] sm:grid-rows-1">
          <DocumentPanel
            documents={documents}
            activeDocId={activeDocId}
            onSelect={selectDocument}
            onRemove={onRemoveDocument}
            filter={filter}
            onFilterChange={onFilterChange}
            onToggleFavorite={onToggleFavorite}
            onRename={onRename}
          />
          <ChatPanel
            messages={messages}
            isAnswering={isAnswering}
            hasReadyDocument={hasReadyDocument}
            onSend={onSend}
            openMessageId={openMessageId}
            onToggleMessage={(id) => setOpenMessageId((current) => (current === id ? null : id))}
          />
        </div>
      </div>

      {hasSidePanel && (
        <div className="h-[calc(100vh-7.375rem)] min-h-[31rem] w-full min-w-0 overflow-hidden rounded-2xl border border-ink-100 shadow-sm lg:flex-[2]">
          {openMessage ? (
            <AnswerPanel
              key={openMessage.id}
              message={openMessage}
              question={messages[openIndex - 1]?.role === "user" ? messages[openIndex - 1].content : undefined}
              onClose={() => setOpenMessageId(null)}
            />
          ) : (
            pdfDocument && <PdfPanel key={pdfDocument.id} document={pdfDocument} onClose={() => setIsPdfOpen(false)} />
          )}
        </div>
      )}
    </div>
  );
}
