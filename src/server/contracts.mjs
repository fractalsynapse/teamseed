import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

export const openapi = parse(readFileSync(resolve("docs/openapi.yaml"), "utf8"));
export const catalog = parse(readFileSync(resolve("docs/mcp.yaml"), "utf8"));
export const sitemap = parse(readFileSync(resolve("docs/sitemap.yaml"), "utf8"));
const publicPrefix = openapi.servers[0].url;

export const operations = new Map();
for (const [path, methods] of Object.entries(openapi.paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    operations.set(operation.operationId, {
      ...operation,
      method: method.toUpperCase(),
      path: publicPrefix + path,
      parameters: operation.parameters?.map(p => p.$ref
        ? openapi.components.parameters[p.$ref.split("/").at(-1)] : p) ?? [],
    });
  }
}

function localRefs(value) {
  if (Array.isArray(value)) return value.map(localRefs);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
    key, key === "$ref" ? entry.replace(/^(?:openapi\.yaml)?#\/components\/schemas\//, "#/$defs/") : localRefs(entry),
  ]));
}

const schemas = localRefs(openapi.components.schemas);
function findDefinitions(value, result) {
  if (value === null || typeof value !== "object") return;
  if (typeof value.$ref === "string" && value.$ref.startsWith("#/$defs/")) {
    const name = value.$ref.slice(8);
    if (!Object.hasOwn(result, name)) {
      result[name] = schemas[name];
      findDefinitions(result[name], result);
    }
  }
  for (const item of Object.values(value)) findDefinitions(item, result);
}

export function bundle(schema) {
  const local = localRefs(schema);
  const definitions = {};
  findDefinitions(local, definitions);
  return { ...local, ...(Object.keys(definitions).length ? { $defs: definitions } : {}) };
}

const ajv = new Ajv2020({ strict: false });
addFormats(ajv);
export const validateSchema = schema => ajv.compile(bundle(schema));

export function routePath(name, parameters = {}) {
  const route = sitemap.routes[name];
  if (!route) throw new Error("Unknown Teamseed route");
  const expected = [...route.path.matchAll(/\{(\w+)\}/g)].map(match => match[1]);
  if (Object.keys(parameters).length !== expected.length ||
      expected.some(key => typeof parameters[key] !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(parameters[key]))) {
    throw new Error("Invalid Teamseed route parameters");
  }
  return route.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(parameters[name]));
}
