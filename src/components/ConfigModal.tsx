import { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Select,
  MenuItem,
  Box,
  Typography,
  IconButton,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import { useAppState, useAppDispatch } from "../context/AppContext";
import {
  loadProfiles,
  getActiveProfileId,
  setActiveProfileId,
  addProfile,
  updateProfile,
  deleteProfile,
  parseConfigUrl,
  DEFAULT_GENERATIONS_PATH,
  DEFAULT_EDITS_PATH,
  DEFAULT_MODELS_PATH,
} from "../services/config";
import type { ApiProfile } from "../services/config";

export default function ConfigModal() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("sm"));
  const [profiles, setProfiles] = useState<ApiProfile[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [apiUrl, setApiUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [generationsPath, setGenerationsPath] = useState(DEFAULT_GENERATIONS_PATH);
  const [editsPath, setEditsPath] = useState(DEFAULT_EDITS_PATH);
  const [modelsPath, setModelsPath] = useState(DEFAULT_MODELS_PATH);
  const [defaultModel, setDefaultModel] = useState("");
  const [importUrl, setImportUrl] = useState("");

  function fillForm(p: ApiProfile) {
    setName(p.name);
    setApiUrl(p.apiUrl);
    setApiKey(p.apiKey);
    setGenerationsPath(p.generationsPath || DEFAULT_GENERATIONS_PATH);
    setEditsPath(p.editsPath || DEFAULT_EDITS_PATH);
    setModelsPath(p.modelsPath || DEFAULT_MODELS_PATH);
    setDefaultModel(p.defaultModel || "");
  }

  useEffect(() => {
    if (state.configModalOpen) {
      const list = loadProfiles();
      setProfiles(list);
      const activeId = getActiveProfileId() || list[0]?.id || "";
      setSelectedId(activeId);
      const current = list.find((p) => p.id === activeId);
      if (current) fillForm(current);
    }
  }, [state.configModalOpen]);

  function selectProfile(id: string) {
    setSelectedId(id);
    const p = profiles.find((x) => x.id === id);
    if (p) fillForm(p);
  }

  function handleAdd() {
    const p = addProfile("新配置", "", "");
    setProfiles(loadProfiles());
    selectProfile(p.id);
    setActiveProfileId(p.id);
    dispatch({ type: "SET_ACTIVE_PROFILE", profile: p });
  }

  function handleDelete() {
    if (profiles.length <= 1) {
      dispatch({ type: "SHOW_TOAST", message: "至少保留一个配置" });
      return;
    }
    deleteProfile(selectedId);
    const updated = loadProfiles();
    setProfiles(updated);
    const newActive = getActiveProfileId() || updated[0]?.id || "";
    setSelectedId(newActive);
    const p = updated.find((x) => x.id === newActive) || null;
    if (p) fillForm(p);
    dispatch({ type: "SET_ACTIVE_PROFILE", profile: p });
  }

  function handleImportUrl() {
    const parsed = parseConfigUrl(importUrl);
    if (!parsed) {
      dispatch({ type: "SHOW_TOAST", message: "URL 无效或无可识别参数" });
      return;
    }
    const fields: string[] = [];
    if (parsed.name !== undefined) {
      setName(parsed.name);
      fields.push("名称");
    }
    if (parsed.apiUrl !== undefined) {
      setApiUrl(parsed.apiUrl);
      fields.push("地址");
    }
    if (parsed.apiKey !== undefined) {
      setApiKey(parsed.apiKey);
      fields.push("密钥");
    }
    if (parsed.defaultModel !== undefined) {
      setDefaultModel(parsed.defaultModel);
      fields.push("默认模型");
    }
    if (parsed.generationsPath !== undefined) {
      setGenerationsPath(parsed.generationsPath);
      fields.push("文生图路径");
    }
    if (parsed.editsPath !== undefined) {
      setEditsPath(parsed.editsPath);
      fields.push("图生图路径");
    }
    if (parsed.modelsPath !== undefined) {
      setModelsPath(parsed.modelsPath);
      fields.push("模型列表路径");
    }
    setImportUrl("");
    dispatch({ type: "SHOW_TOAST", message: `已导入：${fields.join("、")}` });
  }

  function handleSave() {
    const trimmedUrl = apiUrl.trim().replace(/\/+$/, "");
    const trimmedKey = apiKey.trim();
    const trimmedName = name.trim() || "未命名";
    const data = {
      name: trimmedName,
      apiUrl: trimmedUrl,
      apiKey: trimmedKey,
      generationsPath: generationsPath.trim() || DEFAULT_GENERATIONS_PATH,
      editsPath: editsPath.trim() || DEFAULT_EDITS_PATH,
      modelsPath: modelsPath.trim() || DEFAULT_MODELS_PATH,
      defaultModel: defaultModel.trim(),
    };
    if (!trimmedUrl || !trimmedKey) {
      dispatch({ type: "SHOW_TOAST", message: "请填写完整配置" });
      return;
    }

    let targetId = selectedId;
    if (profiles.find((p) => p.id === selectedId)) {
      updateProfile(selectedId, data);
    } else {
      const p = addProfile(trimmedName, trimmedUrl, trimmedKey);
      updateProfile(p.id, data);
      targetId = p.id;
      setSelectedId(p.id);
    }

    setActiveProfileId(targetId);
    const updated = loadProfiles();
    setProfiles(updated);
    const p = updated.find((x) => x.id === targetId) || null;
    dispatch({ type: "SET_ACTIVE_PROFILE", profile: p });
    dispatch({ type: "SHOW_TOAST", message: "配置已保存" });
    dispatch({ type: "SET_CONFIG_MODAL", open: false });
  }

  return (
    <Dialog
      open={state.configModalOpen}
      onClose={() => dispatch({ type: "SET_CONFIG_MODAL", open: false })}
      maxWidth="xs"
      fullWidth
      fullScreen={!isDesktop}
    >
      <DialogTitle>API 配置</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
          <Select
            value={selectedId}
            onChange={(e) => selectProfile(e.target.value)}
            size="small"
            fullWidth
          >
            {profiles.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name}
              </MenuItem>
            ))}
          </Select>
          <IconButton onClick={handleAdd} size="small" color="primary">
            <AddIcon />
          </IconButton>
          <IconButton onClick={handleDelete} size="small" color="error">
            <DeleteIcon />
          </IconButton>
        </Box>
        <Box sx={{ display: "flex", gap: 1, mb: 1.5 }}>
          <TextField
            label="通过 URL 导入"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleImportUrl();
              }
            }}
            size="small"
            fullWidth
            placeholder="?apiUrl=...&apiKey=...&router=..."
          />
          <Button onClick={handleImportUrl} variant="outlined" size="small" sx={{ flexShrink: 0 }}>
            导入
          </Button>
        </Box>
        <TextField
          label="配置名称"
          value={name}
          onChange={(e) => setName(e.target.value)}
          size="small"
          fullWidth
          sx={{ mb: 1.5 }}
        />
        <TextField
          label="API 地址"
          value={apiUrl}
          onChange={(e) => setApiUrl(e.target.value)}
          size="small"
          fullWidth
          sx={{ mb: 1.5 }}
          placeholder="https://www.packyapi.com"
        />
        <TextField
          label="API 密钥"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          size="small"
          fullWidth
          type="password"
          placeholder="sk-xxxxxx"
          sx={{ mb: 1.5 }}
        />
        <TextField
          label="默认模型（可选）"
          value={defaultModel}
          onChange={(e) => setDefaultModel(e.target.value)}
          size="small"
          fullWidth
          placeholder="gpt-image-2"
          helperText="保存后自动选中，也可在生成面板里随时切换"
        />
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ mt: 1.5, mb: 0.5, display: "block", fontWeight: 600 }}
        >
          自定义接口路径（高级）
        </Typography>
        <TextField
          label="文生图路径"
          value={generationsPath}
          onChange={(e) => setGenerationsPath(e.target.value)}
          size="small"
          fullWidth
          sx={{ mb: 1.5 }}
          placeholder={DEFAULT_GENERATIONS_PATH}
        />
        <TextField
          label="图生图路径"
          value={editsPath}
          onChange={(e) => setEditsPath(e.target.value)}
          size="small"
          fullWidth
          sx={{ mb: 1.5 }}
          placeholder={DEFAULT_EDITS_PATH}
        />
        <TextField
          label="模型列表路径"
          value={modelsPath}
          onChange={(e) => setModelsPath(e.target.value)}
          size="small"
          fullWidth
          placeholder={DEFAULT_MODELS_PATH}
        />
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
          配置保存在浏览器本地
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => dispatch({ type: "SET_CONFIG_MODAL", open: false })}>取消</Button>
        <Button variant="contained" onClick={handleSave}>
          保存
        </Button>
      </DialogActions>
    </Dialog>
  );
}
