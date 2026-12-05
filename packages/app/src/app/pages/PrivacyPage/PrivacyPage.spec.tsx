import { renderTestApp, screen } from "@/test_util";

test("the privacy page loads at /app/privacy with the contact address", async () => {
  await renderTestApp("/app/privacy");
  expect(await screen.findByRole("heading", { name: "Privacy" })).toBeVisible();
  // The same <title> the metadata Worker writes.
  expect(document.title).toBe("Privacy | Math3d");
  const email = import.meta.env.VITE_CONTACT_EMAIL;
  expect(screen.getByRole("link", { name: email })).toHaveAttribute(
    "href",
    `mailto:${email}`,
  );
});
