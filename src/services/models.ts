import { loadConfig } from "./config";

export const LS_MODELS_CACHE_KEY = "gpt_image_2_models_cache";

export interface ModelItem {
  id: string;
  owned_by?: string;
}

interface CacheEntry {
  items: ModelItem[];
  time: number;
}

type CacheMap = Record<string, CacheEntry>;

function readCacheMap(): CacheMap {
  try {
    const raw = localStorage.getItem(LS_MODELS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadModelsCache(profileId: string): ModelItem[] | null {
  if (!profileId) return null;
  const entry = readCacheMap()[profileId];
  return entry?.items?.length ? entry.items : null;
}

export function saveModelsCache(profileId: string, items: ModelItem[]): void {
  if (!profileId) return;
  try {
    const map = readCacheMap();
    map[profileId] = { items, time: Date.now() };
    localStorage.setItem(LS_MODELS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // 配额超限等情况下静默忽略，缓存不是必需品
  }
}

/**
 * 从响应体中提取模型数组。
 * 标准 OpenAI 格式为 { data: [...] }，但各家中转站实现不一，
 * 这里同时兼容裸数组与 { models: [...] } 两种常见变体。
 */
function extractRawList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.models)) return obj.models;
  }
  return [];
}

function toModelItem(raw: unknown): ModelItem | null {
  if (typeof raw === "string") {
    return raw.trim() ? { id: raw.trim() } : null;
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const id = obj.id ?? obj.model ?? obj.name;
    if (typeof id === "string" && id.trim()) {
      const ownedBy = obj.owned_by;
      return {
        id: id.trim(),
        owned_by: typeof ownedBy === "string" ? ownedBy : undefined,
      };
    }
  }
  return null;
}

/** 按 id 去重并按字典序排序，不做图像模型筛选 */
function normalizeModels(rawList: unknown[]): ModelItem[] {
  const map = new Map<string, ModelItem>();
  for (const raw of rawList) {
    const item = toModelItem(raw);
    if (item && !map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export async function fetchModels(signal?: AbortSignal): Promise<ModelItem[]> {
  const cfg = loadConfig();
  if (!cfg.apiUrl || !cfg.apiKey) {
    throw new Error("请先配置 API 地址和密钥");
  }

  const res = await fetch(cfg.apiUrl + cfg.modelsPath, {
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
    signal,
  });

  const text = await res.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`模型列表解析失败: ${text.slice(0, 120)}`);
  }

  if (!res.ok) {
    const obj = payload as { error?: { message?: string }; message?: string };
    const errMsg = obj?.error?.message || obj?.message || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  const models = normalizeModels(extractRawList(payload));
  if (!models.length) throw new Error("模型列表为空");
  return models;
}
