// 문서 카드의 이름 부분. 지정한 이름이 있으면 그것을 제목으로, PDF 파일 이름은 그 아래에 보여준다.
// 평소에는 글자로만 보여서 문서를 고를 때 잘못 눌리지 않는다. 편집은 카드 오른쪽의 연필 버튼으로 시작하고,
// Enter(또는 바깥 클릭)로 저장, Esc로 취소한다.
import { useRef } from "react";

interface AliasFieldProps {
  /** PDF 파일 이름 */
  name: string;
  alias?: string | null;
  isEditing: boolean;
  onSave: (alias: string) => void;
  onClose: () => void;
}

export function AliasField({ name, alias, isEditing, onSave, onClose }: AliasFieldProps) {
  const cancelled = useRef(false);

  if (!isEditing) {
    return (
      <>
        <p className="truncate text-sm font-medium text-ink-900">{alias || name}</p>
        {alias && <p className="truncate text-xs text-ink-500">{name}</p>}
      </>
    );
  }

  return (
    <>
    <input
      autoFocus
      defaultValue={alias ?? ""}
      maxLength={50}
      placeholder="찾기 쉬운 이름 입력"
      aria-label="문서 이름 지정"
      onFocus={() => (cancelled.current = false)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return; // 한글 조합 중의 Enter는 무시
        if (e.key === "Escape") cancelled.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        onClose();
        const next = e.target.value.trim();
        if (!cancelled.current && next !== (alias ?? "")) onSave(next);
      }}
      className="w-full rounded-md border border-ink-200 px-2 py-1 text-sm outline-none focus:border-brand-400"
    />
    <p className="mt-0.5 truncate text-xs text-ink-500">{name}</p>
    </>
  );
}
