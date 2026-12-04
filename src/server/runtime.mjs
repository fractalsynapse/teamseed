import { Hono } from "hono";
import { bundle, catalog, openapi, operations, validateSchema } from "./contracts.mjs";
import { createMcpHandler, ProtocolError, ProtocolErrorCode, Server } from "@modelcontextprotocol/server";
import { cookie, createIdentity, CSRF_COOKIE, runtimeConfig } from "./identity.mjs";
import { createKnowledge, capability } from "./knowledge.mjs";
import { invalid, forbidden, missing, Problem, unauthorized, unavailable } from "./problem.mjs";
import { openStore } from "./store.mjs";
import { seedSandbox } from "./fixture.mjs";

function compileRoute(id, entry) {
  const success = Object.entries(entry.responses).find(([status]) => /^(200|201)$/.test(status));
  const body = entry.requestBody?.content["application/json"].schema;
  return {
    id, entry,
    parameters: entry.parameters.map(p => ({ ...p, check: validateSchema(p.schema) })),
    body: body && validateSchema(body),
    status: Number(success[0]), result: validateSchema(success[1].content["application/json"].schema),
  };
}

function readQuery(request, parameters) {
  const search = new URL(request.url).searchParams;
  const declared = new Map(parameters.filter(p => p.in === "query").map(p => [p.name,p]));
  const query = {};
  for (const name of new Set(search.keys())) {
    const param = declared.get(name);
    if (!param) throw invalid("Unknown query parameter.");
    const values = search.getAll(name);
    if (param.schema.type === "array") query[name] = values;
    else {
      if (values.length !== 1) throw invalid("Repeat values only for array parameters.");
      const value = values[0];
      query[name] = param.schema.type === "integer" && /^\d+$/.test(value) ? Number(value) : value;
    }
  }
  return query;
}

const idFormat = "[A-Za-z0-9_-]{1,128}";
const jsonHeaders = { "Cache-Control": "no-store" };

