import {
  visualizationStyles,
  type VisualizationStyle,
} from "./visualizations";

const STORAGE_KEY = "spectrum-visualization";
export const SPECTRUM_VISUALIZATION_EVENT = "spectrum-visualization-change";

export const loadVisualization = (): VisualizationStyle => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && visualizationStyles.includes(stored as VisualizationStyle)) {
      return stored as VisualizationStyle;
    }
  } catch {
    // silent fail
  }
  return visualizationStyles[0];
};

export const saveVisualization = (style: VisualizationStyle) => {
  try {
    localStorage.setItem(STORAGE_KEY, style);
  } catch {
    // silent fail
  }
};

export const nextVisualization = (
  current: VisualizationStyle,
): VisualizationStyle => {
  const index = visualizationStyles.indexOf(current);
  return visualizationStyles[(index + 1) % visualizationStyles.length];
};

export const emitVisualizationChange = (style: VisualizationStyle) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<VisualizationStyle>(SPECTRUM_VISUALIZATION_EVENT, {
      detail: style,
    }),
  );
};
