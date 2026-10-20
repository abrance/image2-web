import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Typography,
  Button,
  Paper,
  Chip,
  LinearProgress,
  CircularProgress,
  IconButton,
  Tooltip,
  alpha,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import ImageIcon from "@mui/icons-material/Image";
import ContentCutIcon from "@mui/icons-material/ContentCut";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import { useNavigate } from "react-router-dom";
import { useAppState, useAppDispatch } from "../context/AppContext";
import { setDragBlob, downloadBlob, normalizeImageBlob } from "../services/utils";
import type { GenerationTask } from "../context/types";

function formatElapsed(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}分${s}秒`;
}

/** 为一组 blob 建立 object URL，并在依赖变化/卸载时回收，避免内存泄漏 */
function useBlobUrls(blobs: Blob[]): string[] {
  const urls = useMemo(() => blobs.map((b) => URL.createObjectURL(b)), [blobs]);
  useEffect(() => {
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [urls]);
  return urls;
}

function RunningTaskBanner({ task }: { task: GenerationTask }) {
  const [elapsed, setElapsed] = useState(Math.floor((Date.now() - task.createdAt) / 1000));

  useEffect(() => {
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - task.createdAt) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [task.createdAt]);

  // 每秒重渲染一次，缩略图 URL 必须缓存 —— 否则每跳一次都会泄漏一批 object URL
  const thumbUrls = useBlobUrls(task.blobs);
  const doneCount = task.blobs.length;
  const progress = task.n > 0 ? (doneCount / task.n) * 100 : 0;

  return (
    <Paper
      variant="outlined"
      sx={{
        px: 1.5,
        py: 1.25,
        mb: 2,
        bgcolor: (t) => alpha(t.palette.primary.main, 0.06),
        borderColor: (t) => alpha(t.palette.primary.main, 0.35),
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <CircularProgress size={14} color="primary" />
        <Typography variant="body2" sx={{ fontWeight: 600, flexShrink: 0 }}>
          生成中 {doneCount}/{task.n}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {task.prompt}
        </Typography>
        <Typography
          variant="caption"
          color="primary.main"
          sx={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}
        >
          {formatElapsed(elapsed)}
        </Typography>
      </Box>

      <LinearProgress
        variant="determinate"
        value={progress}
        sx={{ mt: 1, borderRadius: 1, height: 3 }}
      />

      {doneCount > 0 && (
        <Box sx={{ display: "flex", gap: 0.75, mt: 1, flexWrap: "wrap" }}>
          {thumbUrls.map((url, i) => (
            <Box
              key={i}
              sx={{
                width: 40,
                height: 40,
                borderRadius: 1,
                overflow: "hidden",
                border: 1,
                borderColor: "divider",
              }}
            >
              <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
}

const EMPTY_HINT = {
  text2img: "输入提示词，开始生成图片",
  img2img: "上传参考图并描述改动，开始生成",
  cutout: "上传源图，一键去除背景",
} as const;

export default function GeneratePage() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [activeIdx, setActiveIdx] = useState(0);

  const runningTasks = state.tasks.filter((t) => t.status === "running");
  const lastDoneTask = [...state.tasks]
    .reverse()
    .find((t) => t.status === "done" && t.blobs.length > 0);

  const sourceBlobs = useMemo(() => {
    if (state.currentResult) return state.currentResult.images.map((i) => i.blob);
    return lastDoneTask?.blobs ?? [];
  }, [state.currentResult, lastDoneTask]);

  const imageUrls = useBlobUrls(sourceBlobs);
  const resultMode = state.currentResult?.mode ?? "generate";
  const resultMeta = state.currentResult ? null : lastDoneTask;

  // 结果集变化时回到第一张，避免索引越界
  useEffect(() => {
    setActiveIdx(0);
  }, [sourceBlobs]);

  const hasContent = sourceBlobs.length > 0;
  const current = Math.min(activeIdx, sourceBlobs.length - 1);
  const currentBlob = sourceBlobs[current];

  async function useAsReference() {
    const normalized = await normalizeImageBlob(currentBlob, "png");
    dispatch({
      type: "ADD_REFERENCE_FILES",
      files: [new File([normalized], `ref-${Date.now()}.png`, { type: "image/png" })],
    });
    dispatch({ type: "SET_PANEL_MODE", mode: "img2img" });
    dispatch({ type: "SHOW_TOAST", message: "已添加为参考图，已切到图生图" });
  }

  function useForCutout() {
    const type = currentBlob.type || "image/png";
    const ext = type.split("/")[1] || "png";
    dispatch({
      type: "SET_CUTOUT_SOURCE",
      file: new File([currentBlob], `cutout-${Date.now()}.${ext}`, { type }),
    });
    dispatch({ type: "SET_PANEL_MODE", mode: "cutout" });
    dispatch({ type: "SHOW_TOAST", message: "已设为抠图源图" });
  }

  if (!hasContent && runningTasks.length === 0) {
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          flexDirection: "column",
          gap: 1.5,
          p: 3,
        }}
      >
        <Typography variant="subtitle1" color="text.secondary" sx={{ fontWeight: 500 }}>
          准备就绪
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
          {EMPTY_HINT[state.panelMode]}
        </Typography>
        <Button variant="text" size="small" onClick={() => navigate("/gallery")}>
          查看图库
        </Button>
      </Box>
    );
  }

  const actions = [
    {
      icon: <ZoomInIcon fontSize="small" />,
      label: "放大查看",
      onClick: () => dispatch({ type: "OPEN_LIGHTBOX", urls: imageUrls, index: current }),
    },
    {
      icon: <ImageIcon fontSize="small" />,
      label: "设为参考图",
      onClick: () => void useAsReference(),
    },
    { icon: <ContentCutIcon fontSize="small" />, label: "抠图", onClick: useForCutout },
    {
      icon: <DownloadIcon fontSize="small" />,
      label: "下载",
      onClick: () =>
        downloadBlob(
          currentBlob,
          `gpt-image-${Date.now()}.${state.currentResult?.format || "png"}`,
        ),
    },
  ];

  return (
    <Box sx={{ flex: 1, overflow: "auto", px: 2, py: 2 }}>
      {/* 内容收在固定宽度内居中，避免大屏上被拉得过宽 */}
      <Box sx={{ width: "100%", maxWidth: 720, mx: "auto" }}>
        {runningTasks.map((task) => (
          <RunningTaskBanner key={task.id} task={task} />
        ))}

        {hasContent && (
          <>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 1.25 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                {resultMode === "cutout" ? "抠图结果" : "生成结果"}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                {sourceBlobs.length > 1 ? `${current + 1} / ${sourceBlobs.length}` : "1 张"} ·
                已存入图库
              </Typography>
              <Button size="small" variant="text" onClick={() => navigate("/gallery")}>
                图库
              </Button>
            </Box>

            {/* 预览舞台：限定高度而非撑满宽度，图片按比例居中 */}
            <Box
              sx={{
                position: "relative",
                height: { xs: "38dvh", sm: "44dvh", md: "46dvh" },
                minHeight: 200,
                borderRadius: 2,
                overflow: "hidden",
                bgcolor: "background.paper",
                border: 1,
                borderColor: "divider",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={imageUrls[current]}
                alt={`结果 ${current + 1}`}
                draggable
                onDragStart={(e: React.DragEvent) => {
                  setDragBlob(currentBlob);
                  e.dataTransfer.setData("application/x-generated-image", "1");
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onDragEnd={() => setDragBlob(null)}
                onClick={() => dispatch({ type: "OPEN_LIGHTBOX", urls: imageUrls, index: current })}
                style={{
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  cursor: "zoom-in",
                  display: "block",
                }}
              />
            </Box>

            {/* 多张时用缩略图条切换，不再铺满整页网格 */}
            {sourceBlobs.length > 1 && (
              <Box sx={{ display: "flex", gap: 1, mt: 1.25, overflowX: "auto", pb: 0.5 }}>
                {imageUrls.map((url, i) => (
                  <Box
                    key={i}
                    onClick={() => setActiveIdx(i)}
                    sx={{
                      width: 56,
                      height: 56,
                      flexShrink: 0,
                      borderRadius: 1.5,
                      overflow: "hidden",
                      cursor: "pointer",
                      border: 2,
                      borderColor: i === current ? "primary.main" : "transparent",
                      opacity: i === current ? 1 : 0.55,
                      transition: "opacity 0.15s",
                    }}
                  >
                    <img
                      src={url}
                      alt=""
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </Box>
                ))}
              </Box>
            )}

            {/* 操作与元信息同排，取代原先页面底部的一句说明 */}
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 1.25, flexWrap: "wrap" }}
            >
              {actions.map((a) => (
                <Tooltip key={a.label} title={a.label}>
                  <IconButton onClick={a.onClick} sx={{ width: 40, height: 40 }}>
                    {a.icon}
                  </IconButton>
                </Tooltip>
              ))}
              <Box sx={{ flex: 1 }} />
              {resultMeta?.model && (
                <Chip
                  label={resultMeta.model}
                  size="small"
                  sx={{ height: 22, fontSize: 11, maxWidth: 180 }}
                />
              )}
              {resultMeta?.size && (
                <Chip
                  label={resultMeta.size === "auto" ? "自动尺寸" : resultMeta.size}
                  size="small"
                  variant="outlined"
                  sx={{ height: 22, fontSize: 11 }}
                />
              )}
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
}
