// 첫 화면의 기능 설명 이미지 — 실제 화면을 단순하게 그린 그림
import type { ReactNode } from "react";
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Cpu,
  FileText,
  Hand,
  Minus,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import type { Slide } from "./StackCarousel";

function Phone({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`w-64 rounded-[2rem] border-[6px] border-white bg-ink-50 shadow-2xl ${className}`}>
      <div className="flex items-center gap-2 rounded-t-[1.6rem] bg-white px-4 py-3 text-xs font-bold text-ink-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brand-500 text-white">
          <FileText size={11} />
        </span>
        {title}
      </div>
      <div className="space-y-2.5 p-3">{children}</div>
    </div>
  );
}

const Question = ({ children }: { children: ReactNode }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-500 px-3 py-2 text-[11px] text-white">
    {children}
  </p>
);

const Answer = ({ children }: { children: ReactNode }) => (
  <div className="flex items-start gap-1.5">
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-500">
      <Sparkles size={10} />
    </span>
    <div className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[11px] leading-relaxed text-ink-800 shadow-sm">
      {children}
    </div>
  </div>
);

const InputBar = () => (
  <div className="flex items-center gap-2 pt-2">
    <span className="flex-1 rounded-full bg-white px-3 py-2 text-[10px] text-ink-400">질문을 입력하세요</span>
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-500 text-white">
      <Send size={12} />
    </span>
  </div>
);

/** 그림 주위에 떠 있는 작은 카드 */
function Float({ children, className }: { children: ReactNode; className: string }) {
  return (
    <div
      className={`absolute flex items-center gap-2 whitespace-nowrap rounded-2xl bg-white px-3.5 py-2.5 text-xs font-bold text-ink-800 shadow-xl ${className}`}
    >
      {children}
    </div>
  );
}

const Stage = ({ children }: { children: ReactNode }) => (
  <div aria-hidden className="relative mx-auto flex h-[420px] w-full max-w-md items-center justify-center">
    {children}
  </div>
);

export function HeroArt() {
  return (
    <Stage>
      <span className="absolute h-80 w-80 rounded-full bg-white/15" />
      <Phone title="DataSheet AI" className="relative rotate-2">
        <Question>동작 전압 범위가 어떻게 돼?</Question>
        <Answer>
          공급 전압은 <b>7V ~ 25V</b>입니다.
          <span className="mt-1 block text-[10px] font-semibold text-brand-500">출처 · 1페이지</span>
        </Answer>
        <Question>출력 전압은?</Question>
        <Answer>
          <b>5.0V</b>로 고정되어 있습니다.
        </Answer>
        <InputBar />
      </Phone>
      <Float className="left-0 top-12 -rotate-6">
        <FileText size={18} className="text-brand-500" /> datasheet.pdf
      </Float>
      <Float className="right-0 top-32 rotate-6">
        <CheckCircle2 size={18} className="text-emerald-500" /> 분석 완료
      </Float>
      <Float className="bottom-10 left-2 rotate-3">
        <Cpu size={18} className="text-brand-500" /> VR05 레귤레이터
      </Float>
    </Stage>
  );
}

const Citation = () => (
  <div className="rounded-xl border border-brand-200 bg-white p-3">
    <p className="text-[11px] font-bold text-brand-500">출처 · 1페이지</p>
    <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
      Electrical Characteristics
      <br />
      <mark className="bg-brand-100 text-ink-800">Maximum current: 1.5A output.</mark>
    </p>
  </div>
);

const Bars = ({ widths }: { widths: string[] }) => (
  <div className="space-y-2">
    {widths.map((w, i) => (
      <span key={i} className={`block h-2 rounded bg-ink-200 ${w}`} />
    ))}
  </div>
);

