import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StoreForm from '@/features/societe/components/StoreForm.vue'
import type { Store } from '@/features/societe/types/index'

// Autocomplétion d'adresse remplacée par un bouton qui « choisit » Lyon.
const GooglePlacesInput = {
  name: 'GooglePlacesInput',
  props: ['modelValue', 'error', 'label', 'placeholder'],
  emits: ['update:modelValue'],
  template: `<div>
    <button type="button" data-test="pick-place" @click="$emit('update:modelValue', { placeId: 'p', label: '12 rue Garibaldi, 69003 Lyon, France', lat: 45.76, lng: 4.85 })">pick</button>
    <button type="button" data-test="pick-geneva" @click="$emit('update:modelValue', { placeId: 'g', label: 'Rue du Rhône 1, 1204 Genève, Suisse', lat: 46.2, lng: 6.15, city: 'Genève', country: 'CH' })">geneva</button>
    <button type="button" data-test="pick-pluscode" @click="$emit('update:modelValue', { placeId: 'd', label: 'XQ5G+2F Dakar, Sénégal', lat: 14.7, lng: -17.4 })">dakar</button>
    <button type="button" data-test="pick-unknown" @click="$emit('update:modelValue', { placeId: 'u', label: 'Rue 12, Quelque part', lat: 1, lng: 2 })">unknown</button>
    <button type="button" data-test="clear-place" @click="$emit('update:modelValue', null)">clear</button>
    <span data-test="place-error">{{ error }}</span>
  </div>`,
}
const global = { stubs: { GooglePlacesInput } }

const store: Store = {
  id: 's1', name: 'Belleville', addressLabel: '12 rue de Belleville, Paris', city: 'Paris', country: 'FR',
  lat: 48.87, lng: 2.38, phoneE164: '+33612345678', timezone: 'Europe/Paris',
  openingHours: { monday: [{ open: '10:00', close: '18:00' }] },
  status: 'ACTIVE', openNow: false, nextChangeLabel: null,
}

async function fillStep1(w: ReturnType<typeof mount>) {
  await w.get('[data-test="store-name"]').setValue('Boutique Part-Dieu')
  await w.get('[data-test="pick-place"]').trigger('click')
}

