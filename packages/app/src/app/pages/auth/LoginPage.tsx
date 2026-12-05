import React, { useEffect } from "react";
import { ENABLE_DUMMY_AUTH } from "@/config/enableDummyAuth";
import ProviderSignInButton from "@/features/auth/ProviderSignInButton";
import { useAuthStatus } from "@/services/auth/useAuthStatus";
import GoogleLogo from "@/features/auth/GoogleLogo";
import { SIGN_IN_ERROR_MESSAGES } from "@/features/auth/signInErrors";
import Alert from "@/ui/Alert";
import TextLink from "@/ui/TextLink";
import { Dialog } from "@/ui/Dialog";
import { useSignInDialog } from "@/services/overlays/useSignInDialog";
import { useUrlLayerLocation } from "@/services/overlays/UrlLayer";
import styles from "./LoginPage.module.css";

const LoginContent: React.FC<{ close: () => void }> = ({ close }) => {
  const isAuthenticated = useAuthStatus();
  const { signInError } = useUrlLayerLocation().state;

  useEffect(() => {
    if (isAuthenticated === "authenticated") {
      close();
    }
  }, [isAuthenticated, close]);

  return (
    <>
      <Dialog.Header>
        <Dialog.Title>Sign in</Dialog.Title>
      </Dialog.Header>
      <Dialog.Body className={styles["sign-in-content"]}>
        {signInError && (
          <Alert
            severity={signInError === "cancelled" ? "info" : "error"}
            className={styles["sign-in-alert"]}
          >
            {SIGN_IN_ERROR_MESSAGES[signInError]}
          </Alert>
        )}
        <p className={styles.intro}>
          Sign in to save your scenes and find them later in My Scenes. New to
          Math3d? Signing in with Google creates your account.
        </p>
        <ProviderSignInButton
          provider="google"
          className={styles["google-button"]}
        >
          <GoogleLogo />
          Sign in with Google
        </ProviderSignInButton>
        <p className={styles.privacy}>
          <TextLink href="/app/privacy" target="_blank">
            How Math3d uses your data
          </TextLink>
        </p>
        {/* Last, so the dialog reads the same with or without this
            dev-only button. */}
        {ENABLE_DUMMY_AUTH && (
          <>
            <div className={styles["dummy-divider"]}>or</div>
            <ProviderSignInButton provider="dummy">
              Sign in as dev user
            </ProviderSignInButton>
          </>
        )}
      </Dialog.Body>
    </>
  );
};

/** The sign-in dialog. `open` follows the URL's `?signin` param. */
const LoginPage: React.FC<{ open: boolean }> = ({ open }) => {
  const { close } = useSignInDialog();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}
    >
      <Dialog.Popup size="sm">
        <LoginContent close={close} />
      </Dialog.Popup>
    </Dialog.Root>
  );
};

export default LoginPage;
