"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { iconProps } from "../lib/icon-props";
import { FEATURE_GUIDE_SLIDES, FEATURE_GUIDE_STORAGE_KEY, featureGuideStep, freshFeatureGuideProgress, readFeatureGuideProgress, saveFeatureGuideProgress, type FeatureGuideProgress } from "../lib/feature-guide";
import { FeatureGuideScene } from "./FeatureGuideScene";

type CarouselProps = { index: number; titleId: string; descriptionId: string; panelRef?: RefObject<HTMLDivElement | null>; onPrevious: () => void; onNext: () => void; onClose: () => void };
export function FeatureGuideCarousel({ index, titleId, descriptionId, panelRef, onPrevious, onNext, onClose }: CarouselProps) {
  const slide = FEATURE_GUIDE_SLIDES[index];
  return <div className="feature-guide-root"><div ref={panelRef} className="feature-guide-carousel" role="dialog" aria-modal="true" aria-label="업데이트 안내" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
    <header className="feature-guide-header"><span>새로운 기능 안내</span><button type="button" className="feature-guide-close" aria-label="업데이트 안내 닫기" title="닫으면 이 업데이트 안내는 다시 표시되지 않습니다." onClick={onClose}><X {...iconProps} /></button></header>
    <div className="feature-guide-content" aria-live="polite" aria-atomic="true"><div className="feature-guide-visual" role="img" aria-label={slide.imageLabel}><FeatureGuideScene id={slide.id} /></div><div className="feature-guide-copy"><h2 id={titleId}>{slide.title}</h2><p id={descriptionId}>{slide.description}</p></div></div>
    <footer className="feature-guide-navigation"><button type="button" className="feature-guide-previous" disabled={index === 0} onClick={onPrevious}>이전</button><span className="feature-guide-counter" role="status" aria-label={`${FEATURE_GUIDE_SLIDES.length}개 안내 중 ${index + 1}번째`}>{index + 1} / {FEATURE_GUIDE_SLIDES.length}</span><button type="button" className="feature-guide-next" onClick={onNext}>{index === FEATURE_GUIDE_SLIDES.length - 1 ? "시작하기" : "다음"}</button></footer>
  </div></div>;
}

export function FeatureGuide({ ready, paused = false }: { ready: boolean; paused?: boolean }) {
  const [progress, setProgress] = useState<FeatureGuideProgress | null>(null);
  const [index, setIndex] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId(), descriptionId = useId();
  useEffect(() => {
    const read = () => { try { setProgress(readFeatureGuideProgress(window.localStorage)); } catch { setProgress(freshFeatureGuideProgress()); } };
    const storageChanged = (event: StorageEvent) => { if (event.key === null || event.key === FEATURE_GUIDE_STORAGE_KEY) read(); };
    read(); window.addEventListener("storage", storageChanged);
    return () => window.removeEventListener("storage", storageChanged);
  }, []);
  const close = useCallback(() => {
    const next: FeatureGuideProgress = { version: 2, completed: true };
    try { saveFeatureGuideProgress(next, window.localStorage); } catch { /* Access itself may be denied. */ }
    setProgress(next);
  }, []);
  const shown = ready && !paused && progress !== null && !progress.completed;
  useEffect(() => {
    if (!shown) return;
    const main = document.querySelector("main"), wasInert = main?.inert ?? false;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (main) main.inert = true;
    const frame = requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); return; }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); event.stopImmediatePropagation(); setIndex((current) => featureGuideStep(current, event.key === "ArrowLeft" ? -1 : 1)); return; }
      if (event.key !== "Tab") return;
      event.preventDefault(); event.stopImmediatePropagation();
      const buttons = Array.from(panelRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []).filter((button) => !button.closest("[inert]"));
      const activeIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(activeIndex + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    };
    document.addEventListener("keydown", keyboard, true);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", keyboard, true); if (main) main.inert = wasInert; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [shown, close]);
  if (!shown || typeof document === "undefined") return null;
  return createPortal(<FeatureGuideCarousel index={index} titleId={titleId} descriptionId={descriptionId} panelRef={panelRef} onPrevious={() => setIndex((current) => featureGuideStep(current, -1))} onNext={() => { if (index === FEATURE_GUIDE_SLIDES.length - 1) close(); else setIndex((current) => featureGuideStep(current, 1)); }} onClose={close} />, document.body);
}
