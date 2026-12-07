import { ref } from 'vue'
import { refreshStoreAccess } from '@/features/societe/lib/refreshAccess'
import { storesService } from '@/features/societe/services/storesService'
import { membersService } from '@/features/societe/services/membersService'
import { societeErrorMessage, storeFieldFor } from '@/features/societe/lib/errors'
import type { Store, StoreInput } from '@/features/societe/types/index'

export interface InviteFailure {
  username: string
  message: string
}

/**
 * Création d'un magasin puis invitation facultative de ses magasiniers (étape « Équipe »).
 * Une invitation a besoin de l'identifiant du magasin : elle part donc après la création.
 */
export function useCreateStore() {
  const isSaving = ref(false)
  const error = ref<string | null>(null)
  const fieldErrors = ref<Record<string, string>>({})
  const created = ref<Store | null>(null)
  const inviteFailures = ref<InviteFailure[]>([])

  async function create(input: StoreInput, usernames: string[] = []): Promise<Store | null> {
    isSaving.value = true
    error.value = null
    fieldErrors.value = {}
    inviteFailures.value = []
    try {
      const store = await storesService().createStore(input)
      created.value = store
      void refreshStoreAccess()
      for (const username of usernames) {
        try {
          await membersService().inviteMember({ username, role: 'STOREKEEPER', storeId: store.id })
        } catch (e) {
          inviteFailures.value.push({
            username,
            message: societeErrorMessage(e, 'L’invitation n’a pas pu être envoyée.'),
          })
        }
      }
      return store
    } catch (e) {
      const message = societeErrorMessage(e, 'Le magasin n’a pas pu être créé. Veuillez réessayer.')
      const field = storeFieldFor(e)
      if (field) fieldErrors.value = { [field]: message }
      else error.value = message
      return null
    } finally {
      isSaving.value = false
    }
  }

  return { isSaving, error, fieldErrors, created, inviteFailures, create }
}
