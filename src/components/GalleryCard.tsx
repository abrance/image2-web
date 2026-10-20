import { useEffect, useMemo } from "react";
import {
  Card,
  CardMedia,
  CardContent,
  Box,
  Typography,
  IconButton,
  Chip,
  useMediaQuery,
  useTheme,
  Tooltip,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import DeleteIcon from "@mui/icons-material/Delete";
import ImageIcon from "@mui/icons-material/Image";
import ContentCutIcon from "@mui/icons-material/ContentCut";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import { useAppDispatch } from "../context/AppContext";
import { normalizeImageBlob, downloadBlob } from "../services/utils";
import { deleteHistory } from "../services/db";
import type { HistoryRecord } from "../services/db";

interface Props {
  record: HistoryRecord;
  blob: Blob;
  blobIndex: number;
  totalBlobs: number;
  onRefresh: () => void;
}

export default function GalleryCard({ record, blob, blobIndex, totalBlobs, onRefresh }: Props) {
  const dispatch = useAppDispatch();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const t = new Date(record.time);
  const timeStr = `${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  const typeLabel = record.mode === "cutout" ? "抠图" : "生图";

  function openLightbox() {
    dispatch({ type: "OPEN_LIGHTBOX", urls: [url], index: 0 });
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(record.prompt || "");
      dispatch({ type: "SHOW_TOAST", message: "提示词已复制" });
    } catch {
      dispatch({ type: "SHOW_TOAST", message: "复制失败" });
    }
  }

  async function handleUseAsRef() {
    const normalized = await normalizeImageBlob(blob, "png");
    const file = new File([normalized], `ref-${record.id}-${blobIndex}.png`, { type: "image/png" });
    dispatch({ type: "ADD_REFERENCE_FILES", files: [file] });
    dispatch({ type: "SET_PANEL_MODE", mode: "img2img" });
    dispatch({ type: "SHOW_TOAST", message: "已添加为参考图，已切到图生图" });
  }

  function handleUseForCutout() {
    const type = blob.type || "image/png";
    const ext = type.split("/")[1] || "png";
    const file = new File([blob], `cutout-${record.id}-${blobIndex}.${ext}`, { type });
    dispatch({ type: "SET_CUTOUT_SOURCE", file });
    dispatch({ type: "SET_PANEL_MODE", mode: "cutout" });
    dispatch({ type: "SHOW_TOAST", message: "已设为抠图源图" });
  }

  function handleDownload() {
    downloadBlob(blob, `gpt-image-${record.id}-${blobIndex}.${record.format || "png"}`);
  }

  async function handleDelete() {
    await deleteHistory(record.id!);
    onRefresh();
    dispatch({ type: "SHOW_TOAST", message: "已删除" });
  }

  const actions = [
    { icon: <ZoomInIcon />, label: "预览", onClick: openLightbox },
    { icon: <ImageIcon />, label: "参考图", onClick: handleUseAsRef },
    { icon: <ContentCutIcon />, label: "抠图", onClick: handleUseForCutout },
    { icon: <DownloadIcon />, label: "下载", onClick: handleDownload },
  ];

  return (
    <Card
      sx={{ display: "flex", flexDirection: "column", "&:hover .gallery-overlay": { opacity: 1 } }}
    >
      <Box sx={{ position: "relative", aspectRatio: "1", bgcolor: "background.default" }}>
        <CardMedia
          component="img"
          image={url}
          alt=""
          sx={{ height: "100%", objectFit: "cover", cursor: "pointer" }}
          onClick={openLightbox}
        />
        {totalBlobs > 1 && (
          <Chip
            label={`${blobIndex + 1}/${totalBlobs}`}
            size="small"
            sx={{
              position: "absolute",
              top: 6,
              right: 6,
              bgcolor: "rgba(0,0,0,0.6)",
              color: "#fff",
              fontSize: 11,
            }}
          />
        )}
        {/* hover 浮层只在桌面出现 —— 触摸设备没有 hover，操作必须常驻 */}
        {isDesktop && (
          <Box
            className="gallery-overlay"
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 0.5,
              flexWrap: "wrap",
              bgcolor: "rgba(0,0,0,0.55)",
              backdropFilter: "blur(4px)",
              opacity: 0,
              transition: "opacity 0.2s",
            }}
          >
            {actions.map((a) => (
              <Chip
                key={a.label}
                icon={a.icon}
                label={a.label}
                size="small"
                clickable
                variant="outlined"
                onClick={a.onClick}
                sx={{ color: "#fff", borderColor: "rgba(255,255,255,0.4)" }}
              />
            ))}
          </Box>
        )}
      </Box>

      <CardContent sx={{ py: 0.75, px: 1, flex: 1, "&:last-child": { pb: 0.75 } }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            lineHeight: 1.35,
          }}
        >
          {record.prompt || (record.mode === "cutout" ? "[AI抠图]" : "")}
        </Typography>
        <Box sx={{ display: "flex", gap: 0.5, mt: 0.5, flexWrap: "wrap", alignItems: "center" }}>
          <Chip
            label={typeLabel}
            size="small"
            variant="outlined"
            sx={{ height: 18, fontSize: 10 }}
          />
          {record.model && (
            <Chip
              label={record.model}
              size="small"
              sx={{ height: 18, fontSize: 10, maxWidth: 120 }}
            />
          )}
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>
            {timeStr}
          </Typography>
        </Box>
      </CardContent>

      {/* 移动端常驻操作条：触摸设备没有 hover，功能必须可直接点到 */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 0.25,
          borderTop: 1,
          borderColor: "divider",
        }}
      >
        <Box sx={{ display: "flex" }}>
          {!isDesktop &&
            actions.map((a) => (
              <IconButton
                key={a.label}
                onClick={a.onClick}
                title={a.label}
                sx={{ width: 38, height: 38 }}
              >
                {a.icon}
              </IconButton>
            ))}
        </Box>
        <Box sx={{ display: "flex" }}>
          <Tooltip title="复制提示词">
            <IconButton onClick={handleCopyPrompt} sx={{ width: 38, height: 38 }}>
              <ContentCopyIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="删除">
            <IconButton onClick={handleDelete} sx={{ width: 38, height: 38 }}>
              <DeleteIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Card>
  );
}
