import { Component } from 'react'
import { isChunkLoadError, reportError } from '../../utils/errors.js'
import { autoReload } from '../../utils/recovery.js'
import { AppFallback, SectionFallback } from './ErrorFallbacks.jsx'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.clear = this.clear.bind(this)
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    reportError(error, { scope: this.props.scope, component: info?.componentStack })
    // autoReload() owns the one-per-window guard; checking canAutoReload() here first
    // would consume the allowance and block the reload it is meant to trigger.
    if (isChunkLoadError(error)) autoReload()
  }

  componentDidUpdate(previous) {
    const { resetKeys } = this.props
    if (this.state.error && resetKeys && resetKeys.some((key, index) => key !== previous.resetKeys?.[index])) {
      this.clear()
    }
  }

  clear() {
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.variant === 'app') {
      return <AppFallback error={error} onSignOut={this.props.onSignOut}/>
    }
    return <SectionFallback
      error={error}
      scope={this.props.scope}
      variant={this.props.variant}
      onRetry={this.clear}
  />
  }
}

