import { createContext, useContext, useState, type ReactNode } from "react";
import type { AdvancedParams } from "../components/ParamControls";

interface GenerateFormValue {
  prompt: string;
  setPrompt: (v: string) => void;
  customW: string;
  setCustomW: (v: string) => void;
  customH: string;
  setCustomH: (v: string) => void;
  advanced: AdvancedParams;
  setAdvanced: (v: AdvancedParams) => void;
  cutoutRunning: boolean;
  setCutoutRunning: (v: boolean) => void;
}

const GenerateFormContext = createContext<GenerateFormValue | null>(null);

/**
 * 托管生成表单的草稿状态。
 * 桌面面板与移动端的输入条 / 参数 Sheet 共享同一份，
 * 用户在 Sheet 里填的提示词在收起后依然在输入条里。
 */
export function GenerateFormProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState("");
  const [customW, setCustomW] = useState("");
  const [customH, setCustomH] = useState("");
  const [advanced, setAdvanced] = useState<AdvancedParams>({
    quality: "high",
    count: 1,
    format: "png",
  });
  const [cutoutRunning, setCutoutRunning] = useState(false);

  return (
    <GenerateFormContext.Provider
      value={{
        prompt,
        setPrompt,
        customW,
        setCustomW,
        customH,
        setCustomH,
        advanced,
        setAdvanced,
        cutoutRunning,
        setCutoutRunning,
      }}
    >
      {children}
    </GenerateFormContext.Provider>
  );
}

export function useGenerateForm(): GenerateFormValue {
  const ctx = useContext(GenerateFormContext);
  if (!ctx) throw new Error("useGenerateForm must be used within GenerateFormProvider");
  return ctx;
}
