// Catches a page that crashes so the rest of the app keeps working.
import { Component, type ReactNode } from 'react';
import { ErrorState, HomeLink } from './States';

/** Catches a crashing page and shows a friendly message. Never shows the error text or a stack. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="space-y-2">
        <ErrorState onRetry={() => this.setState({ failed: false })} />
        <HomeLink />
      </div>
    );
  }
}
