import { randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import * as oidc from "openid-client";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { routePath, sitemap } from "./contracts.mjs";
import { forbidden, invalid, Problem, unauthorized, unavailable } from "./problem.mjs";
import { fixturePeople } from "./fixture.mjs";
import { hash, token } from "./store.mjs";

export const SESSION_COOKIE = "teamseed_session";
export const CSRF_COOKIE = "teamseed_csrf";
const supportedContinuations = new Set([
  "workspace", "search", "account", "team", "knowledge", "document-new", "document", "document-version", "document-revision",
]);

export function runtimeConfig(env = process.env) {
  const sandbox = env.TEAMSEED_SANDBOX === "1";
  const origin = new URL(env.TEAMSEED_ORIGIN ?? "http://127.0.0.1:4321").origin;
  const issuer = env.TEAMSEED_OIDC_ISSUER ?? (sandbox ? "http://127.0.0.1:18080/realms/teamseed" : undefined);
  const loopback = url => ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (new URL(origin).protocol !== "https:" && !loopback(new URL(origin))) throw new Error("Teamseed requires an HTTPS origin.");
  if (issuer && new URL(issuer).protocol !== "https:" && !(sandbox && loopback(new URL(issuer)))) {
    throw new Error("Configure an HTTPS identity issuer outside the loopback sandbox.");
  }
  if (sandbox && !loopback(new URL(origin))) throw new Error("Sandbox identities require a loopback Teamseed origin.");
  const access = env.TEAMSEED_ACCESS_FILE ? JSON.parse(readFileSync(env.TEAMSEED_ACCESS_FILE, "utf8")) : {};
  return {
    sandbox, origin, issuer, secure: origin.startsWith("https:"),
    dbPath: env.TEAMSEED_DB_PATH ?? (sandbox ? ".teamseed/sandbox.sqlite" : ".teamseed/teamseed.sqlite"),
    clientId: env.TEAMSEED_OIDC_CLIENT ?? "teamseed-browser",
    clientSecret: env.TEAMSEED_OIDC_CLIENT_SECRET,
    broker: env.TEAMSEED_PLATFOLIO_ALIAS ?? (sandbox ? "platfolio" : undefined),
    people: access.people ?? [],
    agents: access.agents ?? [],
  };
}

export function cookie(request, name) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, value] = part.trim().split("=", 2);
    if (key === name && /^[A-Za-z0-9_-]{32,128}$/.test(value ?? "")) return value;
  }
}

