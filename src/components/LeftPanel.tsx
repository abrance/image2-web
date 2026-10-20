import { Box, Button, Typography } from "@mui/material";
import { useAppState } from "../context/AppContext";
import { useGenerateForm } from "../hooks/useGenerateForm";
import { useSubmitGenerate } from "../hooks/useSubmitGenerate";
import { useGenerate } from "../hooks/useGenerate";
import {
  ModeSwitcher,
  ReferenceImages,
  PromptField,
  SizeField,
  AdvancedSection,
  ParamSummary,
  CutoutSection,
  SectionLabel,
  ModelSelector,
} from "./ParamControls";

/** 桌面端左侧参数面板。与移动端 ParamSheet 共用同一组参数组件。 */
export default function LeftPanel() {
  const state = useAppState();
  const form = useGenerateForm();
  const submit = useSubmitGenerate();
  const { runCutout } = useGenerate();

  const runningCount = state.tasks.filter((t) => t.status === "running").length;

  async function handleCutout() {
    form.setCutoutRunning(true);
    try {
      await runCutout();
    } finally {
      form.setCutoutRunning(false);
    }
  }

  return (
    <Box
      sx={{
        p: 2,
        overflow: "auto",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <ModeSwitcher />

      {state.panelMode === "cutout" ? (
        <CutoutSection onRun={handleCutout} running={form.cutoutRunning} />
      ) : (
        <>
          <Box>
            <SectionLabel>模型</SectionLabel>
            <ModelSelector />
          </Box>

          {state.panelMode === "img2img" && <ReferenceImages />}

          <PromptField value={form.prompt} onChange={form.setPrompt} />

          <SizeField
            customW={form.customW}
            customH={form.customH}
            onCustomW={form.setCustomW}
            onCustomH={form.setCustomH}
          />

          <AdvancedSection params={form.advanced} onChange={form.setAdvanced} />

          <Box>
            <Button variant="contained" fullWidth onClick={submit} sx={{ py: 1.5, fontSize: 15 }}>
              {runningCount > 0 ? `生成图片（${runningCount} 个进行中）` : "生成图片"}
            </Button>
            <Box sx={{ mt: 1 }}>
              <ParamSummary params={form.advanced} />
            </Box>
          </Box>

          {state.panelMode === "text2img" && state.referenceFiles.length > 0 && (
            <Typography variant="caption" color="text.secondary">
              已上传 {state.referenceFiles.length} 张参考图，切到「图生图」后生效
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}
