// 긴 답변 전체를 보여주는 오른쪽 패널
import { useState } from "react";
import { Check, Copy, X } from "lucide-react";
import type { ChatMessage } from "../types";
import { SourceCitation } from "./SourceCitation";

interface AnswerPanelProps {
  message: ChatMessage;
  /** 이 답변을 만든 질문 */
  question?: string;
  onClose: () => void;
}

export function AnswerPanel({ message, question, onClose }: AnswerPanelProps) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <section aria-label="답변 전체 보기" className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3">
        <h2 className="truncate text-sm font-semibold text-ink-900">{question ?? "답변"}</h2>
        <div className="flex shrink-0 gap-1">
          <button
            onClick={copy}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
            aria-label="답변 복사"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
            aria-label="패널 닫기"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
        <p className="whitespace-pre-line text-sm leading-7 text-ink-800">{message.content}</p>

        {message.citations && message.citations.length > 0 && (
          <div className="mt-6 space-y-1.5 border-t border-ink-100 pt-4">
            <p className="text-xs font-semibold text-ink-500">출처 {message.citations.length}개</p>
            {message.citations.map((c) => (
              <SourceCitation key={c.chunkId} citation={c} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