describe('StoreForm : création en 3 étapes', () => {
  it('démarre à l’étape « Le lieu » et refuse de continuer sans les champs requis', async () => {
    const w = mount(StoreForm, { global })
    expect(w.find('[data-test="step-place"]').exists()).toBe(true)
    await w.get('[data-test="store-next"]').trigger('submit')
    await w.get('form').trigger('submit')
    expect(w.find('[data-test="step-hours"]').exists()).toBe(false)
    expect(w.text()).toContain('Donnez un nom au magasin.')
    expect(w.get('[data-test="place-error"]').text()).toBe('Choisissez l’adresse dans la liste.')
    expect(w.text()).toContain('Choisissez le pays.')
  })

  it('choisir une adresse déduit la ville, le pays et le fuseau (modifiables)', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    expect((w.get('[data-test="store-city"]').element as HTMLInputElement).value).toBe('Lyon')
    expect((w.get('[data-test="store-country"]').element as HTMLSelectElement).value).toBe('FR')
    await w.get('[data-test="store-country"]').setValue('SN')
    await w.get('form').trigger('submit')
    expect(w.find('[data-test="step-hours"]').exists()).toBe(true)
    expect((w.get('[data-test="store-timezone"]').element as HTMLSelectElement).value).toBe('Africa/Dakar')
  })

  it('ville et pays du back (Genève, Suisse) : pays absent de l’ancienne liste fermée, fuseau Europe/Zurich', async () => {
    const w = mount(StoreForm, { global })
    await w.get('[data-test="pick-geneva"]').trigger('click')
    expect((w.get('[data-test="store-city"]').element as HTMLInputElement).value).toBe('Genève')
    expect((w.get('[data-test="store-country"]').element as HTMLSelectElement).value).toBe('CH')
    expect(w.get('[data-test="store-country"]').text()).toContain('Suisse')
    await w.get('[data-test="store-name"]').setValue('Boutique Genève')
    await w.get('form').trigger('submit')
    expect((w.get('[data-test="store-timezone"]').element as HTMLSelectElement).value).toBe('Europe/Zurich')
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')![0]![0]).toMatchObject({ city: 'Genève', country: 'CH', timezone: 'Europe/Zurich' })
  })

  it('code Plus « XQ5G+2F Dakar » : repli sur le libellé, ville sans le code', async () => {
    const w = mount(StoreForm, { global })
    await w.get('[data-test="pick-pluscode"]').trigger('click')
    expect((w.get('[data-test="store-city"]').element as HTMLInputElement).value).toBe('Dakar')
    expect((w.get('[data-test="store-country"]').element as HTMLSelectElement).value).toBe('SN')
  })

  it('pays introuvable : pays et fuseau vidés, jamais ceux du choix précédent', async () => {
    const w = mount(StoreForm, { global })
    await w.get('[data-test="pick-place"]').trigger('click') // Lyon, FR
    expect((w.get('[data-test="store-country"]').element as HTMLSelectElement).value).toBe('FR')
    await w.get('[data-test="pick-unknown"]').trigger('click')
    expect((w.get('[data-test="store-country"]').element as HTMLSelectElement).value).toBe('')
    expect((w.get('[data-test="store-city"]').element as HTMLInputElement).value).toBe('Quelque part')
    await w.get('[data-test="store-name"]').setValue('X')
    await w.get('form').trigger('submit')
    expect(w.text()).toContain('Choisissez le pays.')
    expect(w.find('[data-test="step-hours"]').exists()).toBe(false)
  })

  it('changer le pays à la main met le fuseau du pays, ou le vide s’il y en a plusieurs', async () => {
    const w = mount(StoreForm, { global })
    await w.get('[data-test="pick-place"]').trigger('click')
    await w.get('[data-test="store-country"]').setValue('US')
    await w.get('[data-test="store-name"]').setValue('X')
    await w.get('form').trigger('submit')
    expect((w.get('[data-test="store-timezone"]').element as HTMLSelectElement).value).toBe('')
  })

  it('retirer l’adresse la rend de nouveau obligatoire', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('[data-test="clear-place"]').trigger('click')
    await w.get('form').trigger('submit')
    expect(w.find('[data-test="step-hours"]').exists()).toBe(false)
  })

  it('horaires invalides : refusés avant l’appel, message sur la ligne du jour', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('form').trigger('submit')
    await w.get('[data-test="hours-monday-0-open"]').setValue('19:00')
    await w.get('form').trigger('submit')
    expect(w.find('[data-test="step-team"]').exists()).toBe(false)
    expect(w.get('[data-test="hours-error-monday"]').text()).toContain('après l’ouverture')
    expect(w.emitted('submit')).toBeUndefined()
  })

  it('téléphone mal formé refusé avant l’appel', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('form').trigger('submit')
    await w.get('[data-test="store-phone"]').setValue('0612345678')
    await w.get('form').trigger('submit')
    expect(w.text()).toContain('format international')
    expect(w.find('[data-test="step-team"]').exists()).toBe(false)
  })

  it('parcours complet : étapes, retour, pseudos, émission du magasin et des pseudos', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('[data-test="store-complement"]').setValue('Porte B')
    await w.get('form').trigger('submit') // -> horaires
    await w.get('[data-test="store-phone"]').setValue('+33412345678')
    await w.get('[data-test="store-back"]').trigger('click')
    expect(w.find('[data-test="step-place"]').exists()).toBe(true)
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit') // -> équipe
    expect(w.find('[data-test="step-team"]').exists()).toBe(true)

    await w.get('[data-test="team-username"]').setValue('@awa')
    await w.get('[data-test="team-add"]').trigger('click')
    await w.get('[data-test="team-username"]').setValue('awa') // doublon ignoré
    await w.get('[data-test="team-add"]').trigger('click')
    await w.get('[data-test="team-username"]').setValue('  ')
    await w.get('[data-test="team-add"]').trigger('click')
    await w.get('[data-test="team-username"]').setValue('moussa')
    await w.get('[data-test="team-username"]').trigger('keydown', { key: 'Enter' })
    expect(w.get('[data-test="team-list"]').text()).toContain('@awa')
    expect(w.get('[data-test="team-list"]').text()).toContain('@moussa')
    await w.get('[data-test="team-list"] button').trigger('click') // retire awa
    expect(w.get('[data-test="team-list"]').text()).not.toContain('@awa')

    await w.get('form').trigger('submit')
    const [input, usernames] = w.emitted('submit')![0] as [Record<string, unknown>, string[]]
    expect(input).toMatchObject({
      name: 'Boutique Part-Dieu',
      addressLabel: '12 rue Garibaldi, 69003 Lyon, France (Porte B)',
      city: 'Lyon',
      country: 'FR',
      lat: 45.76,
      lng: 4.85,
      phoneE164: '+33412345678',
      timezone: 'Europe/Paris',
    })
    expect((input.openingHours as Record<string, unknown[]>).sunday).toEqual([])
    expect(usernames).toEqual(['moussa'])
  })

  it('téléphone vide : envoyé nul', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    expect((w.emitted('submit')![0] as [Record<string, unknown>])[0].phoneE164).toBeNull()
  })

  it('un refus du back sur le téléphone ramène à l’étape Horaires et s’affiche sur le champ', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit') // équipe
    await w.setProps({ fieldErrors: { phone: 'Numéro invalide : utilisez le format international.' } })
    expect(w.find('[data-test="step-hours"]').exists()).toBe(true)
    expect(w.text()).toContain('Numéro invalide')
  })

  it('un refus du back sur les horaires s’affiche sous l’éditeur', async () => {
    const w = mount(StoreForm, { global, props: { fieldErrors: { hours: 'Les horaires sont invalides : vérifiez chaque jour.' } } })
    await fillStep1(w)
    await w.get('form').trigger('submit')
    expect(w.get('[data-test="hours-server-error"]').text()).toContain('horaires sont invalides')
  })

  it('une erreur générale et l’état d’enregistrement sont affichés', async () => {
    const w = mount(StoreForm, { global, props: { error: 'Trop de magasins.', isSaving: false } })
    expect(w.get('[data-test="store-error"]').text()).toBe('Trop de magasins.')
    await fillStep1(w)
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    await w.setProps({ isSaving: true })
    expect(w.get('[data-test="store-create"]').text()).toBe('Création…')
    expect(w.get('[data-test="store-create"]').attributes('disabled')).toBeDefined()
  })

  it('l’aperçu suit la saisie', async () => {
    const w = mount(StoreForm, { global })
    await fillStep1(w)
    expect(w.get('[data-test="preview-name"]').text()).toBe('Boutique Part-Dieu')
    expect(w.get('[data-test="preview-city"]').text()).toBe('Lyon')
    expect(w.get('[data-test="preview-address"]').text()).toContain('Garibaldi')
  })
})

