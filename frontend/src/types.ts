// 앱 전역에서 공유하는 타입 정의 모음

export type DocStatus =
  | "parsing" // PDF/텍스트에서 원문 추출 중
  | "chunking" // 청크 단위로 분할 중
  | "embedding" // 임베딩(벡터화) 생성 중
  | "ready" // 검색 가능한 상태
  | "error";

/** 업로드된 데이터시트(문서) 한 건의 상태 */
export interface SourceDocument {
  id: string;
  name: string;
  sizeBytes: number;
  pageCount: number;
  status: DocStatus;
  errorMessage?: string | null;
  chunkCount: number;
  /** 이 데이터시트가 속한 채팅방 (방 하나 = 데이터시트 하나) */
  roomId?: string | null;
  favorite?: boolean;
  /** 그룹 문서는 올린 사람과 방장만 삭제할 수 있다 */
  canDelete?: boolean;
  /** 사용자가 지정한 이름 */
  alias?: string | null;
}

/** 답변 생성 시 근거로 사용된 출처(citation) */
export interface Citation {
  chunkId: string;
  docName: string;
  page: number;
  snippet: string;
  /** 질문과의 코사인 유사도 (0~1) */
  score: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  createdAt: number;
  /** 그룹 대화에서 질문한 사람 */
  authorId?: string | null;
  authorName?: string | null;
}

export interface Group {
  id: string;
  name: string;
  isOwner: boolean;
  members: { email: string; nickname: string; isOwner: boolean }[];
  /** 아직 수락하지 않은 초대 (방장에게만 보임) */
  pendingEmails: string[];
}

/** 나에게 온 그룹 초대 */
export interface Invite {
  groupId: string;
  groupName: string;
  inviterNickname: string;
}

/** 로그인한 사용자 정보 (비밀번호 등 민감 정보는 제외한 공개 형태) */
export interface User {
  id: string;
  email: string;
  nickname: string;
  createdAt: number;
}
