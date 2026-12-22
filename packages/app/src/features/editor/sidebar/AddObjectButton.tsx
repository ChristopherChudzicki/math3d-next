import {
  addableTypes,
  mathItemConfigs,
  MathItemType,
} from "@math3d/mathitem-configs";
import React from "react";
import { useAppDispatch } from "@/store/hooks";
import Button from "@/ui/Button";
import { Menu } from "@/ui/Menu";
import sceneSlice from "@/store/scene/state/scene.slice";
import { CASES_TEMPLATE } from "@/ui/MathLive/options";
import styles from "./AddObjectButton.module.css";

const { actions } = sceneSlice;

type Entry = {
  label: string;
  payload: Parameters<typeof actions.addNewItem>[0];
};

const PIECEWISE = "Piecewise Function";

/** A Variable preset: `f(x)` defined by a two-piece `cases`. */
const piecewise: Entry = {
  label: PIECEWISE,
  payload: {
    type: MathItemType.Variable,
    properties: {
      description: PIECEWISE,
      value: {
        type: "assignment",
        lhs: "f\\left(x\\right)",
        // `#?` is MathLive's insert syntax; stored LaTeX needs \placeholder{}.
        rhs: CASES_TEMPLATE.replaceAll("#?", "\\placeholder{}"),
      },
    },
  },
};

const entries: Entry[] = addableTypes.flatMap((type) => {
  const entry = {
    label: mathItemConfigs[type].label,
    payload: { type },
  };
  return type === MathItemType.Variable ? [entry, piecewise] : [entry];
});

type Props = {
  className?: string;
};

const AddObjectButton: React.FC<Props> = (props) => {
  const dispatch = useAppDispatch();

  return (
    <div className={props.className}>
      <Menu.Root>
        <Menu.Trigger
          render={<Button className={styles.trigger}>Add Object</Button>}
        />
        <Menu.Popup align="start">
          {entries.map(({ label, payload }) => (
            <Menu.Item
              key={label}
              onClick={() => dispatch(actions.addNewItem(payload))}
            >
              {label}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu.Root>
    </div>
  );
};

export default AddObjectButton;
