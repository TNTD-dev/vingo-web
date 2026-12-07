import '@/design/admin/admin.css'
import '@/design/admin/admin-cosmic.css'
import { CheckinConsole } from '@/design/checkin/CheckinConsole'
import { CosmicCanvas } from '@/design/CosmicCanvas'
import { TelemetryBar } from '@/design/TelemetryBar'

/** Trạm Soát Vé Quang Học độc lập tại cổng (/checkin). */
export default function CheckinPage() {
  return (
    <div className="cosmic-theme relative min-h-dvh bg-canvas text-foreground">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <CosmicCanvas variant="ambient" density={0.95} />
        <div className="cosmic-grid-bg absolute inset-0 opacity-75" />
      </div>
      <TelemetryBar />
      <div className="admin admin-standalone">
        <div className="min-w-0 flex-1">
          <CheckinConsole
            header={({ title, caption, actions }) => (
              <header className="admin-header">
                <div>
                  <p className="admin-caption mb-2">{caption}</p>
                  <h1>{title}</h1>
                </div>
                {actions && <div className="admin-toolbar">{actions}</div>}
              </header>
            )}
          />
        </div>
      </div>
    </div>
  )
}
