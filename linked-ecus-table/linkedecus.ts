/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  editVeomEcuParameterDefinitions,
  VeomEcuParameterDefinitions, VeomEcuProjectMapping, VeomProjectModule,
} from "@custom-widget/sdk";
import { client } from "./linkedecusclient";
/* ================================================================== */
/* Property names (the only place to adjust)                           */
/* ================================================================== */

/** Several spellings are tried in order, the first one found is used. */
const PROP = {
  // [VEOM] Project Module
  moduleProject: ["projectName"],
  moduleLinked: ["linkedModule"], // filled on a container (program) project: its module projects
  moduleArch: ["projectArch"],
  moduleConfScope: ["ecuConfScope"], // list of ECU names in the conf scope (action Link to ECU)
  moduleFacultative: ["ecuConfFacultativeScope", "ecuConfFaculativeScope"], // list of optional ECU names
  // [VEOM] ECU Project Mapping
  mappingProject: ["projectConcerned"],
  ecuName: ["projectPreferredName", "projectEcu", "fullName"],
  ecuFamily: ["ecuFamily"],
  lightScope: ["lightConfScope"], // fallback when the project has no scope list
  mandatory: ["mandatoryForLightDetection"],
  lightScopeProgram: ["lightConfScopeForProgram"], // container: names of the container projects the ECU is in scope for
  mandatoryProgram: ["mandatoryForLightDetectionForProgram"],
  // [VEOM] ECU Parameter Definitions
  defMapping: ["ecuMappingId"],
  defType: ["parameterType"],
  defSelected: ["useForConfDetection"],
  defDeprecated: ["deprecated"],
} as const;

/** Module save-name preference. Container Actions require projectEcu instead. */
const SCOPE_VALUE = PROP.ecuName;

const q = client as unknown as (o: unknown) => any;

/* ================================================================== */
/* Types and helpers                                                   */
/* ================================================================== */

export type Role = "required" | "optional" | "out";
export const ROLE_LABEL: Record<Role, string> = { required: "Required", optional: "Optional", out: "Out of scope" };
export const ROLES: Role[] = ["required", "optional", "out"];

export interface Ecu {
  source: any;
  displayAliases: string[];
  ieaCodes: string[];
  pk: string;
  name: string;
  family: string;
  /** Every name the ECU can be written with in a scope list (lower case). */
  aliases: string[];
  /** Action identifier: projectEcu for a Container, preferred name for a Module. */
  value: string;
  /** Module project the ECU belongs to (several in a container). */
  project: string;
  flagScope: boolean;
  flagMandatory: boolean | null;
  scopeForProgram: string[];
  mandatoryForProgram: string[];
}
export interface ModuleInfo {
  pk: string;
  project: string;
  container: boolean;
  /** Container only: the linked module projects (objects of the action parameter "Linked Projects to container"). */
  modules: { pk: string; project: string }[];
  confScope: string[] | null;
  facultative: string[] | null;
}

export interface ParameterDefinition {
  pk: string;
  mappingPk: string;
  parameterType: string;
  productId: string | undefined;
  parameterDescription: string | undefined;
  deprecated: string | undefined;
  useForConfDetection: string | undefined;
}

export const detectionEnabled = (v: unknown): boolean => v === true || /^(true|yes|selected|1)$/i.test(String(v ?? "").trim());
export const definitionDeprecated = (v: unknown): boolean => /^(deprecated|true|yes|1)$/i.test(String(v ?? "").trim());

const readDefinition = (row: any): ParameterDefinition => ({
  pk: String(row.$primaryKey),
  mappingPk: String(row.ecuMappingId ?? ""),
  parameterType: String(row.parameterType ?? ""),
  productId: row.productId ?? undefined,
  parameterDescription: row.parameterDescription ?? undefined,
  deprecated: row.deprecated ?? undefined,
  useForConfDetection: row.useForConfDetection ?? undefined,
});

const norm = (v: unknown): string => String(v ?? "").trim().toLowerCase();
const pick = (o: any, names: readonly string[]): any => {
  for (const n of names) if (o?.[n] !== undefined && o[n] !== null) return o[n];
  return undefined;
};
const asList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : v == null || v === "" ? [] : String(v).replace(/[[\]]/g, "").split(/[,;]/)).map((x) => String(x).trim()).filter(Boolean);
const chunks = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
export const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function collect<T>(iter: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of iter) out.push(x);
  return out;
}

