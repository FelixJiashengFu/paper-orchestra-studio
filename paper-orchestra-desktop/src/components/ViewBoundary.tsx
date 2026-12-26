import { Component, type ReactNode } from "react";

interface Props {
  /** A new value clears the error: another page, project or run gets a fresh try. */
  resetKey?: string;
  /** Default: reload the window as it is. */
  onReload?: () => void;
  children: ReactNode;
}

interface State {
  error: unknown;
  failed: boolean;
}

/**
 * Keeps an error thrown while rendering (or a page whose code could not be
 * loaded) inside its own area. Without it React removes the whole app, and the
 * window stays blank until it is reopened.
 */
export class ViewBoundary extends Component<Props, State> {
  state: State = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { error, failed: true };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ error: null, failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="card empty-state" role="alert">
        <p>这个页面出错了，写作材料不受影响。可以重试，或重新载入窗口。</p>
        <details><summary>错误详情</summary>{String(this.state.error)}</details>
        <div className="row">
          <button type="button" className="btn" onClick={() => this.setState({ error: null, failed: false })}>重试</button>
          <button type="button" className="btn" onClick={this.props.onReload ?? (() => window.location.reload())}>重新载入窗口</button>
        </div>
      </div>
    );
  }
}