function equal(left, right) {
  const a = Buffer.from(left ?? "");
  const b = Buffer.from(right ?? "");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function capabilities(person) {
  return [
    "account:read", "workspace:read",
    ...(person.member ? ["knowledge:read"] : []),
    ...(person.member && person.editor ? ["knowledge:draft"] : []),
  ];
}

export function createIdentity(store, config) {
  const { issuer, clientId, clientSecret, sandbox, origin } = config;
  const { get, run, data, transaction } = store;
  let connection;
  let keySet;

  const participant = id => data(get("SELECT data FROM participants WHERE id = ?", id));
  const providerFor = claims => config.broker && claims.identity_provider === config.broker ? "platfolio" : "teamseed";
  if (sandbox) {
    for (const [name, person] of Object.entries(fixturePeople)) {
      run("INSERT OR IGNORE INTO participants VALUES (?, ?)", person.id,
        JSON.stringify({ ...person, provider: "teamseed", memberClass: name === "editor" ? "employee" : "supplier" }));
    }
  }
  function connect() {
    if (!issuer) throw unavailable();
    if (!connection) {
      const insecure = new URL(issuer).protocol === "http:";
      connection = oidc.discovery(new URL(issuer), clientId, clientSecret,
        clientSecret ? oidc.ClientSecretBasic(clientSecret) : oidc.None(),
        insecure ? { execute: [oidc.allowInsecureRequests] } : undefined)
        .catch(error => { connection = undefined; throw error; });
    }
    return connection;
  }

  function activePerson(id) {
    const person = participant(id);
    if (!person) return undefined;
    if (person.sandbox && !sandbox) return undefined;
    if (person.provider === "platfolio" && !config.broker) return undefined;
    if (sandbox) return person;
    const idp = get("SELECT issuer, subject FROM identities WHERE participant_id = ?", id);
    const approved = idp && config.people.find(item => item.issuer === idp.issuer && item.subject === idp.subject);
    return { ...person, member: Boolean(approved?.member), editor: Boolean(approved?.editor),
      teams: approved?.teams ?? [], memberClass: approved?.memberClass };
  }

  function resolvePerson(claims) {
    return transaction(() => {
      const subject = claims.sub;
      const known = get("SELECT participant_id FROM identities WHERE issuer = ? AND subject = ?", issuer, subject);
      const provider = providerFor(claims);
      if (known) return participant(known.participant_id);
      const local = sandbox && provider === "teamseed" ?
        { "10000000-0000-4000-8000-000000000001": "person_editor",
          "10000000-0000-4000-8000-000000000002": "person_member" }[subject] : undefined;
      const matched = config.people.find(item => item.issuer === issuer && item.subject === subject);
      const brokerMember = sandbox && provider === "platfolio";
      const person = local ? participant(local) : {
        id: "person_" + randomUUID(), displayName: String(claims.name || "Teamseed participant").slice(0, 200),
        member: brokerMember || Boolean(matched?.member), editor: Boolean(matched?.editor),
        teams: brokerMember ? ["team_operations"] : (matched?.teams ?? []),
        memberClass: brokerMember ? "supplier" : matched?.memberClass,
        provider, sandbox, linkedAt: new Date().toISOString(),
      };
      if (!local) run("INSERT INTO participants VALUES (?, ?)", person.id, JSON.stringify(person));
      run("INSERT INTO identities VALUES (?, ?, ?)", issuer, subject, person.id);
      return person;
    });
  }

  function actorFromBrowser(request) {
    const session = cookie(request, SESSION_COOKIE);
    if (!session) return undefined;
    const row = get("SELECT participant_id FROM sessions WHERE key = ? AND expires > ?", hash(session), Date.now());
    const person = row && activePerson(row.participant_id);
    return person && { ...person, capabilities: capabilities(person), kind: "human" };
  }

  function validateCsrf(request, submitted) {
    const requestOrigin = request.headers.get("origin");
    if ((requestOrigin && requestOrigin !== origin) || !equal(cookie(request, CSRF_COOKIE), submitted)) throw forbidden();
  }

  function continuation(routeId, params, browser) {
    if (!browser || !supportedContinuations.has(routeId) || !sitemap.address.allowedContinuationTargets.includes(routeId)) {
      throw invalid("Choose an available return destination.");
    }
    try { routePath(routeId, params); } catch { throw invalid("Invalid return destination."); }
    const lifetime = 15 * 60_000;
    const id = store.putIntent("continuation", { routeId, params, browser: hash(browser) }, lifetime);
    return { id, expiresAt: new Date(Date.now() + lifetime).toISOString() };
  }

  async function start(request, fields) {
    const browser = cookie(request, CSRF_COOKIE);
    validateCsrf(request, fields.get("csrf"));
    const provider = fields.get("provider");
    if (!["teamseed", "platfolio"].includes(provider) || (provider === "platfolio" && !config.broker)) throw invalid();
    const returnTo = fields.get("intent") ? store.takeIntent("continuation", fields.get("intent"), browser) : null;
    if (fields.get("intent") && !returnTo) throw invalid("This sign-in link expired. Open the workspace and try again.");
    const verifier = oidc.randomPKCECodeVerifier();
    const nonce = oidc.randomNonce();
    const state = store.putIntent("oidc", {
      browser: hash(browser), verifier, nonce,
      routeId: returnTo?.routeId ?? "workspace", params: returnTo?.params ?? {},
    }, 5 * 60_000);
    const providerConfig = await connect();
    const scope = providerConfig.serverMetadata().scopes_supported?.includes("profile") ? "openid profile" : "openid";
    return oidc.buildAuthorizationUrl(providerConfig, {
      redirect_uri: origin + "/auth/oidc/callback", scope,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
      state, nonce,
      ...(provider === "platfolio" ? { kc_idp_hint: config.broker } : {}),
    }).href;
  }

  async function finish(request) {
    const url = new URL(origin + "/auth/oidc/callback");
    url.search = new URL(request.url).search;
    const state = url.searchParams.get("state");
    const pending = store.takeIntent("oidc", state, cookie(request, CSRF_COOKIE));
    if (!pending) throw invalid("This sign-in link expired. Sign in again.");
    let claims;
    try {
      const result = await oidc.authorizationCodeGrant(await connect(), url, {
        pkceCodeVerifier: pending.verifier, expectedNonce: pending.nonce, expectedState: state, idTokenExpected: true,
      });
      claims = result.claims();
    } catch (error) {
      console.error("Teamseed identity callback failed:", error.code ?? error.name);
      throw unauthorized();
    }
    if (!claims?.sub || claims.iss !== issuer) throw unauthorized();
    const person = resolvePerson(claims);
    const session = token();
    const lifetime = 8 * 60 * 60_000;
    run("DELETE FROM sessions WHERE expires <= ?", Date.now());
    run("INSERT INTO sessions VALUES (?, ?, ?)", hash(session), person.id, Date.now() + lifetime);
    return { session, maxAge: lifetime / 1000,
      next: activePerson(person.id)?.member ? routePath(pending.routeId, pending.params) : routePath("account") };
  }

  async function agent(request, resource) {
    const authorization = request.headers.get("authorization");
    const match = /^Bearer ([^\s]+)$/i.exec(authorization ?? "");
    if (!match || !issuer) throw unauthorized();
    let claims;
    try {
      const discovery = (await connect()).serverMetadata();
      keySet ??= createRemoteJWKSet(new URL(discovery.jwks_uri));
      ({ payload: claims } = await jwtVerify(match[1], keySet, {
        issuer, audience: origin + resource, requiredClaims: ["iss", "sub", "aud", "exp"],
      }));
    } catch {
      throw unauthorized();
    }
    const configured = config.agents.find(grant => grant.issuer === claims.iss && grant.subject === claims.sub &&
      (!grant.clientId || grant.clientId === claims.azp) && Date.parse(grant.expiresAt) > Date.now() && !grant.revoked);
    const sandboxClient = sandbox && claims.azp === (resource === "/mcp" ? "teamseed-mcp-sandbox" : "teamseed-api-sandbox");
    const grant = configured ?? (sandboxClient ? {
      sponsorId: "person_editor", scopes: ["knowledge:read", "knowledge:draft"],
    } : null);
    const sponsor = grant && activePerson(grant.sponsorId);
    if (!sponsor?.member) throw forbidden();
    const tokenScopes = new Set(typeof claims.scope === "string" ? claims.scope.split(" ") : []);
    const granted = capabilities(sponsor).filter(scope => grant.scopes.includes(scope) && tokenScopes.has(scope));
    if (!granted.length) throw forbidden();
    return { ...sponsor, id: "agent_" + hash(claims.iss + ":" + claims.sub).slice(0, 32),
      sponsorId: sponsor.id, kind: "agent", capabilities: granted, teamScope: grant.teamId, targets: grant.targetIds };
  }

  function account(actor) {
    const identities = store.all("SELECT subject FROM identities WHERE participant_id = ?", actor.id);
    const memberships = actor.memberClass ? [{
      id: "member_" + actor.id, participantId: actor.id, class: actor.memberClass, state: actor.member ? "active" : "pending",
      organizationId: null, organizationName: null, revision: 1, updatedAt: "2026-11-10T15:00:00Z", nextPath: null,
    }] : [];
    return {
      participantId: actor.id, displayName: actor.displayName,
      identities: identities.map(({ subject }) => ({
        id: "login_" + hash(subject).slice(0, 24), provider: actor.provider,
        label: actor.provider === "platfolio" ? "Platfolio" : "Teamseed",
        linkedAt: actor.linkedAt ?? "2026-11-10T15:00:00Z",
      })),
      memberships, capabilities: actor.capabilities, nextPath: actor.member ? "/work" : null,
    };
  }

  function signOut(request, csrf) {
    validateCsrf(request, csrf);
    const session = cookie(request, SESSION_COOKIE);
    if (session) run("DELETE FROM sessions WHERE key = ?", hash(session));
  }

  return { actorFromBrowser, agent, account, continuation, validateCsrf, start, finish, signOut };
}
