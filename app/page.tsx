"use client";

import { storageLocationLabel } from "./lib/storage-label";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowLeft, ArrowLeftRight, ArrowRight, Check, ChevronDown, ChevronRight, Copy, ExternalLink, Eye, ImagePlus, Plus, Search, Share2, Trash2, X } from "lucide-react";
import { iconProps } from "./lib/icon-props";
import { GROUP_PURCHASE_VENDOR, VENDOR_OPTIONS } from "./lib/task-identity";
import { duplicateTaskSeed, duplicateTaskContentKey, DUPLICATE_TASK_MESSAGE } from "./lib/task-duplicate";
import { HtmlPreviewCell } from "./components/HtmlPreviewCell";
import { MobileItemVendors } from "./components/MobileItemVendors";
import { FeatureGuide } from "./components/FeatureGuide";
import { generateGeneralHtml, generateKurlyHtml, withPreviewImageVersion } from "./lib/html";
import { productGroupLabel } from "./lib/product-grouping";
import { getImageHtmlTarget, imagesForHtmlTarget } from "./lib/image-target";
import type { AssetImage, ImageHtmlTarget } from "./lib/task-types";
import { SortableImageList } from "./components/SortableImageList";
import { HtmlCodeDrawer } from "./components/HtmlCodeDrawer";
import { ShareLinkPopover } from "./components/ShareLinkPopover";
import { copyToClipboard } from "./lib/clipboard";
import { matchesSearchText, matchesTaskSearch, normalizeSearch } from "./lib/task-search";
import { mergeSavedTask } from "./lib/task-state";
import { reorderByTarget } from "./lib/image-order";
import { createHtmlPreviewPayload, openHtmlPreviewTab, previewImagesFromHtml, type HtmlPreviewMode } from "./lib/html-preview";

type DetailTask = {
  id?: string;
  brandKey?: BrandKey;
  product: string;
  item: string;
  option?: string;
  html: string;
  storeLink?: string;
  vendors?: string[];
  note?: string;
  thumbnailNas: string;
  detailNas: string;
  shootingNas: string;
  images?: ImageAsset[];
  kurlyEnabled?: boolean;
};

type RowContextMenu = { task: DetailTask; x: number; y: number };

type ImageAsset = AssetImage;
type AssetGroup = { product: string; count: number; items?: DetailTask[] };

function taskKey(task: DetailTask) {
  return task.id ?? `${task.product}::${task.item}::${task.option ?? ""}::${[...(task.vendors ?? [])].sort().join("|")}::${task.note ?? ""}`;
}

type BrandKey = "amante" | "imbedding" | "serendiment" | "sommier";

const BRANDS: Array<{ key: BrandKey; name: string; image: string }> = [
  { key: "amante", name: "아망떼", image: "/brands/amante.png" },
  { key: "imbedding", name: "아임베딩", image: "/brands/imbedding.png" },
  { key: "serendiment", name: "세렌디먼트", image: "/brands/serendiment.png" },
  { key: "sommier", name: "소미에르", image: "/brands/sommier.png" },
];

function brandFromLocation(): BrandKey {
  if (typeof window === "undefined") return "amante";
  const brandKey = new URLSearchParams(window.location.search).get("brand");
  return BRANDS.some((brand) => brand.key === brandKey) ? brandKey as BrandKey : "amante";
}

function writeBrandToLocation(brandKey: BrandKey) {
  const url = new URL(window.location.href);
  if (brandKey === "amante") url.searchParams.delete("brand");
  else url.searchParams.set("brand", brandKey);
  window.history.replaceState(null, "", url);
}

function subscribeToBrandLocation(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function serverBrandSnapshot(): BrandKey {
  return "amante";
}


async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

function CellCopy({ value, disabled = false }: { value: string; disabled?: boolean }) {
  const hasValue = Boolean(value.trim());
  return <div className={`cell-copy ${disabled ? "is-disabled" : ""}`}><span>{hasValue ? value : ""}</span>{hasValue && <button className="copy-cell-button" type="button" disabled={disabled} aria-disabled={disabled} aria-label="셀 내용 복사" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); if (!disabled) void copyText(value).then(() => window.dispatchEvent(new Event("asset-cell-copied"))); }}><Copy {...iconProps} /></button>}</div>;
}

function DetailPanel({ task, onClose, onEdit, onDuplicate, closing }: { task: DetailTask; onClose: () => void; onEdit: () => void; onDuplicate?: () => void; closing?: boolean }) {
  const [htmlMode, setHtmlMode] = useState<"html" | "url">("html");
  const [htmlPanelMode, setHtmlPanelMode] = useState<"general" | "kurly">("general");
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailPreviewVersionRef = useRef(Date.now());
  const images = task.images ?? [];
  const activeHtml = htmlPanelMode === "general" ? task.html || generateGeneralHtml(images, task.brandKey) : generateKurlyHtml(images, task.brandKey, task.kurlyEnabled !== false);
  const displayedHtmlLinks = htmlMode === "html" ? activeHtml.split("\n").filter(Boolean) : [...activeHtml.matchAll(/<img\s+src=['"]([^'"]+)['"]/g)].map((match) => match[1]);
  useEffect(() => { setHtmlMode("html"); setHtmlPanelMode("general"); }, [task.id, task.item, task.product]);
  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);
  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(""), 1800);
  };
  const copyPanelText = async (value: string) => { await copyText(value); showToast("복사되었습니다."); };
  const openDetailHtmlPreview = () => {
    const previewImages = previewImagesFromHtml(activeHtml);
    if (!previewImages.length) { showToast("미리보기할 이미지가 없습니다."); return; }
    const version = Math.max(Date.now(), detailPreviewVersionRef.current + 1);
    detailPreviewVersionRef.current = version;
    const result = openHtmlPreviewTab(createHtmlPreviewPayload(htmlPanelMode, previewImages, version));
    if (result === "popup-blocked") showToast("팝업이 차단되었습니다. 팝업을 허용해 주세요.");
    else if (result === "storage-unavailable") showToast("새 창 미리보기 데이터를 준비하지 못했습니다.");
  };
  return <aside className={`detail-panel saved-detail-panel${closing ? " is-closing" : ""}`}>
    <div className="detail-tabs"><button className="active">제품 정보</button><span /><button className="edit" onClick={onEdit}>편집</button>{onDuplicate && <button className="edit duplicate" onClick={onDuplicate}>복제</button>}<button className="close" aria-label="상세 패널 닫기" onClick={onClose}><X {...iconProps} /></button></div>
    <div className="detail-body">
      <div className="info-grid">
        <span>제품명</span><b>{task.product}</b><span>품목</span><b>{task.item}</b>
        {task.brandKey === "serendiment" && task.option && <><span>옵션</span><b>{task.option}</b></>}
        <span>링크</span>{task.storeLink ? <a href={task.storeLink} target="_blank" rel="noopener noreferrer">열기</a> : <b />}
        <span>거래처</span><b className="vendor-badges">{(task.vendors ?? []).map((vendor) => <span className={`vendor-badge ${vendorClass(vendor)}`} key={vendor}>{vendor}</span>)}</b>
        <span>참고사항</span><b className="wide">{task.note ?? ""}</b>
      </div>
      <section className="detail-section html-section"><div className="section-title"><div className="html-section-heading"><h3>HTML 링크</h3><span className="html-mode-tabs"><button type="button" className={htmlPanelMode === "general" ? "active" : ""} onClick={() => { setHtmlPanelMode("general"); setHtmlMode("html"); }}>기본</button><button type="button" disabled={task.kurlyEnabled === false} className={htmlPanelMode === "kurly" ? "active" : ""} onClick={() => { setHtmlPanelMode("kurly"); setHtmlMode("html"); }}>컬리용</button></span></div><span className="html-link-actions"><button type="button" className="html-view-toggle" data-tooltip={htmlMode === "html" ? "URL로 전환" : "HTML로 전환"} title={htmlMode === "html" ? "URL로 전환" : "HTML로 전환"} aria-label={htmlMode === "html" ? "URL로 전환" : "HTML로 전환"} onClick={() => setHtmlMode((current) => current === "html" ? "url" : "html")}><ArrowLeftRight {...iconProps} /></button><button type="button" className="copy-action" data-tooltip="현재 내용 복사" title="현재 내용 복사" aria-label="현재 내용 복사" disabled={!activeHtml.trim()} onClick={() => void copyPanelText(displayedHtmlLinks.join("\n"))}><Copy {...iconProps} /></button><button type="button" className="preview-action" data-tooltip="HTML 새 창 미리보기" title="HTML 새 창 미리보기" aria-label="HTML 새 창 미리보기" disabled={!activeHtml.trim()} onClick={openDetailHtmlPreview}><Eye {...iconProps} /></button></span></div><div className="code-box">{displayedHtmlLinks.map((link, index) => <p key={`${htmlPanelMode}-${htmlMode}-${index}-${link}`}>{htmlMode === "url" ? <a href={link} target="_blank" rel="noopener noreferrer">{link}</a> : link}</p>)}</div></section>
      <section className="detail-section paths"><h3>{storageLocationLabel(task.brandKey)} 경로</h3><PathRow label="썸네일" value={task.thumbnailNas} onCopied={showToast} /><PathRow label="상세페이지" value={task.detailNas} onCopied={showToast} /><PathRow label="촬영본" value={task.shootingNas} onCopied={showToast} /></section>
    </div>
    {toastMessage && <div className="detail-copy-toast" role="status">{toastMessage}</div>}
  </aside>;
}

