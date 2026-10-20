import { useEffect, useMemo } from "react";
import { Paper, Box, Typography, Chip, IconButton, Button, Tooltip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ReplayIcon from "@mui/icons-material/Replay";
import VisibilityIcon from "@mui/icons-material/Visibility";
import type { JobRecord } from "../services/db";

const STATUS_LABEL: Record<JobRecord["status"], string> = {
  running: "生成中",
  done: "完成",
  error: "失败",
  interrupted: "已中断",
};

const STATUS_COLOR: Record<JobRecord["status"], "info" | "success" | "error" | "warning"> = {
  running: "info",
  done: "success",
  error: "error",
  interrupted: "warning",
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

interface Props {
  job: JobRecord;
  onRetry: (job: JobRecord) => void;
  onView: (job: JobRecord, urls: string[]) => void;
  onRemove: (id: string) => void;
}

export default function JobCard({ job, onRetry, onView, onRemove }: Props) {
  const urls = useMemo(() => job.blobs.map((b) => URL.createObjectURL(b)), [job.blobs]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const hasImages = job.blobs.length > 0;
  const isEdit = job.referenceCount > 0;

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" noWrap title={job.prompt}>
            {job.prompt}
          </Typography>

          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5, flexWrap: "wrap" }}>
            <Chip
              label={STATUS_LABEL[job.status]}
              color={STATUS_COLOR[job.status]}
              size="small"
              sx={{ height: 20, fontSize: 11 }}
            />
            {job.model && (
              <Chip
                label={job.model}
                size="small"
                variant="outlined"
                sx={{ height: 20, fontSize: 10, maxWidth: 130 }}
              />
            )}
            <Typography variant="caption" color="text.secondary">
              {job.size === "auto" ? "自动" : job.size} · {job.blobs.length}/{job.n} 张
              {isEdit ? ` · ${job.referenceCount} 参考图` : ""}
            </Typography>
          </Box>

          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
            {formatTime(job.createdAt)}
          </Typography>

          {job.error && (
            <Typography
              variant="caption"
              color={job.status === "interrupted" ? "warning.main" : "error.main"}
              sx={{ display: "block", mt: 0.5, wordBreak: "break-word" }}
            >
              {job.error}
            </Typography>
          )}

          {job.failures?.length ? (
            <Typography
              variant="caption"
              color="error.main"
              sx={{ display: "block", mt: 0.25, wordBreak: "break-word" }}
            >
              {job.failures.length} 个子请求失败：{job.failures[0]}
            </Typography>
          ) : null}

          {hasImages && (
            <Box sx={{ display: "flex", gap: 0.5, mt: 1, flexWrap: "wrap" }}>
              {urls.map((url, i) => (
                <Box
                  key={i}
                  onClick={() => onView(job, urls)}
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 1,
                    overflow: "hidden",
                    border: 1,
                    borderColor: "divider",
                    cursor: "pointer",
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

          <Box sx={{ display: "flex", gap: 0.5, mt: 1, flexWrap: "wrap" }}>
            {hasImages && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<VisibilityIcon sx={{ fontSize: 14 }} />}
                onClick={() => onView(job, urls)}
                sx={{ fontSize: 11, py: 0.25 }}
              >
                查看
              </Button>
            )}
            {/* 参考图无法持久化，图生图任务只能重新上传，不提供一键重试 */}
            {job.status !== "running" && !isEdit && (
              <Tooltip title="用相同参数重新生成（会再次计费）">
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ReplayIcon sx={{ fontSize: 14 }} />}
                  onClick={() => onRetry(job)}
                  sx={{ fontSize: 11, py: 0.25 }}
                >
                  重试
                </Button>
              </Tooltip>
            )}
            {job.status !== "running" && isEdit && (
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>
                图生图需重新上传参考图
              </Typography>
            )}
          </Box>
        </Box>

        <IconButton
          size="small"
          onClick={() => onRemove(job.id)}
          title="删除记录"
          sx={{ flexShrink: 0 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
    </Paper>
  );
}
