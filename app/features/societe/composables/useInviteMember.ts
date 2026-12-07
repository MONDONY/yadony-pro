import { ref } from 'vue'
import { membersService } from '@/features/societe/services/membersService'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import type { InviteMemberInput } from '@/features/societe/types/index'

/** Invitation par pseudo : le refus du back (pseudo inconnu, déjà membre…) s'affiche sous le champ. */
export function useInviteMember() {
  const isSending = ref(false)
  const error = ref<string | null>(null)

  async function invite(input: InviteMemberInput): Promise<boolean> {
    isSending.value = true
    error.value = null
    try {
      await membersService().inviteMember(input)
      return true
    } catch (e) {
      error.value = societeErrorMessage(e, 'L’invitation n’a pas pu être envoyée. Veuillez réessayer.')
      return false
    } finally {
      isSending.value = false
    }
  }

  return { isSending, error, invite }
}
