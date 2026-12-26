// The DOM PROTOCOL: every `data-flemo-*` attribute the library writes, and the
// values the animation hold takes. This is the real interface between the
// packages — a binding renders these, the compiled stylesheet selects on them,
// and @flemo/devtools observes them. See @dom/attributes for the table.
export {
  FLEMO_ATTR_PREFIX,
  FLEMO_ATTRIBUTES,
  attrSelector,
  attrValueSelector,
  ANIM_HOLD,
  ANIM_HOLD_ATTR,
  ANIM_HOLD_PAUSED_VALUES,
  ACTIVE_ATTR,
  BAR_ACTIVE_ATTR,
  BAR_ATTR,
  BAR_ID_ATTR,
  BAR_ID_TYPE_ATTR,
  BAR_RIDING_ATTR,
  BAR_SPACER_ATTR,
  BAR_STATUS_ATTR,
  BAR_TRANSITION_ATTR,
  CREEP_ATTR,
  DECORATOR_ATTR,
  DECORATOR_NAME_ATTR,
  DESK_HEAD_ATTR,
  DEVTOOLS_PANEL_ATTR,
  GOVERNED_ATTR,
  GPU_PREWARM_ATTR,
  HELD_ARRIVAL_ATTR,
  IMAGE_HOLD_ATTR,
  LAYER_HOST_ATTR,
  LAYER_OWNER_ATTR,
  LAYER_SLOT_ATTR,
  MORPH_ATTR,
  MORPH_CAMERA_ATTR,
  MORPH_GHOST_ATTR,
  MORPH_ID_ATTR,
  MORPH_LAYER_ATTR,
  MORPH_NAME_ATTR,
  MORPH_ROLE,
  MORPH_SLOT_ATTR,
  MORPH_SHEET_ATTR,
  MORPH_STAND_IN_ATTR,
  PARK_HEAD_ATTR,
  PART_HOME_ATTR,
  PART_LAYER_ATTR,
  PART_NAME_ATTR,
  ROUTER_ATTR,
  SCREEN_ATTR,
  STATUS_ATTR,
  TRANSITION_ATTR,
  type AnimHoldValue
} from "@dom/attributes";

// The STACKING CONTRACT a screen keeps inside its own box: content under its
// chrome, chrome under an overlay that exists to cover it, and the dim over
// all three. See @dom/stacking.
export {
  heldScreenLevel,
  layerDimLevel,
  layerSlotLevel,
  OVERLAY_LEVEL,
  SCREEN_STACKING_ORDER,
  screenLevel,
  UNNUMBERED_LEVEL
} from "@dom/stacking";