export function createRuntime(config = runtimeConfig(), store = openStore(config.dbPath), options = {}) {
  const mode = config.sandbox ? "sandbox" : "regular";
  if (store.setting("deployment_mode", mode) !== mode) throw new Error("Use a separate Teamseed database for the sandbox.");
  if (config.sandbox) seedSandbox(store);
  const identity = createIdentity(store, config);
  const knowledge = createKnowledge(store, { sandbox: config.sandbox, ...options });
  const implemented = {
    ...knowledge,
    getSession: actor => identity.account(actor),
    createContinuation: (_, args) => identity.continuation(args.body.routeId, args.body.params ?? {}, args.browser),
  };
  const routes = new Map(Object.keys(implemented).map(id => [id, compileRoute(id, operations.get(id))]));

  function run(id, actor, args = {}) {
    const route = routes.get(id);
    if (!route) throw unavailable();
    const policy = route.entry["x-policy"];
    if (!["public", "browser_context"].includes(policy.actor)) {
      if (!actor) throw unauthorized();
      if (policy.actor !== "human_or_scoped_agent" && actor.kind !== "human") throw forbidden();
      if (!capability(actor, policy.capability)) throw forbidden();
    }
    const input = { path: {}, query: {}, ...args };
    if (route.body && !route.body(input.body)) throw invalid();
    for (const param of route.parameters) {
      const value = param.in === "header" ? (param.name === "Idempotency-Key" ? input.key : input.csrf) : input[param.in][param.name];
      if ((value === undefined && param.required) || (value !== undefined && !param.check(value))) throw invalid();
    }
    const result = implemented[id](actor, input);
    if (!route.result(result)) {
      console.error("Teamseed result schema mismatch:", id, route.result.errors?.[0]?.message);
      throw unavailable();
    }
    return result;
  }

  const http = new Hono();
  http.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  http.onError((error, c) => {
    const problem = error instanceof Problem ? error : unavailable();
    if (!(error instanceof Problem)) console.error("Teamseed API error:", error.message);
    if (problem.status === 401) c.header("WWW-Authenticate", "Bearer");
    return c.json(problem.body, problem.status);
  });
  http.notFound(c => c.json(missing().body, 404));

  const serverPath = openapi.servers[0].url;
  for (const [id, entry] of operations) {
    const path = entry.path.replace(/\{(\w+)\}/g, ":$1");
    http.on(entry.method, path, async c => {
      const route = routes.get(id);
      if (!route) throw unavailable();
      const request = c.req.raw;
      const policy = entry["x-policy"];
      const shared = policy.actor === "human_or_scoped_agent";
      const browser = cookie(request, CSRF_COOKIE);
      const csrf = request.headers.get("X-CSRF-Token") ?? undefined;
      const actor = shared && request.headers.has("authorization")
        ? await identity.agent(request, serverPath) : identity.actorFromBrowser(request);
      if (entry.method !== "GET" && actor?.kind !== "agent") {
        if (!actor && policy.actor !== "browser_context") throw unauthorized();
        identity.validateCsrf(request, csrf);
      }
      let body;
      if (route.body) {
        if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) throw invalid("Send a JSON request body.");
        if (Number(request.headers.get("content-length")) > 1_048_576) throw invalid("Request body is too large.");
        const json = await request.text();
        if (json.length > 1_048_576) throw invalid("Request body is too large.");
        try { body = JSON.parse(json); } catch { throw invalid("Send a valid JSON request body."); }
      }
      const result = run(id, actor, { path: c.req.param(), query: readQuery(request, route.parameters),
        body, browser, csrf, key: request.headers.get("Idempotency-Key") ?? undefined });
      return c.json(result, route.status);
    });
  }

  const tools = Object.entries(catalog.tools).filter(([, definition]) => routes.has(definition.operationId))
    .map(([name, definition]) => ({
      name, definition, validate: validateSchema(definition.inputSchema),
      advertised: { name, description: definition.description, annotations: definition.annotations,
        inputSchema: bundle(definition.inputSchema), outputSchema: bundle(definition.outputSchema) },
    }));
  const documentResource = catalog.resources.document_version;
  const mcpHandler = createMcpHandler(({ authInfo }) => {
    const actor = authInfo?.extra?.actor;
    const allowed = tools.filter(tool => capability(actor, tool.definition.policy.capability));
    const canRead = capability(actor, "knowledge:read");
    const server = new Server({ name: "teamseed", version: catalog.version }, {
      capabilities: { tools: {}, ...(canRead ? { resources: {} } : {}) },
      supportedProtocolVersions: [catalog.specification.protocolVersion],
    });
    server.setRequestHandler("tools/list", () => ({ tools: allowed.map(tool => tool.advertised) }));
    server.setRequestHandler("tools/call", request => {
      const tool = allowed.find(candidate => candidate.name === request.params.name);
      if (!tool) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Tool unavailable.");
      const input = request.params.arguments ?? {};
      let result;
      try {
        if (!tool.validate(input)) throw invalid();
        const args = { path: {}, query: {}, body: {} };
        for (const [argument, binding] of Object.entries(tool.definition.argumentBindings)) {
          if (!(argument in input)) continue;
          const [group, field] = binding.split(":");
          if (group === "header") args.key = input[argument];
          else args[group][field] = input[argument];
        }
        result = { ok: true, result: run(tool.definition.operationId, actor, args) };
      } catch (error) {
        if (!(error instanceof Problem)) throw error;
        result = { ok: false, problem: error.body };
      }
      return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }], isError: !result.ok };
    });
    if (canRead) {
      server.setRequestHandler("resources/list", () => ({ resources: [] }));
      server.setRequestHandler("resources/templates/list", () => ({
        resourceTemplates: [{ uriTemplate: documentResource.uriTemplate, name: documentResource.name, mimeType: documentResource.mimeType }],
      }));
      server.setRequestHandler("resources/read", request => {
        const pattern = new RegExp("^teamseed://documents/(" + idFormat + ")/versions/(" + idFormat + ")$");
        const matched = pattern.exec(request.params.uri);
        if (!matched) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Resource unavailable.");
        try {
          const [, documentId, versionId] = matched;
          const result = run(documentResource.operationId, actor, { path: { documentId, versionId } });
          return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(result) }] };
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Resource unavailable.");
        }
      });
    }
    return server;
  }, { legacy: "reject" });

  async function mcp(request) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if ((origin && origin !== config.origin) || (host && host !== new URL(config.origin).host)) {
      return Response.json(forbidden().body, { status: 403, headers: jsonHeaders });
    }
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST", ...jsonHeaders } });
    let actor;
    try { actor = await identity.agent(request, "/mcp"); }
    catch (error) {
      const problem = error instanceof Problem ? error : unavailable();
      return Response.json(problem.body, { status: problem.status, headers: {
        ...jsonHeaders, ...(problem.status === 401 ? {
          "WWW-Authenticate": `Bearer resource_metadata="${config.origin}/.well-known/oauth-protected-resource/mcp"`,
        } : {}),
      } });
    }
    const response = await mcpHandler.fetch(request, { authInfo: {
      token: request.headers.get("authorization").slice(7), clientId: actor.id,
      scopes: actor.capabilities, extra: { actor },
    } });
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, { status: response.status, headers });
  }

  return { http, mcp, run, identity, config, store };
}

let runtime;
export function getRuntime() {
  runtime ??= createRuntime();
  return runtime;
}
