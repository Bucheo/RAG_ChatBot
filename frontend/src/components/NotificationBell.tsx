// 상단 바의 알림 — 나에게 온 그룹 초대를 보여주고 수락/거절한다
import { useState } from "react";
import { Bell } from "lucide-react";
import type { Invite } from "../types";

interface NotificationBellProps {
  invites: Invite[];
  onAccept: (groupId: string) => Promise<void>;
  onDecline: (groupId: string) => Promise<void>;
}

export function NotificationBell({ invites, onAccept, onDecline }: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const respond = async (groupId: string, action: (id: string) => Promise<void>) => {
    setBusyId(groupId);
    setError(null);
    try {
      await action(groupId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false);
      }}
    >
      <button
        onClick={() => setIsOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-500 hover:bg-ink-50 hover:text-brand-500"
        aria-label={`알림 ${invites.length}건`}
        aria-expanded={isOpen}
      >
        <Bell size={19} />
        {invites.length > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
            {invites.length}
          </span>
        )}
      </button>

      {isOpen && (
        // tabIndex: 패널 안을 눌러도 포커스가 안에 남아 닫히지 않게 한다
        <div
          tabIndex={-1}
          className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-ink-100 bg-white p-2 shadow-lg"
        >
          {invites.length === 0 && <p className="px-2 py-3 text-center text-sm text-ink-400">새 알림이 없습니다.</p>}
          {invites.map((invite) => (
            <div key={invite.groupId} className="rounded-lg p-2">
              <p className="text-sm text-ink-700">
                <b>{invite.inviterNickname}</b>님이 <b>{invite.groupName}</b> 그룹에 초대했습니다.
              </p>
              <div className="mt-2 flex gap-1.5">
                <button
                  onClick={() => void respond(invite.groupId, onAccept)}
                  disabled={busyId === invite.groupId}
                  className="flex-1 rounded-full bg-brand-500 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
                >
                  수락
                </button>
                <button
                  onClick={() => void respond(invite.groupId, onDecline)}
                  disabled={busyId === invite.groupId}
                  className="flex-1 rounded-full border border-ink-200 py-1.5 text-xs font-medium text-ink-600 hover:border-ink-300 disabled:opacity-60"
                >
                  거절
                </button>
              </div>
            </div>
          ))}
          {error && <p className="px-2 py-1 text-xs text-red-500">{error}</p>}
        </div>
      )}
    </div>
  );
}
