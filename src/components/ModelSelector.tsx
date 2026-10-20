import {
  Autocomplete,
  TextField,
  IconButton,
  Box,
  CircularProgress,
  createFilterOptions,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useAppState, useAppDispatch, useRefreshModels } from "../context/AppContext";

// 中转站的 /v1/models 常返回数百条。限制渲染数量即可，无需引入虚拟化依赖。
const filterOptions = createFilterOptions<string>({ limit: 100 });

interface ModelSelectorProps {
  size?: "small" | "medium";
  /** 紧凑模式用于移动端输入条，隐藏刷新按钮与辅助文字 */
  compact?: boolean;
}

export default function ModelSelector({ size = "small", compact = false }: ModelSelectorProps) {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const refreshModels = useRefreshModels();

  const options = state.models.map((m) => m.id);

  const helperText = state.modelsError
    ? "未能获取模型列表，可直接输入模型 ID"
    : !state.selectedModel
      ? "请选择或输入模型"
      : undefined;

  return (
    <Box sx={{ display: "flex", gap: 0.5, alignItems: "flex-start" }}>
      <Autocomplete
        freeSolo
        fullWidth
        size={size}
        options={options}
        filterOptions={filterOptions}
        loading={state.modelsLoading}
        value={state.selectedModel || null}
        onChange={(_, value) => {
          dispatch({ type: "SET_SELECTED_MODEL", model: value || "" });
        }}
        onInputChange={(_, value, reason) => {
          // 手动输入时同步，避免用户打完字没选中就丢失
          if (reason === "input") {
            dispatch({ type: "SET_SELECTED_MODEL", model: value });
          }
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={compact ? undefined : "模型"}
            placeholder="例：gpt-image-2"
            error={!!state.modelsError && !state.selectedModel}
            helperText={compact ? undefined : helperText}
            slotProps={{
              ...params.slotProps,
              input: {
                ...params.slotProps.input,
                endAdornment: (
                  <>
                    {state.modelsLoading ? <CircularProgress size={16} sx={{ mr: 1 }} /> : null}
                    {params.slotProps.input?.endAdornment}
                  </>
                ),
              },
            }}
          />
        )}
      />
      {!compact && (
        <IconButton
          onClick={refreshModels}
          disabled={state.modelsLoading}
          title="重新获取模型列表"
          sx={{ width: 44, height: 44, flexShrink: 0 }}
        >
          <RefreshIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}