function PathRow({ label, value, onCopied }: { label: string; value: string; onCopied: (message: string) => void }) {
  const hasValue = Boolean(value.trim());
  return <div className="path-row"><label>{label}</label><div>{value}</div><button type="button" disabled={!hasValue} data-tooltip={hasValue ? `${label} 경로 복사` : undefined} title={hasValue ? undefined : "경로가 입력되지 않았습니다."} aria-label={`${label} 경로 복사`} onClick={hasValue ? () => void copyText(value).then(() => onCopied("복사되었습니다.")) : undefined}><Copy className="copy-icon" {...iconProps} /> 복사</button></div>;
}

type TaskDraftValues = { kurlyEnabled: boolean; product: string; item: string; option: string; storeLink: string; note: string; thumbnailNas: string; detailNas: string; shootingNas: string; vendors: string[]; detailHtml: string };

const DEFAULT_BRAND_IMAGE: ImageAsset = {
  id: "default-amante-brand-image",
  name: "amante_brand_image.jpg",
  url: "https://img.amante.co.kr/images/ani_img/amante_brand_image.jpg",
  mimeType: "image/jpeg",
};

function DiscardChangesDialog({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="discard-changes-dialog" aria-labelledby="discard-title" aria-describedby="discard-description"
    onCancel={(event) => { event.preventDefault(); onKeep(); }}>
    <h2 id="discard-title">저장하지 않은 변경사항을 버릴까요?</h2>
    <p id="discard-description">이번에 입력하거나 수정한 내용만 사라집니다. 기존에 저장된 자산은 유지됩니다.</p>
    <div><button type="button" className="modal-action modal-action-secondary" autoFocus onClick={onKeep}>계속 편집</button>
      <button type="button" className="modal-action modal-action-primary" onClick={onDiscard}>변경사항 버리기</button></div>
  </dialog>;
}

function OverwriteTaskDialog({ product, item, option, vendors, note, onCancel, onOverwrite }: { product: string; item: string; option: string; vendors: string[]; note: string; onCancel: () => void; onOverwrite: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="discard-changes-dialog" aria-labelledby="overwrite-title" aria-describedby="overwrite-description"
    onCancel={(event) => { event.preventDefault(); onCancel(); }}>
    <h2 id="overwrite-title">거래처와 참고사항까지 동일한 작업이 이미 있습니다.</h2>
    <p id="overwrite-description"><strong>{product} · {item}{option ? ` · ${option}` : ""}</strong>의 기존 내용을 새 내용으로 덮어쓰시겠습니까?</p>
    <p>거래처: {vendors.length ? vendors.join(", ") : "없음"}</p>
    <p>참고사항: {note.trim() || "없음"}</p>
    <div><button type="button" className="modal-action modal-action-secondary" autoFocus onClick={onCancel}>취소</button>
      <button type="button" className="modal-action modal-action-primary" onClick={onOverwrite}>덮어쓰기</button></div>
  </dialog>;
}

type SaveResult = "saved" | "duplicate" | "failed";

function TaskModal({ step, brandKey, onClose, onNext, onBack, onSave, initialTask, duplicate = false }: { step: 1 | 2; brandKey: BrandKey; onClose: () => void; onNext: () => void; onBack: () => void; onSave: (draft: TaskDraftValues & { images: ImageAsset[] }, overwrite: boolean) => Promise<SaveResult>; initialTask?: DetailTask | null; duplicate?: boolean }) {
  const [images, setImages] = useState<ImageAsset[]>(() => initialTask ? (initialTask.images ?? []).map((image) => ({ ...image })) : brandKey === "amante" ? [{ ...DEFAULT_BRAND_IMAGE }] : []);
  const [draft, setDraft] = useState<TaskDraftValues>(() => ({ kurlyEnabled: initialTask?.kurlyEnabled !== false, product: initialTask?.product ?? "", item: initialTask?.item ?? "", option: initialTask?.option ?? "", storeLink: initialTask?.storeLink ?? "", note: initialTask?.note ?? "", thumbnailNas: initialTask?.thumbnailNas ?? "", detailNas: initialTask?.detailNas ?? "", shootingNas: initialTask?.shootingNas ?? "", vendors: [...(initialTask?.vendors ?? [])], detailHtml: initialTask?.html ?? "" }));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const htmlPreviewVersionRef = useRef(Date.now());
  const [fileDragActive, setFileDragActive] = useState(false);
  const [htmlPreviewError, setHtmlPreviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const modalRootRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLElement>(null);
  const [initialValues] = useState(() => JSON.stringify({ draft, images }));
  const [initialDuplicateContent] = useState(() => duplicate ? duplicateTaskContentKey({ ...draft, images }) : "");
  const dirty = useMemo(() => JSON.stringify({ draft, images }) !== initialValues, [draft, images, initialValues]);
  const requestClose = () => { if (!savingRef.current) { if (dirty) setConfirmDiscard(true); else onClose(); } };
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFrame = requestAnimationFrame(() => {
      modalRef.current?.querySelector<HTMLInputElement>('[data-field="제품명"] input')?.focus();
    });
    return () => {
      cancelAnimationFrame(focusFrame);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  const handleModalKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // The sensor handles Escape while sorting; don't also close the modal.
    if (event.key === "Escape" && modalRef.current?.querySelector('.image-list[data-sorting="true"]')) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (confirmOverwrite) setConfirmOverwrite(false);
      else if (confirmDiscard) setConfirmDiscard(false);
      else requestClose();
      return;
    }
    if (event.key !== "Tab") return;

    const focusScope = modalRootRef.current?.querySelector<HTMLElement>("dialog[open]") ?? modalRef.current;
    const focusable = Array.from(focusScope?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])
      .filter((element) => element.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      focusScope?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  useEffect(() => {
    if (!dirty && !saving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);
  // This version is only used for <img> elements in this editor. It is never
  // included in the generated HTML that is saved, displayed, or copied.
  const [previewVersion, setPreviewVersion] = useState(() => Date.now());
  const generatedHtml = useMemo(() => generateGeneralHtml(images, brandKey), [images, brandKey]);
  // Preserve legacy stored HTML until the user actually changes the image list.
  const [preserveStoredHtml, setPreserveStoredHtml] = useState(duplicate || Boolean(initialTask?.html));
  const generalHtml = preserveStoredHtml ? draft.detailHtml : generatedHtml;
  const duplicateUnchanged = useMemo(() => duplicate && duplicateTaskContentKey({ ...draft, detailHtml: generalHtml, images }) === initialDuplicateContent, [duplicate, draft, generalHtml, images, initialDuplicateContent]);
  const generalImages = useMemo(() => imagesForHtmlTarget(images, "general"), [images]);
  const kurlyImages = useMemo(() => draft.kurlyEnabled ? imagesForHtmlTarget(images, "kurly") : [], [images, draft.kurlyEnabled]);
  const openHtmlPreview = (mode: HtmlPreviewMode) => {
    const version = Math.max(Date.now(), htmlPreviewVersionRef.current + 1);
    htmlPreviewVersionRef.current = version;
    const previewImages = mode === "general" ? generalImages : kurlyImages;
    const result = openHtmlPreviewTab(createHtmlPreviewPayload(mode, previewImages, version));
    setHtmlPreviewError(result === "popup-blocked" ? "팝업이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요." : result === "storage-unavailable" ? "새 창 미리보기 데이터를 준비하지 못했습니다." : "");
  };
  const refreshImagePreviews = () => setPreviewVersion((current) => current + 1);
  const sortImages = (items: ImageAsset[]) => [...items].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: "base" }));
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const next = Array.from(files).map((file) => ({ id: crypto.randomUUID(), name: file.name, url: URL.createObjectURL(file), mimeType: file.type || "image/*", size: file.size, htmlTarget: "common" as const }));
    const batch = next.length > 1 ? sortImages(next) : next;
    setImages((current) => [...current, ...batch]);
    setPreserveStoredHtml(false);
    refreshImagePreviews();
  };
  const removeImage = (id: string) => { setImages((current) => current.filter((image) => image.id !== id)); setPreserveStoredHtml(false); refreshImagePreviews(); };
  const changeImageTarget = (id: string, htmlTarget: ImageHtmlTarget) => {
    const image = images.find((entry) => entry.id === id);
    if (!image || getImageHtmlTarget(image) === htmlTarget) return;
    setPreserveStoredHtml(false);
    setImages((current) => current.map((entry) => entry.id === id ? { ...entry, htmlTarget, excludeFromKurly: htmlTarget === "general" } : entry));
    refreshImagePreviews();
  };
  const toggleVendor = (vendor: string) => setDraft((current) => ({ ...current, vendors: current.vendors.includes(vendor) ? current.vendors.filter((item) => item !== vendor) : [...current.vendors, vendor] }));
  const moveImage = (fromId: string, toId: string) => {
    const next = reorderByTarget(images, fromId, toId);
    if (next === images) return;
    setPreserveStoredHtml(false);
    setImages((current) => reorderByTarget(current, fromId, toId));
  };
  const saveTask = async (overwrite = false) => {
    if (savingRef.current || duplicateUnchanged) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const result = await onSave({ ...draft, detailHtml: generalHtml, images }, duplicate ? false : overwrite);
      if (result === "saved") onClose();
      else if (result === "duplicate") {
        if (duplicate) setSaveError(DUPLICATE_TASK_MESSAGE);
        else setConfirmOverwrite(true);
      }
      else setSaveError("저장하지 못했습니다. 입력 내용은 유지되어 있으니 다시 시도해 주세요.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "저장하지 못했습니다. 다시 시도해 주세요.");
    } finally { savingRef.current = false; setSaving(false); }
  };
  return <div ref={modalRootRef} className="modal-backdrop" role="presentation" onKeyDown={handleModalKeyDown}><section ref={modalRef} className={`modal ${step === 1 ? "compact" : "wide"} brand-${brandKey}${duplicate ? " is-duplicate" : ""}`} role="dialog" aria-modal="true" aria-label={duplicate ? "작업 복제" : "새 작업 생성"} tabIndex={-1}>
    <header><h2><Plus {...iconProps} /> {duplicate ? "작업 복제" : initialTask ? "작업 편집" : "새 작업 생성"}</h2><div className="modal-actions">{step === 2 && <button type="button" className="modal-action modal-action-secondary modal-action-back" aria-label="기본 정보로 돌아가기" title="기본 정보로 돌아가기" disabled={saving} onClick={() => { if (savingRef.current) return; onBack(); requestAnimationFrame(() => modalRef.current?.querySelector<HTMLInputElement>('[data-field="제품명"] input')?.focus()); }}><ArrowLeft {...iconProps} /></button>}<button className="modal-action modal-action-secondary" disabled={saving} onClick={requestClose}>취소 <X {...iconProps} /></button>{step === 1 ? <><button className="modal-action modal-action-secondary" disabled={saving} onClick={onNext}>{initialTask ? "HTML 편집" : "HTML 생성"} <ArrowRight {...iconProps} /></button>{initialTask && <button className="modal-action modal-action-primary" disabled={saving || duplicateUnchanged} data-unchanged={duplicateUnchanged || undefined} title={duplicateUnchanged ? "원본과 내용이 같습니다. 내용을 변경한 뒤 저장해 주세요." : undefined} onClick={() => void saveTask()}>{saving ? "저장 중..." : duplicate ? "새 작업으로 저장" : "저장"} <Check {...iconProps} /></button>}</> : <button className="modal-action modal-action-primary" disabled={saving || duplicateUnchanged} data-unchanged={duplicateUnchanged || undefined} title={duplicateUnchanged ? "원본과 내용이 같습니다. 내용을 변경한 뒤 저장해 주세요." : undefined} onClick={() => void saveTask()}>{saving ? "저장 중..." : duplicate ? "새 작업으로 저장" : "저장"} <Check {...iconProps} /></button>}</div></header>
    {duplicate && saveError && <div className="duplicate-save-error" role="alert">{saveError}</div>}
    {step === 1 ? <div className="step-one">
      <section><h3>기본 정보 입력</h3><Field label="제품명" value={draft.product} onChange={(value) => setDraft((current) => ({ ...current, product: value }))} /><ItemSelectField brandKey={brandKey} value={draft.item} onChange={(value) => setDraft((current) => ({ ...current, item: value }))} /><Field label="옵션" placeholder="색상, 구성 등을 입력하세요" value={draft.option} onChange={(value) => setDraft((current) => ({ ...current, option: value }))} /><Field label="자사몰 링크" value={draft.storeLink} onChange={(value) => setDraft((current) => ({ ...current, storeLink: value }))} /><div className="vendor-field"><label>거래처</label><div>{VENDOR_OPTIONS.map((vendor) => { const selected = draft.vendors.includes(vendor); return <button key={vendor} type="button" className={`${vendorClass(vendor)}${selected ? " active" : ""}`} aria-pressed={selected} onClick={() => toggleVendor(vendor)}>{vendor}</button>; })}</div></div><Field label="참고사항" value={draft.note} onChange={(value) => setDraft((current) => ({ ...current, note: value }))} /></section>
      <section className="nas-form"><h3>{storageLocationLabel(brandKey)} 경로 입력</h3><TextArea label={`썸네일 ${storageLocationLabel(brandKey)} 경로`} value={draft.thumbnailNas} onChange={(value) => setDraft((current) => ({ ...current, thumbnailNas: value }))} /><TextArea label={`상세페이지 ${storageLocationLabel(brandKey)} 경로`} value={draft.detailNas} onChange={(value) => setDraft((current) => ({ ...current, detailNas: value }))} /><TextArea label={`촬영본 ${storageLocationLabel(brandKey)} 경로`} value={draft.shootingNas} onChange={(value) => setDraft((current) => ({ ...current, shootingNas: value }))} /></section>
    </div> : <div className="step-two">
      <section className="upload-side" onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setFileDragActive(true); } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFileDragActive(false); }} onDrop={(event) => { if (event.dataTransfer.files.length) { event.preventDefault(); addFiles(event.dataTransfer.files); setFileDragActive(false); } }}><h3><i>1</i> 이미지 업로드</h3><label>이미지 목록</label><input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*" multiple onChange={(event) => { addFiles(event.target.files); event.currentTarget.value = ""; }} /><button className={`dropzone ${fileDragActive ? "drag-active" : ""}`} type="button" onClick={() => fileInputRef.current?.click()}><ImagePlus {...iconProps} /><strong>{fileDragActive ? "여기에 놓아 업로드" : "이미지 업로드 영역"}</strong><span>이미지 파일을 선택하거나 끌어다 놓으세요.</span></button><SortableImageList images={images} previewVersion={previewVersion} onMove={moveImage} onRemove={removeImage} onTargetChange={changeImageTarget} /></section>
      <section className="preview-side"><h3><i>2</i> 이미지 미리보기</h3>{htmlPreviewError && <p className="preview-window-error" role="alert">{htmlPreviewError}</p>}<div className="preview-grid"><div className="preview-box"><div className="preview-box-title"><span>HTML 미리보기</span><button type="button" title="HTML 새 창 미리보기" aria-label="HTML 새 창 미리보기" onClick={() => openHtmlPreview("general")}><Eye {...iconProps} />새 창 미리보기</button></div><div className="preview-canvas"><div className="preview-strip">{generalImages.map((image) => <div className="preview-placeholder" key={image.id}><img src={withPreviewImageVersion(image.url, previewVersion)} alt={image.name} /></div>)}</div>{generalImages.length === 0 && <div className="preview-empty">표시할 이미지가 없습니다.</div>}</div></div><div className={`preview-box kurly-preview-box${draft.kurlyEnabled ? "" : " is-disabled"}`}><div className="preview-box-title"><label className="kurly-preview-toggle"><input type="checkbox" checked={draft.kurlyEnabled} onChange={(event) => setDraft((current) => ({ ...current, kurlyEnabled: event.target.checked }))} />컬리 HTML 미리보기</label><button type="button" title="HTML 새 창 미리보기" aria-label="HTML 새 창 미리보기" disabled={!draft.kurlyEnabled} onClick={() => openHtmlPreview("kurly")}><Eye {...iconProps} />새 창 미리보기</button></div><div className="preview-canvas"><div className="preview-strip">{kurlyImages.map((image) => <div className="preview-placeholder" key={image.id}><img src={withPreviewImageVersion(image.url, previewVersion)} alt={image.name} /></div>)}</div>{kurlyImages.length === 0 && <div className="preview-empty" role="status">{draft.kurlyEnabled ? "표시할 이미지가 없습니다." : "컬리용 HTML 생성 안 함"}</div>}</div></div></div></section>
      <HtmlCodeDrawer generalHtml={generalHtml} kurlyHtml={generateKurlyHtml(images, brandKey, draft.kurlyEnabled)} kurlyEnabled={draft.kurlyEnabled}
        onCopy={copyText} />
    </div>}
    {!duplicate && saveError && <div className="modal-save-error" role="alert">{saveError}</div>}
  </section>{confirmDiscard && <DiscardChangesDialog onKeep={() => setConfirmDiscard(false)} onDiscard={onClose} />}
    {!duplicate && confirmOverwrite && <OverwriteTaskDialog product={draft.product || "새 작업"} item={draft.item || "미분류"} option={draft.option} vendors={draft.vendors} note={draft.note} onCancel={() => setConfirmOverwrite(false)} onOverwrite={() => { setConfirmOverwrite(false); void saveTask(true); }} />}</div>;
}

