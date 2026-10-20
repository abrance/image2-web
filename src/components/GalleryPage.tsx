import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Typography, Button, useMediaQuery, useTheme } from "@mui/material";
import { getAllHistory } from "../services/db";
import type { HistoryRecord } from "../services/db";
import { useAppState } from "../context/AppContext";
import GalleryCard from "./GalleryCard";

export default function GalleryPage() {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const navigate = useNavigate();
  const theme = useTheme();
  const state = useAppState();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));
  const isMedium = useMediaQuery(theme.breakpoints.down("md"));

  const load = useCallback(async () => {
    try {
      setRecords(await getAllHistory());
    } catch {
      setRecords([]);
    }
  }, []);

  // 任务数与完成状态变化后重新读取，避免生成完切过来看到陈旧数据
  const doneSignature = state.tasks.filter((t) => t.status === "done").length;
  useEffect(() => {
    void load();
  }, [load, doneSignature]);

  const cols = isSmall ? 2 : isMedium ? 3 : 4;
  const total = records.reduce((sum, r) => sum + (r.blobs?.length || 0), 0);

  if (!records.length) {
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          flexDirection: "column",
          gap: 2,
          p: 3,
        }}
      >
        <Typography color="text.secondary" sx={{ textAlign: "center" }}>
          图库为空，生成图片后将自动出现在这里
        </Typography>
        <Button variant="outlined" size="small" onClick={() => navigate("/generate")}>
          去生成
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, flex: 1, overflow: "auto" }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          mb: 2,
          gap: 1,
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          图库 · {total} 张
        </Typography>
        <Button
          size="small"
          variant="outlined"
          onClick={() => navigate("/generate")}
          sx={{ flexShrink: 0 }}
        >
          去生成
        </Button>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 2 }}>
        {records.flatMap((record) => {
          const blobs = record.blobs || [];
          return blobs.map((blob, idx) => (
            <GalleryCard
              key={`${record.id}-${idx}`}
              record={record}
              blob={blob}
              blobIndex={idx}
              totalBlobs={blobs.length}
              onRefresh={load}
            />
          ));
        })}
      </Box>
    </Box>
  );
}
