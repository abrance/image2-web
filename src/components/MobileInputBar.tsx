import { Box, TextField, IconButton, Typography, Paper } from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import TuneIcon from "@mui/icons-material/Tune";
import ContentCutIcon from "@mui/icons-material/ContentCut";
import { useAppState, useAppDispatch } from "../context/AppContext";
import { useGenerateForm } from "../hooks/useGenerateForm";
import { useSubmitGenerate } from "../hooks/useSubmitGenerate";
import { useGenerate } from "../hooks/useGenerate";

const MODE_HINT = {
  text2img: "文生图",
  img2img: "图生图",
  cutout: "AI 抠图",
} as const;

/**
 * 移动端常驻底部输入条。
 * 提示词与生成按钮直接摆在主界面上，用户不需要先打开任何抽屉就能生成，
 * 结果也在上方原地出现 —— 这是「点了没反应」的根本解法。
 */
export default function MobileInputBar() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const form = useGenerateForm();
  const submit = useSubmitGenerate();
  const { runCutout } = useGenerate();

  const isCutout = state.panelMode === "cutout";
  const refCount = state.referenceFiles.length;

  async function handleCutout() {
    form.setCutoutRunning(true);
    try {
      await runCutout();
    } finally {
      form.setCutoutRunning(false);
    }
  }

  return (
    <Paper
      elevation={0}
      square
      sx={{
        flexShrink: 0,
        borderTop: 1,
        borderColor: "divider",
        px: 1.5,
        pt: 1,
        pb: 1,
      }}
    >
      {/* 当前上下文一行说清：模式、模型、参考图数量 */}
      <Box
        onClick={() => dispatch({ type: "SET_PARAM_SHEET", open: true })}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          minHeight: 32,
          cursor: "pointer",
          mb: 0.5,
        }}
      >
        <TuneIcon sx={{ fontSize: 16, color: "text.secondary" }} />
        <Typography variant="caption" sx={{ fontWeight: 600, color: "primary.main" }}>
          {MODE_HINT[state.panelMode]}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {state.selectedModel || "未选择模型"}
          {state.panelMode === "img2img" && refCount > 0 ? ` · ${refCount} 张参考图` : ""}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          参数
        </Typography>
      </Box>

      {isCutout ? (
        <IconButton
          onClick={handleCutout}
          disabled={form.cutoutRunning || !state.cutoutSourceFile}
          sx={{
            width: "100%",
            height: 44,
            borderRadius: 3,
            bgcolor: "primary.main",
            color: "#fff",
            "&:hover": { bgcolor: "primary.light" },
            "&.Mui-disabled": { bgcolor: "action.disabledBackground", color: "text.disabled" },
          }}
        >
          <ContentCutIcon sx={{ fontSize: 20, mr: 1 }} />
          <Typography variant="button">
            {form.cutoutRunning ? "处理中…" : state.cutoutSourceFile ? "执行抠图" : "请先上传源图"}
          </Typography>
        </IconButton>
      ) : (
        <Box sx={{ display: "flex", gap: 1, alignItems: "flex-end" }}>
          <TextField
            multiline
            maxRows={4}
            fullWidth
            size="small"
            value={form.prompt}
            onChange={(e) => form.setPrompt(e.target.value)}
            placeholder="描述你想要的画面…"
            slotProps={{ input: { sx: { borderRadius: 3 } } }}
          />
          <IconButton
            onClick={submit}
            sx={{
              width: 44,
              height: 44,
              flexShrink: 0,
              bgcolor: "primary.main",
              color: "#fff",
              "&:hover": { bgcolor: "primary.light" },
            }}
          >
            <ArrowUpwardIcon />
          </IconButton>
        </Box>
      )}
    </Paper>
  );
}
