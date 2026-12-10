// 채팅 메시지 한 건(사용자/AI)을 렌더링하는 버블 컴포넌트
import { useState } from "react";
import { ChevronDown, ChevronUp, PanelRightOpen, Sparkles } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { isLongAnswer } from "../lib/longAnswer";
import type { ChatMessage } from "../types";
import { SourceCitation } from "./SourceCitation";

interface ChatMessageBubbleProps {
  message: ChatMessage;
  /** 이 답변이 오른쪽 패널에 열려 있는지 */
  isOpen: boolean;
  onToggleOpen: () => void;
}

export function ChatMessageBubble({ message, isOpen, onToggleOpen }: ChatMessageBubbleProps) {
  const [showSources, setShowSources] = useState(false);
  const { user } = useAuth();

  if (message.role === "user") {
    // 그룹에서 다른 멤버가 한 질문은 왼쪽에 이름과 함께 보여준다
    if (message.authorId && message.authorId !== user?.id) {
      return (
        <div className="flex flex-col items-start">
          <span className="mb-1 text-xs font-medium text-ink-500">{message.authorName}</span>
          <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-ink-200 px-4 py-2.5 text-sm text-ink-900 shadow-sm">
            {message.content}
          </div>
        </div>
      );
    }
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-brand-500 px-4 py-2.5 text-sm text-white shadow-sm">
          {message.content}
        </div>
      </div>
    );
  }

  const isLong = isLongAnswer(message.content);

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%]">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-500">
            <Sparkles size={14} />
          </span>
          <div className="rounded-2xl rounded-tl-sm border border-ink-100 bg-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line text-ink-800 shadow-sm">
            {isLong ? (
              <>
                <p className="line-clamp-3">{message.content}</p>
                <button
                  onClick={onToggleOpen}
                  aria-expanded={isOpen}
                  className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    isOpen
                      ? "border-brand-400 bg-brand-50 text-brand-600"
                      : "border-ink-200 text-ink-600 hover:border-brand-300 hover:text-brand-500"
                  }`}
                >
                  <PanelRightOpen size={14} /> {isOpen ? "오른쪽에서 보는 중" : "전체 내용 보기"}
                </button>
              </>
            ) : (
              message.content
            )}
          </div>
        </div>

        {message.citations && message.citations.length > 0 && (
          <div className="ml-9 mt-2">
            <button
              onClick={() => setShowSources((v) => !v)}
              className="flex items-center gap-1 text-xs font-medium text-ink-400 hover:text-brand-500"
            >
              출처 {message.citations.length}개 {showSources ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            {showSources && (
              <div className="mt-2 space-y-1.5">
                {message.citations.map((c) => (
                  <SourceCitation key={c.chunkId} citation={c} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
