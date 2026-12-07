import { useApi } from '@/composables/useApi'
import type {
  CompanyMember,
  InviteMemberInput,
  MemberActivity,
  Page,
} from '@/features/societe/types/index'

export function membersService() {
  const api = useApi()

  return {
    listMembers: (): Promise<CompanyMember[]> => api<CompanyMember[]>('/company/members'),

    inviteMember: (input: InviteMemberInput): Promise<CompanyMember> =>
      api<CompanyMember>('/company/members', {
        method: 'POST',
        body: {
          username: input.username,
          role: input.role,
          storeId: input.storeId ?? null,
        },
      }),

    changeMemberStore: (linkId: string, storeId: string): Promise<CompanyMember> =>
      api<CompanyMember>(`/company/members/${linkId}/store`, {
        method: 'PUT',
        body: { storeId },
      }),

    memberActivity: (linkId: string, page = 0, size = 20): Promise<Page<MemberActivity>> =>
      api<Page<MemberActivity>>(`/company/members/${linkId}/activity`, {
        query: { page, size },
      }),

    confirmMember: (linkId: string): Promise<void> =>
      api<void>(`/company/members/${linkId}/confirm`, { method: 'POST' }),

    rejectMember: (linkId: string): Promise<void> =>
      api<void>(`/company/members/${linkId}/reject`, { method: 'POST' }),

    removeMember: (linkId: string): Promise<void> =>
      api<void>(`/company/members/${linkId}`, { method: 'DELETE' }),
  }
}