describe('StoreForm : modification', () => {
  it('préremplit tout et enregistre en une page', async () => {
    const w = mount(StoreForm, { global, props: { mode: 'edit', store } })
    expect(w.find('[data-test="store-steps"]').exists()).toBe(false)
    expect((w.get('[data-test="store-name"]').element as HTMLInputElement).value).toBe('Belleville')
    expect((w.get('[data-test="store-phone"]').element as HTMLInputElement).value).toBe('+33612345678')
    expect(w.find('[data-test="step-hours"]').exists()).toBe(true)
    expect(w.find('[data-test="step-team"]').exists()).toBe(false)

    await w.get('[data-test="store-name"]').setValue('Belleville 2')
    await w.get('form').trigger('submit')
    const [input, usernames] = w.emitted('submit')![0] as [Record<string, unknown>, string[]]
    expect(input).toMatchObject({
      name: 'Belleville 2',
      addressLabel: '12 rue de Belleville, Paris',
      lat: 48.87,
      lng: 2.38,
      timezone: 'Europe/Paris',
    })
    expect(usernames).toEqual([])
  })

  it('un fuseau hors liste reste sélectionnable', () => {
    const w = mount(StoreForm, { global, props: { mode: 'edit', store: { ...store, timezone: 'America/Montreal' } } })
    expect((w.get('[data-test="store-timezone"]').element as HTMLSelectElement).value).toBe('America/Montreal')
  })

  it('le complément d’adresse déjà enregistré n’est pas ajouté une seconde fois', async () => {
    const w = mount(StoreForm, {
      global,
      props: { mode: 'edit', store: { ...store, addressLabel: '12 rue de Belleville, Paris (Porte B)' } },
    })
    expect((w.get('[data-test="store-complement"]').element as HTMLInputElement).value).toBe('Porte B')
    await w.get('form').trigger('submit')
    expect((w.emitted('submit')![0] as [Record<string, unknown>])[0].addressLabel).toBe('12 rue de Belleville, Paris (Porte B)')
    await w.get('[data-test="store-complement"]').setValue('Porte C')
    await w.get('form').trigger('submit')
    expect((w.emitted('submit')![1] as [Record<string, unknown>])[0].addressLabel).toBe('12 rue de Belleville, Paris (Porte C)')
  })

  it('un magasin existant dont le pays n’est pas listé affiche son pays', () => {
    const w = mount(StoreForm, { global, props: { mode: 'edit', store: { ...store, country: 'QQ' } } })
    const select = w.get('[data-test="store-country"]')
    expect((select.element as HTMLSelectElement).value).toBe('QQ')
    expect(select.text()).toContain('QQ')
  })

  it('refuse l’enregistrement d’un nom vidé', async () => {
    const w = mount(StoreForm, { global, props: { mode: 'edit', store } })
    await w.get('[data-test="store-name"]').setValue('')
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')).toBeUndefined()
    expect(w.text()).toContain('Donnez un nom au magasin.')
  })

  it('bouton en cours d’enregistrement', () => {
    const w = mount(StoreForm, { global, props: { mode: 'edit', store, isSaving: true } })
    expect(w.get('[data-test="store-save"]').text()).toBe('Enregistrement…')
  })
})
