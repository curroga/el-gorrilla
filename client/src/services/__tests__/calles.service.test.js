import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateCallesFavoritasService, deleteCallesFavoritasService } from '@/services/calles.service'
import service from '@/services/config.service'

vi.mock('@/services/config.service', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}))

// The server exposes POST and DELETE /api/calle/favoritos/:calleId
// (el-gorrilla-server routes/calle.routes.js); the services must call exactly those.
describe('calles.service favoritos', () => {
  beforeEach(() => vi.clearAllMocks())

  it('adds a favourite with POST /calle/favoritos/:calleId', async () => {
    service.post.mockResolvedValue({ data: { message: 'Calle añadida a favoritos' } })

    const res = await updateCallesFavoritasService('calle123')

    expect(service.post).toHaveBeenCalledWith('/calle/favoritos/calle123')
    expect(service.post).toHaveBeenCalledTimes(1)
    expect(service.patch).not.toHaveBeenCalled()
    expect(res.data).toEqual({ message: 'Calle añadida a favoritos' })
  })

  it('removes a favourite with DELETE /calle/favoritos/:calleId', async () => {
    service.delete.mockResolvedValue({ data: { message: 'Calle eliminada de favoritos' } })

    const res = await deleteCallesFavoritasService('calle123')

    expect(service.delete).toHaveBeenCalledWith('/calle/favoritos/calle123')
    expect(service.delete).toHaveBeenCalledTimes(1)
    expect(service.patch).not.toHaveBeenCalled()
    expect(res.data).toEqual({ message: 'Calle eliminada de favoritos' })
  })
})
