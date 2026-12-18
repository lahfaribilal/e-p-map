import { defineConfig } from '@osdk/widget.client';
import { VeomProjectModule } from '@custom-widget/sdk';

export default defineConfig({
  id: 'linkedEcusTable',
  name: 'Linked ECUs List',
  description: 'Saved light detection roles, parameter types and variants for the selected Project.',
  type: 'workshop',
  parameters: {
    selectedProject: { displayName: 'Selected Project', type: 'objectSet', allowedType: VeomProjectModule },
    refreshKey: { displayName: 'Refresh after scope or mapping save', type: 'number' },
  },
  events: {},
});
