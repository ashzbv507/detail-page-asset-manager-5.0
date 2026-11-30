const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {test}=require('node:test');
for(const ext of ['.ts','.tsx']) require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
const {FEATURE_GUIDE_SLIDES,FEATURE_GUIDE_STORAGE_KEY,freshFeatureGuideProgress,readFeatureGuideProgress,saveFeatureGuideProgress,featureGuideStep}=require('../app/lib/feature-guide.ts');
const {FeatureGuide,FeatureGuideCarousel}=require('../app/components/FeatureGuide.tsx');
const {FeatureGuideScene}=require('../app/components/FeatureGuideScene.tsx');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('the three slides keep preview, duplicate and back order without auto advance',()=>{
  assert.deepEqual(FEATURE_GUIDE_SLIDES.map(s=>s.id),['preview','duplicate','back']);
  assert.equal(featureGuideStep(0,-1),0); assert.equal(featureGuideStep(2,1),2);
  assert.equal(featureGuideStep(0,1),1); assert.equal(featureGuideStep(1,1),2); assert.equal(featureGuideStep(2,-1),1);
  assert(!read('app/components/FeatureGuide.tsx').includes('setInterval'));
});

test('completion and early dismissal persist once for this release, without touching older guide records',()=>{
  const entries=new Map([['asset-feature-guide:2026-11-27','old record']]);
  const storage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
  assert.deepEqual(readFeatureGuideProgress(storage),{version:2,completed:false});
  saveFeatureGuideProgress({version:2,completed:true},storage);
  assert.deepEqual(readFeatureGuideProgress(storage),{version:2,completed:true});
  assert.equal(entries.get('asset-feature-guide:2026-11-27'),'old record');
  assert(FEATURE_GUIDE_STORAGE_KEY.includes(':slides'));
});

test('invalid or denied storage never breaks the app',()=>{
  for(const value of [null,'bad JSON','{}','null','{"version":1,"completed":true}']) assert.deepEqual(readFeatureGuideProgress({getItem:()=>value}),freshFeatureGuideProgress());
  assert.deepEqual(readFeatureGuideProgress({getItem:()=>' {"version":2,"completed":"true"}'}),freshFeatureGuideProgress());
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('quota');}};
  assert.deepEqual(readFeatureGuideProgress(blocked),freshFeatureGuideProgress());
  assert.doesNotThrow(()=>saveFeatureGuideProgress({version:2,completed:true},blocked));
});

for(let index=0;index<3;index++) test(`slide ${index+1} renders a labelled read-only example and matching navigation`,()=>{
  const html=renderToStaticMarkup(React.createElement(FeatureGuideCarousel,{index,titleId:'title',descriptionId:'description',onClose(){},onPrevious(){},onNext(){}}));
  assert(html.includes(FEATURE_GUIDE_SLIDES[index].title)); assert(html.includes(FEATURE_GUIDE_SLIDES[index].description));
  assert(html.includes(FEATURE_GUIDE_SLIDES[index].imageLabel)); assert(html.includes('role="img"')); assert(html.includes('inert=""')); assert(html.includes('예시 화면'));
  assert(html.includes(`${index+1} / 3`)); assert(html.includes(index===2?'시작하기':'다음'));
  assert(!html.includes('<img ')); assert(!html.includes('<input ')); assert(!html.includes('<a '));
  const previous=html.match(/<button[^>]*class="feature-guide-previous"[^>]*>/)?.[0];
  assert.equal(previous.includes('disabled'),index===0);
});

test('carousel controls invoke only their supplied handlers',()=>{
  const calls=[], tree=FeatureGuideCarousel({index:1,titleId:'title',descriptionId:'description',onClose:()=>calls.push('close'),onPrevious:()=>calls.push('previous'),onNext:()=>calls.push('next')});
  function walk(node,predicate){if(!React.isValidElement(node))return; if(predicate(node))return node; for(const child of React.Children.toArray(node.props.children)){const found=walk(child,predicate);if(found)return found;}}
  assert.equal(calls.length,0);
  for(const action of ['previous','next','close'])walk(tree,n=>n.props.className===`feature-guide-${action}`).props.onClick();
  assert.deepEqual(calls,['previous','next','close']);
});

test('each illustration uses familiar existing UI and keeps example controls inert',()=>{
  for(const id of ['preview','duplicate','back']){
    const html=renderToStaticMarkup(React.createElement(FeatureGuideScene,{id}));
    assert(html.includes('inert=""')); assert(html.includes('aria-hidden="true"'));
    assert(html.includes(id==='preview'?'preview-cell-button':id==='duplicate'?'feature-demo-highlight':'lucide-arrow-left'));
  }
  assert(read('app/components/FeatureGuideScene.tsx').includes('<HtmlPreviewCell'));
});

test('server rendering never flashes an unread guide before browser storage is checked',()=>{
  assert.equal(renderToStaticMarkup(React.createElement(FeatureGuide,{ready:true})), '');
});

test('guide stays on the initial private screen and never controls live panels, data or assets',()=>{
  const page=read('app/page.tsx'), component=read('app/components/FeatureGuide.tsx'), scene=read('app/components/FeatureGuideScene.tsx');
  assert(page.includes('<FeatureGuide ready=')); assert(page.includes('paused={Boolean(modal || selected'));
  assert(!read('app/share/[token]/ShareViewer.tsx').includes('FeatureGuide'));
  assert(!read('app/html-preview/page.tsx').includes('FeatureGuide'));
  for(const forbidden of ['fetch(', 'setModal(', '.click(', '.scrollIntoView(', 'MutationObserver', 'pendingFeatureGuides','/api/tasks','/api/shares']) assert(!component.includes(forbidden),forbidden);
  for(const forbidden of ['fetch(', '/api/tasks', '<a ', 'window.open']) assert(!scene.includes(forbidden),forbidden);
  for(const required of ['ArrowLeft','ArrowRight','Escape','main.inert = wasInert','previous.focus','button:not(:disabled)','[inert]']) assert(component.includes(required),required);
  assert(!page.includes('data-feature-guide='));
  const css=read('app/globals.css'); assert(!css.includes('.feature-guide-spotlight'));
  assert(css.includes('100dvh')); assert(css.includes('.feature-guide-content')); assert(css.includes('overflow-y: auto'));
});
