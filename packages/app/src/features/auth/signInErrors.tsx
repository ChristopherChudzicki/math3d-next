import React from "react";
import { CONTACT_EMAIL } from "@/config/contactEmail";
import { ISSUE_URL } from "@/config/issueUrl";
import type { SignInError } from "@/services/auth/signInErrorCodes";
import TextLink from "@/ui/TextLink";

const ContactOptions: React.FC = () => (
  <>
    email <TextLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</TextLink>{" "}
    or{" "}
    <TextLink href={ISSUE_URL} target="_blank" rel="noreferrer">
      open an issue on GitHub
    </TextLink>
  </>
);

const SIGN_IN_ERROR_MESSAGES: Record<SignInError, React.ReactNode> = {
  cancelled: "Sign-in was cancelled.",
  signup_closed: "New sign-ups are closed right now.",
  email_taken: (
    <>
      This email address already belongs to another Math3d account. If it&apos;s
      yours, <ContactOptions />.
    </>
  ),
  unverified_email:
    "Google didn't confirm this email address, so no account can be created.",
  unknown: (
    <>
      Sign-in didn&apos;t complete. Please try again. If it keeps happening,{" "}
      <ContactOptions />.
    </>
  ),
};

export { SIGN_IN_ERROR_MESSAGES };
