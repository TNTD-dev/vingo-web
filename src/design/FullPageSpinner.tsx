import { QuantumAtomMark } from '@/design/Logo'
import { QuantumGyroCompass } from '@/design/QuantumAssembly'

export function FullPageSpinner() {
  return (
    <output
      className="relative flex min-h-[60dvh] w-full flex-col items-center justify-center gap-4"
      aria-label="Đang tải"
    >
      <div aria-hidden="true" className="relative flex size-36 items-center justify-center">
        <QuantumGyroCompass className="absolute inset-0 size-full opacity-80" />
        <QuantumAtomMark className="cosmic-spin-slow size-11 drop-shadow-[0_0_18px_rgb(34_211_238/0.75)]" />
      </div>
      <span
        aria-hidden="true"
        className="rounded-pill border border-cyan-400/30 bg-[#050c1f]/85 px-3.5 py-1 font-mono text-[10px] tracking-[0.2em] text-cyan-300 uppercase"
      >
        QUANTUM MODULE // ASSEMBLING
      </span>
    </output>
  )
}
