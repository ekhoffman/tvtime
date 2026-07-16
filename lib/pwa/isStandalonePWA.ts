// PWA "installed" launches report display-mode: standalone (most browsers) or
// navigator.standalone (older iOS Safari's pre-manifest equivalent) - either
// one means there's no browser chrome/back button, i.e. the app was added to
// the home screen rather than opened as a normal tab.
export function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  const isDisplayModeStandalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const isIOSStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isDisplayModeStandalone || isIOSStandalone;
}
