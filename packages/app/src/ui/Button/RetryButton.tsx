import React from "react";
import { Icon } from "@iconify/react/offline";
import rotateCcw from "@iconify-icons/lucide/rotate-ccw";
import { Spinner } from "@/ui/LoadingSpinner";
import Button from "./Button";
import type { ButtonProps } from "./Button";

type RetryButtonProps = Omit<ButtonProps, "loading" | "children"> & {
  retrying: boolean;
  /** Defaults to "Try again". */
  label?: string;
};

/**
 * A retry button that keeps focus while the retry is in flight. The spinner
 * takes the icon's place, so the button keeps its width.
 */
const RetryButton: React.FC<RetryButtonProps> = ({
  retrying,
  label = "Try again",
  ...others
}) => (
  <Button {...others} loading={retrying}>
    {retrying ? (
      <Spinner size="1em" />
    ) : (
      <Icon icon={rotateCcw} aria-hidden="true" />
    )}
    {label}
  </Button>
);

export default RetryButton;