/* ================================================================== */
/* Data                                                                */
/* ================================================================== */

/** Only depend on the page shape we consume, not a particular installed OSDK ObjectSet type. */
export interface ProjectSelection {
  fetchPage(options: { $pageSize: number }): PromiseLike<{
    data: readonly { readonly $primaryKey: unknown }[];
    nextPageToken?: unknown;
  }>;
}

/** Read the host's selection directly; never silently choose one of several projects. */
export async function loadSelectedProject(objectSet: ProjectSelection): Promise<ModuleInfo | null> {
  const page = await objectSet.fetchPage({ $pageSize: 2 });
  if (page.data.length > 1 || page.nextPageToken) {
    throw new Error("Select exactly one Project Module to edit its light configuration scope.");
  }
  const o = page.data[0];
  if (!o) return null;
  const key = String(o.$primaryKey);
  const conf = pick(o, PROP.moduleConfScope);
  const fac = pick(o, PROP.moduleFacultative);
  const linked = asList(pick(o, PROP.moduleLinked));
  const arch = norm(pick(o, PROP.moduleArch));
  const container = linked.length > 0 || /program|container/.test(arch);
  return {
    pk: String(o.$primaryKey ?? key),
    project: String(pick(o, PROP.moduleProject) ?? key),
    container,
    modules: container ? await loadModules(linked) : [],
    confScope: Array.isArray(conf) ? (container ? conf.map(String) : asList(conf)) : null,
    facultative: Array.isArray(fac) ? (container ? fac.map(String) : asList(fac)) : null,
  };
}

/** Module projects of a container, from the names listed in "Linked Module" (project name or primary key). */
async function loadModules(names: string[]): Promise<{ pk: string; project: string }[]> {
  const found = new Map<string, { pk: string; project: string }>();
  for (const part of chunks(names, 100)) {
    for (const prop of ["projectName", "primaryKey_"]) {
      try {
        const rows = await collect<any>(q(VeomProjectModule).where({ [prop]: { $in: part } }).asyncIter());
        for (const r of rows) found.set(String(r.$primaryKey), { pk: String(r.$primaryKey), project: String(pick(r, PROP.moduleProject) ?? r.$primaryKey) });
      } catch {
        /* next spelling */
      }
    }
  }
  const unresolved = names.filter((name) => ![...found.values()].some((m) => m.pk === name || m.project === name));
  if (unresolved.length) throw new Error(`Linked modules could not be resolved: ${unresolved.join(", ")}.`);
  return [...found.values()].sort((a, b) => a.project.localeCompare(b.project));
}

