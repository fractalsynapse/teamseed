import { Ajv2020, type AnySchema } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const validator = new Ajv2020({ strictTypes: false });
addFormats.default(validator);

export function schemaBundler(components: Record<string, unknown>) {
  return (schema: AnySchema): AnySchema => {
    if (typeof schema === 'boolean') return schema;
    const definitions: Record<string, unknown> = {};

    function rewrite(value: unknown): unknown {
      if (Array.isArray(value)) return value.map(rewrite);
      if (value === null || typeof value !== 'object') return value;

      return Object.fromEntries(Object.entries(value).map(([key, item]) => {
        if (key !== '$ref') return [key, rewrite(item)];
        const pointer = /^(?:openapi\.yaml)?#\/components\/((?:schemas|parameters)\/.+)$/.exec(String(item))?.[1];
        if (!pointer) throw new Error(`Unknown contract schema ${item}.`);
        const segments = pointer.split('/').map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
        const definition = segments.reduce<unknown>((current, segment) => {
          if (!current || typeof current !== 'object' || !Object.hasOwn(current, segment)) {
            throw new Error(`Unknown contract schema ${item}.`);
          }
          return (current as Record<string, unknown>)[segment];
        }, components);
        // Reserve the name before walking the component so recursive schemas retain their references.
        if (!Object.hasOwn(definitions, pointer)) {
          definitions[pointer] = true;
          definitions[pointer] = rewrite(definition);
        }
        return ['$ref', `#/$defs/${pointer.replaceAll('~', '~0').replaceAll('/', '~1')}`];
      }));
    }

    return { $schema: 'https://json-schema.org/draft/2020-12/schema', ...rewrite(schema) as object, $defs: definitions };
  };
}

export function compileSchema(schema: AnySchema) {
  return validator.compile(schema);
}