function Field({ label, placeholder, select, value, onChange }: { label: string; placeholder?: string; select?: boolean; value?: string; onChange?: (value: string) => void }) {
  return <label className="field" data-field={label}><span>{label}</span><div><input value={value} onChange={(event) => onChange?.(event.target.value)} placeholder={placeholder} />{select && <ChevronDown {...iconProps} />}</div></label>;
}
function TextArea({ label, value, onChange }: { label: string; value?: string; onChange?: (value: string) => void }) { return <label className="field"><span>{label}</span><textarea value={value} onChange={(event) => onChange?.(event.target.value)} /></label>; }

type ItemGroup = { label: string; items: string[] };

const AMANTE_IMBEDDING_ITEM_GROUPS: ItemGroup[] = [
  { label: "이불", items: ["차렵이불", "홑겹이불커버", "누빔이불커버", "냉감 여름이불", "냉감 홑이불", "극세사 차렵이불", "간절기 차렵이불", "자가발열 차렵이불"] },
  { label: "베개커버", items: ["2겹 베개커버", "자루 베개커버", "가로형 자루 베개커버", "밴딩 베개커버"] },
  { label: "패드/매트커버", items: ["침대패드", "냉감 침대패드", "극세사 침대패드", "스냅 침대패드+매트커버", "홑겹 매트커버", "누빔 매트커버", "올인원 매트커버", "방수 매트커버"] },
  { label: "기타", items: ["토퍼", "소파패드", "프릴 소파패드", "바디필로우", "베개솜", "이불솜", "커튼", "담요", "패딩담요", "냉감 토퍼", "이불 겸 패드"] },
];

