import { useRef, useState } from "react";
import {
  Box,
  Typography,
  TextField,
  Select,
  MenuItem,
  Button,
  IconButton,
  Chip,
  ToggleButtonGroup,
  ToggleButton,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import { useAppState, useAppDispatch } from "../context/AppContext";
import { trackedObjectUrl, getDragBlob, formatBytes } from "../services/utils";
import ModelSelector from "./ModelSelector";
import type { PanelMode } from "../context/types";

export const SIZES = [
  { value: "auto", label: "自动" },
  { value: "1024x1024", label: "1024²" },
  { value: "1536x1024", label: "1536×1024" },
  { value: "1024x1536", label: "1024×1536" },
  { value: "2048x2048", label: "2K 方" },
  { value: "2048x1152", label: "2K 横" },
  { value: "3840x2160", label: "4K 横" },
  { value: "2160x3840", label: "4K 纵" },
  { value: "custom", label: "自定义" },
];

const MODE_LABELS: Record<PanelMode, string> = {
  text2img: "文生图",
  img2img: "图生图",
  cutout: "AI 抠图",
};

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: 0.5,
        display: "block",
        mb: 0.75,
      }}
    >
      {children}
    </Typography>
  );
}

/** 模式切换器 —— 用户显式选择要做什么，界面只呈现对应控件 */
export function ModeSwitcher() {
  const state = useAppState();
  const dispatch = useAppDispatch();

  return (
    <ToggleButtonGroup
      value={state.panelMode}
      exclusive
      fullWidth
      size="small"
      onChange={(_, v: PanelMode | null) => v && dispatch({ type: "SET_PANEL_MODE", mode: v })}
    >
      {(Object.keys(MODE_LABELS) as PanelMode[]).map((mode) => (
        <ToggleButton key={mode} value={mode} sx={{ py: 1, fontSize: 13 }}>
          {MODE_LABELS[mode]}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** 参考图上传区（仅图生图模式） */
export function ReferenceImages() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith("image/"));
    if (files.length) dispatch({ type: "ADD_REFERENCE_FILES", files });
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const blob = getDragBlob();
    if (e.dataTransfer.types.includes("application/x-generated-image") && blob) {
      dispatch({
        type: "ADD_REFERENCE_FILES",
        files: [new File([blob], `drag-${Date.now()}.png`, { type: blob.type || "image/png" })],
      });
      return;
    }
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (files.length) dispatch({ type: "ADD_REFERENCE_FILES", files });
  }

  return (
    <Box>
      <SectionLabel>参考图</SectionLabel>
      <Button
        variant="outlined"
        fullWidth
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        sx={{
          py: 2,
          borderStyle: "dashed",
          textTransform: "none",
          ...(dragOver && { borderColor: "primary.main", bgcolor: "action.hover", borderWidth: 2 }),
        }}
      >
        拖拽或点击上传
      </Button>
      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={handleFiles} />
      {state.referenceFiles.length > 0 && (
        <Box sx={{ display: "flex", gap: 0.75, mt: 1, flexWrap: "wrap" }}>
          {state.referenceFiles.map((file, idx) => (
            <Box
              key={`${file.name}-${idx}`}
              sx={{
                position: "relative",
                width: 64,
                height: 64,
                borderRadius: 1.5,
                overflow: "hidden",
                border: 1,
                borderColor: "divider",
              }}
            >
              <img
                src={trackedObjectUrl(file)}
                alt=""
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              <IconButton
                onClick={() => dispatch({ type: "REMOVE_REFERENCE_FILE", index: idx })}
                sx={{
                  position: "absolute",
                  top: 2,
                  right: 2,
                  p: 0.25,
                  bgcolor: "rgba(0,0,0,0.65)",
                  "&:hover": { bgcolor: "rgba(0,0,0,0.85)" },
                }}
              >
                <CloseIcon sx={{ fontSize: 14, color: "#fff" }} />
              </IconButton>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

interface PromptFieldProps {
  value: string;
  onChange: (value: string) => void;
  minRows?: number;
}

export function PromptField({ value, onChange, minRows = 3 }: PromptFieldProps) {
  const state = useAppState();
  const dispatch = useAppDispatch();

  return (
    <Box>
      <SectionLabel>提示词</SectionLabel>
      <TextField
        multiline
        minRows={minRows}
        maxRows={8}
        fullWidth
        size="small"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="例：一只橘猫戴着橙色围巾抱着水獭，温暖插画风格"
      />
      {state.promptHistory.length > 0 && (
        <Box sx={{ display: "flex", gap: 0.5, mt: 0.75, flexWrap: "wrap" }}>
          {state.promptHistory.slice(0, 6).map((item) => (
            <Chip
              key={item.time}
              label={item.text.length > 18 ? `${item.text.slice(0, 18)}…` : item.text}
              size="small"
              variant="outlined"
              onClick={() => onChange(item.text)}
              onDelete={() => dispatch({ type: "REMOVE_PROMPT_FROM_HISTORY", text: item.text })}
              sx={{ maxWidth: 200 }}
            />
          ))}
        </Box>
      )}
      <PromptBuilder value={value} onChange={onChange} />
    </Box>
  );
}

// 点选式补全：把提示词拆成「维度 → 短语」，点一下追加、再点取消。
// 选中状态直接从 prompt 文本推导（子串匹配），用户手改文本也不会漂移，无额外状态。
// 维度值按厚边卡通立绘/序列帧流水线裁剪：写实类无效项（氛围等）不加。
const DIMENSIONS: { label: string; note?: string; options: string[] }[] = [
  {
    label: "光线",
    note: "立绘统一：左上 45° 主光",
    options: ["左上 45° 主光", "均匀平光", "柔和侧光"],
  },
  {
    label: "构图",
    note: "立绘固定居中全身、3/4 侧、朝左",
    options: ["居中全身 · 3/4 侧 · 朝左", "居中半身", "全身正面", "俯视视角", "仰视视角"],
  },
  {
    label: "色调",
    note: "写色阶与主色，不写笼统色调",
    options: ["4–5 阶平涂", "一个高饱和主色 + 金点缀", "冷色主调", "暖色主调"],
  },
  {
    label: "画质",
    note: "别写 8k/masterpiece，会把画风拉向写实",
    options: ["硬边平涂", "无渐变网格", "无噪点"],
  },
  {
    label: "背景",
    note: "抠图协议：纯品红 #FF00FF，交付透明 PNG",
    options: ["纯品红背景 #FF00FF", "透明背景"],
  },
];

// 高级规格项：默认给出推荐值，用户可改，点「插入/移除」拼进提示词。
const ADVANCED_SPECS: { label: string; note: string; value: string }[] = [
  {
    label: "材质与色阶",
    note: "厚边卡通的塑料感 = 4–5 阶平涂 + 双层边（外描边 + 内侧 1–2px 亮边），不写会出渐变网格",
    value: "4–5 阶平涂，双层描边：外描边 + 内侧 1–2px 亮边",
  },
  {
    label: "描边规格",
    note: "颜色 #57392F（非纯黑），宽度按画布比例（160px 约 10px），闭合，转角加粗",
    value: "描边 #57392F，宽度约画布 1/16（160px 约 10px），闭合，转角加粗",
  },
  {
    label: "比例与体型",
    note: "重甲题材不写这条必出写实英雄比例",
    value: "chibi 2.2–2.6 头身，头占身高 38–45%，四肢香肠状，连指手套，圆头靴",
  },
  {
    label: "姿态与动作语义",
    note: "Change ONLY the pose to…；每帧必须能独立读出动作",
    value: "Change ONLY the pose to 前冲斩 / 后仰格挡 / 倒地脱手",
  },
  {
    label: "一致性锁定 (LOCK)",
    note: "三帧不漂移的唯一手段：逐项点名 + 每帧独立 edit 立绘，不链式",
    value: "逐项锁定：同盔同甲同武器同配色同描边；每帧独立 edit 立绘，不链式",
  },
  {
    label: "负向约束 / 合规禁项",
    note: "题材先验会往盾徽加骷髅，不写一定有",
    value:
      "Avoid: skull, skeleton, bones, bone armor, undead, horror, gore, blood, corpse, western knight, samurai",
  },
  {
    label: "工程规格",
    note: "画布尺寸按原图实测（boneKnight 160×159），主体占比、alpha、锚点、uuid 不改",
    value:
      "画布 160×159，主体占比 78–86%，二值 alpha 或软边抗锯齿，保留锚点/落地点，文件名与 uuid 不改",
  },
  {
    label: "序列帧时序",
    note: "三帧时序语义 + die 表情设计，别让模型自由发挥",
    value: "attack 重心前压 → hurt 后仰 → die 倒地脱手；die 表情：闭眼 / 螺旋 X 眼 / 光熄灭",
  },
];

/** 在提示词里追加/移除一段短语（整段子串匹配，支持含逗号的长句）。 */
function togglePhrase(value: string, phrase: string): string {
  const p = phrase.trim();
  if (!p) return value;
  if (value.includes(p)) {
    return value
      .split(p)
      .join("")
      .replace(/^[，,、\s]+|[，,、\s]+$/g, "")
      .replace(/[，,、]\s*[，,、]/g, "，");
  }
  const base = value.trim().replace(/[，,、]$/, "");
  return base ? `${base}，${p}` : p;
}

function DimensionRow({
  def,
  value,
  onChange,
}: { def: (typeof DIMENSIONS)[number] } & PromptFieldProps) {
  const [custom, setCustom] = useState("");

  function addCustom() {
    if (!custom.trim()) return;
    onChange(togglePhrase(value, custom));
    setCustom("");
  }

  return (
    <Box sx={{ mb: 1.25 }}>
      <Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
        {def.label}
        {def.note && (
          <Typography
            component="span"
            variant="caption"
            color="text.secondary"
            sx={{ ml: 0.75, fontWeight: 400 }}
          >
            {def.note}
          </Typography>
        )}
      </Typography>
      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.5 }}>
        {def.options.map((opt) => {
          const selected = value.includes(opt);
          return (
            <Chip
              key={opt}
              label={opt}
              size="small"
              clickable
              color={selected ? "primary" : "default"}
              variant={selected ? "filled" : "outlined"}
              onClick={() => onChange(togglePhrase(value, opt))}
              sx={{ height: 24, fontSize: 11 }}
            />
          );
        })}
      </Box>
      <Box sx={{ display: "flex", gap: 0.5, mt: 0.5 }}>
        <TextField
          size="small"
          fullWidth
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCustom()}
          placeholder="自定义…"
          slotProps={{ input: { sx: { height: 28, fontSize: 12 } } }}
        />
        <IconButton
          size="small"
          onClick={addCustom}
          disabled={!custom.trim()}
          sx={{ width: 28, height: 28 }}
        >
          <AddIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Box>
    </Box>
  );
}

function AdvancedRow({
  def,
  value,
  onChange,
}: { def: (typeof ADVANCED_SPECS)[number] } & PromptFieldProps) {
  const [text, setText] = useState(def.value);
  const inserted = !!text.trim() && value.includes(text.trim());

  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <Typography variant="caption" sx={{ fontWeight: 600, flex: 1 }}>
          {def.label}
        </Typography>
        <Button
          size="small"
          variant={inserted ? "contained" : "outlined"}
          onClick={() => onChange(togglePhrase(value, text))}
          sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: 11, textTransform: "none" }}
        >
          {inserted ? "移除" : "插入"}
        </Button>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
        {def.note}
      </Typography>
      <TextField
        multiline
        minRows={1}
        maxRows={4}
        fullWidth
        size="small"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </Box>
  );
}

export function PromptBuilder({ value, onChange }: PromptFieldProps) {
  return (
    <>
      <Accordion
        disableGutters
        sx={{ bgcolor: "transparent", boxShadow: "none", mt: 0.5, "&:before": { display: "none" } }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 40 }}>
          <SectionLabel>描述维度 · 点选补全</SectionLabel>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 0, pt: 0 }}>
          {DIMENSIONS.map((def) => (
            <DimensionRow key={def.label} def={def} value={value} onChange={onChange} />
          ))}
        </AccordionDetails>
      </Accordion>

      <Accordion
        disableGutters
        sx={{ bgcolor: "transparent", boxShadow: "none", "&:before": { display: "none" } }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 40 }}>
          <SectionLabel>高级选项 · 专业规格</SectionLabel>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 0, pt: 0 }}>
          {ADVANCED_SPECS.map((def) => (
            <AdvancedRow key={def.label} def={def} value={value} onChange={onChange} />
          ))}
        </AccordionDetails>
      </Accordion>
    </>
  );
}

