import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbort } from '../utils/errors.js'

export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled })
  const [attempt, setAttempt] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    if (!enabled) {
      setState(current => ({ ...current, loading: false }))
      return undefined
    }
    const controller = new AbortController()
    let active = true
    setState(current => ({ ...current, loading: true, error: null }))
    Promise.resolve()
      .then(() => loaderRef.current(controller.signal))
      .then(data => { if (active) setState({ data, error: null, loading: false }) })
      .catch(error => { if (active && !isAbort(error)) setState(current => ({ ...current, error, loading: false })) })
    return () => { active = false; controller.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt, enabled])

  const retry = useCallback(() => setAttempt(current => current + 1), [])
  return { ...state, retry }
}
