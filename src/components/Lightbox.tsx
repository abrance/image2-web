import { useRef, useState } from "react";
import { Dialog, IconButton, Box, AppBar, Toolbar, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import { useAppState, useAppDispatch } from "../context/AppContext";

const MIN_SCALE = 0.5;
const MAX_SCALE = 5;

function distance(a: React.Touch, b: React.Touch): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export default function Lightbox() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // 触摸状态：捏合基准距离、单指拖动起点、双击判定时间
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef(0);

  const { open, urls, index } = state.lightbox;
  const hasMultiple = urls.length > 1;

  function reset() {
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  }

  function close() {
    dispatch({ type: "CLOSE_LIGHTBOX" });
    reset();
  }

  function goTo(newIdx: number) {
    dispatch({ type: "OPEN_LIGHTBOX", urls, index: newIdx });
    reset();
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 2) {
      pinchRef.current = { dist: distance(e.touches[0], e.touches[1]), scale };
      touchStartRef.current = null;
      return;
    }
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 300) {
        // 双击复位 / 放大
        setScale((s) => (s > 1 ? 1 : 2));
        setTranslate({ x: 0, y: 0 });
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;
      touchStartRef.current = {
        x: e.touches[0].clientX - translate.x,
        y: e.touches[0].clientY - translate.y,
      };
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (e.touches.length === 2 && pinchRef.current) {
      const next =
        (distance(e.touches[0], e.touches[1]) / pinchRef.current.dist) * pinchRef.current.scale;
      setScale(Math.max(MIN_SCALE, Math.min(MAX_SCALE, next)));
      return;
    }
    // 放大状态下才允许单指拖动，否则会和页面滚动抢手势
    if (e.touches.length === 1 && touchStartRef.current && scale > 1) {
      setTranslate({
        x: e.touches[0].clientX - touchStartRef.current.x,
        y: e.touches[0].clientY - touchStartRef.current.y,
      });
    }
  }

  function handleTouchEnd() {
    pinchRef.current = null;
    touchStartRef.current = null;
  }

  const navButtonSx = {
    position: "absolute" as const,
    zIndex: 1,
    width: 48,
    height: 48,
    bgcolor: "rgba(0,0,0,0.65)",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.2)",
    "&:hover": { bgcolor: "rgba(0,0,0,0.85)" },
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      fullScreen
      slotProps={{ paper: { sx: { bgcolor: "rgba(0,0,0,0.95)" } } }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          e.preventDefault();
        }
        if (e.key === "ArrowLeft" && hasMultiple) {
          goTo((index - 1 + urls.length) % urls.length);
          e.preventDefault();
        }
        if (e.key === "ArrowRight" && hasMultiple) {
          goTo((index + 1) % urls.length);
          e.preventDefault();
        }
      }}
    >
      <AppBar
        position="static"
        sx={{ bgcolor: "transparent", pt: "env(safe-area-inset-top, 0px)" }}
        elevation={0}
      >
        <Toolbar>
          <Typography variant="body2" sx={{ flex: 1, color: "#fff" }}>
            {hasMultiple ? `${index + 1} / ${urls.length}` : ""}
          </Typography>
          <IconButton
            onClick={close}
            sx={{
              width: 44,
              height: 44,
              bgcolor: "rgba(0,0,0,0.65)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.2)",
              "&:hover": { bgcolor: "rgba(0,0,0,0.85)" },
            }}
          >
            <CloseIcon />
          </IconButton>
        </Toolbar>
      </AppBar>

      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          cursor: scale > 1 ? (dragging ? "grabbing" : "grab") : "default",
          position: "relative",
          touchAction: "none",
        }}
        onWheel={(e) => {
          const delta = e.deltaY > 0 ? -0.15 : 0.15;
          setScale((s) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s + delta)));
        }}
        onMouseDown={(e) => {
          if (e.button !== 0 || scale <= 1) return;
          setDragging(true);
          setDragStart({ x: e.clientX - translate.x, y: e.clientY - translate.y });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setTranslate({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {hasMultiple && (
          <IconButton
            onClick={() => goTo((index - 1 + urls.length) % urls.length)}
            sx={{ ...navButtonSx, left: 8 }}
          >
            <NavigateBeforeIcon />
          </IconButton>
        )}
        <img
          src={urls[index] || ""}
          alt="预览"
          style={{
            maxWidth: "92vw",
            maxHeight: "72dvh",
            objectFit: "contain",
            borderRadius: 12,
            transform: `translate(${translate.x}px, ${translate.y}px) scale(${scale})`,
            transition: dragging || pinchRef.current ? "none" : "transform 0.15s",
            userSelect: "none",
          }}
          draggable={false}
        />
        {hasMultiple && (
          <IconButton
            onClick={() => goTo((index + 1) % urls.length)}
            sx={{ ...navButtonSx, right: 8 }}
          >
            <NavigateNextIcon />
          </IconButton>
        )}
      </Box>

      {hasMultiple && (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            gap: 1,
            p: 1.5,
            overflowX: "auto",
            pb: "calc(12px + env(safe-area-inset-bottom, 0px))",
          }}
        >
          {urls.map((url, i) => (
            <Box
              key={i}
              onClick={() => goTo(i)}
              sx={{
                width: 48,
                height: 48,
                borderRadius: 1,
                overflow: "hidden",
                border: 2,
                borderColor: i === index ? "primary.main" : "transparent",
                opacity: i === index ? 1 : 0.5,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </Box>
          ))}
        </Box>
      )}
    </Dialog>
  );
}
