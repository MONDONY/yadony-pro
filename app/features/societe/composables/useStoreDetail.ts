import { computed, ref } from 'vue'
import { storesService } from '@/features/societe/services/storesService'
import { membersService } from '@/features/societe/services/membersService'
import { inviteLinksService } from '@/features/societe/services/inviteLinksService'
import { isLive } from '@/features/societe/lib/members'
import { problemCode, societeErrorMessage, storeFieldFor } from '@/features/societe/lib/errors'
import type { CompanyMember, InviteLink, Store, StoreInput } from '@/features/societe/types/index'

export interface ArchiveSummary {
  keepers: number
  /** Colis à recevoir et à livrer ; nul si le décompte n'a pas pu être lu. */
  parcels: number | null
}

/** Fiche d'un magasin : magasin, magasiniers, liens d'invitation, dernier passage, réglages et archivage. */
export function useStoreDetail(storeId: string) {
  const store = ref<Store | null>(null)
  const stores = ref<Store[]>([])
  const members = ref<CompanyMember[]>([])
  const links = ref<InviteLink[]>([])
  /** Dernier passage (date de la dernière étape) par lien d'équipe. */
  const lastPass = ref<Record<string, string | null>>({})
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const notFound = ref(false)
  const actionError = ref<string | null>(null)
  const busy = ref(false)
  const saveError = ref<string | null>(null)
  const saveFieldErrors = ref<Record<string, string>>({})
  const saved = ref(false)
  const archiveSummary = ref<ArchiveSummary | null>(null)
  const archiveError = ref<string | null>(null)
  const archived = ref(false)

  const keepers = computed(() =>
    members.value.filter(m => m.role === 'STOREKEEPER' && m.storeId === storeId && isLive(m.status)),
  )
  const otherStores = computed(() => stores.value.filter(s => s.id !== storeId))

  async function loadLastPass(): Promise<void> {
    const accepted = keepers.value.filter(m => m.status === 'ACCEPTED')
    const results = await Promise.allSettled(
      accepted.map(m => membersService().memberActivity(m.id, 0, 1)),
    )
    const next: Record<string, string | null> = {}
    accepted.forEach((m, i) => {
      const r = results[i]!
      next[m.id] = r.status === 'fulfilled' ? (r.value.content[0]?.scannedAt ?? null) : null
    })
    lastPass.value = next
  }

  async function refreshTeam(): Promise<void> {
    const [team, active] = await Promise.all([
      membersService().listMembers(),
      inviteLinksService().listInviteLinks().catch(() => [] as InviteLink[]),
    ])
    members.value = team
    links.value = active.filter(l => l.storeId === storeId)
    await loadLastPass()
  }

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = null
    notFound.value = false
    try {
      stores.value = await storesService().listStores()
      store.value = stores.value.find(s => s.id === storeId) ?? null
      if (!store.value) {
        notFound.value = true
        return
      }
      try {
        await refreshTeam()
      } catch {
        // L'équipe est un complément : la fiche reste utilisable sans elle.
        members.value = []
        links.value = []
        actionError.value = 'Impossible de charger l’équipe de ce magasin.'
      }
    } catch (e) {
      error.value = societeErrorMessage(e, 'Impossible de charger ce magasin. Veuillez réessayer.')
    } finally {
      isLoading.value = false
    }
  }

  /** Lance une action de la fiche : refus affiché, magasin disparu = retour à la liste, sinon équipe relue. */
  async function act(fn: () => Promise<unknown>, fallback: string): Promise<boolean> {
    busy.value = true
    actionError.value = null
    try {
      await fn()
    } catch (e) {
      if (problemCode(e) === 'store-not-found') notFound.value = true
      else actionError.value = societeErrorMessage(e, fallback)
      busy.value = false
      return false
    }
    try {
      await refreshTeam()
    } catch {
      actionError.value = 'Action faite, mais l’équipe n’a pas pu être rechargée.'
    }
    busy.value = false
    return true
  }

  const removeMember = (linkId: string) =>
    act(() => membersService().removeMember(linkId), 'Impossible de retirer cette personne.')
  const confirmMember = (linkId: string) =>
    act(() => membersService().confirmMember(linkId), 'Impossible de confirmer cette personne.')
  const rejectMember = (linkId: string) =>
    act(() => membersService().rejectMember(linkId), 'Impossible de refuser cette personne.')
  const changeMemberStore = (linkId: string, targetStoreId: string) =>
    act(() => membersService().changeMemberStore(linkId, targetStoreId), 'Impossible de changer le magasin.')
  const revokeLink = (linkId: string) =>
    act(() => inviteLinksService().revokeInviteLink(linkId), 'Impossible de révoquer ce lien.')

  async function save(input: StoreInput): Promise<boolean> {
    busy.value = true
    saveError.value = null
    saveFieldErrors.value = {}
    saved.value = false
    try {
      store.value = await storesService().updateStore(storeId, input)
      saved.value = true
      return true
    } catch (e) {
      if (problemCode(e) === 'store-not-found') {
        notFound.value = true
      } else {
        const message = societeErrorMessage(e, 'Les modifications n’ont pas pu être enregistrées.')
        const field = storeFieldFor(e)
        if (field) saveFieldErrors.value = { [field]: message }
        else saveError.value = message
      }
      return false
    } finally {
      busy.value = false
    }
  }

  /** Prépare la confirmation d'archivage : combien de magasiniers et de colis sont concernés. */
  async function askArchive(): Promise<void> {
    archiveError.value = null
    let parcels: number | null = null
    try {
      const [toReceive, toDeliver] = await Promise.all([
        storesService().listStoreParcels(storeId, { tab: 'TO_RECEIVE', page: 0, size: 1 }),
        storesService().listStoreParcels(storeId, { tab: 'TO_DELIVER', page: 0, size: 1 }),
      ])
      parcels = toReceive.totalElements + toDeliver.totalElements
    } catch {
      parcels = null
    }
    archiveSummary.value = { keepers: keepers.value.length, parcels }
  }

  function cancelArchive(): void {
    archiveSummary.value = null
    archiveError.value = null
  }

  async function archive(): Promise<boolean> {
    busy.value = true
    archiveError.value = null
    try {
      await storesService().archiveStore(storeId)
      archived.value = true
      archiveSummary.value = null
      return true
    } catch (e) {
      // 409 store-in-use : le magasin sert à un trajet non terminé, la fiche reste ouverte avec ce message.
      if (problemCode(e) === 'store-not-found') notFound.value = true
      else archiveError.value = societeErrorMessage(e, 'Le magasin n’a pas pu être archivé.')
      return false
    } finally {
      busy.value = false
    }
  }

  return {
    store, stores, otherStores, members, keepers, links, lastPass,
    isLoading, error, notFound, actionError, busy,
    saveError, saveFieldErrors, saved,
    archiveSummary, archiveError, archived,
    load, refreshTeam, removeMember, confirmMember, rejectMember, changeMemberStore, revokeLink,
    save, askArchive, cancelArchive, archive,
  }
}
