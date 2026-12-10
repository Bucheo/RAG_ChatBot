// 그룹 만들기 / 멤버 추가 초대 창. 회원마다 이메일을 한 칸씩 입력한다.
import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Group } from "../types";

const MAX_INVITEES = 15;

interface InviteModalProps {
  /** 있으면 그 그룹에 추가 초대, 없으면 새 그룹 만들기 */
  group: Group | null;
  onClose: () => void;
  onSubmit: (name: string, emails: string[]) => Promise<void>;
}

export function InviteModal({ group, onClose, onSubmit }: InviteModalProps) {
  const [name, setName] = useState("");
  const [emails, setEmails] = useState([""]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 방장을 뺀 기존 멤버 + 응답 대기 중인 초대만큼 자리가 줄어든다
  const room = MAX_INVITEES - (group ? group.members.length - 1 + group.pendingEmails.length : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(name.trim(), emails.map((v) => v.trim()).filter(Boolean));
    } catch (err) {
      setError(err instanceof Error ? err.message : "초대하지 못했습니다.");
      setIsSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 px-4">
      <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-900">{group ? `${group.name}에 초대` : "그룹 추가"}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-400 hover:bg-ink-50" aria-label="닫기">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {!group && (
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-600">그룹 이름</label>
              <input
                autoFocus
                required
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 하늘연구소"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <p className="mb-1 flex justify-between text-xs font-medium text-ink-600">
              <span>초대할 회원 이메일</span>
              <span className="text-ink-400">
                {emails.length} / {room}
              </span>
            </p>
            <div className="thin-scrollbar max-h-60 space-y-2 overflow-y-auto">
              {emails.map((email, i) => (
                <div key={i} className="flex gap-1.5">
                  <input
                    type="email"
                    required={i === 0}
                    value={email}
                    onChange={(e) => setEmails(emails.map((v, j) => (j === i ? e.target.value : v)))}
                    placeholder="member@example.com"
                    aria-label={`이메일 ${i + 1}`}
                    className={inputClass}
                  />
                  {emails.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEmails(emails.filter((_, j) => j !== i))}
                      className="rounded-lg px-1.5 text-ink-300 hover:text-red-500"
                      aria-label={`이메일 ${i + 1} 삭제`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEmails([...emails, ""])}
              disabled={emails.length >= room}
              className="mt-2 flex items-center gap-1 text-xs font-semibold text-brand-500 hover:underline disabled:text-ink-300 disabled:no-underline"
            >
              <Plus size={13} /> 회원 추가 (최대 {MAX_INVITEES}명)
            </button>
          </div>

          {error && <p className="text-xs font-medium text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting || room <= 0}
            className="w-full rounded-full bg-brand-500 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-60"
          >
            {isSubmitting ? "초대하는 중..." : "초대"}
          </button>
        </form>
      </div>
    </div>
  );
}
