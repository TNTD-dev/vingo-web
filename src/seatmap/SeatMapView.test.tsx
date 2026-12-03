import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SeatMapView } from './SeatMapView'
import { prepareSeatMap } from './svg'

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
  <rect id="ZONE__A1__SEATED" x="20" y="20" width="100" height="100"/>
  <g id="CONTENT__A1">
    <circle id="SEAT__A1__A__01" cx="30" cy="30" r="2"/>
    <circle id="SEAT__A1__A__02" cx="40" cy="30" r="2"/>
  </g>
  <rect id="ZONE__B1__SEATED" x="220" y="20" width="100" height="100"/>
  <g id="CONTENT__B1"><circle id="SEAT__B1__B__01" cx="230" cy="30" r="2"/></g>
  <path id="ZONE__VIP-L__STANDING__350" d="M400 200h100v50H400z"/>
</svg>`

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private callback: ResizeObserverCallback

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }
      observe() {
        this.callback(
          [{ contentRect: { width: 600, height: 400 } }] as ResizeObserverEntry[],
          this as unknown as ResizeObserver,
        )
      }
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})

it('zooms a fixed SVG and keeps booking seat state and selection after opening a zone', () => {
  const onZoneClick = vi.fn()
  const onSeatClick = vi.fn()
  const props = {
    svg,
    zones: { A1: { tier: 1, soldOut: false } },
    seats: { SEAT__A1__A__01: 'AVAILABLE', SEAT__A1__A__02: 'SOLD' } as const,
    selected: new Set<string>(),
    onZoneClick,
    onSeatClick,
  }
  const { container, rerender } = render(<SeatMapView {...props} />)
  const camera = container.querySelector<HTMLDivElement>('.seatmap-camera')!
  const root = camera.querySelector('svg')!
  const zone = root.querySelector('#ZONE__A1__SEATED')!
  expect(root.querySelector('[id^="SEAT__"]')).toBeNull()
  expect(root.querySelector('[data-seat-zone="A1"]')).toHaveAttribute('data-seats-hidden')
  expect(screen.getByRole('button', { name: /^Bản đồ nhỏ/ })).toBeInTheDocument()
  fireEvent.click(zone)
  expect(onZoneClick).toHaveBeenCalledWith('A1')

  rerender(<SeatMapView {...props} focus="A1" />)
  const seat = root.querySelector('#SEAT__A1__A__01')!
  expect(root.querySelector('#SEAT__B1__B__01')).toBeNull()
  expect(seat.closest('[data-seats-hidden]')).toBeNull()
  expect(seat).toHaveAttribute('data-status', 'AVAILABLE')
  const originalBox = root.getAttribute('viewBox')
  const originalTransform = camera.style.transform
  fireEvent.wheel(screen.getByRole('application'), { deltaY: -100, clientX: 300, clientY: 200 })
  expect(camera.style.transform).not.toBe(originalTransform)
  expect(root).toHaveAttribute('viewBox', originalBox)

  fireEvent.click(seat)
  fireEvent.click(root.querySelector('#SEAT__A1__A__02')!)
  expect(onSeatClick).toHaveBeenCalledExactlyOnceWith('SEAT__A1__A__01')
  rerender(<SeatMapView {...props} focus="A1" selected={new Set([seat.id])} />)
  expect(seat).toHaveAttribute('data-status', 'SELECTED')
  rerender(<SeatMapView {...props} focus="B1" />)
  expect(root.querySelector('#SEAT__A1__A__01')).toBeNull()
  expect(root.querySelector('#SEAT__B1__B__01')).toHaveAttribute('data-status', 'BLOCKED')
  rerender(<SeatMapView {...props} />)
  expect(root.querySelector('[id^="SEAT__"]')).toBeNull()
})

it('dùng lại mẫu đã chuẩn bị cho cùng nội dung SVG', () => {
  const prepared = prepareSeatMap(svg)
  expect(prepared).toBeDefined()
  expect(prepareSeatMap(svg)).toBe(prepared)
})

it('phóng camera vào khu đứng dạng path có sức chứa trong id', () => {
  vi.stubGlobal(
    'DOMPoint',
    class {
      x: number
      y: number
      constructor(x: number, y: number) {
        this.x = x
        this.y = y
      }
      matrixTransform() {
        return this
      }
    },
  )
  const onZoneClick = vi.fn()
  const props = {
    svg,
    zones: { 'VIP-L': { tier: 1, soldOut: false } },
    selected: new Set<string>(),
    onZoneClick,
    minimap: false,
  }
  const { container, rerender } = render(<SeatMapView {...props} />)
  const camera = container.querySelector<HTMLDivElement>('.seatmap-camera')!
  const root = camera.querySelector('svg')!
  const zone = root.querySelector<SVGElement>('#ZONE__VIP-L__STANDING__350')!
  const matrix = { inverse: () => ({ multiply: () => matrix }) }
  Object.assign(root, { getScreenCTM: () => matrix })
  Object.assign(zone, { getScreenCTM: () => matrix, getBBox: () => ({ x: 400, y: 200, width: 100, height: 50 }) })
  const overviewTransform = camera.style.transform

  fireEvent.click(zone)
  expect(onZoneClick).toHaveBeenCalledExactlyOnceWith('VIP-L')
  rerender(<SeatMapView {...props} focus="VIP-L" />)
  expect(zone).toHaveAttribute('data-active')
  const strokeBefore = Number.parseFloat(zone.style.getPropertyValue('--map-selection-stroke'))
  expect(strokeBefore).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }))
  const strokeAfter = Number.parseFloat(zone.style.getPropertyValue('--map-selection-stroke'))
  expect(strokeAfter * 1.6).toBeCloseTo(strokeBefore)
  expect(camera.style.getPropertyValue('--map-selection-stroke')).toBe('')
  expect(camera.style.transform).not.toBe(overviewTransform)
  expect(root.querySelector('[id^="SEAT__"]')).toBeNull()

  rerender(<SeatMapView {...props} />)
  expect(camera.style.transform).toBe(overviewTransform)
})

it('tự hiện ghế khi zoom gần và gỡ ghế khi zoom ra, không phụ thuộc khu đã chọn', () => {
  const onSeatClick = vi.fn()
  const onSeatDetailChange = vi.fn()
  const { container } = render(
    <SeatMapView
      svg={svg}
      zones={{ A1: { color: '#49aae3', tier: 1, soldOut: false } }}
      selected={new Set()}
      seats={{ SEAT__A1__A__01: 'AVAILABLE' }}
      onZoneClick={vi.fn()}
      onSeatClick={onSeatClick}
      revealSeatsOnZoom
      onSeatDetailChange={onSeatDetailChange}
    />,
  )
  const root = container.querySelector('svg')!
  expect(root.querySelector('[id^="SEAT__"]')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }))
  fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }))
  expect(root).toHaveAttribute('data-zoomed-near')
  const seat = root.querySelector('#SEAT__A1__A__01')!
  expect(seat).toHaveAttribute('data-status', 'AVAILABLE')
  fireEvent.click(seat)
  expect(onSeatClick).toHaveBeenCalledWith('SEAT__A1__A__01')
  expect(onSeatDetailChange).toHaveBeenLastCalledWith(true)
  fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }))
  fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }))
  expect(root.querySelector('[id^="SEAT__"]')).toBeNull()
  expect(onSeatDetailChange).toHaveBeenLastCalledWith(false)
})

it('giữ nguyên màu cấu hình khi đổi focus và nhận diện nhãn đã thêm tiền tố', () => {
  const source = svg.replace('</svg>', '<g id="FILE_0__DETAIL__LABEL__A1"><path d="M20 20h10v10z"/></g></svg>')
  const props = {
    svg: source,
    zones: { A1: { color: '#49aae3', tier: 1, soldOut: false }, B1: { color: '#ffb42a', tier: 2, soldOut: false } },
    selected: new Set<string>(),
    onZoneClick: vi.fn(),
  }
  const { container, rerender } = render(<SeatMapView {...props} />)
  const zone = container.querySelector<SVGElement>('#ZONE__B1__SEATED')!
  expect(zone.style.getPropertyValue('--zone-fill')).toBe('#ffb42a')
  rerender(<SeatMapView {...props} focus="A1" />)
  expect(zone).not.toHaveAttribute('data-dim')
  expect(zone.style.getPropertyValue('--zone-fill')).toBe('#ffb42a')
  const label = container.querySelector<SVGElement>('[id="FILE_0__DETAIL__LABEL__A1"]')!
  expect(label).toHaveAttribute('data-map-label')
  expect(label.style.pointerEvents).toBe('none')
})
