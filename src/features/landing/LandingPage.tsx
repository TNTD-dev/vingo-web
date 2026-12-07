import { TelemetryBar } from '@/design/TelemetryBar'

import { Bento } from './Bento'
import { CtaSection } from './CtaSection'
import { DemoPinned } from './DemoPinned'
import { Faq } from './Faq'
import { FeaturedEvents } from './FeaturedEvents'
import { Hero } from './Hero'
import { LandingFooter } from './LandingFooter'
import { Statement } from './Statement'

import './landing.css'

export default function LandingPage() {
  return (
    <div className="lp cosmic-theme relative w-full overflow-x-clip bg-canvas text-foreground">
      <TelemetryBar />
      <Hero />
      <div className="mx-auto max-w-[1360px] px-6">
        <div className="cosmic-horizon-beam" />
      </div>
      <Statement />
      <Bento />
      <div className="mx-auto max-w-[1360px] px-6">
        <div className="cosmic-horizon-beam" />
      </div>
      <FeaturedEvents />
      <DemoPinned />
      <div id="faq">
        <Faq />
      </div>
      <CtaSection />
      <LandingFooter />
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 border-t border-cyan-400/12 px-5 py-6 font-mono text-[10px] tracking-[0.14em] text-ink-tertiary uppercase sm:flex-row sm:items-center sm:justify-between sm:px-12">
        <span>© 2026 VINGO QUANTUM SYSTEMS // ORBITAL TICKETING ARCHITECTURE</span>
        <span className="text-cyan-300/80">ENCRYPTED VNPAY CONDUIT · PHOTON QR VERIFICATION</span>
      </div>
    </div>
  )
}
