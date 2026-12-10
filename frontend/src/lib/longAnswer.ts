// 이보다 긴 답변은 채팅에는 미리보기만 두고, 오른쪽 패널에서 전체를 보여준다
const MAX_CHARS = 300;
const MAX_LINES = 8;

export const isLongAnswer = (text: string) => text.length > MAX_CHARS || text.split("\n").length > MAX_LINES;