interface SizeFieldProps {
  customW: string;
  customH: string;
  onCustomW: (v: string) => void;
  onCustomH: (v: string) => void;
}

export function SizeField({ customW, customH, onCustomW, onCustomH }: SizeFieldProps) {
  const state = useAppState();
  const dispatch = useAppDispatch();

  return (
    <Box>
      <SectionLabel>尺寸</SectionLabel>
      <ToggleButtonGroup
        value={state.selectedSize}
        exclusive
        onChange={(_, v: string | null) => v && dispatch({ type: "SET_SELECTED_SIZE", size: v })}
        size="small"
        sx={{
          flexWrap: "wrap",
          gap: 0.5,
          "& .MuiToggleButton-root": {
            borderRadius: 1.5,
            border: "1px solid",
            px: 1.25,
            py: 0.75,
            fontSize: 11,
          },
        }}
      >
        {SIZES.map((s) => (
          <ToggleButton key={s.value} value={s.value}>
            {s.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {state.selectedSize === "custom" && (
        <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
          <TextField
            size="small"
            placeholder="宽"
            value={customW}
            onChange={(e) => onCustomW(e.target.value)}
            type="number"
            sx={{ flex: 1 }}
          />
          <TextField
            size="small"
            placeholder="高"
            value={customH}
            onChange={(e) => onCustomH(e.target.value)}
            type="number"
            sx={{ flex: 1 }}
          />
        </Box>
      )}
    </Box>
  );
}

export interface AdvancedParams {
  quality: string;
  count: number;
  format: string;
}

interface AdvancedSectionProps {
  params: AdvancedParams;
  onChange: (next: AdvancedParams) => void;
}

export function AdvancedSection({ params, onChange }: AdvancedSectionProps) {
  return (
    <Accordion
      disableGutters
      sx={{ bgcolor: "transparent", boxShadow: "none", "&:before": { display: "none" } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 44 }}>
        <SectionLabel>高级参数</SectionLabel>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>
        <Box sx={{ display: "flex", gap: 1 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary">
              质量
            </Typography>
            <Select
              value={params.quality}
              onChange={(e) => onChange({ ...params, quality: e.target.value })}
              size="small"
              fullWidth
            >
              <MenuItem value="auto">自动</MenuItem>
              <MenuItem value="low">低</MenuItem>
              <MenuItem value="medium">中</MenuItem>
              <MenuItem value="high">高</MenuItem>
            </Select>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary">
              数量
            </Typography>
            <TextField
              value={params.count}
              onChange={(e) =>
                onChange({ ...params, count: Math.max(1, Math.min(4, +e.target.value || 1)) })
              }
              type="number"
              size="small"
              fullWidth
              slotProps={{ htmlInput: { min: 1, max: 4 } }}
            />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary">
              格式
            </Typography>
            <Select
              value={params.format}
              onChange={(e) => onChange({ ...params, format: e.target.value })}
              size="small"
              fullWidth
            >
              <MenuItem value="png">PNG</MenuItem>
              <MenuItem value="jpeg">JPEG</MenuItem>
              <MenuItem value="webp">WebP</MenuItem>
            </Select>
          </Box>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          部分模型可能不支持上述参数
        </Typography>
      </AccordionDetails>
    </Accordion>
  );
}

/** 参数摘要 —— 高级项折叠时也能一眼确认当前配置 */
export function ParamSummary({ params }: { params: AdvancedParams }) {
  const state = useAppState();
  const sizeLabel = state.selectedSize === "auto" ? "自动尺寸" : state.selectedSize;

  return (
    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
      {[sizeLabel, params.quality, params.format.toUpperCase(), `${params.count} 张`].map(
        (text) => (
          <Chip
            key={text}
            label={text}
            size="small"
            variant="outlined"
            sx={{ height: 22, fontSize: 11 }}
          />
        ),
      )}
    </Box>
  );
}

interface CutoutSectionProps {
  onRun: () => void;
  running: boolean;
}

export function CutoutSection({ onRun, running }: CutoutSectionProps) {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const blob = getDragBlob();
    if (e.dataTransfer.types.includes("application/x-generated-image") && blob) {
      dispatch({
        type: "SET_CUTOUT_SOURCE",
        file: new File([blob], `drag-${Date.now()}.png`, { type: blob.type || "image/png" }),
      });
      return;
    }
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) dispatch({ type: "SET_CUTOUT_SOURCE", file });
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box>
        <SectionLabel>源图</SectionLabel>
        <Button
          variant="outlined"
          fullWidth
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          sx={{
            py: 2,
            borderStyle: "dashed",
            textTransform: "none",
            ...(dragOver && {
              borderColor: "primary.main",
              bgcolor: "action.hover",
              borderWidth: 2,
            }),
          }}
        >
          拖拽或点击上传
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = Array.from(e.target.files || []).find((x) => x.type.startsWith("image/"));
            if (f) dispatch({ type: "SET_CUTOUT_SOURCE", file: f });
            e.target.value = "";
          }}
        />
        {state.cutoutSourceFile && (
          <Chip
            label={`${state.cutoutSourceFile.name} · ${formatBytes(state.cutoutSourceFile.size)}`}
            size="small"
            onDelete={() => dispatch({ type: "SET_CUTOUT_SOURCE", file: null })}
            sx={{ mt: 1, maxWidth: "100%" }}
          />
        )}
      </Box>

      <Box>
        <SectionLabel>运行参数</SectionLabel>
        <Box sx={{ display: "flex", gap: 1 }}>
          <Select
            value={state.cutoutDevice}
            onChange={(e) => dispatch({ type: "SET_CUTOUT_DEVICE", device: e.target.value })}
            size="small"
            sx={{ flex: 1 }}
          >
            <MenuItem value="gpu">GPU</MenuItem>
            <MenuItem value="cpu">CPU</MenuItem>
          </Select>
          <Select
            value={state.cutoutModel}
            onChange={(e) => dispatch({ type: "SET_CUTOUT_MODEL", model: e.target.value })}
            size="small"
            sx={{ flex: 1 }}
          >
            <MenuItem value="small">Small</MenuItem>
            <MenuItem value="medium">Medium</MenuItem>
            <MenuItem value="large">Large</MenuItem>
          </Select>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          在浏览器本地运行，图片不会上传到服务器
        </Typography>
      </Box>

      <Button variant="contained" fullWidth disabled={running} onClick={onRun} sx={{ py: 1.25 }}>
        {running ? "处理中…" : "执行抠图"}
      </Button>

      <Typography
        variant="caption"
        color={state.cutoutModelState.isError ? "error.main" : "text.secondary"}
      >
        {state.cutoutModelState.message}
      </Typography>
    </Box>
  );
}

export { ModelSelector };
