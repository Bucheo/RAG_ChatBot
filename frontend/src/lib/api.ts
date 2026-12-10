// FastAPI(RAG 백엔드) 호출 모듈. 방 하나 = 데이터시트 하나.
// 개발 시 Vite 프록시가 /api → http://localhost:8000 으로 넘긴다 (인증은 /api/auth → 4000).
import type { ChatMessage, Citation, SourceDocument } from "../types";

export interface Room {
  id: string;
  name: string;
  documentCount: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let detail = `요청 실패 (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      /* 본문이 JSON 이 아니면 기본 메시지 사용 */
    }
    throw new Error(detail);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const createRoom = (name: string) =>
  request<Room>("/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });

export const deleteRoom = (roomId: string) =>
  request<{ roomId: string }>(`/api/rooms/${roomId}?cascade=true`, { method: "DELETE" });

export const listDocuments = () => request<SourceDocument[]>("/api/documents");

export const getDocument = (documentId: string) =>
  request<SourceDocument>(`/api/documents/${documentId}`);

export function uploadDocument(file: File, roomId: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("room_id", roomId);
  return request<SourceDocument>("/api/documents", { method: "POST", body: form });
}

export const askQuestion = (roomId: string, question: string) =>
  request<{ answer: string; citations: Citation[] }>("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, question }),
  });

export function createMessage(role: ChatMessage["role"], content: string, citations?: Citation[]): ChatMessage {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    content,
    citations,
    createdAt: Date.now(),
  };
}
