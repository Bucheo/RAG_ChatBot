// 문서 업로드 상태 + 채팅 상태를 관리하는 커스텀 훅 (FastAPI 백엔드 연동)
// 방 하나 = 데이터시트 하나. 파일을 올리면 방을 만들고 업로드한 뒤, 처리 완료(ready)까지 폴링한다.
// 질문은 현재 선택된(활성) 데이터시트의 방으로 보낸다.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askQuestion, createMessage, createRoom, deleteRoom, getDocument, listDocuments, uploadDocument } from "../lib/api";
import type { ChatMessage, SourceDocument } from "../types";

const POLL_INTERVAL_MS = 2000;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "처리 실패");

export function useRagChat() {
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessage[]>>({});
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [isAnswering, setIsAnswering] = useState(false);
  const polling = useRef(new Set<string>());

  const patchDoc = useCallback((id: string, patch: Partial<SourceDocument>) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  /** ready / error 가 될 때까지 문서 상태를 주기적으로 조회 */
  const pollUntilDone = useCallback(
    async (docId: string) => {
      if (polling.current.has(docId)) return;
      polling.current.add(docId);
      try {
        for (;;) {
          const doc = await getDocument(docId);
          patchDoc(docId, doc);
          if (doc.status === "ready" || doc.status === "error") return;
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
        }
      } catch (e) {
        patchDoc(docId, { status: "error", errorMessage: errMsg(e) });
      } finally {
        polling.current.delete(docId);
      }
    },
    [patchDoc],
  );

  // 새로고침해도 서버에 있는 문서를 다시 불러온다
  useEffect(() => {
    listDocuments()
      .then((docs) => {
        const withRoom = docs.filter((d) => d.roomId);
        setDocuments(withRoom);
        setActiveDocId((cur) => cur ?? withRoom.find((d) => d.status === "ready")?.id ?? withRoom[0]?.id ?? null);
        withRoom.filter((d) => d.status !== "ready" && d.status !== "error").forEach((d) => void pollUntilDone(d.id));
      })
      .catch(() => {
        /* 백엔드가 꺼져 있으면 빈 상태로 시작 */
      });
  }, [pollUntilDone]);

  const activeDoc = useMemo(() => documents.find((d) => d.id === activeDocId) ?? null, [documents, activeDocId]);
  const hasReadyDocument = activeDoc?.status === "ready";
  const messages = activeDoc?.roomId ? (messagesByRoom[activeDoc.roomId] ?? []) : [];

  /** 파일마다 방을 만들어 업로드하고 처리 상태를 폴링 */
  const addFiles = useCallback(
    (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setDocuments((prev) => [
          ...prev,
          { id: tempId, name: file.name, sizeBytes: file.size, pageCount: 0, status: "parsing", chunkCount: 0 },
        ]);
        setActiveDocId((cur) => cur ?? tempId);

        (async () => {
          let roomId: string | null = null;
          try {
            roomId = (await createRoom(file.name)).id;
            const doc = await uploadDocument(file, roomId);
            setDocuments((prev) => prev.map((d) => (d.id === tempId ? doc : d)));
            setActiveDocId((cur) => (cur === tempId ? doc.id : cur));
            void pollUntilDone(doc.id);
          } catch (e) {
            patchDoc(tempId, { status: "error", errorMessage: errMsg(e) });
            if (roomId) void deleteRoom(roomId).catch(() => undefined); // 빈 방 정리
          }
        })();
      }
    },
    [pollUntilDone, patchDoc],
  );

  const removeDocument = useCallback(
    (docId: string) => {
      const doc = documents.find((d) => d.id === docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setActiveDocId((cur) => (cur === docId ? (documents.find((d) => d.id !== docId)?.id ?? null) : cur));
      // 방 삭제(cascade)로 PDF·청크·벡터까지 함께 지운다
      if (doc?.roomId) void deleteRoom(doc.roomId).catch(() => undefined);
    },
    [documents],
  );

  /** 질문 → 활성 방의 /api/chat (검색 + 답변 생성은 서버에서) */
  const sendMessage = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      const roomId = activeDoc?.roomId;
      if (!trimmed || isAnswering || !roomId || !hasReadyDocument) return;

      const push = (m: ChatMessage) => setMessagesByRoom((prev) => ({ ...prev, [roomId]: [...(prev[roomId] ?? []), m] }));
      push(createMessage("user", trimmed));
      setIsAnswering(true);
      try {
        const { answer, citations } = await askQuestion(roomId, trimmed);
        push(createMessage("assistant", answer, citations));
      } catch (e) {
        push(createMessage("assistant", `답변을 가져오지 못했습니다: ${errMsg(e)}`));
      } finally {
        setIsAnswering(false);
      }
    },
    [activeDoc, isAnswering, hasReadyDocument],
  );

  return {
    documents,
    messages,
    isAnswering,
    hasReadyDocument,
    activeDocId,
    selectDocument: setActiveDocId,
    addFiles,
    removeDocument,
    sendMessage,
  };
}