export const ASK_SLIDES: Slide[] = [
  {
    label: "말하듯이 질문하기",
    content: (
      <div className="space-y-3">
        <Question>최대 허용 전류는?</Question>
        <Answer>
          최대 출력 전류는 <b>1.5A</b>입니다.
        </Answer>
        <Question>동작 온도는?</Question>
        <Answer>
          <b>0℃ ~ 125℃</b>에서 동작합니다.
        </Answer>
        <InputBar />
      </div>
    ),
  },
  {
    label: "근거 페이지 확인",
    content: (
      <div className="space-y-3">
        <Question>최대 허용 전류는?</Question>
        <Answer>
          최대 출력 전류는 <b>1.5A</b>입니다.
        </Answer>
        <Citation />
        <p className="flex items-center justify-center gap-1.5 pt-4 text-xs font-bold text-ink-700">
          <BookOpen size={16} className="text-brand-500" /> 어디서 나온 답인지 바로 확인
        </p>
      </div>
    ),
  },
  {
    label: "긴 답변도 보기 좋게",
    content: (
      <div className="h-full space-y-3 rounded-2xl bg-white p-4">
        {["1. 전원 사양", "2. 동작 온도", "3. 통신 방식"].map((title) => (
          <div key={title}>
            <p className="mb-2 text-xs font-bold text-ink-900">{title}</p>
            <Bars widths={["w-full", "w-11/12", "w-3/5"]} />
          </div>
        ))}
      </div>
    ),
  },
];

const PdfPage = ({ zoom, children }: { zoom: string; children: ReactNode }) => (
  <div className="flex h-full flex-col overflow-hidden rounded-xl bg-ink-700">
    <div className="flex items-center justify-center gap-3 bg-ink-900 py-1.5 text-[11px] text-white">
      1 / 15 <Minus size={12} /> {zoom} <Plus size={12} />
    </div>
    <div className="relative m-3 mb-0 min-h-0 flex-1 overflow-hidden bg-white p-4">{children}</div>
  </div>
);

const SpecTable = ({ large = false }: { large?: boolean }) => (
  <div className={`grid grid-cols-3 gap-px bg-ink-200 p-px text-ink-700 ${large ? "text-base" : "text-[10px]"}`}>
    {["항목", "최소", "최대", "전압", "7V", "25V", "온도", "0℃", "125℃"].map((cell) => (
      <span key={cell} className={`bg-white ${large ? "px-3 py-3" : "px-2 py-1.5"}`}>
        {cell}
      </span>
    ))}
  </div>
);

export const VIEWER_SLIDES: Slide[] = [
  {
    label: "원문 함께 보기",
    content: (
      <PdfPage zoom="100%">
        <p className="mb-4 text-center text-xs font-extrabold text-ink-900">Electrical Characteristics</p>
        <Bars widths={["w-11/12", "w-full", "w-4/5", "w-full"]} />
        <div className="my-4">
          <SpecTable />
        </div>
        <Bars widths={["w-full", "w-2/3"]} />
      </PdfPage>
    ),
  },
  {
    label: "표와 회로도는 크게",
    content: (
      <PdfPage zoom="220%">
        <p className="mb-4 whitespace-nowrap text-xl font-extrabold text-ink-900">Electrical Charac</p>
        <SpecTable large />
      </PdfPage>
    ),
  },
  {
    label: "마우스로 끌어서 이동",
    content: (
      <PdfPage zoom="220%">
        <div className="-ml-16 -mt-4 w-[22rem]">
          <SpecTable large />
          <div className="mt-4">
            <Bars widths={["w-full", "w-11/12", "w-4/5"]} />
          </div>
        </div>
        <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand-500 text-white shadow-xl">
          <Hand size={28} />
        </span>
      </PdfPage>
    ),
  },
];

const Member = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <p className="mb-0.5 text-[10px] font-medium text-ink-500">{name}</p>
    <p className="w-fit max-w-[85%] rounded-2xl rounded-tl-sm bg-ink-200 px-3 py-2 text-[11px] text-ink-900">
      {children}
    </p>
  </div>
);

