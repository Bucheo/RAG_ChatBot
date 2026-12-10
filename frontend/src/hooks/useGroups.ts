// 내가 속한 그룹과 나에게 온 초대(알림). 다른 사람의 초대·수락이 보이도록 주기적으로 다시 읽는다.
import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api";
import type { Group, Invite } from "../types";

const REFRESH_MS = 10000;

export function useGroups(enabled: boolean) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const [nextGroups, nextInvites] = await Promise.all([api.listGroups(), api.listInvites()]);
      setGroups(nextGroups);
      setInvites(nextInvites);
    } catch {
      /* 백엔드가 잠깐 꺼져 있으면 다음 주기에 다시 읽는다 */
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const createGroup = async (name: string, emails: string[]) => {
    const group = await api.createGroup(name, emails);
    setGroups((prev) => [...prev, group]);
    return group;
  };

  const inviteToGroup = async (groupId: string, emails: string[]) => {
    const group = await api.inviteToGroup(groupId, emails);
    setGroups((prev) => prev.map((g) => (g.id === groupId ? group : g)));
    return group;
  };

  const acceptInvite = async (groupId: string) => {
    await api.acceptInvite(groupId);
    await refresh();
  };

  const declineInvite = async (groupId: string) => {
    await api.declineInvite(groupId);
    await refresh();
  };

  /** 방장이면 그룹을 삭제하고, 아니면 나간다 */
  const exitGroup = async (group: Group) => {
    await (group.isOwner ? api.deleteGroup(group.id) : api.leaveGroup(group.id));
    setGroups((prev) => prev.filter((g) => g.id !== group.id));
  };

  return { groups, invites, createGroup, inviteToGroup, acceptInvite, declineInvite, exitGroup };
}
