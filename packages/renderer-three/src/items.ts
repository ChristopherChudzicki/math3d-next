import type { Object3D } from "three/webgpu";

/** `userData` key of the object that holds one item's meshes. */
const ITEM = "oitItem";

/** Ids an item records: 1 to 2047, exact in a half float; 0 is none. */
const ITEM_IDS = 2047;

/**
 * Tags `object` as one item's group of meshes: `OitFrame` gives a fragment
 * of the item nearest at a pixel its same-item zone.
 */
export const setItemGroup = (object: Object3D): void => {
  // eslint-disable-next-line no-param-reassign
  object.userData[ITEM] = true;
};

/**
 * The id of `object`'s item, from the `renderOrder` of its nearest ancestor
 * that `setItemGroup` set (a graphic's group, whose `renderOrder` is its
 * item's place in the list), else its own. Items 2047 places apart share an
 * id, and get the same-item zone between them.
 */
export const itemId = (object: Object3D): number => {
  let group: Object3D | null = object;
  while (group && !group.userData[ITEM]) group = group.parent;
  return ((group ?? object).renderOrder % ITEM_IDS) + 1;
};
