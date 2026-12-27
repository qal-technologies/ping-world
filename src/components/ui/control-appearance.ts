/**
 * Shared presentation switches for Ping World controls.
 *
 * Components opt into only the switches that make sense for their interaction.
 * Defaults preserve the established Ping World appearance and behaviour.
 */
export interface ControlAppearanceProps {
  /** Render the control's normal border. */
  showBorder?: boolean;
  /** Render the control's normal surface/background. */
  showBackground?: boolean;
  /** Render its leading or trailing decorative icon. */
  showIcon?: boolean;
  /** Render supporting descriptive text when available. */
  showDescription?: boolean;
  /** Use reduced control height, gaps and internal spacing. */
  compact?: boolean;
  /** Stretch the control to the available inline size. */
  fullWidth?: boolean;
}
