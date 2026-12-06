import { createContext, useContext, useReducer, useEffect, type ReactNode } from "react";
import type { AppState, AppAction, GenerationTask } from "./types";
import {
  getActiveProfile,
  updateProfile,
  DEFAULT_MODEL,
  IMAGE_MODELS,
  LS_PROMPT_HISTORY_KEY,
} from "../services/config";
import { getAllJobs, markRunningAsInterrupted } from "../services/db";

function loadPromptHistory() {
  try {
    return JSON.parse(localStorage.getItem(LS_PROMPT_HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function createInitialState(): AppState {
  const profile = getActiveProfile();
  return {
    configModalOpen: false,
    queueDrawerOpen: false,
    paramSheetOpen: false,
    panelMode: "text2img",
    currentResult: null,
    referenceFiles: [],
    selectedSize: "auto",
    selectedModel: profile?.defaultModel || DEFAULT_MODEL,
    models: IMAGE_MODELS,
    cutoutSourceFile: null,
    cutoutDevice: "gpu",
    cutoutModel: "medium",
    cutoutModelState: { message: "模型未加载", isError: false },
    tasks: [],
    activeTaskId: null,
    jobs: [],
    lightbox: { open: false, urls: [], index: 0 },
    toastMessage: null,
    promptHistory: loadPromptHistory(),
    activeProfile: profile,
  };
}

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "SET_CONFIG_MODAL":
      return { ...state, configModalOpen: action.open };
    case "SET_QUEUE_DRAWER":
      return { ...state, queueDrawerOpen: action.open };
    case "TOGGLE_QUEUE_DRAWER":
      return { ...state, queueDrawerOpen: !state.queueDrawerOpen };
    case "SET_PARAM_SHEET":
      return { ...state, paramSheetOpen: action.open };
    case "SET_PANEL_MODE":
      return { ...state, panelMode: action.mode };
    case "SET_CURRENT_RESULT":
      return { ...state, currentResult: action.payload };
    case "ADD_REFERENCE_FILES":
      return { ...state, referenceFiles: [...state.referenceFiles, ...action.files] };
    case "REMOVE_REFERENCE_FILE":
      return {
        ...state,
        referenceFiles: state.referenceFiles.filter((_, i) => i !== action.index),
      };
    case "SET_SELECTED_SIZE":
      return { ...state, selectedSize: action.size };
    case "SET_SELECTED_MODEL":
      return { ...state, selectedModel: action.model };
    case "SET_CUTOUT_SOURCE":
      return { ...state, cutoutSourceFile: action.file };
    case "SET_CUTOUT_DEVICE":
      return { ...state, cutoutDevice: action.device };
    case "SET_CUTOUT_MODEL":
      return { ...state, cutoutModel: action.model };
    case "SET_CUTOUT_MODEL_STATE":
      return {
        ...state,
        cutoutModelState: { message: action.message, isError: action.isError || false },
      };
    case "ADD_TASK":
      // 不再强制打开队列抽屉 —— 移动端上它会盖住刚生成的结果。
      // 进行中状态由主视野内的 RunningTaskBanner 与 AppBar 徽标呈现。
      return {
        ...state,
        tasks: [action.task, ...state.tasks],
        activeTaskId: action.task.id,
      };
    case "UPDATE_TASK": {
      const tasks = state.tasks.map((t) => (t.id === action.id ? { ...t, ...action.updates } : t));
      return { ...state, tasks };
    }
    case "APPEND_TASK_BLOB": {
      // 由 reducer 基于当前 state 追加，避免调用方闭包捕获旧 state 导致互相覆盖。
      // 已取消/已失败的任务忽略追加，防止取消后缩略图继续冒出。
      const tasks = state.tasks.map((t) =>
        t.id === action.id && t.status === "running"
          ? { ...t, blobs: [...t.blobs, action.blob] }
          : t,
      );
      return { ...state, tasks };
    }
    case "REMOVE_TASK":
      return {
        ...state,
        tasks: state.tasks.filter((t) => t.id !== action.id),
        activeTaskId: state.activeTaskId === action.id ? null : state.activeTaskId,
      };
    case "SET_JOBS":
      return { ...state, jobs: action.jobs };
    case "REMOVE_JOB":
      return { ...state, jobs: state.jobs.filter((j) => j.id !== action.id) };
    case "SET_ACTIVE_TASK":
      return { ...state, activeTaskId: action.id };
    case "OPEN_LIGHTBOX":
      return { ...state, lightbox: { open: true, urls: action.urls, index: action.index } };
    case "CLOSE_LIGHTBOX":
      return { ...state, lightbox: { ...state.lightbox, open: false } };
    case "SHOW_TOAST":
      return { ...state, toastMessage: action.message };
    case "CLEAR_TOAST":
      return { ...state, toastMessage: null };
    case "SET_PROMPT_HISTORY":
      return { ...state, promptHistory: action.items };
    case "ADD_PROMPT_TO_HISTORY": {
      const filtered = state.promptHistory.filter((i) => i.text !== action.text);
      return {
        ...state,
        promptHistory: [{ text: action.text, time: Date.now() }, ...filtered],
      };
    }
    case "REMOVE_PROMPT_FROM_HISTORY":
      return {
        ...state,
        promptHistory: state.promptHistory.filter((i) => i.text !== action.text),
      };
    case "SET_ACTIVE_PROFILE":
      return {
        ...state,
        activeProfile: action.profile,
        selectedModel: action.profile?.defaultModel || DEFAULT_MODEL,
        models: IMAGE_MODELS,
      };
    default:
      return state;
  }
}

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  themeMode: "light" | "dark";
  setThemeMode: (mode: "light" | "dark") => void;
  refreshJobs: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  themeMode,
  setThemeMode,
}: {
  children: ReactNode;
  themeMode: "light" | "dark";
  setThemeMode: (mode: "light" | "dark") => void;
}) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);
  const profile = state.activeProfile;

  // 提示词历史持久化 —— reducer 保持纯函数，副作用放在这里
  useEffect(() => {
    localStorage.setItem(LS_PROMPT_HISTORY_KEY, JSON.stringify(state.promptHistory));
  }, [state.promptHistory]);

  // 启动时恢复请求记录。
  // 刷新会中断进行中的 fetch，那些任务不可能再自行完成，先统一改判为 interrupted，
  // 否则它们会永远停留在「生成中」。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const interrupted = await markRunningAsInterrupted();
      const jobs = await getAllJobs();
      if (!alive) return;
      dispatch({ type: "SET_JOBS", jobs });

      // 主动提示，否则用户不会想到去记录里找回上次中断的图片
      if (interrupted.length) {
        const salvaged = interrupted.reduce((sum, j) => sum + j.blobs.length, 0);
        dispatch({
          type: "SHOW_TOAST",
          message: salvaged
            ? `上次有 ${interrupted.length} 个请求被中断，已保留 ${salvaged} 张图片`
            : `上次有 ${interrupted.length} 个请求被中断，可在生成记录中重试`,
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 选中的模型写回 profile，刷新后不再回到默认值。
  // 只依赖 selectedModel：profile 引用变化不该触发写盘。
  useEffect(() => {
    if (!profile?.id || !state.selectedModel) return;
    if (state.selectedModel === profile.defaultModel) return;
    updateProfile(profile.id, { defaultModel: state.selectedModel });
  }, [state.selectedModel, profile?.id, profile?.defaultModel]);

  function refreshJobs() {
    void getAllJobs().then((jobs) => dispatch({ type: "SET_JOBS", jobs }));
  }

  return (
    <AppContext.Provider value={{ state, dispatch, themeMode, setThemeMode, refreshJobs }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppState must be used within AppProvider");
  return ctx.state;
}

export function useAppDispatch(): React.Dispatch<AppAction> {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppDispatch must be used within AppProvider");
  return ctx.dispatch;
}

export function useThemeMode() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useThemeMode must be used within AppProvider");
  return { mode: ctx.themeMode, setMode: ctx.setThemeMode };
}

export function useRefreshJobs(): () => void {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useRefreshJobs must be used within AppProvider");
  return ctx.refreshJobs;
}

export function createTask(params: {
  prompt: string;
  model: string;
  size: string;
  quality: string;
  format: string;
  n: number;
  referenceFiles: File[];
}): GenerationTask {
  return {
    // 随机 id 避免并发提交时计数器读到旧 state 造成碰撞
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    prompt: params.prompt,
    model: params.model,
    size: params.size,
    quality: params.quality,
    format: params.format,
    n: params.n,
    referenceFiles: [...params.referenceFiles],
    status: "running",
    blobs: [],
    abortController: new AbortController(),
    createdAt: Date.now(),
  };
}
