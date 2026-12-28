import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'

class Boundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() { return this.state.err ? <pre className="p-6 text-red-300 whitespace-pre-wrap selectable">PIX CODE crashed: {this.state.err.message}{'\n'}{this.state.err.stack}</pre> : this.props.children }
}
createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>)
