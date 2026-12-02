import { ChecklistRow } from '@/design/admin/wizard'
import { StatusPill } from '@/design/StatusPill'
import { Button } from '@/design/ui/button'
import type { BlockProps } from '@/blocks/types'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { previewIssues, readPreview, type VenueIssue } from '@/blocks/venuePayloads'

function IssueRow({ issue, onSelect }: { issue: VenueIssue; onSelect?: () => void }) {
  return (
    <div className="relative">
      <ChecklistRow
        status={issue.warning ? 'warn' : 'todo'}
        title={issue.message}
        hint={issue.layerId}
        action={
          onSelect && (
            <button
              type="button"
              className="underline before:absolute before:inset-0 before:rounded-md focus-visible:before:ring-2 focus-visible:before:ring-ring"
              aria-label={`Xem trên sơ đồ: ${issue.message}`}
              onClick={onSelect}
            >
              Xem trên sơ đồ
            </button>
          )
        }
      />
    </div>
  )
}

export function VenueImportPreview({ block }: BlockProps) {
  const panel = useVenuePanel()
  const preview = readPreview(block)
  const issues = previewIssues(preview)
  const invalidLayers = new Set(issues.filter((issue) => !issue.warning).map((issue) => issue.layerId))
  const zoneCount = preview.zonesCount ?? (preview.zones.length ? preview.zones.length : undefined)
  const validCount =
    preview.valid === true
      ? zoneCount
      : preview.zones.length
        ? preview.zones.filter((zone) => zone.svgId && !invalidLayers.has(zone.svgId)).length
        : undefined
  const chips = [
    [zoneCount, 'khu'],
    [preview.seatsCount, 'ghế'],
    [preview.gatesCount, 'cổng'],
  ] as const

  function issueRow(issue: VenueIssue, index: number) {
    return (
      <IssueRow
        key={index}
        issue={issue}
        onSelect={issue.layerId && panel ? () => panel.open({ mode: 'preview', preview, issue }) : undefined}
      />
    )
  }

  return (
    <section
      className="w-full max-w-[640px] space-y-3 rounded-lg border border-line bg-surface p-4"
      aria-label="Xem trước nhập sơ đồ"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="type-h4">Xem trước sơ đồ</h3>
          <p className="type-caption text-ink-secondary">
            {[preview.name, preview.layoutName].filter(Boolean).join(' · ')}
          </p>
        </div>
        {preview.valid !== undefined && (
          <StatusPill label={preview.valid ? 'HỢP LỆ' : 'CẦN SỬA'} tone={preview.valid ? 'success' : 'danger'} />
        )}
      </header>
      <div className="flex flex-wrap gap-2">
        {chips.map(
          ([count, label]) =>
            count !== undefined && (
              <StatusPill key={label} label={`${count.toLocaleString('vi-VN')} ${label}`} tone="neutral" />
            ),
        )}
      </div>
      {preview.files
        .filter((file) => file.invalid || file.issues.length > 0)
        .map((file, index) => (
          <div
            key={index}
            className={
              file.invalid
                ? 'space-y-1 rounded-md border border-danger p-3'
                : 'space-y-1 rounded-md border border-line p-3'
            }
          >
            <h4 className={file.invalid ? 'type-body-m-strong text-danger' : 'type-body-m-strong'}>
              {file.name ?? (file.role === 'OVERVIEW' ? 'SVG tổng quan' : 'SVG chỗ ngồi')}
            </h4>
            {file.issues.map(issueRow)}
          </div>
        ))}
      {issues
        .filter(
          (issue) =>
            !preview.files.some((file) =>
              file.issues.some((entry) => entry.layerId === issue.layerId && entry.message === issue.message),
            ),
        )
        .map(issueRow)}
      {validCount !== undefined && <ChecklistRow status="ok" title={`${validCount} khu hợp lệ`} />}
      {panel && preview.sessionId && preview.revision !== undefined && (
        <Button type="button" variant="outline" onClick={() => panel.open({ mode: 'preview', preview })}>
          Mở sơ đồ
        </Button>
      )}
    </section>
  )
}
