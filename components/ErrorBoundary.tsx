import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportError } from "@/lib/posthog/client";

// Catches render-tree crashes that would otherwise unmount the whole app to
// a blank screen with zero signal - PostHog's errorTracking.autocaptureExceptions
// (see lib/posthog/client.ts) covers uncaught exceptions and unhandled
// promise rejections outside React's render cycle, but a thrown render error
// needs an explicit boundary to (a) report it with the component stack
// attached and (b) show the user something recoverable instead of nothing.
// Deliberately one boundary at the app root rather than several scattered
// ones - this app has no per-section fallback UI to fall back *to*, and a
// reload is the only real recovery path either way.
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, { react_component_stack: info.componentStack });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-8 text-center">
          <p className="text-[15px] font-bold" style={{ color: "var(--color-text-primary)" }}>
            Something went wrong.
          </p>
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            Try reloading the page.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 rounded-full px-4 py-2 text-sm font-bold text-white"
            style={{ background: "var(--color-accent)" }}
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