export const GROUP_SLIDES: Slide[] = [
  {
    label: "이메일로 초대",
    content: (
      <div className="space-y-2.5 rounded-2xl bg-white p-4">
        <p className="flex items-center gap-1.5 text-xs font-bold text-ink-900">
          <Users size={15} className="text-brand-500" /> 하늘연구소
        </p>
        {["apple@example.com", "river@example.com", "maple@example.com"].map((email) => (
          <p key={email} className="rounded-lg border border-ink-200 px-3 py-2 text-[11px] text-ink-700">
            {email}
          </p>
        ))}
        <p className="text-[11px] font-semibold text-brand-500">+ 회원 추가 (최대 15명)</p>
        <p className="rounded-full bg-brand-500 py-2 text-center text-xs font-bold text-white">초대</p>
      </div>
    ),
  },
  {
    label: "알림에서 수락",
    content: (
      <div className="pt-6">
        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-brand-500 shadow">
          <Bell size={28} />
          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">
            1
          </span>
        </span>
        <div className="mt-6 rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-ink-700">
            <b>사과</b>님이 <b>하늘연구소</b> 그룹에 초대했습니다.
          </p>
          <div className="mt-3 flex gap-2 text-center text-xs font-semibold">
            <span className="flex-1 rounded-full bg-brand-500 py-2 text-white">수락</span>
            <span className="flex-1 rounded-full border border-ink-200 py-2 text-ink-600">거절</span>
          </div>
        </div>
      </div>
    ),
  },
  {
    label: "대화까지 함께",
    content: (
      <div className="space-y-2.5">
        <Member name="사과">이 센서 I2C 지원해?</Member>
        <Answer>네, I2C 인터페이스로 통신합니다.</Answer>
        <Member name="강물">공급 전압도 알려줘</Member>
        <Answer>2.0V ~ 5.5V입니다.</Answer>
        <Question>3.3V로 쓰면 되겠다</Question>
      </div>
    ),
  },
];

const DocRow = ({ name, file, favorite = false }: { name: string; file: string; favorite?: boolean }) => (
  <div className="flex items-center gap-3 rounded-xl border border-ink-100 bg-white p-3">
    <FileText size={18} className="shrink-0 text-ink-400" />
    <div className="min-w-0 flex-1">
      <p className="truncate text-xs font-bold text-ink-900">{name}</p>
      <p className="text-[10px] text-ink-400">{file}</p>
    </div>
    <Star size={15} className={favorite ? "fill-amber-400 text-amber-400" : "text-ink-300"} />
  </div>
);

export const LIBRARY_SLIDES: Slide[] = [
  {
    label: "알아보기 쉬운 이름",
    content: (
      <div className="space-y-2.5">
        <div className="rounded-xl border-2 border-brand-400 bg-white p-3">
          <p className="flex items-center justify-between rounded-md bg-ink-50 px-2 py-1.5 text-xs font-bold text-ink-900">
            전원부 레귤레이터
            <Pencil size={13} className="text-brand-500" />
          </p>
          <p className="mt-1 px-2 text-[10px] text-ink-400">VR05.pdf</p>
        </div>
        <DocRow name="TS100.pdf" file="128KB · 12페이지" />
        <DocRow name="MD45.pdf" file="342KB · 28페이지" />
      </div>
    ),
  },
  {
    label: "즐겨찾기",
    content: (
      <div className="space-y-2.5">
        <div className="flex gap-1.5 text-center text-[11px] font-semibold">
          <span className="flex-1 rounded-full bg-white py-1.5 text-ink-500">전체 문서</span>
          <span className="flex-1 rounded-full bg-brand-500 py-1.5 text-white">즐겨찾기 문서</span>
        </div>
        <DocRow name="전원부 레귤레이터" file="VR05.pdf" favorite />
        <DocRow name="온도 센서" file="TS100.pdf" favorite />
      </div>
    ),
  },
  {
    label: "이름으로 검색",
    content: (
      <div className="space-y-2.5">
        <p className="flex items-center gap-2 rounded-full border-2 border-brand-400 bg-white px-3 py-2 text-xs text-ink-900">
          <Search size={13} className="text-brand-500" /> 센서
        </p>
        <DocRow name="온도 센서" file="TS100.pdf" favorite />
        <DocRow name="초음파 센서" file="US04.pdf" />
      </div>
    ),
  },
];
