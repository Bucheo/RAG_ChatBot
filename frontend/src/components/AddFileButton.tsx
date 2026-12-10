// 데이터시트 목록 페이지 좌측 상단의 "파일 추가" 버튼
import { useRef } from "react";
import { Plus } from "lucide-react";

interface AddFileButtonProps {
  onAddFiles: (files: FileList | File[]) => void;
}

export function AddFileButton({ onAddFiles }: AddFileButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        onClick={() => inputRef.current?.click()}
        className="flex shrink-0 items-center justify-center gap-1.5 rounded-full sm:w-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-600"
      >
        <Plus size={16} /> 파일 추가
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />
    </>
  );
}
