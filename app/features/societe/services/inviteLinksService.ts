import { useApi } from '@/composables/useApi'
import type {
  CreateInviteLinkInput,
  CreatedInviteLink,
  InviteLink,
} from '@/features/societe/types/index'

export function inviteLinksService() {
  const api = useApi()

  return {
    createInviteLink: (input: CreateInviteLinkInput): Promise<CreatedInviteLink> =>
      api<CreatedInviteLink>('/company/invite-links', {
        method: 'POST',
        body: { role: input.role, storeId: input.storeId ?? null },
      }),

    listInviteLinks: (): Promise<InviteLink[]> => api<InviteLink[]>('/company/invite-links'),

    revokeInviteLink: (linkId: string): Promise<void> =>
      api<void>(`/company/invite-links/${linkId}/revoke`, { method: 'POST' }),
  }
}
