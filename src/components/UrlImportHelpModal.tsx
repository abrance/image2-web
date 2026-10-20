import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Divider,
} from "@mui/material";

interface UrlImportHelpModalProps {
  open: boolean;
  onClose: () => void;
}

interface ParamRow {
  key: string;
  alias?: string;
  desc: string;
}

const PARAMS: ParamRow[] = [
  { key: "apiUrl", alias: "baseurl / url / base", desc: "API 基础地址，自动去除末尾斜杠" },
  { key: "apiKey", alias: "key / token", desc: "API 密钥（sk-xxxxxx）" },
  { key: "model", alias: "defaultModel", desc: "默认模型，导入后自动选中" },
  {
    key: "router",
    alias: "route / path",
    desc: "文生图路径，自动派生图生图路径（generations → edits）",
  },
  { key: "genPath", alias: "generations", desc: "单独覆盖文生图路径" },
  { key: "editPath", alias: "edits", desc: "单独覆盖图生图路径" },
  { key: "modelsPath", alias: "models", desc: "模型列表路径，默认 /v1/models" },
  { key: "name", alias: "label", desc: "配置名称（不填则保留当前名称）" },
];

const EXAMPLES = [
  "https://i2.maplex.top/generate?apiUrl=https://api.example.com&apiKey=sk-xxx&model=gpt-image-2",
  "?apiUrl=https://api.example.com&apiKey=sk-xxx&router=/v1/images/generations",
  "?baseurl=https://api.example.com&apikey=sk-xxx&model=dall-e-3",
];

export default function UrlImportHelpModal({ open, onClose }: UrlImportHelpModalProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>URL 传参快速填充</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          打开「API 配置」对话框后，将含参数的 URL 粘贴到「通过 URL
          导入」输入框，点击「导入」或回车即可一键填充表单字段。导入后请检查内容并点击「保存」生效。
        </Typography>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            display: "block",
            mb: 1,
          }}
        >
          支持的参数（键名大小写不敏感）
        </Typography>
        <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, mb: 2 }}>
          {PARAMS.map((p, idx) => (
            <Box key={p.key}>
              {idx > 0 && <Divider />}
              <Box sx={{ p: 1.25, display: "flex", flexDirection: "column", gap: 0.25 }}>
                <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
                  <Typography variant="body2" sx={{ fontFamily: "monospace", fontWeight: 700 }}>
                    {p.key}
                  </Typography>
                  {p.alias && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace" }}
                    >
                      别名：{p.alias}
                    </Typography>
                  )}
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {p.desc}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            display: "block",
            mb: 1,
          }}
        >
          URL 形态示例
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, mb: 2 }}>
          {EXAMPLES.map((ex) => (
            <Box
              key={ex}
              sx={{
                p: 1,
                bgcolor: "action.hover",
                borderRadius: 1,
                fontFamily: "monospace",
                fontSize: 12,
                wordBreak: "break-all",
              }}
            >
              {ex}
            </Box>
          ))}
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
          提示：仅 <code>router</code> 时会自动把 <code>generations</code> 替换为 <code>edits</code>{" "}
          作为图生图路径；如需独立控制可叠加 <code>genPath</code>/<code>editPath</code>。
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose}>
          知道了
        </Button>
      </DialogActions>
    </Dialog>
  );
}
