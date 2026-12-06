import { loadConfig } from "./config";
import type { AppConfig } from "./config";

const PROXY_ENDPOINT = "/api/proxy-image";

async function fetchImageBlob(url: string): Promise<Blob> {
  // 优先直连：同源或图源支持 CORS 时最快
  try {
    const res = await fetch(url, { referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  } catch {
    // 直连失败（多为跨域 CORS 拦截），回退到本地代理
    const proxied = `${PROXY_ENDPOINT}?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxied);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`代理下载失败: HTTP ${res.status} ${text.slice(0, 120)}`);
    }
    return await res.blob();
  }
}

export async function itemToBlob(
  item: { b64_json?: string; url?: string },
  fallbackFormat: string,
): Promise<Blob> {
  if (item.b64_json) {
    // 交给浏览器原生解码 data URL，避免逐字节循环阻塞主线程。
    // 大图（2048² PNG 的 base64 可达 10MB+）在移动端上逐字节解码会卡死甚至 OOM。
    const res = await fetch(`data:image/${fallbackFormat || "png"};base64,${item.b64_json}`);
    return await res.blob();
  }
  if (item.url) {
    return fetchImageBlob(item.url);
  }
  throw new Error("响应中未找到图片数据");
}

export interface GenerateParams {
  prompt: string;
  model: string;
  size: string;
  quality: string;
  format: string;
  n: number;
  referenceFiles: File[];
}

interface ApiResponseData {
  data?: Array<{ b64_json?: string; url?: string }>;
  error?: { message?: string; param?: string; code?: string };
  message?: string;
}

function isResponseFormatUnsupported(
  status: number,
  errMsg: string,
  data: ApiResponseData,
): boolean {
  if (status !== 400) return false;
  const msg = (errMsg || "").toLowerCase();
  const param = (data.error?.param || "").toLowerCase();
  if (param === "response_format") return true;
  if (msg.includes("response_format")) {
    return (
      msg.includes("unknown") ||
      msg.includes("unsupported") ||
      msg.includes("not support") ||
      msg.includes("invalid") ||
      msg.includes("does not exist") ||
      msg.includes("not allowed") ||
      msg.includes("不支持") ||
      msg.includes("不存在")
    );
  }
  return false;
}

async function doFetch(
  url: string,
  apiKey: string,
  params: GenerateParams,
  hasRefs: boolean,
  validFiles: File[],
  includeResponseFormat: boolean,
  signal?: AbortSignal,
): Promise<Response> {
  if (hasRefs) {
    const fd = new FormData();
    fd.append("model", params.model);
    fd.append("prompt", params.prompt);
    fd.append("n", "1");
    fd.append("size", params.size);
    fd.append("quality", params.quality);
    fd.append("output_format", params.format);
    if (includeResponseFormat) fd.append("response_format", "b64_json");
    validFiles.forEach((file) => fd.append("image", file, file.name));
    return fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: fd,
      signal,
    });
  }
  const body: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt,
    size: params.size,
    quality: params.quality,
    output_format: params.format,
    n: 1,
  };
  if (includeResponseFormat) body.response_format = "b64_json";
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });
}

/** generateImage 已在顶层校验 apiUrl/apiKey 非空，这里用收窄后的类型 */
type ResolvedConfig = AppConfig & { apiUrl: string; apiKey: string };

async function singleRequest(
  cfg: ResolvedConfig,
  params: GenerateParams,
  signal?: AbortSignal,
): Promise<Blob> {
  const hasRefs = params.referenceFiles.length > 0;
  const endpoint = hasRefs ? cfg.editsPath : cfg.generationsPath;
  // 只走同源：服务端 /v1 代理负责注入真 key，前端手里的地址与 key 都无意义
  const url = endpoint;

  const validFiles = hasRefs
    ? params.referenceFiles.filter((file) => file.size > 0 && file.type.startsWith("image/"))
    : [];
  if (hasRefs && !validFiles.length) {
    throw new Error("参考图文件无效，请重新上传");
  }

  const parseResponse = async (
    res: Response,
  ): Promise<{ data: ApiResponseData; errMsg: string }> => {
    const text = await res.text();
    let data: ApiResponseData;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`响应解析失败: ${text.slice(0, 200)}`);
    }
    const errMsg = data.error?.message || data.message || "";
    return { data, errMsg };
  };

  let includeResponseFormat = true;
  let res = await doFetch(url, cfg.apiKey, params, hasRefs, validFiles, true, signal);
  let parsed = await parseResponse(res);

  if (
    !res.ok &&
    includeResponseFormat &&
    isResponseFormatUnsupported(res.status, parsed.errMsg, parsed.data)
  ) {
    includeResponseFormat = false;
    res = await doFetch(url, cfg.apiKey, params, hasRefs, validFiles, false, signal);
    parsed = await parseResponse(res);
  }

  if (!res.ok) {
    if (res.status === 401) {
      window.location.href = "/login";
      throw new Error("未登录，正在跳转登录页");
    }
    throw new Error(parsed.errMsg || `HTTP ${res.status}`);
  }

  const items = parsed.data.data || [];
  if (!items.length) throw new Error("响应中未包含图片数据");
  return itemToBlob(items[0], params.format);
}

export interface GenerateOutcome {
  blobs: Blob[];
  /** 失败的子请求错误信息，用于在部分成功时提示用户 */
  failures: string[];
}

export async function generateImage(
  params: GenerateParams,
  onBlob?: (blob: Blob, index: number) => void,
  signal?: AbortSignal,
): Promise<GenerateOutcome> {
  const cfg = loadConfig();
  if (!params.model.trim()) {
    throw new Error("请先选择生成模型");
  }
  const resolved = cfg as ResolvedConfig;

  const count = Math.max(1, params.n);
  const blobs: Blob[] = Array.from({ length: count });

  // 用对象容器持有错误：直接用局部变量时 TS 的控制流分析不追踪回调内的赋值，
  // 会在 await 之后把它窄化成 null，导致后续任何 if 判断都退化为 never。
  const errors: { value: Error | null } = { value: null };
  const failures: string[] = [];

  const promises = Array.from({ length: count }, (_, i) =>
    singleRequest(resolved, params, signal)
      .then((blob) => {
        blobs[i] = blob;
        if (onBlob) onBlob(blob, i);
      })
      .catch((err: unknown) => {
        const error = err as Error;
        if (error.name === "AbortError") throw error;
        failures.push(error.message || "未知错误");
        if (!errors.value) errors.value = error;
      }),
  );

  await Promise.all(promises);

  const results = blobs.filter(Boolean);
  if (!results.length) {
    throw errors.value ?? new Error("所有请求均失败");
  }
  return { blobs: results, failures };
}
