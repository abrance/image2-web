import { Drawer, Box, Typography, IconButton, Button, Divider } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useNavigate } from "react-router-dom";
import { useAppState, useAppDispatch, useRefreshJobs } from "../context/AppContext";
import { useGenerate } from "../hooks/useGenerate";
import { deleteJob } from "../services/db";
import type { JobRecord } from "../services/db";
import TaskCard from "./TaskCard";
import JobCard from "./JobCard";

export default function QueueDrawer() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const refreshJobs = useRefreshJobs();
  const { runGenerate } = useGenerate();

  // 本次会话仍在跑的任务用 TaskCard（有计时与取消），
  // 其余历史记录用 JobCard（来自 IndexedDB，刷新后依然在）
  const runningTasks = state.tasks.filter((t) => t.status === "running");
  const runningIds = new Set(runningTasks.map((t) => t.id));
  const historyJobs = state.jobs.filter((j) => !runningIds.has(j.id));

  const isEmpty = runningTasks.length === 0 && historyJobs.length === 0;

  function close() {
    dispatch({ type: "SET_QUEUE_DRAWER", open: false });
  }

  function handleCancelTask(id: string) {
    const task = state.tasks.find((t) => t.id === id);
    if (task) task.abortController.abort();
  }

  function handleRemoveTask(id: string) {
    // abort 在这里做而非 reducer 里 —— reducer 必须保持纯函数
    const task = state.tasks.find((t) => t.id === id);
    if (task?.status === "running") task.abortController.abort();
    dispatch({ type: "REMOVE_TASK", id });
  }

  function handleViewJob(job: JobRecord, urls: string[]) {
    if (!urls.length) return;
    const images = job.blobs.map((blob, i) => ({ blob, url: urls[i] }));
    dispatch({
      type: "SET_CURRENT_RESULT",
      payload: { images, format: job.format, mode: "generate" },
    });
    close();
    void navigate("/generate");
  }

  function handleRetry(job: JobRecord) {
    close();
    void runGenerate({
      prompt: job.prompt,
      model: job.model,
      size: job.size,
      quality: job.quality,
      format: job.format,
      n: job.n,
      referenceFiles: [],
    });
  }

  async function handleRemoveJob(id: string) {
    await deleteJob(id);
    dispatch({ type: "REMOVE_JOB", id });
  }

  async function handleClearFinished() {
    const finished = historyJobs.filter((j) => j.status !== "running");
    await Promise.all(finished.map((j) => deleteJob(j.id)));
    refreshJobs();
    dispatch({ type: "SHOW_TOAST", message: `已清理 ${finished.length} 条记录` });
  }

  return (
    <Drawer
      anchor="right"
      open={state.queueDrawerOpen}
      onClose={close}
      sx={{ "& .MuiDrawer-paper": { width: 360, maxWidth: "90vw" } }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 2,
          py: 1.5,
          borderBottom: 1,
          borderColor: "divider",
          pt: "calc(12px + env(safe-area-inset-top, 0px))",
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          生成记录
        </Typography>
        <IconButton onClick={close} sx={{ width: 44, height: 44 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box
        sx={{ flex: 1, overflow: "auto", p: 1.5, display: "flex", flexDirection: "column", gap: 1 }}
      >
        {isEmpty && (
          <Typography color="text.secondary" sx={{ textAlign: "center", mt: 8 }}>
            暂无记录
          </Typography>
        )}

        {runningTasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            isActive={task.id === state.activeTaskId}
            onView={() => {
              /* 进行中无结果可看 */
            }}
            onCancel={() => handleCancelTask(task.id)}
            onRemove={() => handleRemoveTask(task.id)}
          />
        ))}

        {runningTasks.length > 0 && historyJobs.length > 0 && <Divider sx={{ my: 0.5 }} />}

        {historyJobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            onRetry={handleRetry}
            onView={handleViewJob}
            onRemove={(id) => void handleRemoveJob(id)}
          />
        ))}
      </Box>

      {historyJobs.length > 0 && (
        <Box
          sx={{
            p: 1.5,
            borderTop: 1,
            borderColor: "divider",
            pb: "calc(12px + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <Button
            fullWidth
            size="small"
            variant="outlined"
            onClick={() => void handleClearFinished()}
          >
            清空已结束记录
          </Button>
        </Box>
      )}
    </Drawer>
  );
}
