import { Component, type ReactNode } from 'react'

export default class LoadBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <div className="loading">
      <h1>Couldn’t open this view</h1>
      <p role="alert">Reload to get the latest version of DelayDesk.</p>
      <button className="primary" onClick={() => location.reload()}>Reload</button>
    </div>
  }
}
