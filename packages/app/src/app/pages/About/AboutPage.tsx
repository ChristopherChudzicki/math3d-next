import React from "react";
import { Dialog } from "@/ui/Dialog";
import TextLink from "@/ui/TextLink";
import { APP_VERSION } from "@/config/version";
import { CONTACT_EMAIL } from "@/config/contactEmail";
import { ISSUE_URL } from "@/config/issueUrl";
import { useOverlay } from "@/services/overlays/useOverlay";
import type { OverlayProps } from "@/services/overlays/useOverlay";
import * as styles from "./AboutPage.module.css";

const AboutContent: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => (
  <>
    <Dialog.Header>
      <Dialog.Title>About Math3d</Dialog.Title>
    </Dialog.Header>
    <Dialog.Body className={styles.body}>
      <p>
        An interactive 3D graphing calculator in your browser. Draw, animate,
        and share surfaces, curves, points, lines, and vectors.
      </p>
      <p>
        For questions, feedback or privacy requests, email{" "}
        <TextLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</TextLink>.
      </p>
      <p>
        Found a bug or have an idea?{" "}
        <TextLink href={ISSUE_URL} target="_blank" rel="noreferrer">
          Open an issue on GitHub
        </TextLink>
        .
      </p>
      <p>
        <TextLink href="/app/privacy" target="_blank">
          Privacy policy
        </TextLink>
      </p>
      <p className={styles.version}>Version {APP_VERSION}</p>
    </Dialog.Body>
    {children}
  </>
);

const AboutPage: React.FC<OverlayProps> = ({ open, children }) => {
  const { close } = useOverlay();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}
    >
      <Dialog.Popup size="sm">
        <AboutContent>{children}</AboutContent>
      </Dialog.Popup>
    </Dialog.Root>
  );
};

export default AboutPage;
