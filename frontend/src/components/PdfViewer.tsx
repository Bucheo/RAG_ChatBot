// pdf.js로 직접 그리는 PDF 뷰어. 확대한 뒤 왼쪽 버튼으로 끌어서 움직일 수 있다.
// (브라우저 내장 뷰어는 끌어서 이동하는 동작을 바꿀 수 없다)
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Minus, Plus } from "lucide-react";

GlobalWorkerOptions.workerSrc = workerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.2;
/** 많이 확대해도 메모리가 넘치지 않도록 캔버스 한 장의 픽셀 수를 제한한다 */
const MAX_CANVAS_PIXELS = 16_000_000;

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

export function PdfViewer({ url }: { url: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1); // 1 = 패널 폭에 맞춤
  const [fitWidth, setFitWidth] = useState(0);
  const [page, setPage] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const prevZoom = useRef(1);

  useEffect(() => {
    let cancelled = false;
    const base = `${import.meta.env.BASE_URL}pdfjs/`;
    const task = getDocument({
      url,
      cMapUrl: `${base}cmaps/`, // 한글처럼 글꼴이 포함되지 않은 PDF에 필요
      cMapPacked: true,
      standardFontDataUrl: `${base}standard_fonts/`,
      wasmUrl: `${base}wasm/`,
    });
    task.promise.then(
      (doc) => !cancelled && setPdf(doc),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRef.current!;
    const observer = new ResizeObserver(() => setFitWidth(Math.max(0, el.clientWidth - 24)));
    observer.observe(el);

    // Ctrl+휠은 화면 전체 대신 PDF만 확대한다 (preventDefault 하려면 passive: false)
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => clampZoom(e.deltaY < 0 ? z * 1.1 : z / 1.1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  // 확대·축소해도 보고 있던 가운데 지점이 그대로 가운데에 오게 한다
  useLayoutEffect(() => {
    const el = scrollRef.current!;
    const ratio = zoom / prevZoom.current;
    prevZoom.current = zoom;
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2;
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2;
  }, [zoom]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    // 터치는 브라우저 기본 스크롤을 그대로 쓴다
    if (e.button !== 0 || e.pointerType === "touch") return;
    const el = e.currentTarget;
    // 스크롤바를 누른 경우는 건드리지 않는다
    const box = el.getBoundingClientRect();
    if (e.clientX - box.left > el.clientWidth || e.clientY - box.top > el.clientHeight) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    setIsDragging(true);
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
    e.currentTarget.scrollTop = drag.current.top - (e.clientY - drag.current.y);
  };

  const endDrag = () => {
    drag.current = null;
    setIsDragging(false);
  };

  // 화면 가운데에 걸친 페이지 번호
  const updatePage = () => {
    const el = scrollRef.current!;
    const middle = el.getBoundingClientRect().top + el.clientHeight / 2;
    const pages = [...el.querySelectorAll<HTMLElement>("[data-page]")];
    const current = pages.filter((p) => p.getBoundingClientRect().top <= middle).length;
    setPage(Math.max(1, current));
  };

  const buttonClass = "rounded-md p-1.5 hover:bg-white/10 disabled:opacity-40";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-ink-700">
      <div className="flex shrink-0 items-center justify-center gap-4 bg-ink-900 py-1 text-xs text-white">
        <span className="tabular-nums">{pdf ? `${page} / ${pdf.numPages}` : "- / -"}</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setZoom((z) => clampZoom(z / ZOOM_STEP))}
            disabled={zoom <= MIN_ZOOM}
            className={buttonClass}
            aria-label="축소"
          >
            <Minus size={14} />
          </button>
          <button
            onClick={() => setZoom(1)}
            className="min-w-14 rounded-md py-1 tabular-nums hover:bg-white/10"
            title="폭에 맞추기"
            aria-label="폭에 맞추기"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={() => setZoom((z) => clampZoom(z * ZOOM_STEP))}
            disabled={zoom >= MAX_ZOOM}
            className={buttonClass}
            aria-label="확대"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={updatePage}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className={`min-h-0 flex-1 select-none overflow-auto [scrollbar-gutter:stable] ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {failed ? (
          <p className="p-6 text-center text-sm text-white">PDF를 불러오지 못했습니다.</p>
        ) : !pdf ? (
          <p className="p-6 text-center text-sm text-white">PDF 불러오는 중...</p>
        ) : (
          <div className="flex w-max min-w-full flex-col items-center gap-3 p-3">
            {fitWidth > 0 &&
              Array.from({ length: pdf.numPages }, (_, i) => (
                <PdfPage key={i} pdf={pdf} number={i + 1} width={fitWidth * zoom} />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** 한 페이지. 화면 근처에 왔을 때만 그리고, 멀어지면 캔버스를 비운다. */
function PdfPage({ pdf, number, width }: { pdf: PDFDocumentProxy; number: number; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [ratio, setRatio] = useState(Math.SQRT2); // 세로/가로. 읽기 전에는 A4로 가정

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsNear(entry.isIntersecting), {
      root: ref.current!.closest(".overflow-auto"),
      rootMargin: "100% 0px",
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const box = ref.current!;
    if (!isNear) {
      box.replaceChildren();
      return;
    }
    let cancelled = false;
    let task: RenderTask | undefined;

    void (async () => {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);

      const sharp = (width / base.width) * window.devicePixelRatio;
      const limit = Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height));
      const viewport = page.getViewport({ scale: Math.min(sharp, limit) });

      // 새 캔버스에 다 그린 뒤 바꿔 끼워서 확대할 때 깜빡이지 않게 한다
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "block h-full w-full";
      task = page.render({ canvas, viewport });
      await task.promise;
      if (!cancelled) box.replaceChildren(canvas);
    })().catch(() => {
      /* 확대 중 이전 그리기가 취소된 경우 */
    });

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, number, width, isNear]);

  return <div ref={ref} data-page={number} className="shrink-0 bg-white shadow" style={{ width, height: width * ratio }} />;
}
