import { useCompanyStore } from '@/stores/company'

// Garde des pages /societe/* : sans société (drapeau éteint ou compte non société),
// la page n'existe pas pour ce compte, on renvoie au cockpit sans message.
export default defineNuxtRouteMiddleware(async () => {
  if (import.meta.server) return
  const company = useCompanyStore()
  await company.probe()
  if (!company.isCompany) {
    return navigateTo('/cockpit')
  }
})
