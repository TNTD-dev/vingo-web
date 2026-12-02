import { describe, expect, it } from 'vitest'

import { countGates, countSeats, mergeVenueSvg } from './venueMapSource'

const overview = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><clipPath id="clip0"><rect width="10" height="10"/></clipPath></defs>
  <g id="BACKGROUND" clip-path="url(#clip0)"><rect width="100" height="100"/></g>
  <g id="GATE__A__01"><rect width="2" height="2"/></g>
</svg>`

const detail = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">
  <defs><clipPath id="clip0"><rect width="50" height="50"/></clipPath></defs>
  <g id="ZONE__A1__SEATED" clip-path="url(#clip0)"><rect width="20" height="20"/></g>
  <circle id="SEAT__A1__A__1" r="1"/><circle id="SEAT__A1__A__2" r="1"/>
</svg>`

function parse(svg: string) {
  const host = document.createElement('div')
  host.innerHTML = svg
  return host.querySelector('svg')!
}

describe('mergeVenueSvg', () => {
  it('keepsBothLayers_andRenamesOnlyOverviewHelperIds', () => {
    const root = parse(mergeVenueSvg(overview, detail, 'p')!)
    expect(root.getAttribute('viewBox')).toBe('0 0 100 100')
    expect(root.querySelector('[id="BACKGROUND"]')).not.toBeNull()
    expect(root.querySelector('[id="ZONE__A1__SEATED"]')).not.toBeNull()
    expect(root.querySelectorAll('[id^="SEAT__"]')).toHaveLength(2)
    // clipPath trùng tên giữa hai tệp không còn đụng nhau.
    expect(root.querySelector('[id="BACKGROUND"]')!.getAttribute('clip-path')).toBe('url(#p-0-clip0)')
    expect(root.querySelector('[id="ZONE__A1__SEATED"]')!.getAttribute('clip-path')).toBe('url(#clip0)')
    expect(root.querySelector('g:last-child')!.getAttribute('fill')).toBe('none')
  })

  it('fallsBackToMergeLayers_whenViewBoxDiffers', () => {
    const other = detail.replace('viewBox="0 0 100 100"', 'viewBox="0 0 50 50"')
    // mergeLayers bỏ lớp lệch viewBox → dùng SVG chi tiết như trang Quản trị.
    expect(mergeVenueSvg(overview, other, 'p')).toBe(other)
  })
})

describe('counts', () => {
  it('countsSeatsPerZone_andDistinctGates', () => {
    expect(countSeats(detail)).toEqual({ A1: 2 })
    expect(countGates(overview)).toBe(1)
  })
})
