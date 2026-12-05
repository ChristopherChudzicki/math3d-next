import { createFileRoute } from "@tanstack/react-router";
import PrivacyPage from "@/app/pages/PrivacyPage/PrivacyPage";

export const Route = createFileRoute("/app/privacy")({
  component: PrivacyPage,
});
