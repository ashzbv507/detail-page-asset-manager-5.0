const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'app/styles/mobile-asset-list.css'), 'utf8');

test('mobile layout is bounded by the existing 767px breakpoint and loaded after the design system', () => {
  assert.equal((css.match(/@media/g) || []).length, 1);
  assert.match(css, /@media \(max-width: 47\.9375rem\)/);
  assert.equal(css.slice(0, css.indexOf('@media')).replace(/\/\*[\s\S]*?\*\//g, '').trim(), '.mobile-item-vendors { display: none; }');
  const layout = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
  assert(layout.indexOf('./styles/mobile-asset-list.css') > layout.indexOf('./tailadmin-preview.css'));
});
test('layout keeps colors, font families and icon geometry in the existing design system', () => {
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|font-family|stroke-width|\.lucide|>\s*svg/i);
});
test('group toggle is right-aligned and compact item actions retain 44px touch targets', () => {
  assert.match(css, /\.product-row \.expand\s*\{[^}]*order: 1;[^}]*width: 44px;[^}]*height: 44px;/s);
  assert.match(css, /grid-template-columns: minmax\(0, \.8fr\) minmax\(88px, 1\.2fr\) 88px 44px/);
  assert.match(css, /\.html-preview-cell > span \{ display: none; \}/);
});
test('private and shared tables reuse their actual preview, copy and store actions', () => {
  for (const file of ['app/page.tsx', 'app/share/[token]/ShareViewer.tsx']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(source, /data-label="HTML"><HtmlPreviewCell/);
    assert.match(source, /data-label="링크"/);
    assert.match(source, /event\.stopPropagation\(\)/);
  }
});

test('main and shared tables use the same theme and base table styles', () => {
  const main = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8');
  const shared = fs.readFileSync(path.join(root, 'app/share/[token]/ShareViewer.tsx'), 'utf8');
  for (const source of [main, shared]) {
    assert(source.includes('<main className={`ta-preview '));
    assert(source.includes('<div className="table-scroll"><table>'));
    assert.match(source, /import \{ vendorClass \} from [^\n]+\/vendor-style";/);
  }
  assert(shared.includes('읽기 전용 공유 링크'));
});
test('mobile notes are hidden, repeated names are muted and options stay available', () => {
  assert.match(css, /data-label="참고사항"\] \{ display: none; \}/);
  assert.match(css, /data-label="제품명"\]\s*\{[^}]*opacity: \.55;/s);
  assert.match(css, /data-label="옵션"\]:empty \{ display: none; \}/);
});

test('both views place mobile-only vendor badges next to the item without removing desktop notes', () => {
  for (const [file, task] of [['app/page.tsx', 'item'], ['app/share/[token]/ShareViewer.tsx', 'task']]) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert(source.includes(`<td data-label="품목"><span className="item-name">{${task}.item}</span><MobileItemVendors vendors={${task}.vendors} classForVendor={vendorClass} /></td>`));
    assert(source.includes('className="table-note-text"'));
  }
  const component = fs.readFileSync(path.join(root, 'app/components/MobileItemVendors.tsx'), 'utf8');
  assert.match(component, /vendors\.length === 0\) return null/);
  assert.match(css, /\.mobile-item-vendors \{ display: inline-flex; \}/);
});
