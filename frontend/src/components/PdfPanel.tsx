// 선택한 데이터시트의 원본 PDF를 보여주는 오른쪽 패널
import { ExternalLink, X } from "lucide-react";
import type { SourceDocument } from "../types";
import { PdfViewer } from "./PdfViewer";

export function PdfPanel({ document, onClose }: { document: SourceDocument; onClose: () => void }) {
  const url = `/api/documents/${encodeURIComponent(document.id)}/file`;
  const title = document.alias || document.name;

  return (
    <section aria-label="PDF 보기" className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3">
        <h2 className="truncate text-sm font-semibold text-ink-900" title={document.name}>
          {title}
        </h2>
        <div className="flex shrink-0 gap-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
            aria-label="새 탭에서 열기"
            title="새 탭에서 열기"
          >
            <ExternalLink size={16} />
          </a>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
            aria-label="PDF 닫기"
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <PdfViewer url={url} />
    </section>
  );
}