const AMANTE_ITEM_GROUPS: ItemGroup[] = AMANTE_IMBEDDING_ITEM_GROUPS.map((group) => ({
  ...group,
  items: group.items.flatMap((item) => item === "극세사 침대패드" ? [item, "자가발열 침대패드"] : [item]),
}));

const SERENDIMENT_ITEM_GROUPS: ItemGroup[] = [
  { label: "이불", items: ["차렵이불", "이불커버", "홑겹이불커버", "누빔이불커버", "냉감 여름이불", "냉감 홑이불", "극세사 차렵이불", "간절기 차렵이불", "자가발열 차렵이불", "고밀도 순면 베딩"] },
  { label: "베개커버", items: ["베개커버", "2겹 베개커버", "자루 베개커버", "가로형 자루 베개커버", "밴딩 베개커버"] },
  { label: "패드/매트커버", items: ["침대패드", "냉감 침대패드", "극세사 침대패드", "홑겹매트커버", "누빔매트커버", "방수 매트커버"] },
  { label: "타월", items: ["순면 데일리 타월", "면모달 데일리 타월", "면모달 핸드타월"] },
  { label: "러그/발매트", items: ["러그", "자카드 발매트", "규조토 발매트"] },
  { label: "기타", items: ["파자마", "룸슈즈", "토퍼", "소파패드", "바디필로우", "베개솜", "이불솜", "커튼", "냉감 토퍼", "이불 겸 패드"] },
];

const SOMMIER_ITEM_GROUPS: ItemGroup[] = [
  { label: "이불", items: ["차렵이불", "홑겹이불커버", "누빔이불커버", "냉감 여름이불", "냉감 홑이불", "극세사 차렵이불", "간절기 차렵이불", "자가발열 차렵이불"] },
  { label: "베개커버", items: ["2겹 베개커버", "자루 베개커버", "가로형 자루 베개커버", "밴딩 베개커버"] },
  { label: "패드/매트커버", items: ["침대패드", "냉감 침대패드", "극세사 침대패드", "홑겹매트커버", "누빔매트커버", "방수 매트커버"] },
  { label: "기타", items: ["토퍼", "소파패드", "바디필로우", "베개솜", "이불솜", "커튼", "냉감 토퍼", "이불 겸 패드"] },
];

