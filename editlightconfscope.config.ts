import { defineConfig } from "@osdk/widget.client";

/**
 * Bind moduleKey to the selected Project Module primary key.
 * openMapping: open mappingToOpen in a mapping overlay, preserving this widget.
 * When the mapping closes, increment mappingRefreshKey to refresh the warning.
 * scopeSaved: refresh host data and close the scope overlay.
 * scopeCancelled: close the scope overlay.
 *
 * client.ts belongs to this widget; SDK, Vite and Foundry configuration come from the host project.
 * Register editlightconfscope.html as another Vite HTML build input.
 */
export default defineConfig({
  id: "editLightConfScope",
  name: "Edit Light Conf Scope",
  description: "Assign Required, Optional or Out of scope to each linked ECU.",
  type: "workshop",
  parameters: {
    moduleKey: { displayName: "Project primary key", type: "string" },
    mappingToOpen: { displayName: "ECU mapping to open (primary key)", type: "string" },
    mappingRefreshKey: { displayName: "Mapping return refresh counter", type: "number" },
    result: { displayName: "Result (saved | cancelled)", type: "string" },
  },
  events: {
    scopeSaved: { displayName: "Scope saved", parameterUpdateIds: ["result"] },
    scopeCancelled: { displayName: "Scope cancelled", parameterUpdateIds: ["result"] },
    openMapping: { displayName: "Open ECU mapping", parameterUpdateIds: ["mappingToOpen"] },
  },
});
