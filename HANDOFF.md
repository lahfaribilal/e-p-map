# Handoff: Light Conf Scope widget

## Resume here

**The widget exists, is pushed to GitHub, and has been embedded in a Workshop overlay. The next task is to wire and live-test the warning's “Open … mapping” link, preserve unsaved ECU roles on return, and refresh the missing-parameter warning.**

Do not restart implementation, recreate the Foundry scaffold, or reopen already-resolved architecture questions. Start with one Module and one ECU whose warning link is visible. Establish the actual mapping destination with the user, wire that path, and test it before expanding to Containers.

## Working agreement

- This is a Palantir Foundry ticket. The full SDK, dependencies, Vite configuration, and live Workshop app are in the user's Foundry environment.
- This local repository supplies files for copying into that environment. Focused mock checks are sufficient locally; do not try to recreate the whole application or make it run against Foundry locally.
- The user wants an HTML preview with UI changes. Keep `preview.html` aligned with the widget. It is a local demonstration, not a Foundry widget entry point.
- The widget must own its `client.ts`. Do not restore an import from a parent/shared client.
- Git concerns **only this widget folder**. The surrounding context workspace is not a Git repository. Do not initialize Git there or add the surrounding assets/specifications to this repository.
- Ask targeted questions for missing project evidence; check official documentation for platform details. Avoid an endless dependency inventory or speculative rewrites.
- Use the supplied drafts as reference, not runtime dependencies. The user confirmed the Action contracts in those drafts are real.
- Read the surrounding workspace's `AGENTS.md` and `.agents/skills/osdk-widget-dev/SKILL.md` when available. User instructions override the skill's default preference for a shared client.
- The Windows sandbox launcher can fail with `CreateProcessSecurityEnvironment failed (HRESULT = 0x80070002)`. PowerShell with justified sandbox escalation has worked. Never print tokens or credentials.

## Repository and files

