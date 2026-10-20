import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAppState, useAppDispatch, createTask, useRefreshJobs } from "../context/AppContext";
import { generateImage } from "../services/api";
import { addHistory, putJob } from "../services/db";
import type { JobRecord } from "../services/db";
import { loadConfig } from "../services/config";
import { runCutoutCore } from "../services/cutout";
import { trackedObjectUrl, normalizeImageBlob, getImageDimensions } from "../services/utils";

export interface GenerateRequest {
  prompt: string;
  model: string;
  size: string;
  quality: string;
  format: string;
  n: number;
  referenceFiles: File[];
}

interface UseGenerateResult {
  runGenerate: (req: GenerateRequest) => Promise<void>;
  runCutout: () => Promise<void>;
}

/**
 * 生成与抠图的执行逻辑。桌面面板与移动端输入条共用此 hook，
 * 保证两套布局下行为完全一致。
 */
export function useGenerate(): UseGenerateResult {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const refreshJobs = useRefreshJobs();

  const runGenerate = useCallback(
    async (req: GenerateRequest) => {
      const task = createTask(req);
      dispatch({ type: "ADD_TASK", task });
      // 提交后立刻回到结果页，确保移动端能看到进度而非停留在参数面板
      dispatch({ type: "SET_PARAM_SHEET", open: false });
      void navigate("/generate");

      // 点击生成即落盘。放在任何网络请求之前，
      // 这样即使后续整个流程崩掉，这次请求也有据可查。
      const cfg = loadConfig();
      const job: JobRecord = {
        id: task.id,
        createdAt: task.createdAt,
        status: "running",
        prompt: task.prompt,
        model: task.model,
        size: task.size,
        quality: task.quality,
        format: task.format,
        n: task.n,
        endpoint: req.referenceFiles.length ? cfg.editsPath : cfg.generationsPath,
        referenceCount: req.referenceFiles.length,
        blobs: [],
      };
      await putJob(job);
      refreshJobs();

      // 逐张累积并即时写库 —— 刷新时已取回的图片不会丢
      const collected: Blob[] = [];

      try {
        const normalizedRefs = await Promise.all(
          task.referenceFiles.map((f) =>
            normalizeImageBlob(f, "png").then(
              (b) => new File([b], f.name || "ref.png", { type: "image/png" }),
            ),
          ),
        );

        const { blobs, failures } = await generateImage(
          {
            prompt: task.prompt,
            model: task.model,
            size: task.size,
            quality: task.quality,
            format: task.format,
            n: task.n,
            referenceFiles: normalizedRefs,
          },
          (blob) => {
            dispatch({ type: "APPEND_TASK_BLOB", id: task.id, blob });
            // 每张到手即写库。刷新时哪怕整批没跑完，已付费拿到的图也保住了。
            collected.push(blob);
            void putJob({ ...job, blobs: [...collected] });
          },
          task.abortController.signal,
        );

        dispatch({ type: "UPDATE_TASK", id: task.id, updates: { status: "done", blobs } });

        await putJob({
          ...job,
          status: "done",
          settledAt: Date.now(),
          blobs,
          failures: failures.length ? failures : undefined,
        });
        refreshJobs();

        await addHistory({
          time: Date.now(),
          mode: "generate",
          prompt: task.prompt,
          model: task.model,
          size: task.size,
          quality: task.quality,
          format: task.format,
          n: task.n,
          blobs,
        });

        dispatch({ type: "ADD_PROMPT_TO_HISTORY", text: task.prompt });
        const images = blobs.map((blob) => ({ blob, url: trackedObjectUrl(blob) }));
        dispatch({
          type: "SET_CURRENT_RESULT",
          payload: { images, format: task.format, mode: "generate" },
        });

        // 部分失败必须让用户知道 —— 否则付了 n 次的钱只拿到几张图却毫无提示
        if (failures.length) {
          dispatch({
            type: "SHOW_TOAST",
            message: `完成 ${blobs.length} 张，${failures.length} 张失败：${failures[0]}`,
          });
        } else {
          dispatch({ type: "SHOW_TOAST", message: `生成完成 · ${blobs.length} 张已保存到图库` });
        }
      } catch (err) {
        const msg = (err as Error).name === "AbortError" ? "已取消" : (err as Error).message;
        dispatch({ type: "UPDATE_TASK", id: task.id, updates: { status: "error", error: msg } });

        // 失败也记账：参数留着可重试，已取回的零散图片一并保留
        await putJob({
          ...job,
          status: "error",
          settledAt: Date.now(),
          blobs: [...collected],
          error: msg,
        });
        refreshJobs();

        // 已经取回部分图片时，把它们存进图库，不能因为整批失败就丢掉付过费的结果
        if (collected.length) {
          await addHistory({
            time: Date.now(),
            mode: "generate",
            prompt: task.prompt,
            model: task.model,
            size: task.size,
            quality: task.quality,
            format: task.format,
            n: collected.length,
            blobs: [...collected],
          }).catch(() => {});
          dispatch({
            type: "SHOW_TOAST",
            message: `${msg}，已保留 ${collected.length} 张到图库`,
          });
        } else {
          dispatch({ type: "SHOW_TOAST", message: `生成失败：${msg}` });
        }
      }
    },
    [dispatch, navigate, refreshJobs],
  );

  const runCutout = useCallback(async () => {
    const source = state.cutoutSourceFile;
    if (!source) {
      dispatch({ type: "SHOW_TOAST", message: "请先上传抠图源图" });
      return;
    }

    dispatch({ type: "SET_CUTOUT_MODEL_STATE", message: "准备中..." });
    dispatch({ type: "SET_PARAM_SHEET", open: false });

    try {
      const blob = await runCutoutCore(source, state.cutoutDevice, state.cutoutModel);
      const dims = await getImageDimensions(blob).catch(() => null);
      const sizeText = dims ? `${dims.width}x${dims.height}` : "原图尺寸";

      await addHistory({
        time: Date.now(),
        mode: "cutout",
        prompt: `[AI抠图] ${source.name}`,
        size: sizeText,
        quality: "local",
        format: "png",
        n: 1,
        blobs: [blob],
      });

      const images = [{ blob, url: trackedObjectUrl(blob) }];
      dispatch({ type: "SET_CURRENT_RESULT", payload: { images, format: "png", mode: "cutout" } });
      dispatch({ type: "SHOW_TOAST", message: "抠图完成，已保存到图库" });
      void navigate("/generate");
    } catch (err) {
      dispatch({ type: "SHOW_TOAST", message: `抠图失败: ${(err as Error).message}` });
    }
  }, [state.cutoutSourceFile, state.cutoutDevice, state.cutoutModel, dispatch, navigate]);

  return { runGenerate, runCutout };
}
