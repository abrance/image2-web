export const LS_KEY = "gpt_image_2_config";
export const LS_PROFILES_KEY = "gpt_image_2_profiles";
export const LS_ACTIVE_PROFILE = "gpt_image_2_active_profile";
export const LS_THEME_KEY = "gpt_image_2_theme";
export const LS_PROMPT_HISTORY_KEY = "gpt_image_2_prompt_history";
export const DB_NAME = "gpt_image_2_db";
export const DB_STORE = "history";
/** 生成请求记录表，v3 新增 */
export const DB_JOBS_STORE = "jobs";
export const DB_VER = 3;
export const RMBG_MODULE_URL = "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";
export const RESULT_SOURCE_LABELS: Record<string, string> = {
  generate: "生图结果",
  cutout: "抠图结果",
};

export interface ApiProfile {
  id: string;
  name: string;
  apiUrl: string;
  apiKey: string;
  generationsPath: string;
  editsPath: string;
  /** 该配置的默认模型，可选以兼容旧版本 localStorage 数据 */
  defaultModel?: string;
  /** 模型列表接口路径，可选，缺省时用 DEFAULT_MODELS_PATH */
  modelsPath?: string;
}

export const DEFAULT_GENERATIONS_PATH = "/v1/images/generations";
export const DEFAULT_EDITS_PATH = "/v1/images/edits";
export const DEFAULT_MODELS_PATH = "/v1/models";

export interface AppConfig {
  apiUrl?: string;
  apiKey?: string;
  generationsPath: string;
  editsPath: string;
  defaultModel?: string;
  modelsPath: string;
}

