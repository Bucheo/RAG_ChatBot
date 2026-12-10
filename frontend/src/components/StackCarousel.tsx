// 카드를 겹쳐 쌓아 두고 한 장씩 보여주는 캐러셀. 겹치는 모양은 variant 로 고르고,
// 몇 번째 장을 보여줄지(active)는 스크롤 위치에 따라 바깥에서 정한다
import type { CSSProperties, ReactNode } from "react";

export interface Slide {
  label: string;
  content: ReactNode;
}

export type StackVariant = "side" | "coverflow" | "fan" | "vertical";

/** depth 0 이 맨 앞 카드, 1 은 다음 카드, count - 1 은 방금 본 카드 */
const VARIANTS: Record<StackVariant, { card: string; style: (depth: number, count: number) => CSSProperties }> = {
  // 오른쪽으로 비스듬히 쌓기
  side: {
    card: "left-0 top-0 h-full w-[calc(100%-4rem)] origin-right",
    style: (depth) => ({
      transform: `translateX(${depth * 2}rem) scale(${1 - depth * 0.08})`,
      opacity: 1 - depth * 0.25,
    }),
  },
  // 가운데 카드 양옆으로 다음·이전 카드가 비스듬히 돌아가 있는 입체 회전
  coverflow: {
    card: "left-[calc(50%-8rem)] top-0 h-full w-64",
    style: (depth, count) => {
      const side = depth === 0 ? 0 : depth === count - 1 ? -1 : 1;
      return {
        transform: `perspective(900px) translateX(${side * 36}%) rotateY(${side * -32}deg) scale(${side ? 0.82 : 1})`,
        opacity: side ? 0.65 : 1,
      };
    },
  },
  // 손에 쥔 카드처럼 부채꼴로 펼치기
  fan: {
    card: "left-[calc(50%-8rem)] top-2 h-[calc(100%-2.5rem)] w-64 origin-bottom",
    style: (depth, count) => {
      const side = depth === 0 ? 0 : depth === count - 1 ? -1 : 1;
      return { transform: `translateX(${side * 2.5}rem) rotate(${side * 11}deg)`, opacity: side ? 0.85 : 1 };
    },
  },
  // 서류철처럼 위로 쌓기. 뒤 카드의 제목이 보인다
  vertical: {
    card: "left-[calc(50%-9rem)] top-24 h-[calc(100%-6rem)] w-72 origin-top",
    style: (depth) => ({
      transform: `translateY(${depth * -2.75}rem) scale(${1 - depth * 0.07})`,
      opacity: 1 - depth * 0.12,
    }),
  },
};

interface StackCarouselProps {
  slides: Slide[];
  active: number;
  variant?: StackVariant;
}

export function StackCarousel({ slides, active, variant = "side" }: StackCarouselProps) {
  const { card, style } = VARIANTS[variant];
  const count = slides.length;

  return (
    <div role="group" aria-roledescription="캐러셀" className="mx-auto w-full max-w-[22rem]">
      <div className="relative h-[25rem]">
        {slides.map((slide, i) => {
          const depth = (i - active + count) % count; // 0 이 맨 앞
          return (
            <div
              key={slide.label}
              aria-hidden={depth !== 0}
              className={`absolute flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-xl transition-all duration-500 ease-out motion-reduce:transition-none ${card}`}
              style={{ ...style(depth, count), zIndex: count - depth }}
            >
              <p className="border-b border-ink-100 px-5 py-3 text-sm font-bold text-ink-900">{slide.label}</p>
              <div className="min-h-0 flex-1 bg-ink-50 p-4">{slide.content}</div>
            </div>
          );
        })}
      </div>

      {/* 지금 몇 번째 장인지 표시 */}
      <div aria-hidden className="mt-5 flex justify-center gap-1.5">
        {slides.map((slide, i) => (
          <span
            key={slide.label}
            className={`h-2 rounded-full transition-all ${i === active ? "w-6 bg-brand-500" : "w-2 bg-ink-300"}`}
          />
        ))}
      </div>
    </div>
  );
}