const ITEM_GROUPS_BY_BRAND: Record<BrandKey, ItemGroup[]> = {
  amante: AMANTE_ITEM_GROUPS,
  imbedding: AMANTE_IMBEDDING_ITEM_GROUPS,
  serendiment: SERENDIMENT_ITEM_GROUPS,
  sommier: SOMMIER_ITEM_GROUPS,
};

function itemGroupsForBrand(brandKey: BrandKey) {
  return ITEM_GROUPS_BY_BRAND[brandKey];
}

function sortTasksByItemOrder(tasks: DetailTask[], brandKey: BrandKey) {
  if (brandKey === "serendiment") {
    return [...tasks].sort((left, right) => {
      const itemComparison = left.item.localeCompare(right.item, "ko-KR", { numeric: true, sensitivity: "base" });
      if (itemComparison !== 0) return itemComparison;
      return (left.option ?? "").localeCompare(right.option ?? "", "ko-KR", { numeric: true, sensitivity: "base" });
    });
  }

  const itemOrder = new Map<string, number>(itemGroupsForBrand(brandKey).flatMap((group) => group.items).map((item, index) => [item, index]));
  return [...tasks].sort((left, right) => {
    const leftOrder = itemOrder.get(left.item);
    const rightOrder = itemOrder.get(right.item);
    if (leftOrder !== undefined && rightOrder !== undefined) return leftOrder - rightOrder;
    if (leftOrder !== undefined) return -1;
    if (rightOrder !== undefined) return 1;
    return left.item.localeCompare(right.item, "ko-KR");
  });
}

function matchesItem(value: string, query: string) {
  return matchesSearchText(value, query, true);
}

