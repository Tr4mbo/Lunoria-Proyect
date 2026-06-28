import { createClient } from "@supabase/supabase-js";
import { CONFIG_STORAGE_KEY, SESSION_STORAGE_KEY, SUPABASE_CONFIG } from "./config.js";

const cleanUrl = (value) => String(value || "").trim().replace(/\/+$/, "");
const queryControls = new Set(["select", "order", "limit"]);

export function loadStoredConfig() {
  try {
    const stored = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || "{}");
    return {
      url: cleanUrl(stored.url || SUPABASE_CONFIG.url),
      anonKey: String(stored.anonKey || SUPABASE_CONFIG.anonKey || "").trim()
    };
  } catch {
    return {
      url: cleanUrl(SUPABASE_CONFIG.url),
      anonKey: String(SUPABASE_CONFIG.anonKey || "").trim()
    };
  }
}

export function saveStoredConfig(config) {
  const next = {
    url: cleanUrl(config.url),
    anonKey: String(config.anonKey || "").trim()
  };
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearStoredConfig() {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
}

export function loadStoredSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || "null");
    if (!session?.access_token) return null;
    return session;
  } catch {
    return null;
  }
}

export function saveStoredSession(session) {
  if (!session?.access_token) return;
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

function formatError(error, fallback) {
  return error?.message || error?.error_description || error?.details || fallback;
}

function parseFilterExpression(expression) {
  const value = String(expression || "");
  const dotIndex = value.indexOf(".");
  if (dotIndex === -1) return null;

  const operator = value.slice(0, dotIndex);
  let operand = value.slice(dotIndex + 1);

  if (operator === "in") {
    if (operand.startsWith("(") && operand.endsWith(")")) {
      operand = operand.slice(1, -1);
    }
    return {
      operator,
      operand: operand
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    };
  }

  return { operator, operand };
}

function applyFilters(builder, filters = {}) {
  let query = builder;
  Object.entries(filters).forEach(([field, expression]) => {
    if (queryControls.has(field) || expression === undefined || expression === null || expression === "") return;
    const parsed = parseFilterExpression(expression);
    if (!parsed) return;

    if (parsed.operator === "eq") query = query.eq(field, parsed.operand);
    if (parsed.operator === "in") query = query.in(field, parsed.operand);
  });
  return query;
}

function applyQueryOptions(builder, query = {}) {
  let next = applyFilters(builder, query);

  if (query.order) {
    const [field, direction = "asc"] = String(query.order).split(".");
    next = next.order(field, { ascending: direction !== "desc" });
  }

  if (query.limit) {
    next = next.limit(Number(query.limit));
  }

  return next;
}

export class SupabaseRestClient {
  constructor(config, session = null) {
    this.config = {
      url: cleanUrl(config.url),
      anonKey: String(config.anonKey || "").trim()
    };
    this.session = session;
    this.supabase = this.isConfigured
      ? createClient(this.config.url, this.config.anonKey, {
          auth: {
            autoRefreshToken: false,
            detectSessionInUrl: false,
            persistSession: false
          }
        })
      : null;
    this.sessionReady = session?.access_token ? this.applySession(session).catch(() => null) : Promise.resolve(null);
  }

  get isConfigured() {
    return Boolean(this.config.url && this.config.anonKey);
  }

  async ensureClient() {
    if (!this.supabase) throw new Error("Falta configurar Supabase URL y anon key.");
    await this.sessionReady;
    return this.supabase;
  }

  async applySession(session) {
    this.session = session;
    if (session?.access_token) saveStoredSession(session);
    if (!this.supabase || !session?.access_token || !session?.refresh_token) return session;

    const { data, error } = await this.supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token
    });
    if (error) throw error;

    this.session = data.session ? { ...data.session, user: data.user || data.session.user } : session;
    saveStoredSession(this.session);
    return this.session;
  }

  setSession(session) {
    this.sessionReady = this.applySession(session);
    return this.sessionReady;
  }

  async signIn(email, password) {
    const supabase = await this.ensureClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(formatError(error, "No se pudo iniciar sesion."));
    if (!data.session) throw new Error("Supabase no devolvio una sesion valida.");

    this.session = { ...data.session, user: data.user || data.session.user };
    saveStoredSession(this.session);
    return this.session;
  }

  async refreshSession() {
    if (!this.session?.refresh_token) return null;
    const supabase = await this.ensureClient();
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: this.session.refresh_token
    });
    if (error) throw new Error(formatError(error, "No se pudo renovar la sesion."));
    if (!data.session) return null;

    this.session = { ...data.session, user: data.user || data.session.user };
    saveStoredSession(this.session);
    return this.session;
  }

  async signOut() {
    try {
      if (this.session?.access_token && this.supabase) {
        await this.supabase.auth.signOut();
      }
    } finally {
      this.session = null;
      clearStoredSession();
    }
  }

  async getUser() {
    if (!this.session?.access_token) return null;
    const supabase = await this.ensureClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) throw new Error(formatError(error, "No se pudo leer el usuario actual."));
    return data.user;
  }

  async select(table, query = {}) {
    const supabase = await this.ensureClient();
    const builder = supabase.from(table).select(query.select || "*");
    const { data, error } = await applyQueryOptions(builder, query);
    if (error) throw new Error(formatError(error, `Error consultando ${table}.`));
    return data || [];
  }

  async insert(table, body) {
    const supabase = await this.ensureClient();
    const { data, error } = await supabase.from(table).insert(body).select();
    if (error) throw new Error(formatError(error, `Error insertando en ${table}.`));
    return data || [];
  }

  async update(table, filters, body) {
    const supabase = await this.ensureClient();
    const builder = supabase.from(table).update(body).select();
    const { data, error } = await applyFilters(builder, filters);
    if (error) throw new Error(formatError(error, `Error actualizando ${table}.`));
    return data || [];
  }

  async delete(table, filters) {
    const supabase = await this.ensureClient();
    const builder = supabase.from(table).delete().select();
    const { data, error } = await applyFilters(builder, filters);
    if (error) throw new Error(formatError(error, `Error eliminando de ${table}.`));
    return data || [];
  }
}
