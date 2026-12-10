// 데이터시트 목록 페이지의 문서 검색 — PDF 파일 이름이나 사용자가 지정한 이름으로 찾아 바로 연다
import { useState } from "react";
import { Search } from "lucide-react";
import type { SourceDocument } from "../types";

interface DocumentSearchProps {
  documents: SourceDocument[];
  onOpen: (docId: string) => void;
}

// macOS에서 만든 한글 파일명(NFD)도 검색되도록 정규화한다
const normalize = (text: string) => text.normalize("NFC").toLowerCase();

export function DocumentSearch({ documents, onOpen }: DocumentSearchProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const keyword = normalize(query.trim());
  const results = keyword
    ? documents.filter((d) => normalize(d.name).includes(keyword) || normalize(d.alias ?? "").includes(keyword))
    : [];

  const open = (docId: string) => {
    onOpen(docId);
    setQuery("");
    setIsOpen(false);
  };

  return (
    <div
      className="relative w-full sm:w-72"
      onBlur={(e) => {
        // 포커스가 검색창과 결과 목록 밖으로 나가면 닫는다
        if (!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false);
      }}
    >
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && results.length > 0) open(results[0].id);
          if (e.key === "Escape") setIsOpen(false);
        }}
        placeholder="문서 검색"
        aria-label="문서 검색"
        className="w-full rounded-full border border-ink-200 bg-white py-2 pl-8 pr-3 text-sm outline-none focus:border-brand-400"
      />

      {isOpen && keyword && (
        <ul className="thin-scrollbar absolute right-0 z-20 mt-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-ink-100 bg-white py-1 shadow-lg">
          {results.length === 0 && <li className="px-3.5 py-2.5 text-sm text-ink-400">검색 결과가 없습니다.</li>}
          {results.map((doc) => (
            <li key={doc.id}>
              <button onClick={() => open(doc.id)} className="block w-full px-3.5 py-2 text-left hover:bg-ink-50">
                {doc.alias && <span className="block truncate text-sm font-semibold text-ink-900">{doc.alias}</span>}
                <span className={`block truncate ${doc.alias ? "text-xs text-ink-400" : "text-sm text-ink-700"}`}>
                  {doc.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
