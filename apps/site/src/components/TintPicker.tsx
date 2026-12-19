import { useSyncExternalStore } from "react";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverClose,
} from "@ui-sdk/react/popover";

const presets = [
  ["Red", "#ff3b30"],
  ["Orange", "#ff9500"],
  ["Green", "#34c759"],
  ["Blue", "#0088ff"],
  ["Purple", "#af52de"],
  ["Pink", "#ff2d55"],
  ["Ink", "#111111"],
] as const;

function onResize(update: () => void) {
  window.addEventListener("resize", update);
  return () => window.removeEventListener("resize", update);
}

export function TintPicker({
  value,
  initial,
  onChange,
}: {
  value: string;
  initial: string;
  onChange: (value: string) => void;
}) {
  const narrow = useSyncExternalStore(
    onResize,
    () => window.innerWidth < 680,
    () => false,
  );
  const color = value || "#007aff";
  const title = value ? value.toUpperCase() : "Custom";
  return (
    <ColorPicker
      className="pg-color"
      aria-label="Tint color"
      value={color}
      format="hex"
      onValueChange={(next) => onChange(next.slice(0, 7))}
    >
      <Popover>
        <PopoverTrigger className="pg-color-trigger" aria-label={`Choose tint color, ${title}`}>
          {value ? <ColorPickerSwatch /> : <span className="pg-spectrum" />}
          {title}
        </PopoverTrigger>
        <PopoverContent
          className="pg-color-popup"
          side={narrow ? "top" : "right"}
          sideOffset={8}
          align={narrow ? "center" : "start"}
          collisionPadding={14}
        >
          <div className="pg-color-head">
            <PopoverTitle>Tint color</PopoverTitle>
            <PopoverClose>Done</PopoverClose>
          </div>
          <ColorPickerArea>
            <ColorPickerAreaThumb />
          </ColorPickerArea>
          <ColorPickerSlider channel="hue">
            <ColorPickerSliderThumb />
          </ColorPickerSlider>
          <ColorPickerSwatches aria-label="Preset colors">
            {presets.map(([label, hex]) => (
              <ColorPickerSwatchItem key={hex} value={hex} aria-label={label} />
            ))}
          </ColorPickerSwatches>
          <ColorPickerInput aria-label="Hex color" spellCheck={false} />
        </PopoverContent>
      </Popover>
      <button
        className="pg-reset"
        type="button"
        disabled={value === initial}
        onClick={() => onChange(initial)}
      >
        Reset
      </button>
    </ColorPicker>
  );
}
