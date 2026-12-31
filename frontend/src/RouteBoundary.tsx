import { Component, type ReactNode } from "react";

export default class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main id="main-content" tabIndex={-1} className="dashboard-page">
      <h1>Page could not be loaded.</h1>
      <p role="alert">Check your connection and try again. Saved account data remains available.</p>
      <button className="button primary" onClick={() => window.location.reload()}>Reload page</button>
      <p><a href="/">Back to home</a></p>
    </main>;
    return this.props.children;
  }
}
