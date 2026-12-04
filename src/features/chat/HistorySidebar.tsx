import { MessageSquare, PanelLeftClose, Search, SquarePen } from 'lucide-react'
import { useMemo, useState } from 'react'

import { cn } from '@/lib/cn'
import { groupHistory, type HistoryEntry } from './history'

type Props = {
  entries: HistoryEntry[]
  activeId?: string
  onOpen: (id: string) => void
  onNew: () => void
  onCollapse: () => void
}

export function HistorySidebar({ entries, activeId, onOpen, onNew, onCollapse }: Props) {
  const [query, setQuery] = useState('')
  const groups = useMemo(
    () =>
      groupHistory(
        entries.filter((entry) =>
          `${entry.title} ${entry.preview}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
        ),
      ),
    [entries, query],
  )

  return (
    <aside
      aria-label="Lịch sử trò chuyện"
      className="hidden w-[260px] shrink-0 flex-col border-r border-line bg-canvas/60 lg:flex xl:w-[280px]"
    >
      {/* Ô tìm kiếm nằm trên cùng, cạnh nút thu gọn. */}
      <div className="flex items-center gap-2 px-3 pt-4 pb-3">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-3">
          <Search className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
          <input
            aria-label="Tìm cuộc trò chuyện"
            placeholder="Tìm cuộc trò chuyện…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-tertiary"
          />
        </label>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Thu gọn lịch sử"
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-ink hover:bg-muted"
        >
          <PanelLeftClose className="size-[18px]" aria-hidden />
        </button>
      </div>
      {/* Icon nằm trong ô 40px, cùng vị trí với nút "Trò chuyện mới" của thanh thu gọn (ChatPage). */}
      <button
        type="button"
        onClick={onNew}
        className="mx-3 flex h-10 items-center gap-1 rounded-md pr-3 text-left text-sm font-medium text-ink hover:bg-muted"
      >
        <span className="flex size-10 shrink-0 items-center justify-center">
          <SquarePen className="size-5" aria-hidden />
        </span>
        Trò chuyện mới
      </button>
      <nav aria-label="Các cuộc trò chuyện" className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {groups.length === 0 && (
          <p className="px-3 py-5 text-sm leading-relaxed text-ink-tertiary">
            {query ? 'Không tìm thấy cuộc trò chuyện.' : 'Các cuộc trò chuyện của bạn sẽ xuất hiện ở đây.'}
          </p>
        )}
        {groups.map((group) => (
          <section key={group.label} className="mb-5">
            <h2 className="px-3 pb-2 text-xs font-medium text-ink-tertiary">{group.label}</h2>
            {group.entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpen(entry.id)}
                aria-current={entry.id === activeId ? 'page' : undefined}
                className={cn(
                  'mb-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted',
                  entry.id === activeId && 'bg-muted font-medium',
                )}
              >
                <MessageSquare className="size-4 shrink-0 text-ink-secondary" aria-hidden />
                <span className="truncate">{entry.title}</span>
                {!!entry.pending && (
                  <span className="ml-auto rounded-full bg-agent-soft px-1.5 text-xs">{entry.pending}</span>
                )}
              </button>
            ))}
          </section>
        ))}
      </nav>
      <p className="border-t border-line px-5 py-4 text-xs text-ink-tertiary">Lịch sử riêng của bạn · 90 ngày</p>
    </aside>
  )
}