function ItemSelectField({ brandKey, value, onChange }: { brandKey: BrandKey; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const filteredGroups = useMemo(() => itemGroupsForBrand(brandKey).map((group) => ({ ...group, items: group.items.filter((item) => matchesItem(item, value)) })).filter((group) => group.items.length > 0), [brandKey, value]);
  const filteredItems = useMemo(() => filteredGroups.flatMap((group) => group.items), [filteredGroups]);
  const selectItem = (item: string) => {
    onChange(item);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };
  useEffect(() => {
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !fieldRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  useEffect(() => {
    if (!open) return;
    const selectedIndex = filteredItems.findIndex((item) => item === value);
    setActiveIndex(selectedIndex);
  }, [filteredItems, open, value]);
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    listboxRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${listboxId}-option-${activeIndex}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listboxId, open]);
  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      setActiveIndex((current) => {
        if (!filteredItems.length) return -1;
        if (!open || current < 0) return direction > 0 ? 0 : filteredItems.length - 1;
        return (current + direction + filteredItems.length) % filteredItems.length;
      });
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0) {
      const activeItem = filteredItems[activeIndex];
      if (activeItem) {
        event.preventDefault();
        selectItem(activeItem);
      }
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "Tab") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };
  return <label className="field item-select-field"><span>품목</span><div ref={fieldRef} className="item-select-control"><Search className="field-search" {...iconProps} /><input ref={inputRef} role="combobox" value={value} onFocus={() => setOpen(true)} onKeyDown={handleInputKeyDown} onChange={(event) => { onChange(event.target.value); setOpen(true); }} placeholder="품목명을 검색하거나 선택하세요" aria-label="품목 검색" aria-autocomplete="list" aria-haspopup="listbox" aria-controls={listboxId} aria-expanded={open} aria-activedescendant={open && activeIndex >= 0 && activeIndex < filteredItems.length ? `${listboxId}-option-${activeIndex}` : undefined} /><ChevronDown {...iconProps} />{open && <div ref={listboxRef} id={listboxId} className="item-select-menu" role="listbox" aria-label="품목 선택">{filteredGroups.length ? filteredGroups.map((group, groupIndex) => <div className="item-select-group" role="group" aria-labelledby={`${listboxId}-group-${groupIndex}`} key={group.label}><div id={`${listboxId}-group-${groupIndex}`} className="item-select-group-label">[{group.label}]</div>{group.items.map((item) => { const itemIndex = filteredItems.indexOf(item); return <button id={`${listboxId}-option-${itemIndex}`} className={activeIndex === itemIndex ? "is-active" : ""} type="button" tabIndex={-1} key={item} role="option" aria-selected={value === item} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveIndex(itemIndex)} onClick={() => selectItem(item)}>{item}</button>; })}</div>) : <span role="status">검색 결과가 없습니다.</span>}</div>}</div></label>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<DetailTask | null>(null);
  const [detailClosing, setDetailClosing] = useState(false);
  const detailCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [modal, setModal] = useState<1 | 2 | null>(null);
  const [dataGroups, setDataGroups] = useState<AssetGroup[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [editingTask, setEditingTask] = useState<DetailTask | null>(null);
  const [duplicateTask, setDuplicateTask] = useState<DetailTask | null>(null);
  const selectedBrand = useSyncExternalStore(subscribeToBrandLocation, brandFromLocation, serverBrandSnapshot);
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [shareMode, setShareMode] = useState(false);
  const [shareSelection, setShareSelection] = useState<Set<string>>(() => new Set());
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const shareCopyButtonRef = useRef<HTMLButtonElement>(null);
  const shareRequestRef = useRef(false);
  const shareContextRef = useRef(0);
  const preparedShareRef = useRef<{ selectionKey: string; url: string } | null>(null);
  const [sharePopoverUrl, setSharePopoverUrl] = useState<string | null>(null);
  const [tableToast, setTableToast] = useState("");
  const tableToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTablePreviewNotice = (message: string) => {
    setTableToast(message);
    if (tableToastTimerRef.current) clearTimeout(tableToastTimerRef.current);
    tableToastTimerRef.current = setTimeout(() => setTableToast(""), 3600);
  };
  const [rowContextMenu, setRowContextMenu] = useState<RowContextMenu | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DetailTask | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const activeBrand = BRANDS.find((brand) => brand.key === selectedBrand) ?? BRANDS[0];
  const allTasks = useMemo(() => dataGroups.flatMap((group) => group.items ?? []), [dataGroups]);
  const selectedShareTasks = useMemo(() => allTasks.filter((task) => shareSelection.has(taskKey(task))), [allTasks, shareSelection]);
  const searchActive = Boolean(normalizeSearch(query));
  const shownGroups = useMemo(() => {
    if (!normalizeSearch(query)) return dataGroups;
    return dataGroups.flatMap((group) => {
      const items = (group.items ?? []).filter((item) => matchesTaskSearch(item, query, group.product));
      return items.length ? [{ ...group, items, count: items.length }] : [];
    });
  }, [dataGroups, query]);
  const shownTaskCount = shownGroups.reduce((total, group) => total + (group.items?.length ?? 0), 0);
  const openDetail = (task: DetailTask) => {
    if (detailCloseTimerRef.current) clearTimeout(detailCloseTimerRef.current);
    detailCloseTimerRef.current = null;
    setDetailClosing(false);
    setSelected(task);
  };
  const closeDetail = () => {
    if (!selected || detailClosing) return;
    setDetailClosing(true);
    detailCloseTimerRef.current = setTimeout(() => {
      setSelected(null);
      setDetailClosing(false);
      detailCloseTimerRef.current = null;
    }, 180);
  };
  useEffect(() => {
    document.body.dataset.brand = selectedBrand;
    return () => { delete document.body.dataset.brand; };
  }, [selectedBrand]);
  useEffect(() => () => { if (detailCloseTimerRef.current) clearTimeout(detailCloseTimerRef.current); }, []);
  useEffect(() => {
    const showToast = () => {
      setTableToast("복사되었습니다.");
      if (tableToastTimerRef.current) clearTimeout(tableToastTimerRef.current);
      tableToastTimerRef.current = setTimeout(() => setTableToast(""), 1800);
    };
    window.addEventListener("asset-cell-copied", showToast);
    return () => {
      window.removeEventListener("asset-cell-copied", showToast);
      if (tableToastTimerRef.current) clearTimeout(tableToastTimerRef.current);
    };
  }, []);
  useEffect(() => {
    const open = (event: Event) => {
      const detail = (event as CustomEvent<RowContextMenu>).detail;
      if (detail) setRowContextMenu({ task: detail.task, x: Math.min(detail.x, window.innerWidth - 136), y: Math.min(detail.y, window.innerHeight - 52) });
    };
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".row-context-menu")) return;
      setRowContextMenu(null);
    };
    window.addEventListener("asset-row-context-menu", open);
    document.addEventListener("pointerdown", dismiss);
    return () => { window.removeEventListener("asset-row-context-menu", open); document.removeEventListener("pointerdown", dismiss); };
  }, []);
  const clearPreparedShare = () => { shareContextRef.current++; preparedShareRef.current = null; setSharePopoverUrl(null); };
  const resetForBrand = () => { clearPreparedShare(); setBrandMenuOpen(false); setSelected(null); setQuery(""); setDataGroups([]); setLoadState("loading"); setShareMode(false); setShareSelection(new Set()); setShareMessage(""); };
  const changeBrand = (brandKey: BrandKey) => {
    if (brandKey === selectedBrand) { setBrandMenuOpen(false); return; }
    writeBrandToLocation(brandKey); resetForBrand(); window.dispatchEvent(new PopStateEvent("popstate"));
  };
  const enterShareMode = () => { clearPreparedShare(); setSelected(null); setBrandMenuOpen(false); setShareMode(true); setShareSelection(new Set()); setShareMessage(""); };
  const handleTaskSelect = (task: DetailTask) => { if (selected && taskKey(selected) === taskKey(task)) closeDetail(); else openDetail(task); };
  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleteBusy(true);
    try {
      const response = await fetch(`/api/tasks?id=${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("행을 삭제하지 못했습니다.");
      const deletedKey = taskKey(deleteTarget);
      setDataGroups((current) => current.map((group) => {
        const items = (group.items ?? []).filter((task) => taskKey(task) !== deletedKey);
        return { ...group, count: items.length, items };
      }).filter((group) => Boolean(group.items?.length)));
      if (selected && taskKey(selected) === deletedKey) setSelected(null);
      setShareSelection((current) => { const next = new Set(current); next.delete(deletedKey); return next; });
      setDeleteTarget(null);
      setShareMessage("행이 삭제되었습니다.");
    } catch (error) {
      setShareMessage(error instanceof Error ? error.message : "행을 삭제하지 못했습니다.");
    } finally {
      setDeleteBusy(false);
    }
  };
  const toggleShareTask = (task: DetailTask) => { if (shareRequestRef.current) return; clearPreparedShare(); const id = taskKey(task); setShareSelection((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; }); };
  const finishShareMode = () => { clearPreparedShare(); setShareMode(false); setShareSelection(new Set()); setShareMessage(""); setSelected(null); };
  const shareCopySucceeded = () => { finishShareMode(); setShareMessage("공유 링크가 복사되었습니다."); };
  const createShareLink = async () => {
    if (!shareSelection.size || shareRequestRef.current) return;
    shareRequestRef.current = true;
    const context = shareContextRef.current;
    const selectionKey = `${selectedBrand}:${JSON.stringify([...shareSelection].sort())}`;
    setShareBusy(true); setShareMessage(""); setSharePopoverUrl(null);
    try {
      let shareUrl = preparedShareRef.current?.selectionKey === selectionKey ? preparedShareRef.current.url : null;
      if (!shareUrl) {
        const selectedTasks = allTasks.filter((task) => shareSelection.has(taskKey(task)));
        const response = await fetch("/api/shares", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tasks: selectedTasks }) });
        if (!response.ok) throw new Error("공유 링크를 만들지 못했습니다.");
        const payload = await response.json() as { shareUrl?: string };
        if (!payload.shareUrl) throw new Error("공유 링크가 없습니다.");
        if (context !== shareContextRef.current) return;
        shareUrl = new URL(payload.shareUrl, window.location.origin).toString();
        preparedShareRef.current = { selectionKey, url: shareUrl };
      }
      const copied = await copyToClipboard(shareUrl);
      if (context !== shareContextRef.current) return;
      if (copied) shareCopySucceeded();
      else setSharePopoverUrl(shareUrl);
    } catch (error) {
      if (context === shareContextRef.current) setShareMessage(error instanceof Error ? error.message : "공유 링크를 만들지 못했습니다.");
    } finally { shareRequestRef.current = false; setShareBusy(false); }
  };
  useEffect(() => { resetForBrand(); }, [selectedBrand]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoadState("loading");
    fetch(`/api/tasks?brandKey=${selectedBrand}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("목록 조회 실패");
        return response.json();
      })
      .then((payload: { tasks?: Array<{ id: string; brandKey: BrandKey; productName: string; itemName: string; optionName?: string; detailHtml?: string; images?: ImageAsset[]; storeLink?: string; vendors?: string[]; note?: string; thumbnailNas: string; detailNas: string; shootingNas?: string; kurlyEnabled?: boolean }> }) => {
      if (cancelled) return;
      if (!Array.isArray(payload.tasks)) throw new Error("잘못된 목록 응답");
      const tasks = payload.tasks.filter((task) => task.brandKey === selectedBrand);
      const grouped = new Map<string, DetailTask[]>();
      tasks.forEach((task) => { const item: DetailTask = { id: task.id, brandKey: task.brandKey, product: task.productName, item: task.itemName, option: task.optionName ?? "", html: task.detailHtml || generateGeneralHtml(task.images ?? [], task.brandKey), storeLink: task.storeLink, vendors: task.vendors, note: task.note, images: task.images, thumbnailNas: task.thumbnailNas, detailNas: task.detailNas, shootingNas: task.shootingNas ?? "", kurlyEnabled: task.kurlyEnabled !== false }; const groupLabel = productGroupLabel(item.product, item.brandKey); const entries = grouped.get(groupLabel) ?? []; entries.push(item); grouped.set(groupLabel, entries); });
      if (!cancelled) {
        setDataGroups([...grouped.entries()]
          .map(([product, items]) => ({ product, count: items.length, items: sortTasksByItemOrder(items, selectedBrand) }))
          .sort((left, right) => left.product.localeCompare(right.product, "ko-KR")));
        setLoadState("ready");
      }
    }).catch(() => {
      if (!cancelled) { setDataGroups([]); setLoadState("error"); }
    }).finally(() => clearTimeout(timeout));
    return () => { cancelled = true; clearTimeout(timeout); controller.abort(); };
  }, [selectedBrand, reloadKey]);
  useEffect(() => {
    if (!selected) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest("tr, .detail-panel, .app-header, .modal-backdrop, .feature-guide-root")) closeDetail();
    };
    document.addEventListener("pointerdown", closeOnOutside, true);
    return () => document.removeEventListener("pointerdown", closeOnOutside, true);
  }, [selected]);
  const showOptionColumn = selectedBrand === "serendiment";
  const tableColumnCount = showOptionColumn ? 9 : 8;
  return <main className={`ta-preview ${modal ? "modal-open " : ""}brand-${selectedBrand}`.trim()}>
    <header className="app-header"><div className="brand-heading"><div className={`brand-switcher ${brandMenuOpen && !modal ? "is-open" : ""}`}><button className={`brand-avatar ${selectedBrand}`} aria-label={`${activeBrand.name} 브랜드 변경`} aria-expanded={brandMenuOpen && !modal} onClick={() => setBrandMenuOpen((current) => !current)}><img src={activeBrand.image} alt="" /><span className="brand-chevron"><ChevronDown {...iconProps} /></span></button>{brandMenuOpen && !modal && <div className="brand-menu">{BRANDS.map((brand) => <button key={brand.key} className={brand.key === selectedBrand ? "active" : ""} onMouseDown={(event) => { event.preventDefault(); changeBrand(brand.key); }} onClick={() => changeBrand(brand.key)}><span className={`brand-option-avatar ${brand.key}`}><img src={brand.image} alt="" /></span><b>{brand.name}</b></button>)}</div>}</div><div className="app-title"><h1>Detail Page Asset Manager</h1><p>상세페이지 URL과 {storageLocationLabel(selectedBrand)} 경로를 한 곳에서 관리하세요.</p></div></div><div className="actions"><label className="search"><Search {...iconProps} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="제품 검색" aria-label="검색" /></label><button className="new-task" aria-label="새 작업 등록" onClick={() => { setBrandMenuOpen(false); setEditingTask(null); setDuplicateTask(null); setSelected(null); setShareMode(false); setShareSelection(new Set()); setModal(1); }}><Plus {...iconProps} /><b>새 작업 등록</b></button></div></header>
    <div className={`workspace ${selected ? "with-detail" : ""}`}><section className={`table-shell${showOptionColumn ? " has-option-column" : ""}`} onClick={(event) => { const target = event.target as HTMLElement; if (selected && !shareMode && !target.closest("tr,button,a")) closeDetail(); }}><div className="table-header"><table><colgroup><col className="c-name"/><col className="c-type"/>{showOptionColumn && <col className="c-option"/>}<col className="c-link"/><col className="c-html"/><col className="c-nas"/><col className="c-nas"/><col className="c-nas"/><col className="c-note"/></colgroup><thead><tr><th>제품명</th><th>품목</th>{showOptionColumn && <th>옵션</th>}<th>링크</th><th className="html-column">HTML / URL</th><th className="nas-column"><span className="table-header-label-full">{`썸네일 ${storageLocationLabel(selectedBrand)}`}</span><span className="table-header-label-compact">썸네일</span></th><th className="nas-column"><span className="table-header-label-full">{`상세페이지 ${storageLocationLabel(selectedBrand)}`}</span><span className="table-header-label-compact">상세페이지</span></th><th className="nas-column"><span className="table-header-label-full">{`촬영본 ${storageLocationLabel(selectedBrand)}`}</span><span className="table-header-label-compact">촬영본</span></th><th>참고사항</th></tr></thead></table></div><div className="table-scroll"><table><colgroup><col className="c-name"/><col className="c-type"/>{showOptionColumn && <col className="c-option"/>}<col className="c-link"/><col className="c-html"/><col className="c-nas"/><col className="c-nas"/><col className="c-nas"/><col className="c-note"/></colgroup><tbody>{loadState !== "ready" || shownGroups.length === 0 ? <tr><td colSpan={tableColumnCount}><div className="table-state" role={loadState === "error" ? "alert" : "status"}>
      <strong>{loadState === "loading" ? "자산 목록을 불러오고 있습니다." : loadState === "error" ? "자산 목록을 불러오지 못했습니다." : searchActive ? "검색 결과가 없습니다." : `${activeBrand.name}에 등록된 자산이 없습니다.`}</strong>
      <p>{loadState === "loading" ? "잠시만 기다려 주세요." : loadState === "error" ? "네트워크 연결을 확인한 뒤 다시 시도해 주세요." : searchActive ? `제품명, 품목, 옵션, ${storageLocationLabel(selectedBrand)} 경로 또는 HTML·링크로 다시 검색해 보세요.` : "새 작업 등록 버튼으로 첫 자산을 추가해 주세요."}</p>
      {loadState === "error" && <button type="button" onClick={() => setReloadKey((current) => current + 1)}>다시 시도</button>}
      {loadState === "ready" && searchActive && <button type="button" onClick={() => setQuery("")}>검색 초기화</button>}
    </div></td></tr> : shownGroups.map((group, index) => <GroupRows group={group} key={`${selectedBrand}:${group.product}:${searchActive}`} initiallyExpanded={searchActive} showOptionColumn={showOptionColumn} onSelect={handleTaskSelect} onNotice={showTablePreviewNotice} shareMode={shareMode} selectedIds={shareSelection} onToggleShare={toggleShareTask} tone={index % 2} />)}</tbody></table></div><footer className={shareMode ? `share-mode-footer${shareSelection.size ? " has-share-selection" : ""}${shareMessage ? " has-share-message" : ""}` : undefined}>{shareMode ? <><div className="share-selection-hint"><span>자산 행을 선택하세요</span><b>{shareSelection.size}개 선택됨</b></div>{selectedShareTasks.length > 0 && <div className="share-selected-items" aria-label="선택된 품목" aria-live="polite">{selectedShareTasks.map((task) => { const label = `${task.product} · ${task.item}${task.option ? ` · ${task.option}` : ""}`; return <button type="button" className="share-selected-chip" key={taskKey(task)} title={`${label} 선택 해제`} aria-label={`${label} 선택 해제`} disabled={shareBusy} onClick={() => toggleShareTask(task)}><span>{label}</span><X {...iconProps} /></button>; })}</div>}</> : <span className="table-summary" role="status">{loadState === "loading" ? "불러오는 중…" : loadState === "error" ? "목록 조회 실패" : searchActive ? `검색 결과: 제품 ${shownGroups.length}개 · 품목 ${shownTaskCount}개 / 전체 품목 ${allTasks.length}개` : `제품 ${dataGroups.length}개 · 품목 ${allTasks.length}개`}</span>}{shareMessage && <span className="share-message" role="status">{shareMessage}</span>}{shareMode ? <div className="share-actions"><button type="button" className="share-cancel" disabled={shareBusy} onClick={finishShareMode}>취소</button><button type="button" className="share-copy-button" ref={shareCopyButtonRef} aria-haspopup="dialog" aria-expanded={sharePopoverUrl !== null} disabled={shareBusy || shareSelection.size === 0} onClick={() => void createShareLink()}><Share2 {...iconProps} /><span>{shareBusy ? "링크 생성 중..." : "링크 복사"}</span></button></div> : <button type="button" className="share-button" ref={shareCopyButtonRef} disabled={shareBusy || loadState !== "ready" || allTasks.length === 0} onClick={enterShareMode}><Share2 {...iconProps} /><span>공유</span></button>}</footer></section>{selected && !shareMode && <DetailPanel task={selected} closing={detailClosing} onClose={closeDetail} onEdit={() => { setDuplicateTask(null); setEditingTask(selected); setModal(1); }} onDuplicate={() => { setBrandMenuOpen(false); setEditingTask(null); setDuplicateTask(duplicateTaskSeed(selected)); setSelected(null); setModal(1); }} />}</div>
    {sharePopoverUrl && <ShareLinkPopover key={sharePopoverUrl} url={sharePopoverUrl} anchorRef={shareCopyButtonRef} onClose={() => setSharePopoverUrl(null)} onCopied={shareCopySucceeded} />}
    {tableToast && <div className="table-copy-toast" role="status">{tableToast}</div>}
    {rowContextMenu && <div className="row-context-menu" role="menu" style={{ left: rowContextMenu.x, top: rowContextMenu.y }}><button type="button" role="menuitem" onClick={() => { setDeleteTarget(rowContextMenu.task); setRowContextMenu(null); }}><Trash2 {...iconProps} /> 삭제</button></div>}
    {deleteTarget && <div className="delete-confirm-backdrop" role="presentation"><section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title"><h2 id="delete-confirm-title">행 삭제</h2><p><strong>{deleteTarget.product} {deleteTarget.item}{deleteTarget.option ? ` · ${deleteTarget.option}` : ""}</strong>을 삭제하시겠습니까?</p><div><button type="button" disabled={deleteBusy} onClick={() => setDeleteTarget(null)}>아니오</button><button type="button" className="delete-confirm-button" disabled={deleteBusy} onClick={() => void confirmDelete()}>{deleteBusy ? "삭제 중..." : "예"}</button></div></section></div>}
    {modal && <TaskModal step={modal} brandKey={selectedBrand} initialTask={duplicateTask ?? editingTask} duplicate={duplicateTask !== null} onClose={() => { setModal(null); setEditingTask(null); setDuplicateTask(null); }} onNext={() => setModal(2)} onBack={() => setModal(1)} onSave={async (draft, overwrite) => { const payload = { brandKey: selectedBrand, ...(duplicateTask ? {} : { id: editingTask?.id }), productName: draft.product || "새 작업", itemName: draft.item || "미분류", optionName: draft.option, storeLink: draft.storeLink, vendors: draft.vendors, note: draft.note, thumbnailNas: draft.thumbnailNas, detailNas: draft.detailNas, shootingNas: draft.shootingNas, kurlyEnabled: draft.kurlyEnabled, images: draft.images, detailHtml: draft.detailHtml }; try { const response = await fetch(editingTask?.id ? `/api/tasks?id=${encodeURIComponent(editingTask.id)}` : "/api/tasks", { method: editingTask?.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task: payload, overwrite: duplicateTask ? false : overwrite, ...(duplicateTask ? { mode: "duplicate" } : {}) }) }); const body = await response.json().catch(() => null) as { error?: string; code?: string; tasks?: Array<{ id: string; brandKey: BrandKey; productName: string; itemName: string; optionName?: string; detailHtml?: string; images?: ImageAsset[]; storeLink?: string; vendors?: string[]; note?: string; thumbnailNas: string; detailNas: string; shootingNas?: string; kurlyEnabled?: boolean }> } | null; if (response.status === 409 && body?.code === "DUPLICATE_TASK") return "duplicate"; if (!response.ok) throw new Error(body?.error || "저장에 실패했습니다."); const stored = body?.tasks?.[0]; if (!stored) throw new Error("저장 결과를 확인하지 못했습니다."); const savedTask: DetailTask = { id: stored.id, brandKey: stored.brandKey, product: stored.productName, item: stored.itemName, option: stored.optionName ?? "", html: stored.detailHtml || generateGeneralHtml(stored.images ?? [], stored.brandKey), storeLink: stored.storeLink, vendors: stored.vendors, note: stored.note, images: stored.images, thumbnailNas: stored.thumbnailNas, detailNas: stored.detailNas, shootingNas: stored.shootingNas ?? "", kurlyEnabled: stored.kurlyEnabled !== false }; setDataGroups((current) => mergeSavedTask(current, savedTask, productGroupLabel(savedTask.product, savedTask.brandKey), (items) => sortTasksByItemOrder(items, selectedBrand))); if (editingTask) setSelected(savedTask); setTableToast(duplicateTask ? "복제한 작업이 저장되었습니다." : "저장되었습니다."); if (tableToastTimerRef.current) clearTimeout(tableToastTimerRef.current); tableToastTimerRef.current = setTimeout(() => setTableToast(""), 1800); return "saved"; } catch (error) { setTableToast(error instanceof Error ? error.message : "저장에 실패했습니다."); return "failed"; } }} />}
    <FeatureGuide ready={loadState === "ready"} paused={Boolean(modal || selected || shareMode || brandMenuOpen || detailClosing || rowContextMenu || deleteTarget || sharePopoverUrl)} />
  </main>;
}

