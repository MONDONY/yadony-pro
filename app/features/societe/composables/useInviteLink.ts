import { ref } from 'vue'
import { inviteLinksService } from '@/features/societe/services/inviteLinksService'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import type { CreatedInviteLink, MemberRole } from '@/features/societe/types/index'

/**
 * Création d'un lien d'invitation. Le back ne renvoie l'URL (avec son jeton) qu'à la création :
 * on la garde ici pour la copier ou l'envoyer par WhatsApp, elle ne se relit plus ensuite.
 */
export function useInviteLink() {
  const created = ref<CreatedInviteLink | null>(null)
  const isCreating = ref(false)
  const error = ref<string | null>(null)
  const copied = ref(false)

  async function create(role: MemberRole, storeId?: string | null): Promise<CreatedInviteLink | null> {
    isCreating.value = true
    error.value = null
    copied.value = false
    try {
      created.value = await inviteLinksService().createInviteLink({ role, storeId })
      return created.value
    } catch (e) {
      // Un lien déjà créé reste affiché : il ne se relit pas, un échec ne doit pas le faire disparaître.
      error.value = societeErrorMessage(e, 'Le lien n’a pas pu être créé. Veuillez réessayer.')
      return null
    } finally {
      isCreating.value = false
    }
  }

  async function copy(): Promise<boolean> {
    if (!created.value) return false
    try {
      await navigator.clipboard.writeText(created.value.url)
      copied.value = true
      return true
    } catch {
      error.value = 'Copie impossible : sélectionnez le lien et copiez-le à la main.'
      return false
    }
  }

  function reset() {
    created.value = null
    error.value = null
    copied.value = false
  }

  return { created, isCreating, error, copied, create, copy, reset }
}
