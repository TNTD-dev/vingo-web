import { Check, ShieldCheck, X } from 'lucide-react'
import { useContext, useState } from 'react'

import { AuthContext } from '@/auth/auth-context'
import { Button } from '@/design/ui/button'
import { cn } from '@/lib/cn'
import { toE164Phone } from '@/lib/phone'
import { isEmail, isVnPhone } from '@/lib/validate'

import { parseConfirmAction } from './payloads'
import type { BlockProps } from './types'

/**
 * Block `ConfirmAction` (Figma 10:137): agent đề xuất thao tác ghi (giữ ghế, tạo thanh toán…),
 * chỉ gọi API khi người dùng bấm "Đồng ý". Quyết định đi qua `onDecide`, block không tự gọi API.
 */
export function ConfirmAction({ block, actionState, onDecide, readOnly, stale }: BlockProps) {
  const p = parseConfirmAction(block)
  const [phrase, setPhrase] = useState('')
  // Tạo thanh toán cần thông tin người mua (agent gửi form: BUYER); điền sẵn từ hồ sơ nếu có.
  const user = useContext(AuthContext)?.user
  const [buyer, setBuyer] = useState({
    full_name: user?.full_name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
  })
  const buyerError =
    p.form !== 'BUYER'
      ? {}
      : {
          full_name: buyer.full_name.trim() ? undefined : 'Nhập họ tên người nhận vé.',
          email: isEmail(buyer.email) ? undefined : 'Email chưa đúng.',
          phone: isVnPhone(buyer.phone) ? undefined : 'Số điện thoại chưa đúng.',
        }
  const buyerInvalid = Object.values(buyerError).some(Boolean)
  function decide(decision: 'confirm' | 'reject') {
    if (!p.actionId) return
    if (p.version) {
      const needBuyer = decision === 'confirm' && p.form === 'BUYER'
      if (needBuyer && buyerInvalid) return
      onDecide?.(p.actionId, decision, {
        version: p.version,
        confirmPhrase: p.confirmPhrase ? phrase : undefined,
        ...(needBuyer
          ? {
              buyer: {
                full_name: buyer.full_name.trim(),
                email: buyer.email.trim(),
                // Backend chỉ nhận số dạng quốc tế (+84...), form cho nhập số dạng 0xxxxxxxxx.
                phone: toE164Phone(buyer.phone),
              },
            }
          : {}),
      })
    } else onDecide?.(p.actionId, decision)
  }
  const state = p.actionId ? actionState?.[p.actionId] : undefined
  const resolved = state === 'confirmed' || state === 'rejected' || state === 'expired'
  const busy = state === 'confirming'
  const disabled = readOnly || busy || !p.actionId || !onDecide || !!stale

  return (
    <section
      aria-label="Cần bạn xác nhận"
      className={cn(
        'w-full max-w-[420px] rounded-lg border-2 bg-surface p-5',
        resolved ? 'border-line' : 'border-agent shadow-agent-glow/40',
      )}
    >
      <header className="flex items-center gap-2.5">
        <span className="flex size-6 items-center justify-center rounded-full bg-agent">
          <ShieldCheck className="size-3.5" aria-hidden />
        </span>
        <span className="type-mono-label text-ink-secondary">Cần bạn xác nhận</span>
      </header>
      <h3 className="mt-3 type-h4">{p.title}</h3>
      {p.rows.length > 0 && (
        <dl className="mt-4 space-y-2 rounded-md bg-canvas p-4 text-sm">
          {p.rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
              <dt className="min-w-0 type-caption break-words text-ink-secondary">{r.label}</dt>
              <dd className={cn('shrink-0 text-right', r.strong ? 'type-h4' : 'type-body-m text-ink')}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-4">
        {resolved ? (
          <p
            className={cn(
              'flex items-center gap-2 type-body-m-strong',
              state === 'confirmed' ? 'text-success' : 'text-ink-secondary',
            )}
          >
            {state === 'confirmed' ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
            {state === 'confirmed'
              ? 'Đã đồng ý'
              : state === 'rejected'
                ? 'Đã từ chối'
                : 'Đề xuất đã hết hạn hoặc đã được xử lý'}
          </p>
        ) : (
          <>
            {p.form === 'BUYER' && (
              <fieldset className="mb-3 space-y-2 text-sm" disabled={disabled}>
                <legend className="mb-1 type-caption text-ink-secondary">Thông tin người nhận vé</legend>
                {(
                  [
                    ['full_name', 'Họ tên', 'name', 'text'],
                    ['email', 'Email', 'email', 'email'],
                    ['phone', 'Số điện thoại', 'tel', 'tel'],
                  ] as const
                ).map(([key, label, autoComplete, type]) => (
                  <label key={key} className="block">
                    {label}
                    <input
                      type={type}
                      autoComplete={autoComplete}
                      className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2"
                      value={buyer[key]}
                      onChange={(event) => setBuyer((cur) => ({ ...cur, [key]: event.target.value }))}
                    />
                    {buyer[key] !== '' && buyerError[key] && (
                      <span role="alert" className="mt-1 block type-caption text-danger">
                        {buyerError[key]}
                      </span>
                    )}
                  </label>
                ))}
              </fieldset>
            )}
            {p.confirmPhrase && (
              <label className="mb-3 block text-sm">
                Gõ lại <strong>{p.confirmPhrase}</strong> để xác nhận
                <input
                  className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2"
                  aria-label="Cụm xác nhận"
                  value={phrase}
                  disabled={disabled}
                  onChange={(event) => setPhrase(event.target.value)}
                />
              </label>
            )}
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                disabled={disabled || (!!p.confirmPhrase && phrase !== p.confirmPhrase) || buyerInvalid}
                onClick={() => decide('confirm')}
                className="h-auto rounded-pill bg-ink px-5 py-3 text-on-ink hover:bg-ink-raised"
              >
                {busy ? 'Đang xử lý…' : p.confirmLabel}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => decide('reject')}
                className="h-auto rounded-pill border-line bg-surface px-5 py-3"
              >
                {p.rejectLabel}
              </Button>
            </div>
            {stale && !readOnly && (
              <p className="mt-2 type-caption text-ink-secondary">
                Bạn đã đổi lựa chọn phía trên. Bấm “Cập nhật” để Vingo tính lại trước khi duyệt.
              </p>
            )}
            {readOnly && <p className="mt-2 type-caption text-ink-secondary">Đăng nhập để đồng ý.</p>}
            {state === 'failed' && (
              <p role="alert" className="mt-2 type-caption text-danger">
                Chưa xử lý được, bạn thử lại nhé.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}
