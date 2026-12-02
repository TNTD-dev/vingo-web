import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import type { Venue } from '@/api/generated/model'
import { deleteVenue } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { ConfirmDialog } from '@/design/admin/AdminUi'

/** Nút xóa sân đặt cuối thẻ Thông tin cấu hình; bấm là hiện hộp xác nhận. */
export function VenueActions({ venue }: { venue: Venue }) {
  const [open, setOpen] = useState(false)
  const client = useQueryClient(),
    navigate = useNavigate()
  const remove = useMutation({
    mutationFn: () => deleteVenue(venue.id!),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['admin-venue-directory'] })
      navigate('/admin/venues')
      toast.success('Đã xóa sân')
    },
  })
  return (
    <>
      <button
        type="button"
        className="venue-delete-trigger"
        onClick={() => {
          remove.reset()
          setOpen(true)
        }}
      >
        <Trash2 size={16} aria-hidden />
        Xóa sân
      </button>
      {open && (
        <ConfirmDialog
          open
          title="Xóa sân?"
          description="Chỉ xóa được sân chưa được sử dụng. Dữ liệu đã xóa không thể khôi phục."
          requireReason={false}
          pending={remove.isPending}
          error={remove.error}
          onClose={() => setOpen(false)}
          onConfirm={() => remove.mutate()}
        />
      )}
    </>
  )
}
