import { describe, expect, it } from 'vitest'
import { splitSeatRuns } from './venueMapSeats'

const seat = (zone: string, n: number, extra = '') =>
  `<circle id="SEAT__${zone}__A__${String(n).padStart(2, '0')}" cx="${n}" cy="1" r="1" fill="white"${extra}/>`

describe('splitSeatRuns', () => {
  it('thay cụm ghế liền nhau bằng một nhóm giữ chỗ và chỉ giữ ghế đầu trong SVG', () => {
    const svg = `<svg><g id="CONTENT__A1">${seat('A1', 1)}${seat('A1', 2)}\n${seat('A1', 3)}</g></svg>`
    const { svg: out, runs } = splitSeatRuns(svg, 'lazy')
    expect(out.match(/<circle/g)).toHaveLength(1)
    expect(out).toContain('data-map-seat-layer="A1" data-map-seat-run="0"')
    expect(out).toContain('id="SEAT__A1__A__01"')
    expect(out).toContain('data-map-seat="" data-map-zone="A1"')
    expect(out.startsWith('<svg><g id="CONTENT__A1"><g ')).toBe(true)
    expect(runs).toHaveLength(1)
    expect(runs[0].match(/<circle/g)).toHaveLength(2)
    expect(runs[0]).toContain('id="SEAT__A1__A__03"')
  })

  it('tách cụm mới khi đổi khu hoặc có phần tử khác xen giữa', () => {
    const svg = `<g>${seat('A1', 1)}${seat('B1', 1)}<rect id="x" width="1" height="1"/>${seat('B1', 2)}</g>`
    const { svg: out, runs } = splitSeatRuns(svg, 'lazy')
    expect(runs).toHaveLength(3)
    expect(out.match(/data-map-seat-run/g)).toHaveLength(3)
    expect(out).toContain('<rect id="x"')
  })

  it('giữ nguyên ghế không có fill hoặc có phần tử con để đường dựng cũ xử lý', () => {
    const noFill = '<circle id="SEAT__A1__A__09" cx="1" cy="1" r="1"/>'
    const withChild = '<circle id="SEAT__A1__A__10" r="1" fill="white"><title>t</title></circle>'
    const { svg: out, runs } = splitSeatRuns(`<g>${noFill}${withChild}</g>`, 'lazy')
    expect(out).toContain(noFill)
    expect(out).toContain(withChild)
    expect(runs).toHaveLength(0)
  })

  it('bỏ hẳn ghế ở chế độ drop và không để lại nhóm giữ chỗ', () => {
    const svg = `<g id="CONTENT__A1">${seat('A1', 1)}${seat('A1', 2)}</g>`
    const { svg: out, runs } = splitSeatRuns(svg, 'drop')
    expect(out).toBe('<g id="CONTENT__A1"></g>')
    expect(runs).toHaveLength(0)
  })

  it('giữ đúng phần SVG còn lại khi không có ghế', () => {
    const svg = '<svg><rect id="BACKGROUND"/></svg>'
    expect(splitSeatRuns(svg, 'lazy')).toEqual({ svg, runs: [] })
  })
})
