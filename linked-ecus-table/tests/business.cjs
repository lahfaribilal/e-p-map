const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript');
const folder = path.resolve(__dirname, '..');
const compilerOptions = {target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX};
for (const name of ['linkedecus.ts','linkedecus.tsx','linkedecus.config.ts','linkedecusclient.ts']) {
  const result=ts.transpileModule(fs.readFileSync(path.join(folder,name),'utf8'),{fileName:name,compilerOptions,reportDiagnostics:true});
  assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name);
}
const sdk=Object.fromEntries(['VeomProjectModule','VeomEcuProjectMapping','VeomEcuParameterDefinitions','editVeomEcuParameterDefinitions'].map(n=>[n,n]));
let mappings=[],definitions=[],calls=[],maxLinks=0,activeLinks=0;const queries=[];
const client=kind=>({
  where: filter=>(queries.push({kind,filter}),{async *asyncIter(){for(const row of kind==='VeomEcuProjectMapping'?mappings:definitions) if(Object.entries(filter).every(([key,p])=>p.$in.includes(row[key])))yield row;}}),
  fetchOne:async key=>({...definitions.find(d=>d.$primaryKey===key)}),
  applyAction:async params=>{calls.push(params);Object.assign(definitions.find(d=>d.$primaryKey===params.ecuParameterDefinition1),params);return {type:'edits'};},
});
const exportsMock={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(folder,'linkedecus.ts'),'utf8'),{compilerOptions}).outputText,{
 exports:exportsMock,require:name=>name==='@custom-widget/sdk'?sdk:{client},console,Map,Set,
});
const api=exportsMock;
const plain=value=>JSON.parse(JSON.stringify(value));
function link(rows,fail=false){return {async *asyncIter(){activeLinks++;maxLinks=Math.max(maxLinks,activeLinks);try{await new Promise(r=>setTimeout(r,1));if(fail)throw Error('Link unavailable');for(const row of rows)yield row;}finally{activeLinks--;}}};}
function mapping(pk,name,fail=false){return {$primaryKey:pk,projectConcerned:'M',projectPreferredName:name,projectEcu:'M-'+name,ecuFamily:'Camera',ecuAliasList:['Alias A','Alias B'],ieaCode:['S2','2Y'],lightConfScope:true,mandatoryForLightDetection:true,$link:{ecuMappingEcuDiversities:link([{diversityLabel:'HW2'},{diversityLabel:'HW1'},{diversityLabel:'HW2'}],fail),vehicleContextVariants:link([{vehicleContextVariantName:'AWD'}])}};}
const project={pk:'module',project:'M',container:false,modules:[],confScope:['A','B'],facultative:['B']};
let count=0;
async function check(name,fn){await fn();count++;console.log('PASS '+name);}
(async()=>{
await check('selected and defined types deduplicate across products, excluding deprecated only from selected',()=>{
 assert.deepEqual(plain(api.summarizeDefinitions([{parameterType:'Software',useForConfDetection:'true'},{parameterType:'Software',useForConfDetection:'false'},{parameterType:'Calibration',useForConfDetection:'true',deprecated:'true'}])),{definedTypes:['Calibration','Software'],selectedTypes:['Software']});
});
mappings=[mapping('a','A'),mapping('b','B'),mapping('c','C')];
definitions=[{$primaryKey:'d',ecuMappingId:'c',parameterType:'Software',productId:'01',parameterDescription:'Keep me',deprecated:'false',useForConfDetection:'true'}];
await check('rows use saved Required/Optional/Out roles and retain selected types outside scope',async()=>{
 const rows=await api.loadLinkedEcuRows(project);
 assert.deepEqual(plain(rows.map(r=>r.role)),['required','optional','out']);
 assert.deepEqual(plain(rows[2].selectedTypes),['Software']);
 assert.deepEqual(plain(rows[0].definedTypes),[]);
});
await check('exact aliases, array IEA codes and both linked variant labels are retained',async()=>{
 const [row]=await api.loadLinkedEcuRows(project);
 assert.deepEqual(plain(row.ecu.displayAliases),['Alias A','Alias B']);
 assert.deepEqual(plain(row.ecu.ieaCodes),['S2','2Y']);
 assert.deepEqual(plain(row.hwVariants),['HW1','HW2']);
 assert.deepEqual(plain(row.vehicleVariants),['AWD']);
});
await check('container scope remains independent and matches projectEcu',async()=>{
 const rows=await api.loadLinkedEcuRows({...project,container:true,modules:[{pk:'module',project:'M'}],confScope:['M-C'],facultative:[]});
 assert.deepEqual(plain(rows.map(r=>r.role)),['out','out','required']);
});
await check('variant failures are distinguishable from genuinely empty variants',async()=>{
 mappings=[mapping('a','A',true)];
 const [row]=await api.loadLinkedEcuRows(project);
 assert.match(row.variantError,/Link unavailable/);
});
await check('linked lookup concurrency is bounded for large projects',async()=>{
 mappings=Array.from({length:25},(_,i)=>mapping(String(i),String(i)));maxLinks=0;
 assert.equal((await api.loadLinkedEcuRows(project)).length,25);
 assert.ok(maxLinks<=16,'at most eight mappings / two links each');
});
await check('parameter action preserves metadata and targets owning Module from Container',async()=>{
 mappings=[mapping('c','C')];calls=[];
 const [row]=await api.loadLinkedEcuRows({...project,container:true,modules:[{pk:'module',project:'M'}],confScope:['M-C']});
 const defs=await api.loadParameterDefinitions(row.ecu);
 await api.saveDetectionParameters({...project,container:true,modules:[{pk:'module',project:'M'}]},row.ecu,defs,{d:false},()=>{});
 assert.equal(calls.length,1);assert.equal(calls[0].project,'module');assert.equal(calls[0].productId,'01');assert.equal(calls[0].parameterDescription,'Keep me');assert.equal(calls[0].useForConfDetection,'false');
});
await check('action mapping object set filters exact primary keys',()=>{
 api.selectedMappingSet(['key-a','key-b']);
 assert.deepEqual(plain(queries.at(-1)),{kind:'VeomEcuProjectMapping',filter:{primaryKey_:{$in:['key-a','key-b']}}});
});
await check('empty Project yields an empty table',async()=>{
 mappings=[];assert.deepEqual(plain(await api.loadLinkedEcuRows(project)),[]);
});
console.log(count+' business checks passed; four TypeScript files parsed. No generated-SDK typecheck or live Foundry test.');
})().catch(error=>{console.error(error);process.exitCode=1;});
