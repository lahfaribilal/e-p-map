import { FoundryWidget, useFoundryWidgetContext } from "@osdk/widget.client-react";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { client } from "./client";
import EditLightConfScopeConfig from "./editlightconfscope.config";
import {
  ROLE_LABEL, ROLES, errText, loadSelectedProject, loadEcus, loadDetectionTypes, savedRoles, saveScope,
  loadParameterDefinitions, saveDetectionParameters, detectionEnabled, definitionDeprecated,
  type Ecu, type ModuleInfo, type Role, type ParameterDefinition,
} from "./editlightconfscope";
import "./editlightconfscope.css";

const useWidgetContext = useFoundryWidgetContext.withTypes<typeof EditLightConfScopeConfig>();
const sameRoles = (a: Record<string, Role>, b: Record<string, Role>) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

function LoadingRows({ label }: { label: string }) {
  return <div className="lc-loading" role="status"><span className="lc-sr">{label}</span>
    <div aria-hidden="true">{Array.from({ length: 5 }, (_, row) => <div className="lc-skeleton-row" key={row}>
      {Array.from({ length: 3 }, (_, cell) => <span key={cell} className="lc-skeleton" />)}
    </div>)}</div>
  </div>;
}

export function ParameterEditor({ project, ecu, onBack }: { project: ModuleInfo; ecu: Ecu; onBack: () => void }) {
  const [definitions, setDefinitions] = useState<ParameterDefinition[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const saveLock = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await loadParameterDefinitions(ecu);
      if (!active.current) return;
      setDefinitions(rows);
      setSelected(Object.fromEntries(rows.map((d) => [d.pk, detectionEnabled(d.useForConfDetection)])));
    } catch (e) {
      if (active.current) setError(errText(e));
    } finally {
      if (active.current) setLoading(false);
    }
  }, [ecu]);
  useEffect(() => {
    active.current = true;
    title.current?.focus();
    void load();
    return () => { active.current = false; };
  }, [load]);

  const back = () => { if (!saveLock.current) onBack(); };
  const dirty = definitions.some((d) => selected[d.pk] !== detectionEnabled(d.useForConfDetection));
  const save = async () => {
    if (saveLock.current || loading || !dirty) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    try {
      await saveDetectionParameters(project, ecu, definitions, selected, (saved) => {
        if (active.current) setDefinitions((rows) => rows.map((d) => d.pk === saved.pk ? saved : d));
      });
      if (active.current) onBack();
    } catch (e) {
      console.error("[EditLightConfScope] parameter save failed", e);
      if (active.current) setError(errText(e));
    } finally {
      saveLock.current = false;
      if (active.current) setSaving(false);
    }
  };

  return (
    <div className="lc-card">
      {saving && <div className="lc-progress" aria-hidden="true" />}
      <header className="lc-head">
        <div><h2 ref={title} tabIndex={-1}>ECU Mapping · {ecu.name}</h2><p className="lc-project">{ecu.project}</p></div>
        <button type="button" className="lc-icon" aria-label="Back to scope" onClick={back} disabled={saving}>×</button>
      </header>
      <div className="lc-body" role="region" aria-label="ECU parameter definitions">
        <p className="lc-note">Select the parameters to use for configuration detection.</p>
        <p className="lc-note lc-setup">Saving parameters keeps your unsaved ECU roles. Back discards parameter edits that have not been saved.</p>
        {loading && <LoadingRows label="Loading parameter definitions…" />}
        {error && <p className="lc-error" role="alert">{error} {!definitions.length && <button type="button" className="lc-btn" onClick={() => void load()} disabled={loading}>Retry</button>}</p>}
        {!loading && <div className="lc-grid lc-parameters">
          <table aria-label="ECU parameter definitions">
            <thead><tr><th scope="col">Parameter type</th><th scope="col">Product ID</th><th scope="col">Use for Conf Detection</th></tr></thead>
            <tbody>
              {!definitions.length && <tr><td colSpan={3}>No parameter definitions available.</td></tr>}
              {definitions.map((d) => <tr key={d.pk}>
                <th scope="row">{d.parameterType || "Unspecified"}{definitionDeprecated(d.deprecated) && <small>Deprecated</small>}</th>
                <td>{d.productId || "—"}</td>
                <td><input type="checkbox" aria-label={`Use ${d.parameterType || "parameter"} (${d.productId || "no Product ID"}, ${d.pk}) for Conf Detection`}
                  checked={selected[d.pk] ?? false} disabled={saving || (definitionDeprecated(d.deprecated) && !selected[d.pk])}
                  onChange={(event) => { const checked = event.target.checked; setSelected((values) => ({ ...values, [d.pk]: checked })); }} /></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
        {definitions.some((d) => definitionDeprecated(d.deprecated)) && <p className="lc-note lc-setup">Deprecated definitions cannot be enabled for detection.</p>}
      </div>
      <footer className="lc-foot">
        {dirty && <span className="lc-dirty">Unsaved parameter changes</span>}
        <button type="button" className="lc-btn" onClick={back} disabled={saving}>Back</button>
        <button type="button" className="lc-btn primary" onClick={() => void save()} disabled={loading || saving || !dirty}>{saving ? "Saving…" : "Save parameters"}</button>
      </footer>
    </div>
  );
}

export function ScopeEditor({ project }: { project: ModuleInfo }) {
  const { parameters, emitEvent } = useWidgetContext();
  // Refreshing the same selection must not reset unsaved roles.
  const initialProject = useRef(project).current;

  const [mod, setMod] = useState<ModuleInfo | null>(null);
  const [ecus, setEcus] = useState<Ecu[]>([]);
  const [types, setTypes] = useState<Map<string, string[]>>(new Map());
  const [saved, setSaved] = useState<Record<string, Role>>({});
  const [draft, setDraft] = useState<Record<string, Role>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [mapping, setMapping] = useState<Ecu | null>(null);
  const scopeBody = useRef<HTMLDivElement>(null);
  const returnTo = useRef<{ pk: string; scrollTop: number } | null>(null);
  const active = useRef(false);
  const saveLock = useRef(false);
  const refreshSequence = useRef(0);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const m = initialProject;
      const list = await loadEcus(m.container ? m.modules.map((x) => x.project) : [m.project], m.container);
      const [t, s] = await Promise.all([loadDetectionTypes(list), Promise.resolve(savedRoles(m, list))]);
      if (!active.current) return;
      if (m.container && m.modules.length === 0) throw new Error("This container has no linked module project (Linked Module is empty or not found).");
      setMod(m);
      setEcus(list);
      setTypes(t);
      setSaved(s.roles);
      setDraft(s.roles);
    } catch (e) {
      console.error("[EditLightConfScope] load failed", e);
      if (active.current) setError(errText(e));
    } finally {
      if (active.current) setLoading(false);
    }
  }, [initialProject]);
  useEffect(() => void load(), [load]);

  /** Detection parameters only: the draft roles stay as they are (back from an ECU mapping). */
  const refreshWarning = useCallback(async () => {
    if (!ecus.length) return;
    const sequence = ++refreshSequence.current;
    setRefreshing(true);
    setRefreshError("");
    try {
      const nextTypes = await loadDetectionTypes(ecus);
      if (active.current && sequence === refreshSequence.current) setTypes(nextTypes);
    } catch (e) {
      if (active.current && sequence === refreshSequence.current) setRefreshError(`Could not refresh detection parameters: ${errText(e)}`);
    } finally {
      if (active.current && sequence === refreshSequence.current) setRefreshing(false);
    }
  }, [ecus]);
  const refreshRef = useRef(refreshWarning);
  refreshRef.current = refreshWarning;
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") void refreshRef.current(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
  useEffect(() => { void refreshRef.current(); }, [parameters.values.mappingRefreshKey]);
  useEffect(() => {
    if (mapping || !returnTo.current) return;
    const previous = returnTo.current;
    returnTo.current = null;
    document.getElementById(`lc-role-${previous.pk}-${draft[previous.pk]}`)?.focus({ preventScroll: true });
    if (scopeBody.current) scopeBody.current.scrollTop = previous.scrollTop;
  }, [mapping, draft]);

  const inScope = useMemo(() => ecus.filter((e) => (draft[e.pk] ?? "out") !== "out"), [ecus, draft]);
  const missing = useMemo(() => inScope.filter((e) => (types.get(e.pk) ?? []).length === 0), [inScope, types]);
  const dirty = !sameRoles(saved, draft);
  const canSave = inScope.length > 0 && !saving && !loading;

  const setRole = (pk: string, role: Role) => {
    if (saveLock.current) return;
    setStatus("");
    const selected = ecus.find((ecu) => ecu.pk === pk);
    setDraft((d) => {
      const next = { ...d };
      for (const ecu of ecus) if (ecu.pk === pk || ecu.value === selected?.value) next[ecu.pk] = role;
      return next;
    });
  };

  const cancel = () => {
    if (saveLock.current) return;
    setDraft(saved);
    setStatus("");
    setError("");
    emitEvent("scopeCancelled", { parameterUpdates: { result: "cancelled" } });
  };

  const save = async () => {
    if (!mod || !canSave || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    try {
      await saveScope(mod, ecus, draft);
      if (!active.current) return;
      setSaved(draft);
      setStatus("ECU Conf scope saved.");
      emitEvent("scopeSaved", { parameterUpdates: { result: "saved" } });
    } catch (e) {
      console.error("[EditLightConfScope] save failed", e);
      if (active.current) setError(errText(e));
    } finally {
      saveLock.current = false;
      if (active.current) setSaving(false);
    }
  };

  if (mapping && mod) return <ParameterEditor key={mapping.pk} project={mod} ecu={mapping} onBack={() => { setMapping(null); void refreshWarning(); }} />;

  return (
    <div className="lc-card">
      {(saving || refreshing) && <div className="lc-progress" aria-hidden="true" />}
      <header className="lc-head">
        <div>
          <h2 id="lc-title">Edit Light Conf Scope</h2>
          {mod && (
            <p className="lc-project">
              <span className="lc-module">{mod.container ? "Container" : "Module"}</span>{mod.project}
              {mod.container && <span className="lc-mods">· {mod.modules.length} module{mod.modules.length > 1 ? "s" : ""}: {mod.modules.map((m) => m.project).join(", ")}</span>}
            </p>
          )}
        </div>
        <button type="button" className="lc-icon" aria-label="Close and discard changes" onClick={cancel} disabled={saving}>×</button>
      </header>

      <div ref={scopeBody} className="lc-body" role="region" aria-label="ECU scope and detection parameters">
        {loading && <LoadingRows label="Loading ECUs and detection parameters…" />}
        {error && <p className="lc-error" role="alert">{error}</p>}
        {refreshError && <p className="lc-error" role="alert">{refreshError} <button type="button" className="lc-btn" onClick={() => void refreshWarning()} disabled={refreshing}>Retry refresh</button></p>}

        {mod && (
          <>
            <p className="lc-note">Required ECUs must match. Optional ECUs are checked when the expected and observed references are available.</p>
            {mod.container && <p className="lc-note">ECUs from different modules can have different roles.</p>}
            <div className="lc-grid">
              <table aria-label="Light detection by ECU">
                <thead>
                  <tr><th scope="col">ECU</th>{mod?.container && <th scope="col">Module</th>}<th scope="col">Parameters enabled for detection</th><th scope="col">Light detection</th></tr>
                </thead>
                <tbody>
                  {ecus.length === 0 && !loading && <tr><td colSpan={mod.container ? 4 : 3} className="lc-empty">No ECU is linked to this project.</td></tr>}
                  {ecus.map((e) => {
                    const role = draft[e.pk] ?? "out";
                    const list = types.get(e.pk) ?? [];
                    return (
                      <tr key={e.pk}>
                        <th scope="row">{e.name}{e.family && <small>{e.family}</small>}</th>
                        {mod?.container && <td className="lc-proj">{e.project}</td>}
                        <td>
                          {list.length ? <span className="lc-tags">{list.map((t) => <span key={t} className="lc-tag">{t}</span>)}</span>
                            : <span className={role === "out" ? "lc-none" : "lc-none lc-flag"}>None enabled</span>}
                        </td>
                        <td>
                          <fieldset className="lc-roles" disabled={saving}>
                            <legend className="lc-sr">Light detection role for {e.name}</legend>
                            {ROLES.map((r) => (
                              <label key={r} className={`lc-role ${r}`}>
                                <input type="radio" id={`lc-role-${e.pk}-${r}`} className="lc-sr" name={`role-${e.pk}`} value={r} checked={role === r} onChange={() => setRole(e.pk, r)} />
                                <span>{ROLE_LABEL[r]}</span>
                              </label>
                            ))}
                          </fieldset>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="lc-note lc-setup"><strong>Detection parameters.</strong> In each in-scope ECU mapping, enable the parameters xCode should use to compare software references.</p>
            {ecus.length > 0 && inScope.length === 0 && <p className="lc-note lc-warnline" role="status">Set at least one ECU to Required or Optional to save the scope.</p>}

            {missing.length > 0 && (
              <section className="lc-warning" aria-labelledby="lc-warning-title">
                <span className="lc-warning-icon" aria-hidden="true">!</span>
                <div>
                  <p className="lc-warning-title" id="lc-warning-title">Detection parameters missing</p>
                  <p className="lc-warning-text">
                    {missing.length === 1 ? "No parameter is enabled for detection in this ECU mapping." : "No parameter is enabled for detection in these ECU mappings."}
                  </p>
                  <ul className="lc-links">
                    {missing.map((e) => (
                      <li key={e.pk}>
                        <button type="button" disabled={saving} onClick={() => {
                          returnTo.current = { pk: e.pk, scrollTop: scopeBody.current?.scrollTop ?? 0 };
                          setMapping(e);
                        }}>Open {e.name}{mod?.container ? ` (${e.project})` : ""} mapping</button>
                      </li>
                    ))}
                    <li><button type="button" className="lc-refresh" onClick={() => void refreshWarning()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh"}</button></li>
                  </ul>
                </div>
              </section>
            )}
            <span role="status" className="lc-sr">{missing.length ? `Detection parameters missing for ${missing.map((e) => e.name).join(", ")}.` : ""}</span>
            {status && <p className="lc-saved" role="status">{status}</p>}
          </>
        )}
      </div>

      <footer className="lc-foot">
        {dirty && <span className="lc-dirty">Unsaved changes</span>}
        <button type="button" className="lc-btn" onClick={cancel} disabled={saving}>Cancel</button>
        <button type="button" className="lc-btn primary" onClick={() => void save()} disabled={!canSave}>{saving ? "Saving…" : "Save scope"}</button>
      </footer>
    </div>
  );
}

// Remount for a different selected project so stale requests cannot replace its draft.
export function EditLightConfScope() {
  const { parameters } = useWidgetContext();
  const objectSet = parameters.values.selectedProject?.objectSet;
  const [selection, setSelection] = useState<{
    objectSet: typeof objectSet;
    project: ModuleInfo | null;
    error: string;
  }>({ objectSet: undefined, project: null, error: "" });

  useEffect(() => {
    let current = true;
    if (!objectSet) {
      setSelection({ objectSet: undefined, project: null, error: "" });
      return;
    }
    void loadSelectedProject(objectSet).then(
      (project) => { if (current) setSelection({ objectSet, project, error: "" }); },
      (error: unknown) => { if (current) setSelection({ objectSet, project: null, error: errText(error) }); },
    );
    return () => { current = false; };
  }, [objectSet]);

  if (!objectSet) return <div className="lc-card"><p className="lc-empty">Bind “Selected Project” to an object set containing the opened Project Module.</p></div>;
  const pending = selection.objectSet !== objectSet;
  return (
    <>
      {pending && <div className="lc-card"><header className="lc-head"><h2>Edit Light Conf Scope</h2></header><div className="lc-body"><LoadingRows label="Loading selected Project…" /></div></div>}
      {!pending && selection.error && <div className="lc-card"><p className="lc-error" role="alert">{selection.error}</p></div>}
      {!pending && !selection.error && !selection.project && <div className="lc-card"><p className="lc-empty">Select a Project Module to edit its light configuration scope.</p></div>}
      {selection.project && (
        <div hidden={pending} className="lc-viewport">
          <ScopeEditor key={selection.project.pk} project={selection.project} />
        </div>
      )}
    </>
  );
}

/* ================================================================== */
/* Safety net and entry point                                          */
/* ================================================================== */

class Guard extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: unknown) {
    return { error: errText(e) };
  }
  componentDidCatch(err: unknown) {
    console.error("Edit Light Conf Scope: the window crashed", err);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="lc-card" role="alert">
        <p className="lc-error">The window could not be displayed: {this.state.error}</p>
        <button type="button" className="lc-btn primary" onClick={() => this.setState({ error: "" })}>Try again</button>
      </div>
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <Guard>
    <FoundryWidget client={client} config={EditLightConfScopeConfig}>
      <Guard>
        <EditLightConfScope />
      </Guard>
    </FoundryWidget>
  </Guard>,
);