- Remote: <https://github.com/lahfaribilal/e-p-map>
- Branch: `main`
- Last runtime change at handoff: [`9455b78`](https://github.com/lahfaribilal/e-p-map/commit/9455b78d7048f0682baccc3be3305d9db681ee0c), exporting the two React components to remove Fast Refresh lint warnings.
- Local widget repository: `C:/Users/u34f36/Desktop/main/work/sprints/sprint-15-dec/xcode_v2_200_and_200_1/edit-light-conf-scope`

| File | Responsibility |
| --- | --- |
| `client.ts` | Widget-owned OSDK client: generated `$ontologyRid`, `window.location.origin`, `createFoundryWidgetTokenProvider()` |
| `editlightconfscope.ts` | Project selection, ECU/parameter queries, saved role calculation, Action calls |
| `editlightconfscope.config.ts` | Workshop input/output parameter and event contracts; binding notes |
| `editlightconfscope.tsx` | UI, draft state, navigation events, refresh handling, React mounting |
| `editlightconfscope.css` | Container-filling layout with a scrolling body and fixed header/footer |
| `editlightconfscope.html` | Production widget entry point |
| `preview.html` | Browser-openable sample-data preview using the same stylesheet; no Foundry dependencies |

The user copied **all runtime files directly into Foundry `src/`, without a widget subfolder**, including the production HTML. Preserve this integration arrangement when providing paths or copy instructions.

```text
Foundry repository/
  vite.config.ts                 # User-owned existing setup
  src/
    client.ts
    editlightconfscope.ts
    editlightconfscope.config.ts
    editlightconfscope.tsx
    editlightconfscope.css
    editlightconfscope.html
    vite-env.d.ts
```

Production HTML script: `./editlightconfscope.tsx`.

Vite widget input: `./src/editlightconfscope.html`. Keep other inputs only if they still have valid entry scripts/configs. Do not register `preview.html`. A previous screenshot also had `./index.html`; we suggested removing that input if its original widget had been removed. The user subsequently reached the widget preview; the exact cause of the original timeout was not independently established.

## Business context and required behavior

- Ontology object type: **Project Module**, exported as `VeomProjectModule`. In discussion, call its instances **Projects**.
- A Project can be a **Module** or **Container**. The backing dataset calls a Container **Program**.
- Opening a Project shows its properties and linked **ECUs**. Here, ECUs are instances of `VeomEcuProjectMapping`.
- Replace the two existing buttons, **Edit Light Conf Scope** and **Set ECU as Optional – Light Detection**, with one **Edit Light Conf Scope** editor.
- One role per ECU: Required, Optional, Out of scope. At least one ECU must be Required or Optional to save.
- For Module mappings, the confirmed business properties are `lightConfScope` and `mandatoryForLightDetection`: Required = true/true; Optional = true/false; Out of scope = false, with mandatory-state handling delegated to the existing Actions.
- Save scope and optional settings through the existing Action contracts. Cancel discards unsaved role changes.
- Existing full-scope Projects should initially show every ECU as Required.
- Show one nonblocking warning listing in-scope ECUs with no enabled detection parameter. Link each to its mapping. Preserve draft roles and refresh the warning after returning. Warning presence must not disable Save.

### Current read/write implementation

`loadSelectedProject()` reads up to two objects from the supplied typed object set. Empty selection returns no Project; multiple selection is rejected. It uses the selected object directly, without fetching it again by primary key.

The draft's property-query approach is retained; the widget does **not** traverse a generated Ontology link:

- Module: query ECU mappings where `projectConcerned` matches the Project's `projectName`.
- Container: resolve `linkedModule` entries to Module objects, then query mappings for their project names. Unresolved linked Modules produce an error rather than silently shrinking the scope.
- Container detection follows the draft: linked Modules exist, or `projectArch` contains Program/Container.
- Initial roles use Project `ecuConfScope` and optional-list properties where present, otherwise mapping flags. Container fallback uses `lightConfScopeForProgram` and `mandatoryForLightDetectionForProgram` lists.
- An empty explicit scope list defaults every ECU to Required. Where scope lists are absent and no mapping is in scope, the draft's legacy full-scope fallback also defaults every ECU to Required.
- Query `VeomEcuParameterDefinitions` through `ecuMappingId`, counting enabled `useForConfDetection` parameters and excluding deprecated definitions.
- Existing spelling fallbacks are centralized in `PROP`. The Action contracts are confirmed; not every property fallback or legacy inference has been independently validated against live schemas. Ask for exact evidence only if a concrete discrepancy arises.

| Project type | Scope Action | Optional settings Action |
| --- | --- | --- |
| Module | `linkToEcu` | `ecuConfFaculativeScope` |
| Container | `chooseEcu` | `programEcuConfFacultativeScope` |

**Material limitation:** these are two sequential Actions, not one transaction. If the second fails, scope has already persisted. The UI reports this partial failure and allows retry. Do not claim atomicity or rollback, or that Cancel undoes already-applied Actions. Whether a combined backend Action is needed remains a separate decision, not a prerequisite for testing mapping navigation.

Actions store ECU names. The UI therefore synchronizes roles for duplicate ECU names across linked Modules, deduplicates saved names, and validates against conflicting duplicate roles. Verify this with a Container during acceptance testing.

## Workshop contract: current source of truth

| Parameter | Type | Intended binding |
| --- | --- | --- |
| `selectedProject` | `objectSet`, `allowedType: VeomProjectModule` | An object set containing exactly the currently opened Project |
| `mappingToOpen` | string | Widget output: clicked ECU mapping's **primary key**, not its name or RID |
| `mappingRefreshKey` | number | Host input: change/increment when returning from the mapping editor |
| `result` | string | Widget output: `saved` or `cancelled` |

| Event | Widget update | Host behavior required |
| --- | --- | --- |
| `openMapping` | `mappingToOpen = e.pk` | Resolve/select the corresponding mapping and open the real mapping editor |
| `scopeSaved` | `result = "saved"` | Refresh relevant host data and close the scope overlay |
| `scopeCancelled` | `result = "cancelled"` | Close the scope overlay |

`moduleKey` is obsolete and removed. The user specifically requested the typed object-set input; do not revert to manual primary-key entry.

## Immediate investigation: mapping navigation

### Established

- The missing-parameter link emits `openMapping` with `parameterUpdates: { mappingToOpen: e.pk }`.
- The widget does **not** contain the real mapping editor or a verified Foundry URL for it.
- `preview.html` has a sample mapping dialog based on the mockup. This does not prove live navigation works and is not a production destination to wire.
- Returning can refresh parameter data via `mappingRefreshKey`, window focus, visibility, or the manual Refresh button. The explicit host counter is the reliable integration path to establish; focus/visibility alone may not change between Workshop overlays.
- Refreshing the warning leaves draft roles alone. The editor stays mounted across refreshes of the same selected Project. A different Project gets a fresh editor.
- Actual draft preservation still depends on Workshop keeping the scope widget mounted. Unmounting/reopening it loses local draft state. No persistent draft storage was implemented.
- Official Workshop guidance supports **Normal mount + Never unmount** for preserving local form state. Consider this setting for this scope widget specifically if the navigation hides its layout; verify it in the user's environment. Navigating away from the Workshop module still resets widgets. Do not assume this setting alone wires the return event or refresh counter.

### Ask for this evidence next

Ask the user to show **the existing ECU mapping editor and the current button/link configuration used to open it**. Determine whether the target is an overlay, page, embedded module, or another application. Do not invent a destination URL, Action, relationship API name, or Workshop variable.

Then inspect only the necessary host variables/event configuration:

1. Which selected mapping object/object-set variable feeds that editor?
2. How can `mappingToOpen` select that exact mapping? If filtering an object set, establish the real primary-key property API name/schema; `$primaryKey` is OSDK metadata and must not be assumed to be a Workshop filter property name.
3. How does the target save detection parameter settings and close/return?
4. Can the scope overlay/widget remain mounted while that editor opens? Check mount/unmount behavior as well as which overlays are closed.

Wire one Module POC before generalizing. Confirm parameter update/event consumption timing using the live Workshop variables or message log. On mapping return, increment `mappingRefreshKey`; do not reload the entire scope or reinitialize draft roles.

### Live test sequence

1. Open a Module's scope editor; choose an in-scope ECU with no enabled parameters.
2. Make an unsaved role change on another ECU. Record both saved and draft state.
3. Click the warning link. Verify `mappingToOpen` equals the clicked mapping's primary key and the correct mapping opens.
4. Enable a detection parameter, save it, and return.
5. Verify the draft role change survives, the warning refreshes and drops the repaired ECU, and the scope has not been saved implicitly.
6. Repeat returning without saving mapping changes; the warning should remain.
7. Verify Save stays available while other ECUs still trigger the warning.
8. Cancel the scope draft and reopen: role changes should be discarded; separately saved mapping parameter changes should remain.
9. Save a role change and reopen: confirm actual persisted scope/optional properties, not only a success message.
10. Repeat the key flow on a Container, including similarly named ECUs from different Modules and correct mapping targeting.

Also check empty/multiple Project selections and switching selected Projects. Do not call acceptance complete until navigation, return, draft preservation, and persisted roles have been demonstrated in Foundry.

## Latest live issue: overlay sizing

The user embedded the widget in overlay `edit light conf scope`, with child widget `edit-conf-scope-widget`. Their latest screenshot showed a narrow/short modal, an Auto (max) widget height capped at 600 px, and nested scrollbars.

Current CSS uses `height: 100%` on `html`, `body`, `#root`, and `.lc-card`, a 360 px minimum card height, and `.lc-body { flex: 1; min-height: 0; overflow: auto; }`. It is intended to fill an Absolute/Flex host container rather than size the host by its content.

Last advice given, **not yet confirmed by a new screenshot**:

1. Widget Display → Row height: **Absolute**, initially **600 px**, rather than Auto (max).
2. Select the parent overlay and increase its **Size** for adequate table width.
3. Use small/zero section padding.

Target: header and Save/Cancel footer stay visible; only the body scrolls vertically. Confirm host settings before rewriting CSS. If sizing is still broken, request the parent overlay and containing section settings, not another complete application inventory.

## Validation and unresolved diagnostics

- Initial isolated checks: TypeScript/TSX syntax plus 13 mocked business checks covering Module/Container roles and Action payloads, full-scope defaults, missing parameters, query failures, duplicate names, and sequential Action failures.
- Client change: mocked origin, ontology RID, token-provider wiring, exported instance, and both local client imports.
- Object-set change: mocked empty/single/multiple/paged/error selections and Container resolution, config contract, syntax, and eight preview interaction checks.
- Lint fix: reproduced the two `react-refresh/only-export-components` warnings, then verified zero warnings under that rule after exporting `ScopeEditor` and `EditLightConfScope`. Do not claim a full host ESLint/typecheck from this isolated check.
- Test tooling/scripts were installed/written **outside the repository in Windows temp folders** (`light-conf-scope-check`, `light-conf-preview-check`, `light-conf-lint-check`). They are not committed reproducible test infrastructure. Do not assume they exist on another machine.
- No local full application build or live SDK typecheck was performed. This follows the user's requested workflow.
- User's Foundry job failed on the two Fast Refresh warnings because ESLint runs with `--max-warnings 0`. Commit `9455b78` fixes those in local source. A subsequent successful Foundry job has not been supplied.
- That job also warned about a changed `package-lock.json` and unapproved esbuild install scripts. Those were not the shown cause of failure; no host dependency changes were made here.
- A red underline on the CSS import remains unexplained. The CSS filename/path matched, and the user's `src/vite-env.d.ts` already contained `/// <reference types="vite/client" />`. No exact hover/TypeScript diagnostic was supplied. Do not claim the lint fix resolved it or keep suggesting the already-present Vite reference.
- If needed, ask for the exact diagnostic or run in the full Foundry environment: `npx tsc --noEmit --pretty false`; use the actual host lint command for lint failures.

## References

### Workspace evidence (outside this Git repository)

These relative links work in the current surrounding context workspace; the linked files were intentionally not added to GitHub:

- [Workspace instructions](../AGENTS.md)
- [Foundry widget skill](../.agents/skills/osdk-widget-dev/SKILL.md)
- [Client request](../specs/REQUEST.md)
- [Client interactive mockup](../specs/mockup.html)
- [Main Projects interface](../assets/screenshots/main-interface.png)
- [Opened Project interface and original two buttons](../assets/screenshots/project-interface.png)
- [Reference TSX draft](../assets/code-drafts/editconfscope.tsx)
- [Reference config draft](../assets/code-drafts/editconfscope.config.ts)
- [Reference CSS draft](../assets/code-drafts/editconfscope.css)

Relevant user-supplied screenshots in this chat, not versioned assets:

- [2026-12-15_15h41_20.png](C:/Users/u34f36/Pictures/Screenpresso/2026-12-15_15h41_20.png): Foundry `src/` file arrangement and Vite inputs.
- [2026-12-15_15h44_07.png](C:/Users/u34f36/Pictures/Screenpresso/2026-12-15_15h44_07.png): widget preview with the old string bindings.
- [2026-12-15_16h04_25.png](C:/Users/u34f36/Pictures/Screenpresso/2026-12-15_16h04_25.png): existing correct Vite client type reference.
- [2026-12-15_16h31_53.png](C:/Users/u34f36/Pictures/Screenpresso/2026-12-15_16h31_53.png): live Workshop overlay sizing problem; latest live state.

### Official platform references

- [Widget parameters and events, including typed object sets](https://www.palantir.com/docs/foundry/custom-widgets/parameters-and-events)
- [Widget-owned OSDK client and authentication](https://www.palantir.com/docs/foundry/custom-widgets/use-osdk)
- [Add a widget / HTML and Vite entry points](https://www.palantir.com/docs/foundry/custom-widgets/additional-widget)
- [Plugin config discovery and publishing](https://palantir.github.io/osdk-ts/widgets/publish)
- [Widget auto sizing: container-filling versus content-driven](https://www.palantir.com/docs/foundry/custom-widgets/auto-sizing)
- [Workshop overlay, section, and padding controls](https://www.palantir.com/docs/foundry/workshop/concepts-layouts)
- [Workshop widget Absolute / Flex / Auto (max) sizing](https://www.palantir.com/docs/foundry/workshop/concepts-widgets)
- [Workshop widget display optimization and mounting](https://www.palantir.com/docs/foundry/workshop/widget-display-optimization)
- [OSDK object querying and pagination](https://www.palantir.com/docs/foundry/ontology-sdk/typescript-osdk)
- [Vite client typings](https://vite.dev/guide/features#client-types)

**Definition of the next completed milestone:** the real mapping editor opens for the correct ECU from the warning, returns to the same draft scope state, and refreshes the warning after a parameter change, demonstrated in Workshop. A sample dialog in the HTML preview or an emitted event alone is not sufficient.
