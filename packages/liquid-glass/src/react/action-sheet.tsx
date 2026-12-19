import {
  GlassDialog,
  GlassDialogAction,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassDialogTrigger,
  type GlassDialogActionProps,
  type GlassDialogPopupProps,
} from "./dialog";

export const GlassActionSheet = GlassDialog;
export const GlassActionSheetTrigger = GlassDialogTrigger;
export const GlassActionSheetTitle = GlassDialogTitle;
export const GlassActionSheetDescription = GlassDialogDescription;
export type {
  GlassDialogProps as GlassActionSheetProps,
  GlassDialogTriggerProps as GlassActionSheetTriggerProps,
  GlassDialogTitleProps as GlassActionSheetTitleProps,
  GlassDialogDescriptionProps as GlassActionSheetDescriptionProps,
} from "./dialog";

export interface GlassActionSheetPopupProps extends Omit<GlassDialogPopupProps, "placement"> {
  /** Corner radius in pixels. Default: 30. */
  radius?: number;
  /** Width in pixels, limited by the available space. Default: 380. */
  width?: number;
}

/** A bottom-aligned modal with vertically stacked actions and an optional cancel row. */
export function GlassActionSheetPopup({
  radius = 30,
  width = 380,
  ...props
}: GlassActionSheetPopupProps) {
  return (
    <GlassDialogPopup
      {...props}
      data-lg-action-sheet=""
      placement="bottom"
      radius={radius}
      width={width}
    />
  );
}

export interface GlassActionSheetActionProps extends Omit<GlassDialogActionProps, "variant"> {
  /** A cancel row is separated from the other actions. */
  variant?: "secondary" | "primary" | "destructive" | "cancel";
}

export function GlassActionSheetAction({
  variant = "secondary",
  ...props
}: GlassActionSheetActionProps) {
  return (
    <GlassDialogAction
      {...props}
      data-lg-sheet-action={variant}
      variant={variant === "cancel" ? "secondary" : variant}
    />
  );
}
