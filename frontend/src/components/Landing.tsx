// 첫 화면 — 큰 소개 배너 아래에 기능 설명과 그림을 좌우로 번갈아 보여준다
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileUp, MessagesSquare, ScanSearch } from "lucide-react";
import { ASK_SLIDES, GROUP_SLIDES, HeroArt, LIBRARY_SLIDES, VIEWER_SLIDES } from "./LandingArt";
import { StackCarousel, type Slide, type StackVariant } from "./StackCarousel";
import { UploadZone } from "./UploadZone";

interface LandingProps {
  onFilesSelected: (files: FileList | File[]) => void;
  /** 로그인하지 않았을 때만. 파일을 고르기 전에 로그인 안내를 띄운다 */
  onRequireLogin?: () => void;
  /** 올린 문서가 있을 때만 */
  onShowDocuments?: () => void;
}

interface Feature {
  eyebrow: string;
  title: string[];
  desc: string;
  slides: Slide[];
  variant: StackVariant;
}

const FEATURES: Feature[] = [
  {
    eyebrow: "AI 질의응답",
    title: ["궁금한 스펙은", "그냥 물어보세요"],
    desc: "수백 페이지를 넘기며 찾지 않아도 됩니다. 평소 말하듯이 질문하면 AI가 데이터시트에서 답을 찾고, 어느 페이지를 근거로 했는지 함께 알려줘요.",
    slides: ASK_SLIDES,
    variant: "side",
  },
  {
    eyebrow: "PDF 함께 보기",
    title: ["원문을 보면서", "바로 확인해요"],
    desc: "데이터시트를 누르면 오른쪽에 PDF가 열립니다. 표와 회로도는 크게 확대하고, 마우스로 끌어서 원하는 부분을 살펴보세요.",
    slides: VIEWER_SLIDES,
    variant: "coverflow",
  },
  {
    eyebrow: "그룹",
    title: ["팀원들과 함께", "보고 물어봐요"],
    desc: "이메일로 팀원을 초대하면 같은 데이터시트를 함께 볼 수 있어요. 누가 어떤 질문을 했는지 대화까지 공유되니 같은 걸 두 번 찾지 않아도 됩니다.",
    slides: GROUP_SLIDES,
    variant: "fan",
  },
  {
    eyebrow: "문서 정리",
    title: ["많이 쌓여도", "금방 찾아요"],
    desc: "알아보기 쉬운 이름을 붙이고, 자주 보는 문서는 즐겨찾기에 담아두세요. 파일 이름이든 내가 붙인 이름이든 검색하면 바로 나옵니다.",
    slides: LIBRARY_SLIDES,
    variant: "vertical",
  },
];

const STEPS = [
  { icon: FileUp, title: "PDF 올리기", desc: "데이터시트를 끌어다 놓으면 끝" },
  { icon: ScanSearch, title: "자동 분석", desc: "AI가 내용을 읽고 정리해요" },
  { icon: MessagesSquare, title: "질문하기", desc: "근거 페이지와 함께 답해드려요" },
];

