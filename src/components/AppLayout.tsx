import { useState, useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  AppBar,
  Toolbar,
  Tabs,
  Tab,
  IconButton,
  Typography,
  Drawer,
  Box,
  Badge,
  BottomNavigation,
  BottomNavigationAction,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import SettingsIcon from "@mui/icons-material/Settings";
import HelpOutlineIcon from "@mui/icons-material/HelpOutlined";
import ListIcon from "@mui/icons-material/List";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import NotesIcon from "@mui/icons-material/Notes";
import { useAppState, useAppDispatch, useThemeMode } from "../context/AppContext";
import { LS_THEME_KEY } from "../services/config";
import { onCutoutStateChange } from "../services/cutout";
import LeftPanel from "./LeftPanel";
import QueueDrawer from "./QueueDrawer";
import ConfigModal from "./ConfigModal";
import Toast from "./Toast";
import UrlImportHelpModal from "./UrlImportHelpModal";
import MobileInputBar from "./MobileInputBar";
import ParamSheet from "./ParamSheet";

const DRAWER_WIDTH = 360;
const TAB_PATHS = ["/generate", "/gallery", "/prompts"];

export default function AppLayout() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const muiTheme = useTheme();
  const isDesktop = useMediaQuery(muiTheme.breakpoints.up("md"));
  const [helpOpen, setHelpOpen] = useState(false);
  const { mode, setMode } = useThemeMode();

  const currentTab = TAB_PATHS.findIndex((p) => location.pathname.startsWith(p));
  const activeTab = currentTab >= 0 ? currentTab : 0;
  const runningCount = state.tasks.filter((t) => t.status === "running").length;
  // 刷新后被改判为中断的记录也要提示，否则用户不会想到去队列里找回图片
  const interruptedCount = state.jobs.filter((j) => j.status === "interrupted").length;
  const badgeCount = runningCount + interruptedCount;

  // 抠图模型状态统一进 store，订阅放在 effect 里而非渲染期
  useEffect(() => {
    return onCutoutStateChange((message, isError) => {
      dispatch({ type: "SET_CUTOUT_MODEL_STATE", message, isError });
    });
  }, [dispatch]);

  function toggleTheme() {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    localStorage.setItem(LS_THEME_KEY, next);
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        // dvh 跟随地址栏收展，100vh 在移动浏览器上会被地址栏裁掉底部
        height: ["100vh", "100dvh"],
        bgcolor: "background.default",
      }}
    >
      <AppBar position="static" elevation={0}>
        <Toolbar variant="dense" sx={{ gap: 1, minHeight: 52 }}>
          <Typography
            variant="h6"
            sx={{
              fontSize: 16,
              fontWeight: 700,
              background: "linear-gradient(135deg, #818cf8, #6366f1)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              flexShrink: 0,
            }}
          >
            GPT-Image
          </Typography>

          {isDesktop && (
            <Tabs
              value={activeTab}
              onChange={(_, v) => navigate(TAB_PATHS[v])}
              sx={{ ml: 2, minHeight: 40, "& .MuiTab-root": { minHeight: 40, py: 0 } }}
            >
              <Tab label="生成" />
              <Tab label="图库" />
              <Tab label="提示词" />
            </Tabs>
          )}

          <Box sx={{ flex: 1 }} />

          <IconButton
            onClick={() => dispatch({ type: "TOGGLE_QUEUE_DRAWER" })}
            size="small"
            title="生成记录"
            sx={{ width: 44, height: 44 }}
          >
            <Badge
              badgeContent={badgeCount}
              color={runningCount > 0 ? "primary" : "warning"}
              invisible={badgeCount === 0}
            >
              <ListIcon fontSize="small" />
            </Badge>
          </IconButton>
          <IconButton onClick={toggleTheme} size="small" sx={{ width: 44, height: 44 }}>
            {mode === "dark" ? (
              <LightModeIcon fontSize="small" />
            ) : (
              <DarkModeIcon fontSize="small" />
            )}
          </IconButton>
          <IconButton
            onClick={() => dispatch({ type: "SET_CONFIG_MODAL", open: true })}
            size="small"
            sx={{ width: 44, height: 44 }}
          >
            <SettingsIcon fontSize="small" />
          </IconButton>
          {isDesktop && (
            <IconButton
              onClick={() => setHelpOpen(true)}
              size="small"
              title="URL 传参说明"
              sx={{ width: 44, height: 44 }}
            >
              <HelpOutlineIcon fontSize="small" />
            </IconButton>
          )}
        </Toolbar>
      </AppBar>

      <Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
        {isDesktop && (
          <Drawer
            variant="permanent"
            sx={{
              width: DRAWER_WIDTH,
              flexShrink: 0,
              "& .MuiDrawer-paper": {
                width: DRAWER_WIDTH,
                position: "relative",
                height: "100%",
                bgcolor: "background.paper",
              },
            }}
          >
            <LeftPanel />
          </Drawer>
        )}

        <Box
          sx={{ flex: 1, minWidth: 0, overflow: "auto", display: "flex", flexDirection: "column" }}
        >
          <Outlet />
        </Box>
      </Box>

      {!isDesktop && (
        <>
          {/* 输入条常驻主界面 —— 生成不再需要先打开任何抽屉 */}
          <MobileInputBar />
          <ParamSheet />
          <BottomNavigation
            showLabels
            value={activeTab}
            onChange={(_, v: number) => navigate(TAB_PATHS[v])}
            sx={{ flexShrink: 0, pb: "env(safe-area-inset-bottom, 0px)", height: "auto" }}
          >
            <BottomNavigationAction label="生成" icon={<AutoAwesomeIcon />} sx={{ py: 1 }} />
            <BottomNavigationAction label="图库" icon={<PhotoLibraryIcon />} sx={{ py: 1 }} />
            <BottomNavigationAction label="提示词" icon={<NotesIcon />} sx={{ py: 1 }} />
          </BottomNavigation>
        </>
      )}

      <QueueDrawer />
      <ConfigModal />
      <UrlImportHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <Toast />
    </Box>
  );
}
