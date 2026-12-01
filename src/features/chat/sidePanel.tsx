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
import { cn } from '@/lib/cn'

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
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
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
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col',
          key && 'lg:mx-8 lg:mb-6 lg:grid lg:gap-4',
          key && (expanded ? 'lg:grid-cols-1' : 'lg:grid-cols-[520px_minmax(0,1fr)]'),
        )}
      >
        {children}
        {key && (
          <button
            aria-label="Đóng sơ đồ ghế"
            type="button"
            tabIndex={-1}
            onClick={() => close(key)}
            className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
          />
        )}
        <aside
          hidden={!key}
          aria-label="Panel sơ đồ ghế"
          className="fixed inset-x-0 top-[72px] bottom-0 z-40 min-h-0 min-w-0 overflow-hidden rounded-t-xl bg-surface shadow-float lg:static lg:z-auto lg:rounded-xl"
        >
          <div ref={setTarget} className="size-full" />
        </aside>
      </div>
    </Context.Provider>
  )
}
