import { useMemo } from 'react'
import { useLocation } from 'react-router'

import { ChatPage } from '@/features/chat/ChatPage'

import { AgentWelcome } from './AgentWelcome'
import { contextLabel, contextMessage, readContext, readInitialQuestion } from './handoff'

// Agent mode của buyer (Figma page 04, M1–M6): hội thoại + panel "Đơn đang làm" + lịch sử.
export default function AgentPage() {
  const loc = useLocation()
  const initialQuestion = useMemo(() => readInitialQuestion(loc.search), [loc.search])
  const ctx = useMemo(() => readContext(loc.state), [loc.state])
  const context = useMemo(
    () =>
      ctx
        ? {
            title: ctx.zone ? `Chọn ghế · ${ctx.eventTitle}` : ctx.eventTitle,
            label: contextLabel(ctx),
            message: contextMessage(ctx),
            info: { eventTitle: ctx.eventTitle, subtitle: ctx.showtimeLabel, zone: ctx.zone, seats: ctx.seats },
          }
        : undefined,
    [ctx],
  )

  return (
    <ChatPage
      agent="buyer"
      historyKey="buyer"
      placeholder="Hỏi Vingo…"
      initialQuestion={initialQuestion}
      context={context}
      bareWelcome
      welcome={(api) => <AgentWelcome {...api} />}
      mascotDock={false}
    />
  )
}
