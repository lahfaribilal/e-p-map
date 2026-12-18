import { defineConfig } from '@osdk/widget.client';
import { VeomProjectModule, VeomEcuProjectMapping } from '@custom-widget/sdk';

// Bind these events to Workshop overlay-opening events. Forms read the output variables.
export default defineConfig({
  id: 'linkedEcusTable',
  name: 'Linked ECUs List',
  description: 'Saved light detection roles, parameter types and variants for the selected Project.',
  type: 'workshop',
  parameters: {
    selectedProject: { displayName: 'Selected Project', type: 'objectSet', allowedType: VeomProjectModule },
    actionProject: { displayName: 'Project for action', type: 'objectSet', allowedType: VeomProjectModule },
    selectedMappings: { displayName: 'ECU mapping for action', type: 'objectSet', allowedType: VeomEcuProjectMapping },
    refreshKey: { displayName: 'Refresh after scope or mapping save', type: 'number' },
  },
  events: {
    createMapping: { displayName: 'Create New Mapping', parameterUpdateIds: ['actionProject'] },
    modifyMapping: { displayName: 'Modify Mapping', parameterUpdateIds: ['actionProject', 'selectedMappings'] },
    editEcuName: { displayName: 'Edit ECU Name', parameterUpdateIds: ['actionProject', 'selectedMappings'] },
    deleteMapping: { displayName: 'Delete Mapping', parameterUpdateIds: ['actionProject', 'selectedMappings'] },
  },
});
