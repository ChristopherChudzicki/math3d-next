import invariant from "tiny-invariant";

export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL;
invariant(CONTACT_EMAIL, "VITE_CONTACT_EMAIL is not set");
