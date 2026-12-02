import { useState, type ChangeEvent } from 'react'

import type { LocationSuggestion } from '@/api/generated/model'
import { isRecord, root, str } from '@/blocks/payloads'
import type { BlockProps } from '@/blocks/types'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { layoutType, layoutTypeLabel, type VenueFileRole } from '@/blocks/venuePayloads'
import { VenueLocationPicker } from '@/design/admin/VenueLocationPicker'
import { Button } from '@/design/ui/button'
import { uploadAdminSvg } from '@/features/chat/adminChatTransport'
import { cn } from '@/lib/cn'

const roles = [
  ['OVERVIEW', 'SVG tổng quan'],
  ['SEAT_LAYOUT', 'SVG chỗ ngồi'],
] as const

type Attachment = { id: string; name?: string; replacedFor?: string }

export function VenueForm({ block, onVenueDraft, readOnly, awaiting }: BlockProps) {
  const panel = useVenuePanel()
  const data = root(block)
  const prefill = isRecord(data.prefill) ? data.prefill : {}
  const [name, setName] = useState(() => str(prefill.name) ?? '')
  const [city, setCity] = useState(() => str(prefill.city) ?? '')
  const [district, setDistrict] = useState('')
  const [layoutName, setLayoutName] = useState(() => str(prefill.layout_name) ?? 'Sân chính')
  const [type, setType] = useState(() => layoutType(prefill.layout_type) ?? 'FOOTBALL')
  const [location, setLocation] = useState<LocationSuggestion>()
  const [step, setStep] = useState(1)
  const [attachments, setAttachments] = useState<Partial<Record<VenueFileRole, Attachment>>>(() => {
    const ids = Array.isArray(data.upload_ids) ? data.upload_ids : []
    return Object.fromEntries(
      roles.flatMap(([role], index) => {
        const id = str(ids[index])
        return id ? [[role, { id }]] : []
      }),
    )
  })
  const [uploading, setUploading] = useState<VenueFileRole>()
  const [error, setError] = useState<{ role: VenueFileRole; message: string }>()
  const latest = panel?.formPreview
  const invalid = latest?.formId === block.id && latest?.preview.valid === false ? latest : undefined
  const previewKey =
    invalid?.block.id ?? (invalid ? `${invalid.preview.sessionId}:${invalid.preview.revision}` : undefined)
  const disabled = readOnly || awaiting || !!uploading || !onVenueDraft
  const validLocation =
    !!location?.address.trim() &&
    location.address.trim().length <= 500 &&
    Number.isFinite(location.lat) &&
    Math.abs(location.lat) <= 90 &&
    Number.isFinite(location.lng) &&
    Math.abs(location.lng) <= 180
  const validDetails =
    validLocation &&
    name.trim().length > 0 &&
    name.trim().length <= 200 &&
    city.trim().length > 0 &&
    city.trim().length <= 100 &&
    district.trim().length <= 100

  function selectLocation(next: LocationSuggestion) {
    setLocation(next)
    setCity(next.city ?? str(prefill.city) ?? '')
    setDistrict(next.district ?? '')
    panel?.open({ mode: 'location', value: next, onChange: selectLocation })
  }

  async function replace(event: ChangeEvent<HTMLInputElement>, role: VenueFileRole) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(role)
    setError(undefined)
    try {
      const id = await uploadAdminSvg(file)
      setAttachments((current) => ({ ...current, [role]: { id, name: file.name, replacedFor: previewKey } }))
    } catch {
      setError({ role, message: 'Chưa tải được tệp. Chọn SVG tối đa 10 MiB và thử lại.' })
    } finally {
      setUploading(undefined)
    }
  }

  function fileError(role: VenueFileRole) {
    if (!invalid || attachments[role]?.replacedFor === previewKey) return undefined
    return invalid.preview.files.find((file) => file.role === role && file.invalid)
  }

  function submit() {
    const overview = attachments.OVERVIEW?.id
    const seats = attachments.SEAT_LAYOUT?.id
    if (!location || !validDetails || !overview || !seats || !onVenueDraft) return
    const draft = {
      name: name.trim(),
      address: location.address.trim(),
      city: city.trim(),
      ...(district.trim() ? { district: district.trim() } : {}),
      lat: location.lat,
      lng: location.lng,
      layout_name: layoutName.trim() || 'Sân chính',
      layout_type: type,
    }
    const text = `Tạo sân ${draft.name} (${draft.address}), sơ đồ ${draft.layout_name} · ${layoutTypeLabel(type)}`
    if (onVenueDraft(text, draft, [overview, seats])) panel?.submitForm(block.id)
  }

  function field(label: string, value: string, setValue: (value: string) => void, limit: number, filled = false) {
    return (
      <label className="block space-y-1 type-caption">
        <span>{label}</span>
        <input
          className={cn(
            'block w-full rounded-md border bg-surface px-3 py-2 type-body-m',
            filled ? 'border-success' : 'border-line',
          )}
          value={value}
          maxLength={limit}
          onChange={(event) => setValue(event.target.value)}
        />
        {filled && <span className="text-success">✦ Vingo điền</span>}
      </label>
    )
  }

  return (
    <section aria-label="Tạo sân" className="w-full max-w-[640px] rounded-lg border border-line bg-surface p-4 sm:p-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="type-h4">Tạo sân</h3>
        <span className="type-mono-small text-ink-secondary">{step === 1 ? '1/2 · ĐỊA ĐIỂM' : '2/2 · SƠ ĐỒ'}</span>
      </header>
      <fieldset disabled={disabled} className="min-w-0 space-y-4">
        {step === 1 ? (
          <>
            {field('Tên sân', name, setName, 200, !!str(prefill.name) && name === prefill.name)}
            <VenueLocationPicker mode="search" label="Tìm địa điểm" onChange={selectLocation} disabled={disabled} />
            {location && <p className="rounded-md bg-canvas p-3 type-body-m">{location.address}</p>}
            {panel && (
              <Button
                type="button"
                variant="outline"
                onClick={() => panel.open({ mode: 'location', value: location, onChange: selectLocation })}
              >
                Chọn trên bản đồ
              </Button>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Thành phố', city, setCity, 100, !!str(prefill.city) && city === prefill.city)}
              {field('Quận', district, setDistrict, 100)}
            </div>
            <Button
              type="button"
              disabled={!validDetails}
              onClick={() => {
                setStep(2)
                if (panel?.target?.mode === 'location') panel.close()
              }}
            >
              Dùng vị trí này
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 rounded-md bg-canvas p-3 type-body-m">
              <span className="min-w-0 wrap-anywhere">{location?.address}</span>
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                Đổi
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {roles.map(([role, label], index) => {
                const failure = fileError(role)
                const shown =
                  attachments[role]?.name ??
                  failure?.name ??
                  invalid?.preview.files.find((file) => file.role === role)?.name
                return (
                  <div
                    key={role}
                    className={cn('min-w-0 space-y-2 rounded-md border p-3', failure ? 'border-danger' : 'border-line')}
                  >
                    <h4 className="type-body-m-strong">{label}</h4>
                    {(shown || attachments[role]) && (
                      <p className="type-caption wrap-anywhere">{shown ?? `Tệp đính kèm ${index + 1}`}</p>
                    )}
                    <label className="block cursor-pointer type-caption">
                      <span>{attachments[role] ? 'Thay tệp' : 'Tải tệp SVG'}</span>
                      <input
                        className="mt-1 block w-full text-ink-secondary"
                        aria-label={label}
                        type="file"
                        accept=".svg,image/svg+xml"
                        onChange={(event) => void replace(event, role)}
                      />
                    </label>
                    {uploading === role && <output className="type-caption">Đang tải tệp…</output>}
                    {error?.role === role && (
                      <p role="alert" className="type-caption text-danger">
                        {error.message}
                      </p>
                    )}
                    {failure?.issues.map((issue, i) => (
                      <div key={i} className="space-y-1 type-caption text-danger">
                        <p>{issue.message}</p>
                        {issue.layerId && <p className="wrap-anywhere">{issue.layerId}</p>}
                        {issue.layerId && invalid && (
                          <button
                            type="button"
                            className="underline"
                            onClick={() => panel?.open({ mode: 'preview', preview: invalid.preview, issue })}
                          >
                            Xem trên sơ đồ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
            {field(
              'Tên sơ đồ',
              layoutName,
              setLayoutName,
              200,
              !!str(prefill.layout_name) && layoutName === prefill.layout_name,
            )}
            <label className="block space-y-1 type-caption">
              <span>Loại sơ đồ</span>
              <select
                className={cn(
                  'block w-full rounded-md border bg-surface px-3 py-2 type-body-m',
                  type === prefill.layout_type ? 'border-success' : 'border-line',
                )}
                value={type}
                onChange={(event) => setType(layoutType(event.target.value) ?? 'FOOTBALL')}
              >
                <option value="FOOTBALL">Bóng đá</option>
                <option value="CONCERT">Concert</option>
              </select>
              {type === prefill.layout_type && <span className="text-success">✦ Vingo điền</span>}
            </label>
            <Button
              type="button"
              onClick={submit}
              disabled={
                !validDetails ||
                layoutName.trim().length > 200 ||
                !attachments.OVERVIEW ||
                !attachments.SEAT_LAYOUT ||
                roles.some(([role]) => !!fileError(role))
              }
            >
              Xem trước sơ đồ
            </Button>
          </>
        )}
      </fieldset>
    </section>
  )
}
