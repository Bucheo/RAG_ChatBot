// 그룹 데이터시트 목록 페이지 — 개인 목록과 같은 화면이고, 올린 PDF를 그룹 멤버 모두가 본다
import { useState } from "react";
import { ArrowLeft, Users } from "lucide-react";
import { useRagChat } from "../hooks/useRagChat";
import type { Group } from "../types";
import { AddFileButton } from "./AddFileButton";
import type { DocFilter } from "./DocumentPanel";
import { DocumentSearch } from "./DocumentSearch";
import { UploadZone } from "./UploadZone";
import { WorkspaceLayout } from "./WorkspaceLayout";

export function GroupPage({ group, onBack }: { group: Group; onBack: () => void }) {
  const chat = useRagChat(group.id);
  const [filter, setFilter] = useState<DocFilter>("all");

  const header = (
    <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 min-[72rem]:px-0">
      <button onClick={onBack} className="flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-brand-500">
        <ArrowLeft size={16} /> 마이페이지
      </button>
      <h1 className="flex items-center gap-1.5 text-base font-bold text-ink-900">
        <Users size={17} className="text-brand-500" /> {group.name} 데이터시트
      </h1>
      <p className="truncate text-xs text-ink-400" title={group.members.map((m) => m.email).join(", ")}>
        멤버 {group.members.length}명: {group.members.map((m) => m.nickname).join(", ")}
      </p>
    </div>
  );

  if (chat.documents.length === 0) {
    return (
      <>
        {header}
        <div className="mx-auto w-full max-w-3xl px-4 py-10">
          <UploadZone onFilesSelected={chat.addFiles} />
          <p className="mt-3 text-center text-sm text-ink-500">여기에 올린 PDF는 그룹 멤버 모두가 볼 수 있습니다.</p>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <WorkspaceLayout
        toolbar={
          <>
            <div className="flex shrink-0 justify-center sm:w-[280px]">
              <AddFileButton onAddFiles={chat.addFiles} />
            </div>
            <DocumentSearch
              documents={chat.documents}
              onOpen={(docId) => {
                setFilter("all");
                chat.selectDocument(docId);
              }}
            />
          </>
        }
        documents={chat.documents}
        messages={chat.messages}
        isAnswering={chat.isAnswering}
        hasReadyDocument={chat.hasReadyDocument}
        activeDocId={chat.activeDocId}
        onSelectDocument={chat.selectDocument}
        onRemoveDocument={chat.removeDocument}
        onSend={chat.sendMessage}
        filter={filter}
        onFilterChange={setFilter}
        onToggleFavorite={chat.toggleFavorite}
        onRename={chat.renameDocument}
      />
    </>
  );
}
