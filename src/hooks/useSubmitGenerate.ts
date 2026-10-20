import { useCallback } from "react";
import { useAppState, useAppDispatch } from "../context/AppContext";
import { useGenerateForm } from "./useGenerateForm";
import { useGenerate } from "./useGenerate";

/**
 * 把表单草稿组装成生成请求并提交。
 * 校验顺序即用户的修正顺序：先模型、再提示词、最后尺寸。
 */
export function useSubmitGenerate(): () => void {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const form = useGenerateForm();
  const { runGenerate } = useGenerate();

  return useCallback(() => {
    if (!state.selectedModel.trim()) {
      dispatch({ type: "SHOW_TOAST", message: "请先选择生成模型" });
      dispatch({ type: "SET_PARAM_SHEET", open: true });
      return;
    }
    if (!form.prompt.trim()) {
      dispatch({ type: "SHOW_TOAST", message: "请填写提示词" });
      return;
    }

    let size = state.selectedSize;
    if (size === "custom") {
      const w = Number(form.customW);
      const h = Number(form.customH);
      if (!w || !h) {
        dispatch({ type: "SHOW_TOAST", message: "请填写自定义尺寸" });
        dispatch({ type: "SET_PARAM_SHEET", open: true });
        return;
      }
      size = `${w}x${h}`;
    }

    // 图生图模式才带参考图，文生图下即便留着图也不发送
    const referenceFiles = state.panelMode === "img2img" ? state.referenceFiles : [];

    void runGenerate({
      prompt: form.prompt.trim(),
      model: state.selectedModel.trim(),
      size,
      quality: form.advanced.quality,
      format: form.advanced.format,
      n: form.advanced.count,
      referenceFiles,
    });
  }, [state, dispatch, form, runGenerate]);
}
