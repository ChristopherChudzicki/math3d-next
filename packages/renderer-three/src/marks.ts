import type { Object3D } from "three/webgpu";

/** `userData` key of an object whose meshes are one mark. */
const MARK = "oitMark";

/** Ids a mark records: 1 to 2047, exact in a half float; 0 is none. */
const MARK_IDS = 2047;

/**
 * Makes `object`'s meshes one mark: `OitFrame` gives a fragment of the mark
 * nearest at a pixel its same-mark zone.
 */
export const setMark = (object: Object3D): void => {
  // eslint-disable-next-line no-param-reassign
  object.userData[MARK] = true;
};

/**
 * The id of `object`'s mark, from the `renderOrder` of its nearest ancestor
 * that `setMark` marked (a graphic's group, whose `renderOrder` is its item's
 * place in the list), else its own. Items 2047 places apart share an id, and
 * get the same-mark zone between them.
 */
export const markId = (object: Object3D): number => {
  let mark: Object3D | null = object;
  while (mark && !mark.userData[MARK]) mark = mark.parent;
  return ((mark ?? object).renderOrder % MARK_IDS) + 1;
};
