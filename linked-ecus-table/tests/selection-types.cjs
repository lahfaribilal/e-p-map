const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ts=require(process.env.TYPESCRIPT_PATH||'typescript');
let source=fs.readFileSync(path.join(__dirname,'../linkedecus.ts'),'utf8');
source=source.replace(/import\s*{[\s\S]*?}\s*from "@custom-widget\/sdk";/,'declare const editVeomEcuParameterDefinitions: any, VeomEcuParameterDefinitions: any, VeomEcuProjectMapping: any, VeomProjectModule: any;');
source=source.replace('import { client } from "./linkedecusclient";','declare const client: any;');
source+=String.raw`
interface NestedObjectSet {
  fetchPage<R extends string = never>(options: { $pageSize?: number; $select?: readonly R[] }): Promise<{
    data: { $primaryKey: string; $objectSpecifier: { api: 'nested' }; projectName: string }[];
    nextPageToken?: string;
  }>;
}
interface RootObjectSet {
  fetchPage<R extends string = never>(options: { $pageSize?: number; $select?: readonly R[] }): Promise<{
    data: { $primaryKey: string; $objectSpecifier: { api: 'root' }; projectName: string }[];
    nextPageToken?: string;
  }>;
}
declare const nested: NestedObjectSet;
declare const root: RootObjectSet;
// Confirm the fixture reproduces incompatible full OSDK-like types.
// @ts-expect-error Full root and nested types are incompatible.
const incompatible: RootObjectSet = nested;
void loadSelectedProject(nested);
void loadSelectedProject(root);
// @ts-expect-error A usable selection must provide fetchPage.
void loadSelectedProject({});
// @ts-expect-error Every returned object must have a primary key.
void loadSelectedProject({ fetchPage: async () => ({ data: [{}] }) });
`;
const file=path.resolve(__dirname,'__virtual_selection_types__.ts');
const options={strict:true,noEmit:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,skipLibCheck:true};
const host=ts.createCompilerHost(options);
const getSourceFile=host.getSourceFile.bind(host);
host.getSourceFile=(name,version,...rest)=>path.resolve(name)===file?ts.createSourceFile(name,source,version,true):getSourceFile(name,version,...rest);
const program=ts.createProgram([file],options,host);
const errors=ts.getPreEmitDiagnostics(program).filter(d=>d.category===ts.DiagnosticCategory.Error);
assert.equal(errors.length,0,ts.formatDiagnosticsWithColorAndContext(errors,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> '\n'}));
console.log('PASS actual loader type accepts incompatible root/nested SDK-like sets and rejects invalid selection shapes (mock contracts; not a generated-SDK build)');
