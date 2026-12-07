import { computed, ref } from 'vue'
import { storesService } from '@/features/societe/services/storesService'
import { membersService } from '@/features/societe/services/membersService'
import { inviteLinksService } from '@/features/societe/services/inviteLinksService'
import { STORE_GONE, problemCode, societeErrorMessage } from '@/features/societe/lib/errors'
import type { CompanyMember, InviteLink, Store } from '@/features/societe/types/index'

export type TeamTab = 'travelers' | 'storekeepers' | 'invitations'

/** Équipe de la société : voyageurs, magasiniers et invitations en attente (page /societe/equipe). */
export function useTeam() {
  const members = ref<CompanyMember[]>([])
  const stores = ref<Store[]>([])
  const links = ref<InviteLink[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const busy = ref(false)

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const [team, list, active] = await Promise.all([
        membersService().listMembers(),
        storesService().listStores().catch(() => [] as Store[]),
        inviteLinksService().listInviteLinks().catch(() => [] as InviteLink[]),
      ])
      members.value = team
      stores.value = list
      links.value = active
    } catch (e) {
      error.value = societeErrorMessage(e, 'Impossible de charger l’équipe. Veuillez réessayer.')
    } finally {
      isLoading.value = false
    }
  }

  const travelers = computed(() => members.value.filter(m => m.role === 'TRAVELER'))
  const storekeepers = computed(() => members.value.filter(m => m.role === 'STOREKEEPER'))
  const pendingMembers = computed(() =>
    members.value.filter(m => m.status === 'INVITED' || m.status === 'PENDING_CONFIRMATION'),
  )

  const counts = computed<Record<TeamTab, number>>(() => ({
    travelers: travelers.value.length,
    storekeepers: storekeepers.value.length,
    invitations: pendingMembers.value.length + links.value.length,
  }))

  /** Bloc « À régler » : ce qui attend une réponse ou une décision de la société. */
  const todo = computed(() => ({
    unanswered: members.value.filter(m => m.status === 'INVITED').length,
    toConfirm: members.value.filter(m => m.status === 'PENDING_CONFIRMATION').length,
    unusedLinks: links.value.length,
  }))

  async function act(fn: () => Promise<unknown>, fallback: string, overrides: Record<string, string> = {}): Promise<boolean> {
    busy.value = true
    actionError.value = null
    try {
      await fn()
      await load()
      return true
    } catch (e) {
      const code = problemCode(e)
      actionError.value = (code && overrides[code]) || societeErrorMessage(e, fallback)
      return false
    } finally {
      busy.value = false
    }
  }

  const removeMember = (id: string) => act(() => membersService().removeMember(id), 'Impossible de retirer cette personne.')
  const confirmMember = (id: string) => act(() => membersService().confirmMember(id), 'Impossible de confirmer cette personne.')
  const rejectMember = (id: string) => act(() => membersService().rejectMember(id), 'Impossible de refuser cette personne.')
  async function changeMemberStore(id: string, storeId: string): Promise<boolean> {
    // 404 store-not-found : c'est le magasin cible qui a disparu, pas une page de l'équipe.
    const ok = await act(
      () => membersService().changeMemberStore(id, storeId),
      'Impossible de changer le magasin.',
      { 'store-not-found': STORE_GONE },
    )
    if (!ok) await storesService().listStores().then((list) => { stores.value = list }).catch(() => {})
    return ok
  }
  const revokeLink = (id: string) => act(() => inviteLinksService().revokeInviteLink(id), 'Impossible de révoquer ce lien.')

  return {
    members, stores, links, isLoading, error, actionError, busy,
    travelers, storekeepers, pendingMembers, counts, todo,
    load, removeMember, confirmMember, rejectMember, changeMemberStore, revokeLink,
  }
}