function Title({ lines, className }: { lines: string[]; className: string }) {
  return (
    <h2 className={`break-keep font-extrabold leading-snug ${className}`}>
      {lines.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </h2>
  );
}

const Section = ({ className, children }: { className: string; children: ReactNode }) => (
  <section className={className}>
    <div className="mx-auto max-w-5xl px-6 py-16 sm:py-24">{children}</div>
  </section>
);

const AUTO_MS = 3000;

/**
 * 기능 소개 한 칸. 카드는 3초마다 저절로 넘어가고, 휠을 내리면 스크롤을 따라서도 넘어간다.
 * 카드 위에서 휠 버튼을 누르면 멈추고, 다시 누르면 이어서 넘어간다.
 */
function FeatureSection({ feature, artFirst, background }: { feature: Feature; artFirst: boolean; background: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = feature.slides.length;
  /** 스크롤 위치가 가리키던 장. 바뀔 때만 따라가야 자동으로 넘긴 것을 되돌리지 않는다 */
  const scrolledTo = useRef(0);
  const [stopped, setStopped] = useState(false);
  // 스크롤 이벤트에서도 최신 값을 보도록 ref 로도 둔다
  const stoppedRef = useRef(false);

  const toggleStopped = () => {
    stoppedRef.current = !stoppedRef.current;
    setStopped(stoppedRef.current);
  };

  // active 가 바뀔 때마다 다시 재므로, 스크롤로 넘긴 직후에 바로 또 넘어가지 않는다
  useEffect(() => {
    if (stopped || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setActive((i) => (i + 1) % count), AUTO_MS);
    return () => clearTimeout(timer);
  }, [active, count, stopped]);

  useEffect(() => {
    const update = () => {
      const box = ref.current!.getBoundingClientRect();
      // 칸의 가운데가 화면 높이의 70% 지점에서 30% 지점까지 올라가는 동안 첫 장 → 마지막 장
      const center = (box.top + box.height / 2) / window.innerHeight;
      const progress = Math.min(1, Math.max(0, (0.7 - center) / 0.4));
      const index = Math.min(count - 1, Math.floor(progress * count));
      if (index === scrolledTo.current) return;
      scrolledTo.current = index;
      if (!stoppedRef.current) setActive(index);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [count]);

  return (
    <Section className={background}>
      <div ref={ref} className="grid items-center gap-10 md:grid-cols-2">
        {/* 좁은 화면에서는 항상 글이 먼저 */}
        <div className={artFirst ? "md:order-2" : ""}>
          <p className="mb-3 text-base font-bold text-brand-500">{feature.eyebrow}</p>
          <Title lines={feature.title} className="text-3xl text-ink-900 sm:text-4xl" />
          <p className="mt-6 max-w-md break-keep text-base leading-8 text-ink-600">{feature.desc}</p>
        </div>
        <div
          onMouseDown={(e) => {
            if (e.button !== 1) return;
            e.preventDefault(); // 브라우저의 휠 자동 스크롤이 켜지지 않게
            toggleStopped();
          }}
        >
          <StackCarousel slides={feature.slides} variant={feature.variant} active={active} />
          <p role="status" className="mt-2 h-4 text-center text-xs font-semibold text-brand-500">
            {stopped && "멈춤 · 휠 버튼을 다시 누르면 넘어가요"}
          </p>
        </div>
      </div>
    </Section>
  );
}

export function Landing({ onFilesSelected, onRequireLogin, onShowDocuments }: LandingProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <section className="overflow-hidden bg-brand-500 text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-6 py-14 md:grid-cols-2">
          <div>
            <h1 className="break-keep text-4xl font-extrabold leading-snug sm:text-5xl">
              <span className="block">어려운 데이터시트도</span>
              <span className="block">AI와 함께</span>
            </h1>
            <p className="mt-5 break-keep text-lg text-white/90">PDF를 올리고 궁금한 것을 바로 물어보세요.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                onClick={onRequireLogin ?? (() => inputRef.current?.click())}
                className="rounded-full bg-white px-8 py-3.5 text-sm font-bold text-brand-600 shadow-lg hover:bg-brand-50"
              >
                PDF 올려보기
              </button>
              {onShowDocuments && (
                <button
                  onClick={onShowDocuments}
                  className="rounded-full border border-white/60 px-6 py-3.5 text-sm font-bold hover:bg-white/10"
                >
                  내 데이터시트 보기
                </button>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          <HeroArt />
        </div>
      </section>

      {FEATURES.map((f, i) => (
        <FeatureSection
          key={f.eyebrow}
          feature={f}
          artFirst={i % 2 === 0}
          background={["bg-brand-50", "bg-white", "bg-ink-50", "bg-white"][i]}
        />
      ))}

      <Section className="bg-brand-50 text-center">
        <p className="mb-3 text-sm text-ink-500">처음이어도 어렵지 않아요</p>
        <Title lines={["세 단계면", "충분해요"]} className="text-3xl text-ink-900 sm:text-4xl" />
        <ol className="mt-12 grid gap-10 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, desc }, i) => (
            <li key={title} className="flex flex-col items-center">
              <span
                className={`flex h-24 w-24 items-center justify-center rounded-[2rem] bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-xl ${
                  i === 1 ? "rotate-6" : "-rotate-6"
                }`}
              >
                <Icon size={44} strokeWidth={1.7} />
              </span>
              <p className="mt-6 text-base font-bold text-ink-900">{title}</p>
              <p className="mt-1 text-sm text-ink-500">{desc}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section className="bg-brand-500 text-center">
        <Title lines={["지금 데이터시트를", "올려보세요"]} className="text-3xl text-white sm:text-4xl" />
        <div className="mx-auto mt-10 max-w-3xl">
          <UploadZone onFilesSelected={onFilesSelected} onRequireLogin={onRequireLogin} />
        </div>
      </Section>
    </>
  );
}
