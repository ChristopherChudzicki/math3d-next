// E2E tests set this flag to skip 3D initialization, except in Playwright's
// `chromium-3d` project. Most only interact with the controls sidebar.
const is3dDisabled = () => localStorage.getItem("disable3dScene") === "true";

export default is3dDisabled;
