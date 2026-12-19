interface ResetButtonProps {
  /** What it does: "Reset speed to 1.00". */
  label: string;
  /** Whether the control is away from its default. */
  visible: boolean;
  onReset: () => void;
}

/**
 * The popup's small grey arrow after a control's label (DESIGN.md
 * "Per-control reset"). Hidden by visibility, so it keeps its place and
 * showing it moves nothing; while hidden it can't be focused.
 */
export function ResetButton({ label, visible, onReset }: ResetButtonProps) {
  return (
    <button
      type="button"
      className="control-reset"
      aria-label={label}
      style={{ visibility: visible ? "visible" : "hidden" }}
      onClick={onReset}
    >
      <svg viewBox="0 0 16 14.5" aria-hidden="true">
        <path d="M8 3.5A5 5 0 1 1 3.67 6" />
        <path d="M10 1.6 8 3.5l2 1.9" />
      </svg>
    </button>
  );
}
