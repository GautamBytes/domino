import { STATION_ARCHETYPES, type ScenarioConfig } from '../src/domain/types';

function record(properties: Record<string, unknown>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

export function responseShape(base: ScenarioConfig, create: boolean) {
  const optionalInteger = { type: ['integer', 'null'] };
  const time = {
    orders: optionalInteger,
    multiplier: { type: ['number', 'null'] },
    cutoffMinutes: optionalInteger,
  };
  const schema = create
    ? record({
        ...time,
        name: { type: 'string' },
        item: { type: 'string' },
        products: { type: 'array', items: { type: 'string' } },
        steps: {
          type: 'array',
          items: record({
            label: { type: 'string' },
            type: { type: 'string', enum: [...STATION_ARCHETYPES] },
            staff: { type: 'integer' },
            units: { type: 'integer' },
            seconds: { type: 'integer' },
            parallel: { type: 'boolean' },
          }),
        },
      })
    : record({
        ...time,
        changes: {
          type: 'array',
          items: record({
            id: { type: 'string', enum: base.layout.stations.map((s) => s.id) },
            staff: optionalInteger,
            units: optionalInteger,
            seconds: optionalInteger,
          }),
        },
      });
  return {
    type: 'json_schema',
    json_schema: { name: create ? 'facility_blueprint' : 'shift_edit', strict: true, schema },
  };
}
