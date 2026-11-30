export const FEATURE_GUIDE_STORAGE_KEY = "asset-feature-guide:2026-11-30:slides";
export const FEATURE_GUIDE_SLIDES = [
  { id: "preview", title: "눈 아이콘으로 바로 미리보기", description: "테이블의 눈 아이콘으로 상세페이지를 바로 미리 보세요.", imageLabel: "예시 자산 테이블의 HTML/URL 칸에서 복사 버튼 왼쪽 눈 아이콘이 강조된 화면" },
  { id: "duplicate", title: "기존 작업을 복제하세요", description: "기존 내용을 불러와 새 작업으로 저장하세요. 원본은 유지됩니다.", imageLabel: "예시 상세패널에서 편집 버튼 옆 복제 버튼이 강조된 화면" },
  { id: "back", title: "기본 정보를 다시 수정하세요", description: "왼쪽 화살표로 돌아가도 입력 내용과 이미지 설정은 유지됩니다.", imageLabel: "예시 HTML 생성 화면에서 취소 버튼 왼쪽 돌아가기 화살표가 강조된 화면" },
] as const;
export type FeatureGuideProgress = { version: 2; completed: boolean };
type StorageAccess = Pick<Storage, "getItem" | "setItem">;
export function freshFeatureGuideProgress(): FeatureGuideProgress { return { version: 2, completed: false }; }
export function readFeatureGuideProgress(storage?: StorageAccess): FeatureGuideProgress {
  try {
    const value = JSON.parse(storage?.getItem(FEATURE_GUIDE_STORAGE_KEY) ?? "null");
    return value?.version === 2 ? { version: 2, completed: value.completed === true } : freshFeatureGuideProgress();
  } catch { return freshFeatureGuideProgress(); }
}
export function saveFeatureGuideProgress(progress: FeatureGuideProgress, storage?: StorageAccess): void {
  try { storage?.setItem(FEATURE_GUIDE_STORAGE_KEY, JSON.stringify(progress)); } catch { /* Acknowledgement still works in memory when storage is blocked. */ }
}
export function featureGuideStep(index: number, direction: -1 | 1): number {
  return Math.max(0, Math.min(FEATURE_GUIDE_SLIDES.length - 1, index + direction));
}
