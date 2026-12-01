import React from "react";
import classNames from "classnames";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Form as BaseForm } from "@base-ui/react/form";
import { Icon } from "@iconify/react/offline";
import xIcon from "@iconify-icons/lucide/x";
import IconButton from "@/ui/IconButton";
import renderInertWhileClosing from "./renderInertWhileClosing";
import * as styles from "./Dialog.module.css";

const { Root, Trigger, Close } = BaseDialog;

type DialogSize = "sm" | "md" | "lg";

type PopupProps = Omit<BaseDialog.Popup.Props, "className" | "render"> & {
  /** Width: sm for confirmations, md for forms, lg for browsing. */
  size?: DialogSize;
  className?: string;
};

/**
 * The dialog surface, with its portal, backdrop, and viewport. Keeps the popup
 * on screen; put long content in `Body`, which scrolls.
 */
const Popup: React.FC<PopupProps> = ({ size = "md", className, ...others }) => (
  <BaseDialog.Portal>
    {/* Rendered when nested too, so each stacked dialog dims the one beneath. */}
    <BaseDialog.Backdrop className={styles.backdrop} forceRender />
    <BaseDialog.Viewport className={styles.viewport}>
      <BaseDialog.Popup
        {...others}
        render={renderInertWhileClosing}
        className={classNames(styles.popup, styles[size], className)}
      />
    </BaseDialog.Viewport>
  </BaseDialog.Portal>
);

type HeaderProps = React.ComponentProps<"div"> & {
  /** Label for the close button. */
  closeLabel?: string;
  /**
   * Disables only the header's close button, e.g. while a submit can't be
   * abandoned. Escape and backdrop clicks still reach `Root`'s `onOpenChange`:
   * call `eventDetails.cancel()` there, or ignore them if `open` is controlled.
   */
  closeDisabled?: boolean;
};

/**
 * Title row with a close button. Modal dialogs need a close button inside the
 * popup so touch screen reader users can leave it.
 */
const Header: React.FC<HeaderProps> = ({
  closeLabel = "Close",
  closeDisabled = false,
  className,
  children,
  ...others
}) => (
  <div {...others} className={classNames(styles.header, className)}>
    <div className={styles.headerText}>{children}</div>
    <Close
      disabled={closeDisabled}
      render={
        <IconButton label={closeLabel}>
          <Icon icon={xIcon} aria-hidden="true" />
        </IconButton>
      }
    />
  </div>
);

type TitleProps = Omit<BaseDialog.Title.Props, "className"> & {
  className?: string;
};

const Title: React.FC<TitleProps> = ({ className, ...others }) => (
  <BaseDialog.Title
    {...others}
    className={classNames(styles.title, className)}
  />
);

type DescriptionProps = Omit<BaseDialog.Description.Props, "className"> & {
  className?: string;
};

const Description: React.FC<DescriptionProps> = ({ className, ...others }) => (
  <BaseDialog.Description
    {...others}
    className={classNames(styles.description, className)}
  />
);

const Body: React.FC<React.ComponentProps<"div">> = ({
  className,
  ...others
}) => <div {...others} className={classNames(styles.body, className)} />;

type FormProps<Values extends Record<string, unknown>> = Omit<
  BaseForm.Props<Values>,
  "className"
> & { className?: string };

/**
 * Wraps `Body` and `Actions` in a form dialog, so a submit button in the
 * footer submits the fields in the body. For Dialog only; AlertDialog has no
 * form layout.
 *
 * A Base UI `Form`: it checks only `Field`s (a plain `<input required>` isn't
 * checked), and `onFormSubmit` gets their values by `name`.
 */
const Form = <Values extends Record<string, unknown>>({
  className,
  ...others
}: FormProps<Values>) => (
  <BaseForm<Values>
    {...others}
    className={classNames(styles.form, className)}
  />
);

/**
 * The footer's buttons, right-aligned. Put the primary action last, so it sits
 * at the trailing edge.
 */
const Actions: React.FC<React.ComponentProps<"div">> = ({
  className,
  ...others
}) => <div {...others} className={classNames(styles.actions, className)} />;

export {
  Root,
  Trigger,
  Close,
  Popup,
  Header,
  Title,
  Description,
  Body,
  Form,
  Actions,
};
export type { DialogSize, PopupProps, HeaderProps };
