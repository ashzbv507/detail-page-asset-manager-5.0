import { ArrowLeft, Check, Copy, Eye, Image, X } from "lucide-react";
import { iconProps } from "../lib/icon-props";
import { HtmlPreviewCell } from "./HtmlPreviewCell";

const EXAMPLE_HTML = '<img src="…/gardening_cf_01.jpg">';
const noop = () => {};

/** Read-only UI illustrations. No live assets, uploads, navigation or save requests. */
export function FeatureGuideScene({ id }: { id: "preview" | "duplicate" | "back" }) {
  return <div className={`feature-scene feature-scene-${id}`} inert aria-hidden="true">
    <div className="feature-scene-caption">{id === "preview" ? "PC 자산 테이블" : id === "duplicate" ? "제품 상세패널" : "HTML 생성 화면"}<span>예시 화면</span></div>
    {id === "preview" ? <div className="feature-scene-table">
      <div className="feature-scene-table-head"><span>제품명</span><span>품목</span><span>HTML / URL</span></div>
      <div className="feature-scene-product">가드닝 <span>2개</span></div>
      <div className="feature-scene-table-row"><span>가드닝</span><span>차렵이불</span><HtmlPreviewCell html={EXAMPLE_HTML} onCopy={noop} onNotice={noop} /></div>
      <div className="feature-scene-table-row"><span>가드닝</span><span>베개커버</span><div className="feature-scene-secondary-code"><span>{'<img src="…/gardening_pc_01.jpg">'}</span><Eye {...iconProps} /><Copy {...iconProps} /></div></div>
      <div className="feature-scene-callout">눈 아이콘으로 새 창 미리보기</div>
    </div> : id === "duplicate" ? <div className="feature-scene-panel">
      <div className="detail-tabs"><button className="active" tabIndex={-1}>제품 정보</button><span /><button className="edit" tabIndex={-1}>편집</button><button className="edit duplicate feature-demo-highlight" tabIndex={-1}>복제</button><button className="close" tabIndex={-1}><X {...iconProps} /></button></div>
      <div className="feature-scene-info"><div><span>제품명</span><b>가드닝</b><span>품목</span><b>차렵이불</b></div><div><span>링크</span><b>열기</b><span>거래처</span><b>컬리 ONLY</b></div><div><span>참고사항</span><b>봄 컬렉션</b></div></div>
      <div className="feature-scene-code"><strong>HTML 링크</strong><span>기본</span><p>{EXAMPLE_HTML}</p></div>
      <div className="feature-scene-callout">원본은 그대로 · 새로운 작업으로 저장</div>
    </div> : <div className="feature-scene-editor">
      <div className="feature-scene-toolbar"><b>새 작업 생성</b><div><button className="feature-scene-back feature-demo-highlight" tabIndex={-1}><ArrowLeft {...iconProps} /></button><button tabIndex={-1}>취소 <X {...iconProps} /></button><button className="feature-scene-save" tabIndex={-1}>저장 <Check {...iconProps} /></button></div></div>
      <div className="feature-scene-editor-body"><section><b>이미지 업로드</b><div className="feature-scene-file"><Image {...iconProps} /><span>gardening_cf_01.jpg</span></div><div className="feature-scene-file"><Image {...iconProps} /><span>gardening_cf_02.jpg</span></div></section><section><b>HTML 미리보기</b><div className="feature-scene-placeholder"><Image {...iconProps} /><span>이미지 미리보기</span></div></section></div>
      <div className="feature-scene-callout">기본 정보로 돌아가기</div>
    </div>}
  </div>;
}
