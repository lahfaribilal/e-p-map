# Linked ECUs List

Independent source-only widget. Copy these runtime files flat into the existing Foundry src directory:
linkedecusclient.ts, linkedecus.ts, linkedecus.config.ts, linkedecus.tsx, linkedecus.css, linkedecus.html.
Register ./src/linkedecus.html as a Vite HTML input. No imports from the scope widget.

Bind Selected Project to an object set containing exactly the opened Project Module. Use a bounded widget height (for example Absolute 400px); the table scrolls inside that space. This adds the table view and its own toolbar; existing Workshop views and action forms remain intact.

Checkbox selection is local until an action button is clicked. A click emits an event with the current object-set outputs; it does not invoke an Ontology Action. The host opens the existing action overlay and its form reads the bound output variables.

| Button | Widget event | Parameter updates |
| --- | --- | --- |
| Create New Mapping | createMapping | actionProject |
| Modify Mapping | modifyMapping | actionProject, selectedMappings |
| Edit ECU Name | editEcuName | actionProject, selectedMappings |
| Delete Mapping | deleteMapping | actionProject, selectedMappings |

Bind actionProject (Project Module object set) and selectedMappings (ECU Project Mapping object set) to writable Workshop variables. Bind each event to opening its overlay; configure the form inputs from those variables, adapting a singleton set to a single object where required by the form. Modify/Edit/Delete require exactly one checked mapping. Create uses the opened Project, including the Container itself. Mapping identity is the primary key, so duplicate display names remain distinct. Outputs represent the last requested action context, not a live selection feed; do not attach unrelated toolbar actions to them expecting live checkbox synchronization.

The Module title is Linked ECUs List; the Container title is ECU linked to Container through Module. All action buttons are disabled while Project/table loading or refresh is in progress. All four overlay bindings and their form inputs are confirmed working by the user. Existing parameters, events and payloads are unchanged by the UX update.

refreshKey is an optional number input: increment after external scope or mapping saves. Refresh reloads Project roles, mappings, parameter summaries and linked variants. Returning from the parameter editor refreshes only that mapping's parameter summary, retaining the table, row selection and scroll position. Explicit full refreshes retain the visible table while data loads. Host automatic refresh is confirmed working after action submissions and scopeSaved.

Module and Container roles use the existing scope widget rules independently. Parameter edits save immediately through editVeomEcuParameterDefinitions and do not change roles. Partial saves and metadata preservation follow the existing editor behavior.

Selected parameter types exclude deprecated definitions. Defined parameter types currently include all definitions, including deprecated; confirm this business interpretation. Each nonblank type is listed once, regardless of Product ID. Out-of-scope mappings retain their selected parameter summaries.

HW variant: ecuMappingEcuDiversities → diversityLabel. Vehicle variant: vehicleContextVariants → vehicleContextVariantName. Both links load all pages. Missing values show a dash; lookup failures are reported per row. At most eight mappings load their variant links concurrently.

The later UX proposal is local under workspace specs; no preview is included in this widget folder. Generated SDK dependencies and the Foundry host build remain in the user's environment. This widget lives in its own folder in the shared e-p-map repository.


## Table presentation

All nine columns are shown by default, with a 1040px minimum width. Focused view hides aliases, IEA and variants; switch to All columns to restore them. Containers group rows under prominent Module headings. Long value lists expand in place. No search bar is included. Create uses solid green; Modify amber, Edit ECU Name blue and Delete red use restrained tinted outlines. Labels and existing event payloads remain unchanged.

Initial loading uses skeleton rows. Background refresh keeps rows, selection and scroll visible with a progress line. A compact accessible refresh icon remains available. Existing Workshop bindings require no changes. No tabindex zero was introduced; animations respect reduced-motion preferences.

## Verification

Nine business mocks, seven production React scenarios and a structural selection-type regression pass. Four TypeScript/TSX files parse. These checks use temporary installed TypeScript, React and jsdom tooling; they are not a generated-SDK typecheck or a live Foundry build.

Run tests with TypeScript available via TYPESCRIPT_PATH (or installed as typescript), and React, react-dom and jsdom resolvable (for example through NODE_PATH):

    node tests/business.cjs
    node tests/components.cjs
    node tests/selection-types.cjs

The selection loader consumes a minimal fetchPage contract to avoid coupling its input to a specific installed @osdk/api copy. The table and parameter scroll regions do not use tabindex zero.
