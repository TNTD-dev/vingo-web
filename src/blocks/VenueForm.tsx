import { useRef, useState } from 'react'
import { Check, LoaderCircle, Plus, Upload } from 'lucide-react'

import type { LocationSuggestion } from '@/api/generated/model'
import { Field } from '@/design/admin/AdminUi'
import { Button } from '@/design/ui/button'
import { VenueLocationPicker } from '@/design/admin/VenueLocationPicker'
import { inferLayoutType } from '@/features/admin-catalog/venueLayoutModel'
import { useVenuePanel } from './venuePanelContext'
import { isRecord } from './payloads'
import type { VenueSetupDetails, VenueSetupProposal } from '@/features/chat/adminChatTransport'
import '@/features/admin-catalog/venue-console.css'

import { root, str } from './payloads'
import type { BlockProps } from './types'

type SeatSvg = { file: File; type: VenueSetupDetails['layout_type'] }
const MAX_SEAT_MAPS = 3

function seatSvg(file: File): SeatSvg {
  return { file, type: inferLayoutType(file.name) ?? 'FOOTBALL' }
}

function isSvg(file: File) {
  return file.name.toLowerCase().endsWith('.svg') && file.size > 0 && file.size <= 10 * 1024 * 1024
}

export function VenueForm({ block, onVenueDraft: onVenueSetup, readOnly, actionState, awaiting }: BlockProps) {
  const panel = useVenuePanel()
  const data = root(block)
  const prefill = isRecord(data.prefill) ? data.prefill : {}
  const [name, setName] = useState(str(prefill.name) ?? '')
  const [location, setLocation] = useState<LocationSuggestion>()
  const [city, setCity] = useState(str(prefill.city) ?? '')
  const [locationConfirmed, setLocationConfirmed] = useState(false)
  const [overview, setOverview] = useState<File>()
  const [seatMaps, setSeatMaps] = useState<SeatSvg[]>([])
  const [seatError, setSeatError] = useState('')
  const [check, setCheck] = useState<{ state: 'idle' | 'checking' | 'invalid' } | { state: 'valid'; actionId: string }>(
    {
      state: 'idle',
    },
  )
  const [checkError, setCheckError] = useState('')
  const inFlight = useRef(false)
  const addSeatsInput = useRef<HTMLInputElement>(null)
  const previousProposal = useRef<VenueSetupProposal | undefined>(undefined)
  const latest = panel?.formPreview
  const invalidPreview =
    latest && latest.formId === block.id && latest.preview.valid === false ? latest.preview : undefined
  const decision = check.state === 'valid' ? actionState?.[check.actionId] : undefined
  const hasProposal = check.state === 'valid' && decision !== 'rejected' && decision !== 'expired'
  const filesDisabled =
    readOnly ||
    awaiting ||
    !onVenueSetup ||
    check.state === 'checking' ||
    decision === 'confirmed' ||
    decision === 'confirming'
  const disabled = filesDisabled || hasProposal

  async function checkFiles(base: File | undefined, seats: SeatSvg[]) {
    if (
      filesDisabled ||
      inFlight.current ||
      !onVenueSetup ||
      !location ||
      !name.trim() ||
      !city.trim() ||
      !base ||
      !seats.length
    )
      return
    inFlight.current = true
    setCheckError('')
    setCheck({ state: 'checking' })
    try {
      const prior = previousProposal.current
      const priorState = prior && actionState?.[prior.actionId]
      panel?.submitForm(block.id)
      const proposal = await onVenueSetup(
        {
          name: name.trim(),
          address: location.address,
          city: city.trim(),
          district: location.district,
          lat: location.lat,
          lng: location.lng,
          layout_name: `Sơ đồ ghế ${name.trim()}`.slice(0, 200),
          layout_type: seats[0].type,
          seat_map_types: seats.map(({ type }) => type),
        },
        [base, ...seats.map(({ file }) => file)],
        priorState === 'rejected' || priorState === 'confirmed' || priorState === 'expired' ? undefined : prior,
      )
      if (proposal) previousProposal.current = proposal
      setCheck(proposal ? { state: 'valid', actionId: proposal.actionId } : { state: 'invalid' })
    } catch (error) {
      setCheckError(error instanceof Error ? error.message : 'Không gửi được tệp. Vui lòng thử lại.')
      setCheck({ state: 'invalid' })
    } finally {
      inFlight.current = false
    }
  }

  function changeSeatMaps(next: SeatSvg[]) {
    setSeatError('')
    setSeatMaps(next)
    void checkFiles(overview, next)
  }

  return (
    <section className="grid min-w-0 gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5" aria-label="Tạo sân">
      <h2 className="type-body-m-strong">Tạo sân và nhập sơ đồ</h2>
      <Field label="Tên sân">
        <input value={name} maxLength={200} required disabled={disabled} onChange={(e) => setName(e.target.value)} />
      </Field>
      {name.trim() && (
        <>
          {!locationConfirmed && (
            <VenueLocationPicker
              label="Tìm địa chỉ sân"
              value={location}
              disabled={disabled}
              onChange={(value) => {
                setLocation(value)
                setCity(value.city ?? '')
              }}
            />
          )}
          {location && (
            <div className="grid gap-3 rounded-md bg-canvas p-3">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                <dt>Địa chỉ</dt>
                <dd className="wrap-anywhere">{location.address}</dd>
                <dt>Vĩ độ</dt>
                <dd>{location.lat}</dd>
                <dt>Kinh độ</dt>
                <dd>{location.lng}</dd>
              </dl>
              <Field label="Thành phố">
                <input
                  value={city}
                  maxLength={100}
                  required
                  disabled={disabled || locationConfirmed}
                  onChange={(e) => setCity(e.target.value)}
                />
              </Field>
              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                disabled={disabled || !city.trim() || !location.address.trim()}
                onClick={() => {
                  setLocationConfirmed(!locationConfirmed)
                  if (!locationConfirmed) void checkFiles(overview, seatMaps)
                }}
              >
                {locationConfirmed ? 'Đổi địa điểm' : 'Xác nhận địa điểm'}
              </Button>
            </div>
          )}
        </>
      )}
      {locationConfirmed && name.trim() && (
        <>
          <section className="grid gap-2">
            <h3 className="type-body-m-strong">Nhập sơ đồ tổng quan sân</h3>
            <SvgField
              label="SVG nền sân (venue_map)"
              value={overview}
              disabled={filesDisabled}
              onChange={(file) => {
                setOverview(file)
                void checkFiles(file, seatMaps)
              }}
            />
          </section>
          <section className="grid gap-2">
            <h3 className="type-body-m-strong">Nhập sơ đồ chi tiết ghế</h3>
            {seatMaps.length === 0 && (
              <SvgField
                label="SVG sơ đồ chỗ ngồi (seat_map)"
                disabled={filesDisabled}
                onChange={(file) => changeSeatMaps([seatSvg(file)])}
              />
            )}
            {seatMaps.map((item, index) => (
              <div key={`${item.file.name}:${item.file.lastModified}:${index}`} className="grid gap-2">
                <SvgField
                  label={
                    seatMaps.length === 1
                      ? 'SVG sơ đồ chỗ ngồi (seat_map)'
                      : `SVG sơ đồ chỗ ngồi ${index + 1} (seat_map)`
                  }
                  value={item.file}
                  disabled={filesDisabled}
                  onChange={(file) =>
                    changeSeatMaps(seatMaps.map((seat, position) => (position === index ? seatSvg(file) : seat)))
                  }
                />
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label={seatMaps.length === 1 ? 'Loại sơ đồ' : `Loại sơ đồ ${index + 1}`}
                    className="rounded-md border border-line bg-surface px-2 py-1 text-sm"
                    value={item.type}
                    disabled={filesDisabled}
                    onChange={(e) => {
                      const type = e.target.value === 'CONCERT' ? 'CONCERT' : 'FOOTBALL'
                      changeSeatMaps(seatMaps.map((seat, position) => (position === index ? { ...seat, type } : seat)))
                    }}
                  >
                    <option value="FOOTBALL">Bóng đá</option>
                    <option value="CONCERT">Âm nhạc</option>
                  </select>
                  {seatMaps.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={filesDisabled}
                      aria-label={`Bỏ sơ đồ ${index + 1}`}
                      onClick={() => changeSeatMaps(seatMaps.filter((_, position) => position !== index))}
                    >
                      Bỏ tệp
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <input
              ref={addSeatsInput}
              type="file"
              accept=".svg,image/svg+xml"
              multiple
              className="hidden"
              aria-label="Tệp SVG sơ đồ chỗ ngồi bổ sung"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (filesDisabled || !files.length) return
                if (seatMaps.length + files.length > MAX_SEAT_MAPS || files.some((file) => !isSvg(file))) {
                  setSeatError('Chọn tối đa 3 tệp sơ đồ ghế. Mỗi tệp phải là SVG có nội dung và không quá 10 MiB.')
                  return
                }
                changeSeatMaps([...seatMaps, ...files.map(seatSvg)])
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={filesDisabled || seatMaps.length >= MAX_SEAT_MAPS}
              onClick={() => addSeatsInput.current?.click()}
            >
              <Plus className="size-4" aria-hidden />
              Thêm sơ đồ chỗ ngồi
            </Button>
            {seatError && (
              <p role="alert" className="text-sm text-danger">
                {seatError}
              </p>
            )}
          </section>
          {check.state === 'checking' && (
            <p role="status" className="flex items-center gap-2 rounded-md bg-canvas p-3 text-sm">
              <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
              Vingo đang kiểm tra tính hợp lệ của sơ đồ…
            </p>
          )}
          {check.state === 'invalid' && (
            <div className="grid gap-2">
              <p role="status" className="text-sm text-danger">
                {checkError || 'Vingo chưa trả về đề xuất tạo sân. Xem phản hồi bên dưới để biết kết quả kiểm tra SVG.'}
              </p>
              {invalidPreview?.files.map((file, index) =>
                file.invalid ? (
                  <div key={index} className="grid gap-1 text-sm text-danger">
                    <p className="font-medium wrap-anywhere">
                      {index === 0 ? overview?.name : seatMaps[index - 1]?.file.name}
                    </p>
                    {file.issues.map((issue, position) => (
                      <p key={position} className="wrap-anywhere">
                        {issue.message}
                        {issue.layerId ? ` · ${issue.layerId}` : ''}
                      </p>
                    ))}
                  </div>
                ) : null,
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => void checkFiles(overview, seatMaps)}
              >
                Thử lại
              </Button>
            </div>
          )}
          {hasProposal && (
            <p role="status" className="flex items-center gap-2 text-sm text-success">
              <Check className="size-4 shrink-0" aria-hidden />
              {decision === 'confirmed'
                ? 'Đã lưu sân và sơ đồ ghế.'
                : 'Các tệp SVG hợp lệ. Kiểm tra thẻ xác nhận để lưu sân.'}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function SvgField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value?: File
  onChange: (value: File) => void
  disabled?: boolean
}) {
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  function select(files: FileList | null) {
    if (disabled || !files?.length) return
    const file = files[0]
    if (files.length !== 1 || !isSvg(file)) {
      setError('Chọn một tệp SVG có nội dung, tối đa 10 MiB.')
      return
    }
    setError('')
    onChange(file)
  }

  return (
    <div>
      <label
        data-dragging={!disabled && dragging}
        className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-line bg-canvas p-4 focus-within:ring-2 has-disabled:cursor-not-allowed data-[dragging=true]:border-agent data-[dragging=true]:bg-agent/10"
        onDragOver={(event) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          select(event.dataTransfer.files)
        }}
      >
        <Upload className="size-5 shrink-0" aria-hidden />
        <span className="grid min-w-0 gap-1">
          <span>{label}</span>
          <span className="text-sm wrap-anywhere text-ink-secondary">
            {value ? value.name : 'Kéo thả tệp vào đây hoặc bấm để chọn'}
          </span>
        </span>
        <input
          type="file"
          aria-label={label}
          accept=".svg,image/svg+xml"
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            select(event.target.files)
            event.target.value = ''
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
