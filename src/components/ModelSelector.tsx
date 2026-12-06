import { Autocomplete, TextField, Box, createFilterOptions } from "@mui/material";
import { useAppState, useAppDispatch } from "../context/AppContext";

// 模型 id 写死在 config.ts（上游该分组固定两个），这里只做下拉 + 允许手输兜底。
const filterOptions = createFilterOptions<string>({ limit: 100 });

interface ModelSelectorProps {
  size?: "small" | "medium";
  /** 紧凑模式用于移动端输入条，隐藏辅助文字 */
  compact?: boolean;
}

export default function ModelSelector({ size = "small", compact = false }: ModelSelectorProps) {
  const state = useAppState();
  const dispatch = useAppDispatch();

  const options = state.models;

  return (
    <Box sx={{ display: "flex", gap: 0.5, alignItems: "flex-start" }}>
      <Autocomplete
        freeSolo
        fullWidth
        size={size}
        options={options}
        filterOptions={filterOptions}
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
            placeholder="gpt-image-2.6-flare"
            helperText={
              compact ? undefined : state.selectedModel ? undefined : "请选择或输入模型 ID"
            }
          />
        )}
      />
    </Box>
  );
}
