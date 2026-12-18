import { $ontologyRid } from "@custom-widget/sdk";
import { createClient } from "@osdk/client";
import { createFoundryWidgetTokenProvider } from "@osdk/widget.client";

// Use Foundry's widget authentication and the ontology from the generated SDK.
// https://www.palantir.com/docs/foundry/custom-widgets/use-osdk
export const client = createClient(
  window.location.origin,
  $ontologyRid,
  createFoundryWidgetTokenProvider(),
);
