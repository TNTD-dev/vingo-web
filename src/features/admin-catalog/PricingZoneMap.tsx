import type { ReactNode } from 'react'
import { VenueMapView } from './VenueMapView'

export type PricingMapZoneItem = {
  code: string
  fill: string
  title: string
  label?: string
  status?: 'on' | 'missing' | 'off'
}

type Props = {
  svg: string
  zones: readonly PricingMapZoneItem[]
  selectedZones: ReadonlySet<string>
  onZoneClick: (code: string) => void
  tooltip?: (code: string) => ReactNode
}

export function PricingZoneMap({ svg, zones, selectedZones, onZoneClick, tooltip }: Props) {
  return (
    <VenueMapView
      svg={svg}
      zonesOnly
      minimap
      zoneColors={Object.fromEntries(zones.map(({ code, fill }) => [code, { fill }]))}
      zoneTitles={Object.fromEntries(zones.map(({ code, title }) => [code, title]))}
      zoneLabels={Object.fromEntries(zones.flatMap(({ code, label }) => (label ? [[code, label]] : [])))}
      zoneStatuses={Object.fromEntries(zones.flatMap(({ code, status }) => (status ? [[code, status]] : [])))}
      tooltip={tooltip}
      selectedZones={selectedZones}
      onZoneClick={onZoneClick}
    />
  )
}