export interface CutoutConfig {
  device: string;
  model: string;
  output: {
    format: string;
    quality: number;
    type: string;
  };
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function loadProfiles(): ApiProfile[] {
  try {
    const raw = localStorage.getItem(LS_PROFILES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  const legacy = loadLegacyConfig();
  if (legacy.apiUrl || legacy.apiKey) {
    const migrated: ApiProfile = {
      id: generateId(),
      name: "默认",
      apiUrl: legacy.apiUrl || "",
      apiKey: legacy.apiKey || "",
      generationsPath: DEFAULT_GENERATIONS_PATH,
      editsPath: DEFAULT_EDITS_PATH,
    };
    saveProfiles([migrated]);
    setActiveProfileId(migrated.id);
    return [migrated];
  }
  return [];
}

export function saveProfiles(profiles: ApiProfile[]): void {
  localStorage.setItem(LS_PROFILES_KEY, JSON.stringify(profiles));
}

export function getActiveProfileId(): string | null {
  return localStorage.getItem(LS_ACTIVE_PROFILE);
}

export function setActiveProfileId(id: string): void {
  localStorage.setItem(LS_ACTIVE_PROFILE, id);
}

export function getActiveProfile(): ApiProfile | null {
  const profiles = loadProfiles();
  const activeId = getActiveProfileId();
  return profiles.find((p) => p.id === activeId) || profiles[0] || null;
}

export function addProfile(name: string, apiUrl: string, apiKey: string): ApiProfile {
  const profiles = loadProfiles();
  const profile: ApiProfile = {
    id: generateId(),
    name,
    apiUrl,
    apiKey,
    generationsPath: DEFAULT_GENERATIONS_PATH,
    editsPath: DEFAULT_EDITS_PATH,
    modelsPath: DEFAULT_MODELS_PATH,
  };
  profiles.push(profile);
  saveProfiles(profiles);
  return profile;
}

export function updateProfile(id: string, data: Partial<Omit<ApiProfile, "id">>): void {
  const profiles = loadProfiles();
  const idx = profiles.findIndex((p) => p.id === id);
  if (idx >= 0) {
    Object.assign(profiles[idx], data);
    saveProfiles(profiles);
  }
}

export function deleteProfile(id: string): void {
  let profiles = loadProfiles();
  profiles = profiles.filter((p) => p.id !== id);
  saveProfiles(profiles);
  if (getActiveProfileId() === id && profiles.length) {
    setActiveProfileId(profiles[0].id);
  }
}

function loadLegacyConfig(): AppConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
    return {
      apiUrl: raw.apiUrl,
      apiKey: raw.apiKey,
      generationsPath: DEFAULT_GENERATIONS_PATH,
      editsPath: DEFAULT_EDITS_PATH,
      modelsPath: DEFAULT_MODELS_PATH,
    };
  } catch {
    return {
      generationsPath: DEFAULT_GENERATIONS_PATH,
      editsPath: DEFAULT_EDITS_PATH,
      modelsPath: DEFAULT_MODELS_PATH,
    };
  }
}

export function loadConfig(): AppConfig {
  const profile = getActiveProfile();
  if (profile)
    return {
      apiUrl: profile.apiUrl,
      apiKey: profile.apiKey,
      generationsPath: profile.generationsPath || DEFAULT_GENERATIONS_PATH,
      editsPath: profile.editsPath || DEFAULT_EDITS_PATH,
      defaultModel: profile.defaultModel,
      modelsPath: profile.modelsPath || DEFAULT_MODELS_PATH,
    };
  return loadLegacyConfig();
}

export function saveConfig(apiUrl: string, apiKey: string): void {
  localStorage.setItem(LS_KEY, JSON.stringify({ apiUrl, apiKey }));
}

export interface ImportedConfig {
  name?: string;
  apiUrl?: string;
  apiKey?: string;
  generationsPath?: string;
  editsPath?: string;
  defaultModel?: string;
  modelsPath?: string;
}

/**
 * 解析配置导入 URL — 参数键名大小写不敏感
 *
 * 标准键（推荐）：apiUrl、apiKey、router、model、name
 * 兼容别名：
 *   apiUrl  → baseurl / url / base
 *   apiKey  → key / token
 *   router  → route / path
 *   model   → defaultModel
 *   独立路径覆盖：genPath / generations、editPath / edits、modelsPath / models
 *
 * 同时支持完整 URL（https://host/path?apiUrl=...）和纯查询串（?apiUrl=... 或 apiUrl=...）
 */
export function parseConfigUrl(input: string): ImportedConfig | null {
  const text = input.trim();
  if (!text) return null;

  let query = "";
  try {
    const url = new URL(text);
    query = url.search.startsWith("?") ? url.search.slice(1) : url.search;
  } catch {
    const idx = text.indexOf("?");
    query = idx >= 0 ? text.slice(idx + 1) : text;
  }

  const raw = new URLSearchParams(query);
  if (![...raw.keys()].length) return null;

  // 归一化为小写键，使匹配大小写不敏感（apiUrl / apiurl / APIURL 等价）
  const map = new Map<string, string>();
  for (const [k, v] of raw.entries()) {
    if (v !== "") map.set(k.toLowerCase(), v);
  }

  const get = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = map.get(k.toLowerCase());
      if (v !== undefined) return v;
    }
    return undefined;
  };

  const baseUrl = get("apiurl", "baseurl", "url", "base");
  const apiKey = get("apikey", "key", "token");
  const router = get("router", "route", "path");
  const genPath = get("genpath", "generationspath", "generations");
  const editPath = get("editpath", "editspath", "edits");
  const modelsPath = get("modelspath", "models");
  const model = get("model", "defaultmodel");
  const name = get("name", "label");

  const result: ImportedConfig = {};
  if (name) result.name = name;
  if (baseUrl) result.apiUrl = baseUrl.replace(/\/+$/, "");
  if (apiKey) result.apiKey = apiKey;
  if (model) result.defaultModel = model;

  // router 作为生图路径，编辑路径按命名规则推导（generations → edits）
  if (router) {
    const normalized = normalizePath(router);
    result.generationsPath = normalized;
    result.editsPath = deriveEditsPath(normalized);
  }
  if (genPath) result.generationsPath = normalizePath(genPath);
  if (editPath) result.editsPath = normalizePath(editPath);
  if (modelsPath) result.modelsPath = normalizePath(modelsPath);

  return Object.keys(result).length ? result : null;
}

function normalizePath(p: string): string {
  return p.startsWith("/") ? p : `/${p}`;
}

function deriveEditsPath(generationsPath: string): string {
  // 把 generations 自动替换为 edits；若不含该词，则直接使用同路径
  if (generationsPath.includes("generations")) {
    return generationsPath.replace(/generations/g, "edits");
  }
  return generationsPath;
}

export function getCutoutConfig(device: string, model: string): CutoutConfig {
  return {
    device,
    model,
    output: {
      format: "image/png",
      quality: 1,
      type: "foreground",
    },
  };
}