function GroupRows({ group, onSelect, onNotice, shareMode, selectedIds, onToggleShare, tone, showOptionColumn, initiallyExpanded = false }: { initiallyExpanded?: boolean; group: AssetGroup; onSelect: (task: DetailTask) => void; onNotice: (message: string) => void; shareMode: boolean; selectedIds: Set<string>; onToggleShare: (task: DetailTask) => void; tone: number; showOptionColumn: boolean }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const toggleExpanded = () => setExpanded((current) => !current);
  return <>
    <tr className={`product-row tone-${tone}`} onClick={toggleExpanded}><td><button className="expand" aria-label={`${group.product} 하위 품목 ${expanded ? "접기" : "펼치기"}`} onClick={(event) => { event.stopPropagation(); toggleExpanded(); }}>{expanded ? <ChevronDown {...iconProps} /> : <ChevronRight {...iconProps} />}</button><b>{group.product}</b></td><td><span className="count">{group.count}개</span></td>{showOptionColumn && <td></td>}<td></td><td></td><td className="nas-column"></td><td className="nas-column"></td><td className="nas-column"></td><td></td></tr>
    {expanded && group.items?.map((item) => {
      const isSelected = selectedIds.has(taskKey(item));
      return <tr className={`item-row ${shareMode && isSelected ? "share-selected" : ""} ${shareMode ? "share-selectable" : ""}`} key={taskKey(item)} onClick={(event) => { if ((event.target as Element).closest("button,a")) return; if (shareMode) onToggleShare(item); else onSelect(item); }} onContextMenu={(event) => { if (shareMode) return; event.preventDefault(); window.dispatchEvent(new CustomEvent<RowContextMenu>("asset-row-context-menu", { detail: { task: item, x: event.clientX, y: event.clientY } })); }}>
        <td data-label="제품명">{item.product}</td><td data-label="품목"><span className="item-name">{item.item}</span><MobileItemVendors vendors={item.vendors} classForVendor={vendorClass} /></td>{showOptionColumn && <td data-label="옵션">{item.option}</td>}
        <td data-label="링크">{item.storeLink ? <a className="store-link" href={item.storeLink} target="_blank" rel="noopener noreferrer" title="자사몰 상품 열기" aria-label={`${item.product} ${item.item} 자사몰 상품 열기`} onClick={(event) => event.stopPropagation()}><ExternalLink {...iconProps} /></a> : null}</td>
        <td data-label="HTML"><HtmlPreviewCell html={item.html} copyDisabled={shareMode} onNotice={onNotice} onCopy={(value) => void copyText(value).then(() => window.dispatchEvent(new Event("asset-cell-copied")))} /></td><td className="nas-column" data-label={`썸네일 ${storageLocationLabel(item.brandKey)}`}><CellCopy value={item.thumbnailNas} disabled={shareMode} /></td><td className="nas-column" data-label={`상세페이지 ${storageLocationLabel(item.brandKey)}`}><CellCopy value={item.detailNas} disabled={shareMode} /></td><td className="nas-column" data-label={`촬영본 ${storageLocationLabel(item.brandKey)}`}><CellCopy value={item.shootingNas} disabled={shareMode} /></td>
        <td data-label="참고사항"><div className="table-note"><div className="vendor-badges">{(item.vendors ?? []).map((vendor) => <span className={`vendor-badge ${vendorClass(vendor)}`} key={vendor}>{vendor}</span>)}</div>{item.note && <span className="table-note-text">{item.note}</span>}</div></td>
      </tr>;
    })}
  </>;
}

function vendorClass(vendor: string) {
  if (vendor === GROUP_PURCHASE_VENDOR) return "vendor-group-purchase";
  if (vendor.includes("컬리")) return "vendor-kurly";
  if (vendor.includes("오집")) return "vendor-ohzip";
  if (vendor.includes("퀸잇")) return "vendor-queenzit";
  if (vendor.includes("네이버")) return "vendor-naver";
  if (vendor.includes("29cm")) return "vendor-29cm";
  if (vendor.includes("현대")) return "vendor-hyundai";
  return "vendor-default";
}
