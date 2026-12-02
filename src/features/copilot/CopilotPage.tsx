import { useCallback, useRef, useState } from 'react'

import type { EventPreview } from '@/blocks/eventPanelState'
import { VenuePanelContext, type VenuePanelTarget } from '@/blocks/venuePanelContext'
import { CopilotVenueBridge, type FormPreview } from '@/features/copilot/CopilotVenueBridge'
import { VenuePanel } from '@/features/copilot/VenuePanel'
import { ChatPage } from '@/features/chat/ChatPage'

import { CopilotHistoryPanel } from './CopilotHistoryPanel'
import { describeSession } from './copilotHistory'
import { CopilotWelcome } from './CopilotWelcome'

// Admin Copilot (Figma page 05, C1–C6): hội thoại + panel "Việc đang làm" + lịch sử có lọc. Mở từ nút mascot ở góc màn quản trị hoặc ⌘J.
export default function CopilotPage() {
  const [target, open] = useState<VenuePanelTarget>()
  const [formPreview, setFormPreview] = useState<FormPreview>()
  const [eventPreviews, setEventPreviews] = useState<ReadonlyMap<string, EventPreview>>()
  const setEventPreview = useCallback((id: string | undefined, preview: EventPreview) => {
    if (id)
      setEventPreviews((previous) => (previous?.get(id) === preview ? previous : new Map(previous).set(id, preview)))
  }, [])
  const submittedForm = useRef<string | undefined>(undefined)
  const close = useCallback(() => open(undefined), [])
  const consumeSubmittedForm = useCallback(() => {
    const id = submittedForm.current
    submittedForm.current = undefined
    return id
  }, [])
  const reset = useCallback(() => {
    close()
    setFormPreview(undefined)
    setEventPreviews(undefined)
    submittedForm.current = undefined
  }, [close])

  return (
    <VenuePanelContext.Provider
      value={{
        target,
        open,
        close,
        formPreview,
        eventPreviews,
        setEventPreview,
        submitForm: (id) => {
          submittedForm.current = id
        },
      }}
    >
      <div className="relative flex min-h-0 flex-1">
        <ChatPage
          agent="admin"
          historyKey="admin"
          placeholder="Giao việc cho Copilot…"
          followUpPlaceholder="Hỏi tiếp…"
          inputNote="Thao tác ghi (void, khoá ghế, huỷ suất, resolve) luôn chờ bạn duyệt và được ghi audit."
          hideWelcomeHeader
          mascotDock={false}
          welcome={(api) => <CopilotWelcome {...api} />}
          describeHistory={describeSession}
          historyPanel={(api) => <CopilotHistoryPanel {...api} />}
          companionOpen={!!target}
          companion={(state) => (
            <>
              <CopilotVenueBridge
                state={state}
                open={open}
                reset={reset}
                setFormPreview={setFormPreview}
                consumeSubmittedForm={consumeSubmittedForm}
              />
              <VenuePanel />
            </>
          )}
        />
      </div>
    </VenuePanelContext.Provider>
  )
}
