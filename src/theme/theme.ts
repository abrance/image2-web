import { createTheme, alpha } from "@mui/material/styles";

/**
 * 设计语言
 * - 强调色靓蓝（#6366f1），只用于主操作、选中态、进行中状态、焦点环，不做装饰
 * - 层级靠亮度而非阴影（深色模式下阴影几乎不可见）
 * - 触摸命中区最小 44px
 */
const INDIGO = {
  main: "#6366f1",
  light: "#818cf8",
  dark: "#4f46e5",
};

const shared = {
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: `-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`,
    fontSize: 14,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        // 不覆盖 contained 的背景 —— 让 primary 配色生效，主次层级才拉得开
        root: { textTransform: "none", fontWeight: 600 } as const,
      },
    },
    MuiDrawer: {
      styleOverrides: { paper: { border: "none" } as const },
    },
    MuiDialog: {
      styleOverrides: { paper: { backgroundImage: "none" } as const },
    },
    MuiCard: {
      styleOverrides: { root: { backgroundImage: "none" } as const },
    },
  },
} as const;

export const darkTheme = createTheme({
  ...shared,
  palette: {
    mode: "dark",
    background: { default: "#08080c", paper: "#111118" },
    // secondary 从 #6e6e80 提亮：原值在 paper 上仅 3.76:1，小号正文不达标
    text: { primary: "#d4d4dc", secondary: "#8a8a9e" },
    primary: INDIGO,
    error: { main: "#e05252" },
    success: { main: "#3dbd6e" },
    info: { main: "#5a8fd4" },
    divider: "rgba(255,255,255,0.08)",
  },
  components: {
    ...shared.components,
    MuiAppBar: {
      styleOverrides: {
        root: {
          background: "linear-gradient(180deg, #0e0e14 0%, #111118 100%)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        } as const,
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" } as const,
        outlined: { borderColor: "rgba(255,255,255,0.08)" } as const,
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: "rgba(255,255,255,0.03)",
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(255,255,255,0.16)",
          },
        } as const,
        notchedOutline: { borderColor: "rgba(255,255,255,0.08)" } as const,
      },
    },
    MuiSelect: {
      styleOverrides: {
        root: { backgroundColor: "rgba(255,255,255,0.03)" } as const,
      },
    },
    MuiAutocomplete: {
      styleOverrides: {
        paper: {
          backgroundColor: "#16161f",
          backgroundImage: "none",
          border: "1px solid rgba(255,255,255,0.08)",
        } as const,
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          border: "none",
          background: "linear-gradient(180deg, #0e0e14 0%, #111118 100%)",
        } as const,
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          borderColor: "rgba(255,255,255,0.08)",
          color: "#8a8a9e",
          "&.Mui-selected": {
            backgroundColor: alpha(INDIGO.main, 0.16),
            color: INDIGO.light,
            borderColor: alpha(INDIGO.main, 0.5),
            "&:hover": { backgroundColor: alpha(INDIGO.main, 0.24) },
          },
        } as const,
      },
    },
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          backgroundColor: "#0e0e14",
          borderTop: "1px solid rgba(255,255,255,0.06)",
        } as const,
      },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: {
          color: "#8a8a9e",
          "&.Mui-selected": { color: INDIGO.light },
        } as const,
      },
    },
    MuiFab: {
      styleOverrides: {
        root: {
          background: `linear-gradient(135deg, ${INDIGO.main} 0%, ${INDIGO.dark} 100%)`,
          color: "#fff",
          "&:hover": {
            background: `linear-gradient(135deg, ${INDIGO.light} 0%, ${INDIGO.main} 100%)`,
          },
        } as const,
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderColor: "rgba(255,255,255,0.12)" } as const,
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          background: `linear-gradient(90deg, ${INDIGO.main}, ${INDIGO.light})`,
          height: 2,
        } as const,
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          color: "#8a8a9e",
          "&.Mui-selected": { color: "#d4d4dc" },
        } as const,
      },
    },
  },
});

export const lightTheme = createTheme({
  ...shared,
  palette: {
    mode: "light",
    background: { default: "#f0f0f2", paper: "#fafafe" },
    text: { primary: "#18181e", secondary: "#5c5c6e" },
    // 浅色模式用深一档的靓蓝，保证白底上对比度达标
    primary: { main: INDIGO.dark, light: INDIGO.main, dark: "#4338ca" },
    error: { main: "#c93535" },
    success: { main: "#1a8a45" },
    info: { main: "#2e6fb8" },
    divider: "#dcdce4",
  },
  components: {
    ...shared.components,
    MuiOutlinedInput: {
      styleOverrides: { root: { backgroundColor: "#ffffff" } as const },
    },
    MuiSelect: {
      styleOverrides: { root: { backgroundColor: "#ffffff" } as const },
    },
    MuiAutocomplete: {
      styleOverrides: {
        paper: { backgroundColor: "#ffffff", backgroundImage: "none" } as const,
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          background: "linear-gradient(180deg, #fafafe 0%, #f0f0f4 100%)",
          borderBottom: "1px solid #dcdce4",
        } as const,
      },
    },
    MuiBottomNavigation: {
      styleOverrides: {
        root: { backgroundColor: "#fafafe", borderTop: "1px solid #dcdce4" } as const,
      },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: {
          color: "#5c5c6e",
          "&.Mui-selected": { color: INDIGO.dark },
        } as const,
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          background: `linear-gradient(90deg, ${INDIGO.dark}, ${INDIGO.main})`,
          height: 2,
        } as const,
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          "&.Mui-selected": {
            backgroundColor: alpha(INDIGO.dark, 0.1),
            color: INDIGO.dark,
            borderColor: alpha(INDIGO.dark, 0.4),
            "&:hover": { backgroundColor: alpha(INDIGO.dark, 0.16) },
          },
        } as const,
      },
    },
  },
});
