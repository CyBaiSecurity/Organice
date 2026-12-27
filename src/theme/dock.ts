import { Platform } from 'react-native';

export const BAR_HEIGHT = 76;
/** How far the Add button rises above the bar. */
export const ADD_RISE = 28;

// A three-button Android bar often reports no inset, so the bar would sit on those buttons.
export function barBottom(inset: number): number {
  if (inset >= 24) return inset + 8;
  return Platform.OS === 'android' ? 56 : 16;
}

/** Space a screen keeps free below its content. */
export function barClearance(inset: number): number {
  return BAR_HEIGHT + ADD_RISE + barBottom(inset) + 16;
}