/** ECUs of the project(s) ([VEOM] ECU Project Mapping, projectConcerned): one project for a module, every linked module for a container. */
export async function loadEcus(projects: string[], container = false): Promise<Ecu[]> {
  let rows: any[] = [];
  for (const p of PROP.mappingProject) {
    try {
      rows = (await Promise.all(chunks(projects, 100).map((part) => collect<any>(q(VeomEcuProjectMapping).where({ [p]: { $in: part } }).asyncIter())))).flat();
    } catch (error) {
      throw new Error(`Could not load ECU mappings: ${errText(error)}`);
    }
    if (rows.length) break;
  }
  return rows
    .map((r): Ecu => {
      const names = SCOPE_VALUE.map((n) => String(r[n] ?? "").trim()).filter(Boolean);
      const mandatory = pick(r, PROP.mandatory);
      // Both Container backing functions compare projectEcu exactly, not the display name.
      const value = container ? String(r.projectEcu ?? "") : names[0] ?? String(r.$primaryKey);
      if (container && !value.trim()) {
        throw new Error(`ECU mapping ${r.$primaryKey} has no Project_ECU value. Container scope cannot be saved for this mapping.`);
      }
      return {
        source: r,
        displayAliases: asList(r.ecuAliasList),
        ieaCodes: asList(r.ieaCode),
        pk: String(r.$primaryKey),
        name: names[0] ?? String(r.$primaryKey),
        family: String(pick(r, PROP.ecuFamily) ?? "").trim(),
        aliases: [...new Set(PROP.ecuName.map((n) => norm(r[n])).filter(Boolean))],
        value,
        project: String(pick(r, PROP.mappingProject) ?? "").trim(),
        flagScope: pick(r, PROP.lightScope) === true,
        flagMandatory: typeof mandatory === "boolean" ? mandatory : null,
        scopeForProgram: asList(pick(r, PROP.lightScopeProgram)),
        mandatoryForProgram: asList(pick(r, PROP.mandatoryProgram)),
      };
    })
    .sort((a, b) => a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
}

/** Parameter types enabled for detection ("Use for Conf Detection") per ECU mapping. */
export async function loadDetectionTypes(ecus: Ecu[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(ecus.map((e) => [e.pk, []]));
  for (const part of chunks(ecus.map((e) => e.pk), 150)) {
    const rows = await collect<any>(q(VeomEcuParameterDefinitions).where({ [PROP.defMapping[0]]: { $in: part } }).asyncIter());
    for (const d of rows) {
      if (definitionDeprecated(pick(d, PROP.defDeprecated))) continue;
      if (!detectionEnabled(pick(d, PROP.defSelected))) continue;
      const type = String(pick(d, PROP.defType) ?? "").trim() || "Enabled parameter";
      const list = out.get(String(pick(d, PROP.defMapping) ?? ""));
      if (list && type && !list.includes(type)) list.push(type);
    }
  }
  return out;
}

/** Keep individual records: two Software definitions may have different Product IDs. */
export async function loadParameterDefinitions(ecu: Ecu): Promise<ParameterDefinition[]> {
  const rows = await collect<any>(q(VeomEcuParameterDefinitions).where({ ecuMappingId: { $in: [ecu.pk] } }).asyncIter());
  return rows.map(readDefinition).sort((a, b) => a.parameterType.localeCompare(b.parameterType)
    || (a.productId ?? "").localeCompare(b.productId ?? "") || a.pk.localeCompare(b.pk));
}

/** Parameter edits persist independently of the unsaved Project scope draft. */
export async function saveDetectionParameters(
  mod: ModuleInfo, ecu: Ecu, definitions: ParameterDefinition[], selected: Record<string, boolean>,
  onSaved: (definition: ParameterDefinition) => void,
): Promise<void> {
  // Even in a Container, the definitions belong to the mapping's Module.
  const projectPk = mod.container ? mod.modules.find((m) => m.project === ecu.project)?.pk : mod.pk;
  if (!projectPk) throw new Error(`Could not resolve the Module project for ${ecu.name}.`);
  const changed = definitions.filter((d) => selected[d.pk] !== detectionEnabled(d.useForConfDetection));
  if (changed.some((d) => typeof selected[d.pk] !== "boolean")) throw new Error("Every parameter must have a detection selection.");
  let savedCount = 0;
  try {
    for (const definition of changed) {
      // Preserve the latest other fields: omitting them can clear data in the backing function.
      const fresh = readDefinition(await q(VeomEcuParameterDefinitions).fetchOne(definition.pk));
      if (fresh.mappingPk !== ecu.pk) throw new Error("The parameter no longer belongs to this ECU mapping. Reopen its parameters.");
      const enabled = selected[definition.pk];
      if (definitionDeprecated(fresh.deprecated) && enabled) throw new Error("Deprecated definitions cannot be enabled for detection.");
      if (detectionEnabled(fresh.useForConfDetection) !== enabled) {
        const useForConfDetection = enabled ? "true" : "false";
        await q(editVeomEcuParameterDefinitions).applyAction({
          ecuParameterDefinition1: fresh.pk,
          productId: fresh.productId,
          parameterDescription: fresh.parameterDescription,
          useForConfDetection,
          deprecated: fresh.deprecated,
          project: projectPk,
        }, { $returnEdits: true });
        fresh.useForConfDetection = useForConfDetection;
        savedCount++;
      }
      // Record accepted rows immediately, so a partial failure can be retried or left safely.
      onSaved(fresh);
    }
  } catch (error) {
    throw new Error(`${savedCount ? `${savedCount} parameter change(s) saved. ` : ""}${errText(error)}${savedCount ? " Remaining changes are unsaved; retry or go Back. Saved changes will remain." : ""}`);
  }
}

/**
 * Saved roles of the module.
 *  - from the module's scope lists when it has them: in conf scope = Required, also in the optional list = Optional;
 *  - otherwise from the ECU mapping flags;
 *  - an empty scope is the full scope: every ECU is Required.
 */
export function savedRoles(mod: ModuleInfo, ecus: Ecu[]): { roles: Record<string, Role>; source: string } {
  const roles: Record<string, Role> = {};
  const has = (list: string[], e: Ecu) => mod.container
    ? list.includes(e.value)
    : list.some((x) => e.aliases.includes(norm(x)));
  let source = "module scope lists";
  if (mod.confScope) {
    const conf = mod.confScope;
    const fac = mod.facultative ?? [];
    for (const e of ecus) roles[e.pk] = conf.length === 0 ? "required" : has(conf, e) ? (has(fac, e) ? "optional" : "required") : "out";
    if (conf.length === 0) source = "full scope (no ECU listed)";
  } else {
    source = "ECU mapping flags";
    const inList = (l: string[]) => l.some((x) => norm(x) === norm(mod.project));
    const inScopeOf = (e: Ecu) => (mod.container ? inList(e.scopeForProgram) : e.flagScope);
    const mandatoryOf = (e: Ecu) => (mod.container ? inList(e.mandatoryForProgram) : e.flagMandatory !== false);
    const any = ecus.some(inScopeOf);
    for (const e of ecus) roles[e.pk] = !any ? "required" : !inScopeOf(e) ? "out" : mandatoryOf(e) ? "required" : "optional";
  }
  return { roles, source };
}


export interface TableRow {
  ecu: Ecu;
  role: Role;
  selectedTypes: string[];
  definedTypes: string[];
  hwVariants: string[];
  vehicleVariants: string[];
  variantError: string;
}

/** Defined means every definition, including deprecated; detection excludes deprecated. */
export function summarizeDefinitions(rows: ParameterDefinition[]) {
  const unique = (values: string[]) => [...new Set(values.map(v => v.trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));
  return {
    definedTypes: unique(rows.map(d => d.parameterType)),
    selectedTypes: unique(rows.filter(d => detectionEnabled(d.useForConfDetection) && !definitionDeprecated(d.deprecated)).map(d => d.parameterType)),
  };
}

async function loadTypeSummaries(ecus: Ecu[]) {
  const grouped = new Map<string, ParameterDefinition[]>(ecus.map(e => [e.pk, []]));
  for (const part of chunks(ecus.map(e => e.pk), 150)) {
    const definitions = await collect<any>(q(VeomEcuParameterDefinitions).where({ ecuMappingId: { $in: part } }).asyncIter());
    for (const definition of definitions) grouped.get(String(definition.ecuMappingId))?.push(readDefinition(definition));
  }
  return new Map([...grouped].map(([key, definitions]) => [key, summarizeDefinitions(definitions)]));
}

/** asyncIter consumes every linked page; a failed lookup is never shown as an empty variant. */
async function loadVariants(ecu: Ecu) {
  const results = await Promise.allSettled([
    collect<any>(ecu.source.$link.ecuMappingEcuDiversities.asyncIter()),
    collect<any>(ecu.source.$link.vehicleContextVariants.asyncIter()),
  ]);
  const [hwResult, vehicleResult] = results;
  if (hwResult.status === 'rejected') throw hwResult.reason;
  if (vehicleResult.status === 'rejected') throw vehicleResult.reason;
  const hw = hwResult.value;
  const vehicle = vehicleResult.value;
  const unique = (rows: any[], property: string) => [...new Set(rows.map(row => String(row[property] ?? '').trim()).filter(Boolean))].sort();
  return { hwVariants: unique(hw, 'diversityLabel'), vehicleVariants: unique(vehicle, 'vehicleContextVariantName') };
}

export async function loadLinkedEcuRows(project: ModuleInfo): Promise<TableRow[]> {
  const ecus = await loadEcus(project.container ? project.modules.map(m => m.project) : [project.project], project.container);
  const roles = savedRoles(project, ecus).roles;
  const summaries = await loadTypeSummaries(ecus);
  const rows: TableRow[] = [];
  // Bound the number of concurrent link requests for large projects.
  for (const part of chunks(ecus, 8)) {
    rows.push(...await Promise.all(part.map(async ecu => {
      let variants = { hwVariants: [] as string[], vehicleVariants: [] as string[] };
      let variantError = '';
      try { variants = await loadVariants(ecu); }
      catch (error) { variantError = errText(error); }
      return { ecu, role: roles[ecu.pk], ...summaries.get(ecu.pk)!, ...variants, variantError };
    })));
  }
  return rows;
}

/** Action outputs identify the exact mapping by primary key, never its friendly name. */
export function selectedMappingSet(keys: string[]) {
  return q(VeomEcuProjectMapping).where({ primaryKey_: { $in: keys } });
}
