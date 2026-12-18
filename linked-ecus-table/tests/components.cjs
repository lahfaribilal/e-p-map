const fs=require('fs');
const path=require('path');
const vm=require('vm');
const assert=require('node:assert/strict');
const ts=require(process.env.TYPESCRIPT_PATH||'typescript');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="root"></div>',{url:'https://widget.test'});
global.window=dom.window;global.document=dom.window.document;global.HTMLElement=dom.window.HTMLElement;global.IS_REACT_ACT_ENVIRONMENT=true;
dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
const React=require('react');const {act}=React;const {createRoot}=require('react-dom/client');
const objectSet={};const context={parameters:{values:{selectedProject:{objectSet},refreshKey:0}}};
const useContext=()=>context;useContext.withTypes=()=>useContext;
const project={pk:'p',project:'M',container:false,modules:[]};
const ecu={pk:'a',name:'CVM',project:'M',family:'Camera',displayAliases:['CVM_1'],ieaCodes:['2Y']};
let definition={pk:'d',mappingPk:'a',parameterType:'Software',productId:'0A',deprecated:'false',useForConfDetection:'false'};
let loads=0,saves=0,pendingRows=null;
const services={summarizeDefinitions:rows=>({definedTypes:['Software'],selectedTypes:rows.some(d=>d.useForConfDetection==='true')?['Software']:[]}),ROLE_LABEL:{required:'Required'},errText:String,loadSelectedProject:async()=>project,
loadLinkedEcuRows:async()=>{loads++;if(pendingRows)await pendingRows;return [{ecu,role:'required',selectedTypes:definition.useForConfDetection==='true'?['Software']:[],definedTypes:['Software'],hwVariants:['HW2'],vehicleVariants:[],variantError:''}];},
loadParameterDefinitions:async()=>[{...definition}],detectionEnabled:v=>v==='true',definitionDeprecated:v=>v==='true',
saveDetectionParameters:async(p,e,rows,selected,onSaved)=>{saves++;definition={...definition,useForConfDetection:selected.d?'true':'false'};onSaved(definition);},};
const exportsMock={};
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../linkedecus.tsx'),'utf8'),{fileName:'linkedecus.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
vm.runInNewContext(code,{exports:exportsMock,require:name=>{
if(name==='react')return React;if(name==='react/jsx-runtime')return require('react/jsx-runtime');
if(name==='react-dom/client')return {createRoot:()=>({render(){}})};
if(name==='@osdk/widget.client-react')return {useFoundryWidgetContext:useContext,FoundryWidget:({children})=>children};
if(name==='./linkedecus')return services;if(name==='./linkedecusclient')return {client:{}};if(name==='./linkedecus.config')return {default:{}};if(name.endsWith('.css'))return {};
throw Error('Unexpected import '+name);
},console,Map,Set,window:dom.window,document:dom.window.document});
const root=createRoot(document.getElementById('root'));
const flush=()=>new Promise(r=>setTimeout(r,10));
async function click(element){assert.ok(element);await act(async()=>{element.click();await flush();});}
const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
(async()=>{
await act(async()=>{root.render(React.createElement(exportsMock.LinkedEcusTable));await flush();});
assert.match(document.body.textContent,/None selected/);assert.match(document.body.textContent,/HW2/);
const initialTable=document.querySelector('.lt-table');
const initialLoads=loads;
document.querySelector('.lt-scroll').scrollTop=100;
await click(document.querySelector('.lt-table input'));
assert.equal(loads,initialLoads,'checkbox selection must not reload data');
await click(button('CVM'));assert.equal(document.querySelector('dialog').open,true);
assert.equal(loads,initialLoads,'opening a mapping must not reload the table');
assert.equal(document.querySelector('.lt-table'),initialTable);
assert.equal(document.querySelector('[tabindex="0"]'),null);
await click(document.querySelector('dialog input'));await click(button('Back'));
assert.equal(loads,initialLoads,'Back must only refresh the mapping summary');assert.equal(document.querySelector('.lt-table'),initialTable);assert.equal(document.querySelector('.lt-scroll').scrollTop,100);
assert.equal(saves,0);assert.match(document.body.textContent,/None selected/);assert.equal(document.querySelector('.lt-table input').checked,true);
assert.equal(document.activeElement.textContent,'CVM');
console.log('PASS checkbox/open/Back avoid full reload; table DOM, scroll, selection and return focus survive');
await click(button('CVM'));const before=loads;
await act(async()=>{context.parameters.values.refreshKey++;root.render(React.createElement(exportsMock.LinkedEcusTable));await flush();});
assert.equal(loads,before);assert.ok(document.querySelector('dialog'));
await click(document.querySelector('dialog input'));await click(button('Save parameters'));
assert.equal(saves,1);assert.equal(document.querySelector('dialog'),null);assert.doesNotMatch(document.body.textContent,/None selected/);assert.equal(document.querySelector('.lt-table input').checked,true);
assert.equal(document.querySelector('.lt-table'),initialTable);
console.log('PASS external refresh defers while editing; Save returns and refreshes summaries');
let release;pendingRows=new Promise(resolve=>{release=resolve;});
await click(button('Refresh'));
assert.equal(document.querySelector('.lt-table'),initialTable,'background refresh must not unmount the table');
assert.equal(document.querySelector('.lt-scroll').scrollTop,100);
assert.doesNotMatch(document.body.textContent,/Loading linked ECUs/);
await act(async()=>{release();pendingRows=null;await flush();});
assert.equal(document.querySelector('.lt-table'),initialTable);
console.log('PASS pending background refresh retains visible table and scroll position');
await act(async()=>{root.unmount();});
})().catch(error=>{console.error(error);process.exitCode=1;});
