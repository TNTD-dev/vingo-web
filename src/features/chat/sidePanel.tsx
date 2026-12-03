import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react'

import {
  seatSelectionReducer,
  type SeatSelectionEvent,
  type SeatSelectionState,
} from '@/features/chat/seatSelectionSync'

type PanelState = {
  seatSelection: SeatSelectionState
  dispatchSelection: Dispatch<SeatSelectionEvent>
  activeKey: string | undefined
  target: HTMLDivElement | null
  expanded: boolean
  open: (key: string) => void
  close: (key: string) => void
  toggleExpanded: () => void
}

const Context = createContext<PanelState | null>(null)

export function useChatSidePanel() {
  return useContext(Context)
}

export function ChatSidePanelProvider({ children }: { children: ReactNode }) {
  const [seatSelection, dispatchSelection] = useReducer(seatSelectionReducer, {})
  const [panel, setPanel] = useState<{ key: string; expanded: boolean }>()
  const target = null
  const key = panel?.key
  const expanded = panel?.expanded ?? false
  const open = useCallback((key: string) => {
    setPanel((current) => (current?.key === key ? current : { key, expanded: false }))
  }, [])
  const close = useCallback((key: string) => {
    setPanel((current) => (current?.key === key ? undefined : current))
  }, [])
  const toggleExpanded = useCallback(() => {
    setPanel((current) => current && { ...current, expanded: !current.expanded })
  }, [])

  useEffect(() => {
    if (!key) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(key)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [key, close])

  return (
    <Context.Provider
      value={{ seatSelection, dispatchSelection, activeKey: key, target, expanded, open, close, toggleExpanded }}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </Context.Provider>
  )
}
