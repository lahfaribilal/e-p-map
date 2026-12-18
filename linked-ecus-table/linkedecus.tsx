import { FoundryWidget, useFoundryWidgetContext } from '@osdk/widget.client-react';
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { client } from './linkedecusclient';
import config from './linkedecus.config';
import {
  ROLE_LABEL, errText, loadSelectedProject, loadLinkedEcuRows, summarizeDefinitions, selectedMappingSet,
  loadParameterDefinitions, saveDetectionParameters, detectionEnabled, definitionDeprecated,
  type Ecu, type ModuleInfo, type ParameterDefinition, type TableRow,
} from './linkedecus';
import './linkedecus.css';

const useWidgetContext = useFoundryWidgetContext.withTypes<typeof config>();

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
      console.error("[LinkedEcusTable] parameter save failed", e);
      if (active.current) setError(errText(e));
    } finally {
      saveLock.current = false;
      if (active.current) setSaving(false);
    }
  };

  return (
    <div className="lc-card">
      <header className="lc-head">
        <div><h2 ref={title} tabIndex={-1}>ECU Mapping · {ecu.name}</h2><p className="lc-project">{ecu.project}</p></div>
        <button type="button" className="lc-icon" aria-label="Back to table" onClick={back} disabled={saving}>×</button>
      </header>
      <div className="lc-body" role="region" aria-label="ECU parameter definitions">
        <p className="lc-note">Select the parameters to use for configuration detection.</p>
        <p className="lc-note lc-setup">Back discards unsaved parameter edits. Saved parameters do not change the Project’s light detection roles.</p>
        {loading && <LoadingRows label="Loading parameter definitions…" compact />}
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



function Types({ values, empty, warning = false, selected = false }: { values: string[]; empty: string; warning?: boolean; selected?: boolean }) {
  return values.length ? <div className="lc-tags">{values.map(value => <span key={value} className={selected ? 'lc-tag' : 'lt-defined'}>{value}</span>)}</div>
    : <span className={warning ? 'lc-flag' : 'lc-none'}>{empty}</span>;
}

function LoadingRows({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div className={'lt-loading' + (compact ? ' compact' : '')} role="status">
    <span className="lc-sr">{label}</span>
    <div aria-hidden="true">{Array.from({ length: compact ? 3 : 6 }, (_, index) =>
      <div className="lt-skeleton-row" key={index}>{Array.from({ length: compact ? 3 : 6 }, (_, cell) =>
        <span className="lt-skeleton" key={cell} />)}</div>)}</div>
  </div>;
}

function Values({ values }: { values: string[] }) {
  if (!values.length) return <span className="lc-none">—</span>;
  return values.length === 1 ? <span className="lt-value">{values[0]}</span>
    : <details className="lt-values"><summary>{values[0]} <span>+{values.length - 1}</span></summary>
      <div>{values.join(' · ')}</div></details>;
}

function MappingDialog({ project, ecu, onBack }: { project: ModuleInfo; ecu: Ecu; onBack: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="lt-dialog" aria-label={'ECU Mapping · ' + ecu.name} onCancel={event => event.preventDefault()}>
    <ParameterEditor project={project} ecu={ecu} onBack={onBack} />
  </dialog>;
}

export function LinkedEcusTable() {
  const { parameters, emitEvent } = useWidgetContext();
  const objectSet = parameters.values.selectedProject?.objectSet;
  const refreshKey = parameters.values.refreshKey;
  const [project, setProject] = useState<ModuleInfo | null>(null);
  const [rows, setRows] = useState<TableRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mapping, setMapping] = useState<Ecu | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [requested, setRequested] = useState(0);
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const sequence = useRef(0);
  const displayedSelection = useRef<typeof objectSet>(undefined);
  const currentSelection = useRef(objectSet);
  currentSelection.current = objectSet;
  const completed = useRef<{ objectSet: typeof objectSet; refreshKey: typeof refreshKey; requested: number } | null>(null);
  const links = useRef(new Map<string, HTMLButtonElement>());
  const returnFocus = useRef<string | null>(null);
  useEffect(() => {
    if (!loading && returnFocus.current) {
      links.current.get(returnFocus.current)?.focus();
      returnFocus.current = null;
    }
  }, [loading, rows]);
  const refresh = useCallback(() => setRequested(value => value + 1), []);

  useEffect(() => {
    setMapping(null);
    setSelected(new Set());
    setSearch('');
  }, [objectSet]);

  useEffect(() => {
    // Defer external refreshes while the parameter draft is open.
    if (mapping) return;
    const previous = completed.current;
    if (previous && previous.objectSet === objectSet && previous.refreshKey === refreshKey && previous.requested === requested) return;
    let active = true;
    const request = ++sequence.current;
    const keepTable = displayedSelection.current === objectSet;
    setLoading(!keepTable);
    setRefreshing(keepTable);
    setError('');
    if (!keepTable) { setProject(null); setRows([]); }
    if (!objectSet) { setLoading(false); setRefreshing(false); return; }
    void (async () => {
      try {
        const nextProject = await loadSelectedProject(objectSet);
        const nextRows = nextProject ? await loadLinkedEcuRows(nextProject) : [];
        if (!active || request !== sequence.current) return;
        displayedSelection.current = objectSet;
        setProject(nextProject);
        setRows(nextRows);
        const keys = new Set(nextRows.map(row => row.ecu.pk));
        setSelected(previous => new Set([...previous].filter(key => keys.has(key))));
      } catch (cause) { if (active) setError(errText(cause)); }
      finally {
        if (active) {
          completed.current = { objectSet, refreshKey, requested };
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => { active = false; };
  }, [objectSet, refreshKey, requested, mapping]);

  const toggle = (key: string, checked: boolean) => setSelected(previous => {
    const next = new Set(previous);
    if (checked) next.add(key); else next.delete(key);
    return next;
  });
  const actionsReady = Boolean(project && objectSet && displayedSelection.current === objectSet && !loading && !refreshing && !error);
  const selectedKeys = rows.filter(row => selected.has(row.ecu.pk)).map(row => row.ecu.pk);
  const singleMapping = actionsReady && selectedKeys.length === 1;
  const query = search.trim().toLocaleLowerCase();
  const visibleRows = rows.filter(row => [row.ecu.name, row.ecu.family, row.ecu.project, ...row.ecu.displayAliases]
    .join(' ').toLocaleLowerCase().includes(query));
  const groups = new Map<string, TableRow[]>();
  for (const row of visibleRows) {
    const key = project?.container ? row.ecu.project : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const moduleCount = new Set(rows.map(row => row.ecu.project)).size;
  const requestAction = (event: 'createMapping' | 'modifyMapping' | 'editEcuName' | 'deleteMapping') => {
    if (!actionsReady || !objectSet) return;
    if (event === 'createMapping') {
      emitEvent('createMapping', { parameterUpdates: { actionProject: objectSet } });
    } else if (singleMapping) {
      emitEvent(event, { parameterUpdates: { actionProject: objectSet, selectedMappings: selectedMappingSet(selectedKeys) } });
    }
  };
  return <section className={'lt-widget' + (focused ? ' lt-focused' : '') + (refreshing ? ' lt-refreshing' : '')}>
    {refreshing && <div className="lt-progress" aria-hidden="true" />}
    <header className="lt-head"><div className="lt-title"><span className="lt-title-icon" aria-hidden="true">▤</span><h2>{project?.container ? 'ECU linked to Container through Module' : 'Linked ECUs List'}</h2>
      {project && <span className="lt-count">{rows.length} ECUs{project.container ? ` · ${moduleCount} Modules` : ''}</span>}</div><div className="lt-toolbar">
      <button type="button" className="lt-action create" disabled={!actionsReady} onClick={() => requestAction('createMapping')}>Create New Mapping</button>
      <button type="button" className="lt-action modify" disabled={!singleMapping} onClick={() => requestAction('modifyMapping')}>Modify Mapping</button>
      <button type="button" className="lt-action edit" disabled={!singleMapping} onClick={() => requestAction('editEcuName')}>Edit ECU Name</button>
      <button type="button" className="lt-action delete" disabled={!singleMapping} onClick={() => requestAction('deleteMapping')}>Delete Mapping</button>
    </div></header>
    <div className="lt-tools">
      <input className="lt-search" type="search" aria-label="Search ECUs, families, aliases or Modules" placeholder="Search ECUs, families or aliases…" value={search} disabled={loading || !project}
        onChange={event => { setSearch(event.target.value); setSelected(new Set()); }} />
      <button type="button" className="lt-view" aria-pressed={focused} title="Focused view hides aliases, IEA code and variants" onClick={() => setFocused(value => !value)}>View: {focused ? 'Focused' : 'All columns'}</button>
      <span className="lt-status" role="status"><span className={refreshing || loading ? 'lt-spinner' : error ? 'lt-status-error' : 'lt-status-dot'} aria-hidden="true" />
        {loading ? 'Loading ECU mappings…' : refreshing ? 'Refreshing ECU mappings…' : error ? 'Update failed' : project ? 'Up to date' : 'No project selected'}</span>
      <button type="button" className="lt-refresh" aria-label="Refresh linked ECUs" title="Refresh now · Saved actions refresh automatically" disabled={loading || refreshing || !objectSet} onClick={refresh}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M19 11a7 7 0 0 0-12-5L4 9m16 6-3 3A7 7 0 0 1 5 13" /></svg>
      </button>
    </div>
    {error && <p className="lc-error" role="alert">{error} <button type="button" className="lc-btn" onClick={refresh}>Retry</button></p>}
    {loading && <LoadingRows label="Loading linked ECUs and detection parameters…" />}
    {!loading && !error && !project && <p className="lc-empty">{objectSet ? 'Select one Project Module.' : 'Bind Selected Project to the opened Project Module.'}</p>}
    {project && <div className="lt-scroll" role="region" aria-label="Linked ECUs table">
      <table className="lt-table" aria-label="Linked ECUs"><thead><tr>
        <th scope="col"><span className="lc-sr">Select</span></th><th scope="col">ECU</th><th scope="col">ECU family</th><th scope="col">Light detection</th>
        <th scope="col" aria-label="Parameter types selected for detection">Selected parameters<br />for detection</th><th scope="col">Defined parameter<br />types</th>
        <th scope="col">ECU aliases</th><th scope="col">IEA code</th><th scope="col">HW variant</th><th scope="col">Vehicle variant</th>
      </tr></thead>
        {!visibleRows.length && <tbody><tr><td colSpan={10} className="lt-empty">{rows.length ? 'No ECUs match your search.' : 'No linked ECU mappings.'}</td></tr></tbody>}
        {[...groups].map(([module, moduleRows]) => <tbody key={module}>
        {project.container && <tr className="lt-module-group"><th scope="rowgroup" colSpan={10}><div className="lt-group-content"><span className="lt-group-label">Module</span><strong>{module}</strong><span>{moduleRows.length} ECUs</span></div></th></tr>}
        {moduleRows.map(row => <tr key={row.ecu.pk} className={(project.container ? 'lt-module-row ' : '') + (selected.has(row.ecu.pk) ? 'lt-selected' : '')}>
          <td><input type="checkbox" aria-label={'Select ' + row.ecu.name + ' (' + row.ecu.project + ')'} checked={selected.has(row.ecu.pk)} onChange={event => toggle(row.ecu.pk, event.target.checked)} /></td>
          <th scope="row"><button type="button" className="lt-link" aria-label={project.container ? `${row.ecu.name} · ${row.ecu.project}` : undefined} ref={node => { if (node) links.current.set(row.ecu.pk, node); else links.current.delete(row.ecu.pk); }} onClick={() => setMapping(row.ecu)}>{row.ecu.name}</button></th>
          <td>{row.ecu.family || '—'}</td><td><span className={'lt-role ' + row.role}>{ROLE_LABEL[row.role]}</span></td>
          <td><Types values={row.selectedTypes} empty="None selected" selected warning={row.role !== 'out'} /></td>
          <td><Types values={row.definedTypes} empty="None defined" /></td>
          <td><Values values={row.ecu.displayAliases} /></td><td><Values values={row.ecu.ieaCodes} /></td>
          <td>{row.variantError ? <span title={row.variantError}>Unable to load variants</span> : <Values values={row.hwVariants} />}</td>
          <td>{row.variantError ? <span title={row.variantError}>Unable to load variants</span> : <Values values={row.vehicleVariants} />}</td>
        </tr>)}
      </tbody>)}</table>
    </div>}
    {project && <footer className="lt-foot"><span role="status">{selectedKeys.length ? `${selectedKeys.length} selected` : `${visibleRows.length} of ${rows.length} mappings`}
      {selectedKeys.length > 0 && <button type="button" onClick={() => setSelected(new Set())}>Clear selection</button>}</span>
      <span>{selectedKeys.length > 1 ? 'Select one mapping to use its actions' : focused ? 'Aliases, IEA and variants hidden' : 'Select a row for mapping actions'}</span></footer>}
    {mapping && project && <MappingDialog key={project.pk + ':' + mapping.pk} project={project} ecu={mapping} onBack={() => {
      const ecu = mapping;
      const request = sequence.current;
      const selection = objectSet;
      returnFocus.current = ecu.pk;
      setMapping(null);
      // Only this mapping's definitions changed; keep the table and its scroll position.
      void loadParameterDefinitions(ecu).then(definitions => {
        if (sequence.current !== request || currentSelection.current !== selection) return;
        const summary = summarizeDefinitions(definitions);
        setRows(previous => previous.map(row => row.ecu.pk === ecu.pk ? { ...row, ...summary } : row));
      }, cause => {
        if (sequence.current === request && currentSelection.current === selection) setError('Could not refresh parameters: ' + errText(cause));
      });
    }} />}
  </section>;
}

class Guard extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: unknown) { return { error: errText(error) }; }
  render() {
    return this.state.error ? <p className="lc-error" role="alert">Unable to display Linked ECUs: {this.state.error}</p> : this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <Guard><FoundryWidget client={client} config={config}><LinkedEcusTable /></FoundryWidget></Guard>,
);
