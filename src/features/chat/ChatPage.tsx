import { History, PanelLeftOpen, Paperclip, Plus, SquarePen, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { MascotAvatar } from '@/design/MascotAvatar'
import { cn } from '@/lib/cn'

import { ChatInput } from './ChatInput'
import { mascotView } from './chatView'
import type { ChatState, ContextInfo } from './chatReducer'
import { clearHistory, loadHistory, type HistoryEntry } from './history'
import { HistoryPanel } from './HistoryPanel'
import { HistorySidebar } from './HistorySidebar'
import { MascotDock } from './MascotDock'
import { MessageList } from './MessageList'
import { useChat, type ChatOptions } from './useChat'
import { ChatSidePanelProvider, useChatSidePanel } from '@/features/chat/sidePanel'

export type WelcomeApi = {
  send: (text: string) => void
  canSend: boolean
  onTypingChange: (typing: boolean) => void
  /** Hội thoại đang dở (chưa thanh toán) trong lịch sử, nếu có. */
  resume?: HistoryEntry
  openConversation: (id: string) => void
  /** Admin: nút đính kèm SVG và chip tệp để màn chào đặt vào ô nhập của nó. */
  attach?: { button: ReactNode; chips: ReactNode }
}

export type HistoryApi = {
  entries: HistoryEntry[]
  activeId?: string
  onOpen: (id: string) => void
  onNew: () => void
  onClose: () => void
}

export type SideApi = { state: ChatState; open: boolean; setOpen: (open: boolean) => void }
export type SideSlot = {
  /** Pill trên header khi panel thu gọn. */
  pill: ReactNode
  panel: ReactNode
  /** Chuyển true (vd tới bước thanh toán) thì panel tự thu gọn một lần. */
  compact?: boolean
}

type Props = {
  agent: 'buyer' | 'admin'
  /** Khoá lưu lịch sử trong localStorage (mặc định theo `agent`). */
  historyKey?: string
  placeholder?: string
  /** Màn trống trước tin đầu. Mặc định là một dòng chào trơn; Copilot sẽ truyền màn riêng. */
  welcome?: (api: WelcomeApi) => ReactNode
  /** Màn chào không nằm trong khung trắng, không có header (Figma M1: nổi trên nền ảnh sân). */
  bareWelcome?: boolean
  /** Panel phụ bên phải (buyer: "Đơn đang làm"). Copilot có thể bỏ trống. */
  side?: (api: SideApi) => SideSlot
  companion?: (state: ChatState) => ReactNode
  companionOpen?: boolean
  /** Không hiện header ở màn chào nhưng vẫn giữ khung trắng (Figma C1). */
  hideWelcomeHeader?: boolean
  /** Thay panel lịch sử mặc định (Copilot: lọc theo thao tác ghi, nối sang audit). */
  historyPanel?: (api: HistoryApi) => ReactNode
  /** Gắn nhãn mục lịch sử (Copilot: kết quả thao tác ghi). */
  describeHistory?: ChatOptions['describe']
  /** Placeholder ô nhập sau tin đầu (mặc định "Nhắn Vingo…"). */
  followUpPlaceholder?: string
  /** Dòng cam kết dưới ô nhập. */
  inputNote?: string
  /** Mascot nổi cạnh ô nhập (mặc định bật; Figma màn admin không có). */
  mascotDock?: boolean
  /** Câu hỏi mở đầu (vd từ `?q=` của Landing), gửi một lần khi đã đăng nhập và stream đã mở. */
  initialQuestion?: string
  /** Ngữ cảnh từ trang khác (chọn ghế → Vingo). */
  context?: { title: string; label: string; message: string; info?: ContextInfo }
}

/**
 * Khung chat dùng chung (Figma page 04): header + dòng hội thoại + block + ô nhập + mascot.
 * Dùng bởi features/agent (buyer) và sau này features/copilot (admin), khác nhau ở `welcome`, `side`, `placeholder`.
 * Xem được khi chưa đăng nhập; gửi tin, giữ ghế thì phải đăng nhập.
 */
export function ChatPage(props: Props) {
  return props.agent === 'buyer' ? (
    <ChatSidePanelProvider>
      <ChatPageContent {...props} />
    </ChatSidePanelProvider>
  ) : (
    <ChatPageContent {...props} />
  )
}

function ChatPageContent({
  agent,
  historyKey = agent,
  placeholder = 'Nhắn Vingo…',
  welcome,
  bareWelcome = false,
  historyPanel,
  describeHistory,
  followUpPlaceholder = 'Nhắn Vingo…',
  inputNote,
  mascotDock = true,
  side,
  companion,
  companionOpen,
  initialQuestion,
  context,
}: Props) {
  const { user } = useAuth()
  const mapPanel = useChatSidePanel()
  const mapOpen = false
  // Chạy thật: cả Buyer lẫn Admin dùng giao thức luồng V2.3. `dev:mock` vẫn dùng giao thức cũ vì mock chưa dựng lại.
  const streamProtocol = import.meta.env.VITE_USE_MOCK !== 'true'
  const adminAttachments = agent === 'admin'
  const activeHistoryKey = streamProtocol ? `${historyKey}-v23` : historyKey
  const chat = useChat(activeHistoryKey, {
    describe: describeHistory,
    supersedeOnEdit: agent === 'admin',
    streamProtocol,
    adminSuggestions: agent === 'admin',
  })
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const {
    state,
    send,
    sendHidden,
    sendVenueDraft,
    sendEventDraft,
    sendBlockEvent,
    showContext,
    decide,
    newChat,
    openConversation,
    canSend,
    streamReady,
  } = chat
  const [typing, setTyping] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [rev, setRev] = useState(0)
  const [panelOpen, setPanelOpen] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1280px)').matches,
  )

  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const urlId = params.get('c') || null
  const handoffPending = !!(context || initialQuestion)
  const previousUrlId = useRef<string | null>(null)
  const writeConversationId = useCallback(
    (id?: string) => {
      if ((params.get('c') ?? undefined) === id) return
      const next = new URLSearchParams(params)
      if (id) next.set('c', id)
      else next.delete('c')
      setParams(next, { replace: true, state: location.state })
    },
    [params, setParams, location.state],
  )

  const clearChatUi = useCallback(() => {
    mapPanel?.dispatchSelection({ type: 'reset' })
    if (mapPanel?.activeKey) mapPanel.close(mapPanel.activeKey)
    setFiles([])
    setFileError('')
  }, [mapPanel])

  const open = useCallback(
    (id: string) => {
      clearChatUi()
      void openConversation(id)
      setHistoryOpen(false)
    },
    [clearChatUi, openConversation],
  )

  useEffect(() => {
    if (handoffPending) {
      previousUrlId.current = urlId
      return
    }
    if (!user) return
    // Chỉ đọc lại khi id trên URL đổi. Khi id do chat ghi ra, nó đã khớp với state.
    if (previousUrlId.current !== urlId) {
      previousUrlId.current = urlId
      if (urlId && urlId !== state.conversationId) {
        open(urlId)
        return
      }
      if (!urlId && state.conversationId) {
        clearChatUi()
        newChat()
        return
      }
    }
    if (state.historyFailed) writeConversationId()
    else if (state.conversationId) writeConversationId(state.conversationId)
  }, [
    handoffPending,
    urlId,
    user,
    state.conversationId,
    state.historyFailed,
    open,
    clearChatUi,
    newChat,
    writeConversationId,
  ])

  // Gửi câu mở đầu / ngữ cảnh đúng một lần, sau khi stream đã mở.
  const handled = useRef(false)
  useEffect(() => {
    if (!context && !initialQuestion) {
      handled.current = false
      return
    }
    if (handled.current || !canSend || !streamReady) return
    handled.current = true
    clearChatUi()
    newChat()
    if (context) {
      showContext(context.label, context.info)
      sendHidden(context.message)
    } else if (initialQuestion) {
      send(initialQuestion)
    }
    const next = new URLSearchParams(params)
    next.delete('q')
    setParams(next, { replace: true, state: null })
  }, [
    canSend,
    streamReady,
    context,
    initialQuestion,
    clearChatUi,
    newChat,
    send,
    sendHidden,
    sendVenueDraft,
    sendEventDraft,
    showContext,
    params,
    setParams,
  ])

  // Chỉ mục lịch sử đọc từ localStorage; `rev` tăng khi cần đọc lại (mở panel, xoá lịch sử).
  const userId = user?.id
  const messageCount = state.items.length
  const entries = useMemo<HistoryEntry[]>(
    () => (userId ? loadHistory(userId, activeHistoryKey) : []),
    // rev và messageCount chỉ để đọc lại khi hội thoại đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, activeHistoryKey, rev, messageCount, state.conversationId],
  )
  const refreshHistory = () => setRev((r) => r + 1)

  const sideSlot = side?.({ state, open: panelOpen, setOpen: setPanelOpen })
  const compact = !!sideSlot?.compact
  const wasCompact = useRef(false)
  useEffect(() => {
    if (compact && !wasCompact.current) setPanelOpen(false)
    wasCompact.current = compact
  }, [compact])

  const started = state.items.length > 0 || state.awaiting
  // Không có màn chào riêng (Copilot chưa làm) thì luôn hiện ô nhập.
  const showInput = started || !welcome
  const ctxItem = state.items.find((i) => i.kind === 'context')
  const handoff = !!ctxItem && !state.items.some((i) => i.kind === 'user')
  const view = mascotView(state, { typing, handoff })
  const title =
    context?.title ??
    (ctxItem?.kind === 'context' && ctxItem.info ? `Chọn ghế · ${ctxItem.info.eventTitle}` : undefined) ??
    state.items.find((i) => i.kind === 'user')?.text ??
    'Vingo'
  const resume = useMemo(
    () => entries.find((e) => e.tag === 'PENDING' && e.id !== state.conversationId),
    [entries, state.conversationId],
  )
  const panelVisible = started && !!sideSlot && panelOpen && !mapOpen
  const bare = bareWelcome && !started && !!welcome

  const startNew = () => {
    clearChatUi()
    newChat()
    writeConversationId()
  }

  // Đính kèm SVG của Admin: nút kẹp giấy nằm trong ô nhập, tệp đã chọn hiện thành chip phía trên dòng nhập.
  const attachButton =
    adminAttachments && canSend ? (
      <label
        title="Đính kèm SVG"
        className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-canvas text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
      >
        <Paperclip className="size-[18px]" aria-hidden />
        <span className="sr-only">Đính kèm SVG</span>
        <input
          type="file"
          className="sr-only"
          accept=".svg,image/svg+xml"
          multiple
          disabled={state.awaiting}
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? [])
            event.target.value = ''
            if (!selected.length) return
            if (
              selected.length > 4 ||
              selected.some(
                (file) => !file.name.toLowerCase().endsWith('.svg') || !file.size || file.size > 10 * 1024 * 1024,
              )
            ) {
              setFileError('Chọn tối đa 4 tệp SVG, mỗi tệp tối đa 10 MiB.')
              return
            }
            setFiles(selected)
            setFileError('')
          }}
        />
      </label>
    ) : null
  const attachChips =
    adminAttachments && canSend && (files.length > 0 || fileError) ? (
      <div className="flex flex-wrap items-center gap-2">
        {files.map((file) => (
          <span
            key={file.name}
            className="inline-flex max-w-[220px] items-center gap-1.5 rounded-pill border border-line bg-surface py-1.5 pr-2 pl-3 type-caption"
          >
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              aria-label={`Bỏ tệp ${file.name}`}
              onClick={() => setFiles((cur) => cur.filter((f) => f !== file))}
              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-canvas"
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        {fileError && (
          <p role="alert" className="w-full type-caption text-danger">
            {fileError}
          </p>
        )}
      </div>
    ) : null
  const attachControl = attachButton ? { button: attachButton, chips: attachChips } : undefined

  const chatFrame = (
    <div
      className={cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface',
        companion && 'min-w-0',
        companionOpen && 'hidden lg:mr-3 lg:flex',
      )}
      data-agent={agent}
    >
      {/* Header luôn có nút mở lịch sử, kể cả khi sidebar đã thu gọn. */}
      <header className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <MascotAvatar state={view.state} className="size-10" />
          <h1 className="truncate text-[15px] font-medium">
            {started ? title : agent === 'admin' ? 'Vingo Copilot' : 'Vingo'}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {
            <button
              type="button"
              aria-label="Lịch sử"
              aria-pressed={historyOpen}
              onClick={() => {
                refreshHistory()
                if (typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1024px)').matches) {
                  setSidebarOpen((value) => !value)
                } else setHistoryOpen((value) => !value)
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-pill px-3.5 py-2 type-body-m',
                historyOpen ? 'bg-ink text-on-ink' : bare ? 'bg-surface shadow-float' : 'bg-canvas',
              )}
            >
              <History className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Lịch sử</span>
            </button>
          }
          <button
            type="button"
            onClick={startNew}
            aria-label="Mới"
            className={cn('inline-flex items-center gap-1.5 rounded-pill bg-canvas px-3.5 py-2 type-body-m')}
          >
            <Plus className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Mới</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {started ? (
          <MessageList
            state={state}
            readOnly={!canSend}
            onBlockEvent={(blockId, type, payload, label) => sendBlockEvent(blockId, type, payload, label)}
            onDecide={(id, d, details) => void decide(id, d, details)}
            onQuickReply={send}
            onEventDraft={agent === 'admin' ? sendEventDraft : undefined}
            onVenueDraft={agent === 'admin' ? sendVenueDraft : undefined}
            narrow={companionOpen}
            friendlySteps={agent === 'buyer'}
          />
        ) : (
          <div className="flex min-h-full flex-col items-center justify-center px-5 py-10 sm:px-8">
            {welcome?.({
              // Admin: tin đầu tiên từ màn chào mang theo SVG đã chọn ở dòng "Đính kèm SVG".
              send: adminAttachments
                ? (text: string) => {
                    send(text, files)
                    setFiles([])
                    setFileError('')
                  }
                : send,
              canSend,
              onTypingChange: setTyping,
              resume,
              openConversation: open,
              attach: attachControl,
            })}
          </div>
        )}
      </div>

      {/* Ô trạng thái nằm đúng chỗ panel mở ra (dưới Lịch sử/Mới) để bấm mở/thu không nhảy vị trí. */}
      {started && !panelOpen && !mapOpen && sideSlot?.pill && (
        <div className="absolute top-[64px] right-3 z-20 flex max-w-[calc(100%-1.5rem)] justify-end sm:right-4">
          {sideSlot.pill}
        </div>
      )}
      {panelVisible && sideSlot.panel}
      {historyOpen &&
        (historyPanel ? (
          historyPanel({
            entries,
            activeId: state.conversationId,
            onOpen: open,
            onNew: () => {
              startNew()
              setHistoryOpen(false)
            },
            onClose: () => setHistoryOpen(false),
          })
        ) : (
          <HistoryPanel
            entries={entries}
            activeId={state.conversationId}
            onOpen={open}
            onNew={() => {
              startNew()
              setHistoryOpen(false)
            }}
            onClear={() => {
              if (user?.id) clearHistory(user.id, activeHistoryKey)
              refreshHistory()
            }}
            onClose={() => setHistoryOpen(false)}
          />
        ))}

      {/* Mascot ở góc dưới phải khung chat, chỉ hiện khi đủ rộng để không che hội thoại và ô nhập. */}
      {showInput && mascotDock && (
        <MascotDock
          state={view.state}
          bubble={view.bubble}
          className="absolute right-4 bottom-2 z-10 hidden xl:flex [&_img]:h-[72px]"
        />
      )}
      {showInput && (
        <div className="relative flex flex-col items-center px-4 pt-2 pb-4">
          <div className={cn('relative w-full', companionOpen ? 'max-w-[640px]' : 'max-w-[760px]')}>
            <ChatInput
              attachButton={attachButton}
              attachments={attachChips}
              onSend={(message) => {
                send(message, files)
                setFiles([])
                setFileError('')
              }}
              onTypingChange={setTyping}
              placeholder={state.items.length > 0 ? followUpPlaceholder : placeholder}
              note={inputNote}
              busy={state.awaiting}
              canSend={canSend}
            />
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-line bg-surface [--vg-border-subtle:color-mix(in_srgb,var(--vg-text-primary)_20%,transparent)] sm:mx-4 sm:mb-4">
      {!sidebarOpen && !historyOpen && (
        <nav
          aria-label="Thanh lịch sử thu gọn"
          className="hidden w-16 shrink-0 flex-col items-center gap-3 border-r border-line bg-canvas/60 py-4 lg:flex"
        >
          <button
            type="button"
            aria-label="Mở rộng lịch sử"
            title="Mở rộng lịch sử"
            onClick={() => {
              refreshHistory()
              setSidebarOpen(true)
            }}
            className="flex size-10 items-center justify-center rounded-md text-ink-secondary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <PanelLeftOpen className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Trò chuyện mới"
            title="Trò chuyện mới"
            onClick={startNew}
            className="flex size-10 items-center justify-center rounded-md text-ink-secondary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <SquarePen className="size-5" aria-hidden />
          </button>
        </nav>
      )}
      {sidebarOpen && !historyOpen && (
        <HistorySidebar
          entries={entries}
          activeId={state.conversationId}
          onOpen={open}
          onNew={startNew}
          onCollapse={() => setSidebarOpen(false)}
          admin={agent === 'admin'}
        />
      )}
      {chatFrame}
      {companion?.(state)}
    </div>
  )
}
