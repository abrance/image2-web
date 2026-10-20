import { SwipeableDrawer, Box, Typography, Button } from "@mui/material";
import { useAppState, useAppDispatch } from "../context/AppContext";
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

/** 移动端参数面板。与桌面左栏共用同一组参数组件，避免两套逻辑漂移。 */
export default function ParamSheet() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const form = useGenerateForm();
  const submit = useSubmitGenerate();
  const { runCutout } = useGenerate();

  const close = () => dispatch({ type: "SET_PARAM_SHEET", open: false });
  const open = () => dispatch({ type: "SET_PARAM_SHEET", open: true });

  async function handleCutout() {
    form.setCutoutRunning(true);
    try {
      await runCutout();
    } finally {
      form.setCutoutRunning(false);
    }
  }

  return (
    <SwipeableDrawer
      anchor="bottom"
      open={state.paramSheetOpen}
      onClose={close}
      onOpen={open}
      disableSwipeToOpen={false}
      swipeAreaWidth={24}
      slotProps={{
        paper: {
          sx: {
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            maxHeight: "85dvh",
          },
        },
      }}
    >
      {/* 拖动指示条 —— 移动端 Sheet 的通用语汇 */}
      <Box sx={{ display: "flex", justifyContent: "center", pt: 1.25, pb: 0.5 }}>
        <Box
          sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: "text.secondary", opacity: 0.4 }}
        />
      </Box>

      <Box
        sx={{
          px: 2,
          pb: "calc(16px + env(safe-area-inset-bottom, 0px))",
          overflow: "auto",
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

            <PromptField value={form.prompt} onChange={form.setPrompt} minRows={2} />

            <SizeField
              customW={form.customW}
              customH={form.customH}
              onCustomW={form.setCustomW}
              onCustomH={form.setCustomH}
            />

            <AdvancedSection params={form.advanced} onChange={form.setAdvanced} />

            <Box>
              <Button
                variant="contained"
                fullWidth
                onClick={submit}
                sx={{ py: 1.25, fontSize: 15 }}
              >
                生成图片
              </Button>
              <Box sx={{ mt: 1 }}>
                <ParamSummary params={form.advanced} />
              </Box>
            </Box>
          </>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
          下滑收起面板
        </Typography>
      </Box>
    </SwipeableDrawer>
  );
}
