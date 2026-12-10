// 마이페이지의 그룹 영역 — 그룹 추가 버튼과 내가 속한 그룹 카드
import { useState } from "react";
import { LogOut, Plus, Trash2, UserPlus, Users } from "lucide-react";
import type { Group } from "../types";

interface GroupSectionProps {
  groups: Group[];
  onCreate: () => void;
  onOpen: (groupId: string) => void;
  onInvite: (group: Group) => void;
  /** 방장은 삭제, 멤버는 나가기 */
  onExit: (group: Group) => Promise<void>;
}

export function GroupSection({ groups, onCreate, onOpen, onInvite, onExit }: GroupSectionProps) {
  /** 확인을 기다리는 그룹 */
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exit = async (group: Group) => {
    setIsBusy(true);
    setError(null);
    try {
      await onExit(group);
      setConfirmId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했습니다.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink-900">내 그룹</h2>
        <button
          onClick={onCreate}
          className="flex items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600"
        >
          <Plus size={13} /> 그룹 추가
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-xl bg-ink-50 py-5 text-center text-xs text-ink-400">
          아직 그룹이 없습니다. 그룹을 만들어 데이터시트를 함께 보세요.
        </p>
      ) : (
        <ul className="space-y-2">
          {groups.map((group) => (
            <li key={group.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-ink-50 p-3">
              <button onClick={() => onOpen(group.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-500 shadow-sm">
                  <Users size={17} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink-900">{group.name}</span>
                  <span className="block truncate text-xs text-ink-500">
                    멤버 {group.members.length}명
                    {group.pendingEmails.length > 0 && ` · 수락 대기 ${group.pendingEmails.length}명`}
                  </span>
                </span>
              </button>
              {group.isOwner && (
                <button
                  onClick={() => onInvite(group)}
                  className="shrink-0 rounded-lg p-2 text-ink-400 hover:bg-white hover:text-brand-500"
                  aria-label={`${group.name}에 회원 초대`}
                  title="회원 초대"
                >
                  <UserPlus size={16} />
                </button>
              )}
              <button
                onClick={() => {
                  setError(null);
                  setConfirmId(group.id);
                }}
                className="shrink-0 rounded-lg p-2 text-ink-400 hover:bg-white hover:text-red-500"
                aria-label={`${group.name} ${group.isOwner ? "삭제" : "나가기"}`}
                title={group.isOwner ? "그룹 삭제" : "그룹 나가기"}
              >
                {group.isOwner ? <Trash2 size={16} /> : <LogOut size={16} />}
              </button>

              {confirmId === group.id && (
                <div className="w-full rounded-lg bg-white p-3">
                  <p className="text-xs text-ink-700">
                    {group.isOwner
                      ? "그룹을 삭제하면 올라온 PDF와 대화가 모두 지워지고 되돌릴 수 없습니다."
                      : "그룹에서 나가면 이 그룹의 PDF와 대화를 더 이상 볼 수 없습니다."}
                  </p>
                  <div className="mt-2 flex justify-end gap-1.5">
                    <button
                      onClick={() => setConfirmId(null)}
                      disabled={isBusy}
                      className="rounded-full border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-600 hover:border-ink-300"
                    >
                      취소
                    </button>
                    <button
                      onClick={() => void exit(group)}
                      disabled={isBusy}
                      className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-60"
                    >
                      {group.isOwner ? "삭제" : "나가기"}
                    </button>
                  </div>
                  {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
