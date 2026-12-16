import { defineConfig } from "@osdk/widget.client";
import { VeomProjectModule } from "@custom-widget/sdk";

/**
 * Bind selectedProject to an object set containing exactly the opened Project Module.
 * Warning links open an internal parameter editor, retaining draft roles.
 * openMapping/mappingToOpen are retained for compatibility; internal links do not emit them.
 * mappingRefreshKey optionally refreshes the warning after external mapping edits.
 * scopeSaved: refresh host data and close the scope overlay.
 * scopeCancelled: close the scope overlay.
 *
 * client.ts belongs to this widget; SDK, Vite and Foundry configuration come from the host project.
 * Register editlightconfscope.html as another Vite HTML build input.
 * Sizing: fill a bounded overlay section with widget Row height = Flex (1).
 * Use zero section padding. If using Absolute height, keep it within the modal's
 * usable height. Avoid Auto (max): this widget fills its host instead of growing it.
 */
export default defineConfig({
  id: "editLightConfScope",
  name: "Edit Light Conf Scope",
  description: "Assign Required, Optional or Out of scope to each linked ECU.",
  type: "workshop",
  parameters: {
    selectedProject: {
      displayName: "Selected Project",
      type: "objectSet",
      allowedType: VeomProjectModule,
    },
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
