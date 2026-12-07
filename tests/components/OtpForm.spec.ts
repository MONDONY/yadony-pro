import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import OtpForm from '@/features/auth/components/OtpForm.vue'

const navigateToMock = vi.fn()
vi.stubGlobal('navigateTo', navigateToMock)

const confirmOtpMock = vi.fn()
const confirmEmailOtpMock = vi.fn()
vi.mock('@/features/auth/composables/useFirebaseAuth', () => ({
  useFirebaseAuth: () => ({
    confirmOtp: confirmOtpMock,
    confirmEmailOtp: confirmEmailOtpMock,
  }),
}))

const guichetLoad = vi.fn()
const guichetState = { hasStorekeeperAccess: false, loaded: true }
vi.mock('@/stores/guichet', () => ({
  useGuichetStore: () => ({
    load: guichetLoad,
    get hasStorekeeperAccess() { return guichetState.hasStorekeeperAccess },
    get loaded() { return guichetState.loaded },
  }),
}))

vi.mock('@/features/auth/components/OtpInput.vue', () => ({
  default: {
    name: 'OtpInput',
    template: '<div data-test="otp-input" />',
    emits: ['complete'],
    expose: ['reset'],
    setup() { return { reset: vi.fn() } },
  },
}))

describe('OtpForm', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    navigateToMock.mockClear()
    confirmOtpMock.mockClear()
    confirmEmailOtpMock.mockClear()
    guichetLoad.mockReset()
    guichetState.hasStorekeeperAccess = false
    guichetState.loaded = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the phone number passed as prop', () => {
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    expect(wrapper.text()).toContain('+33612345678')
  })

  it('shows countdown timer', () => {
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    expect(wrapper.text()).toMatch(/\d+s/)
  })

  it('calls confirmOtp when OtpInput emits complete', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: true })
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(confirmOtpMock).toHaveBeenCalledWith('123456')
  })

  it('calls confirmEmailOtp in email mode', async () => {
    confirmEmailOtpMock.mockResolvedValue({ isProAccount: true })
    const wrapper = mount(OtpForm, {
      props: { mode: 'email', email: 'user@example.com' },
    })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(confirmEmailOtpMock).toHaveBeenCalledWith('user@example.com', '123456')
    expect(confirmOtpMock).not.toHaveBeenCalled()
  })

  it('navigates to /cockpit after successful pro login', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: true })
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledWith('/cockpit')
  })

  it('navigates to /upgrade when user is not pro', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: false })
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '999999')
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledWith('/upgrade')
  })

  it('un magasinier non PRO arrive au guichet, jamais sur /upgrade', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: false })
    guichetState.hasStorekeeperAccess = true
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(guichetLoad).toHaveBeenCalled()
    expect(navigateToMock).toHaveBeenCalledWith('/guichet')
    expect(navigateToMock).not.toHaveBeenCalledWith('/upgrade')
  })

  it('un magasinier connecté par e-mail arrive aussi au guichet', async () => {
    confirmEmailOtpMock.mockResolvedValue({ isProAccount: false })
    guichetState.hasStorekeeperAccess = true
    const wrapper = mount(OtpForm, { props: { mode: 'email', email: 'm@example.com' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledWith('/guichet')
  })

  it('adhésions illisibles (5xx, réseau) : jamais /upgrade, un état « Réessayer » puis la suite', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: false })
    guichetState.loaded = false
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="access-retry"]').text()).toContain('Impossible de vérifier votre accès')
    // La relecture réussit : le magasinier arrive au guichet.
    guichetState.loaded = true
    guichetState.hasStorekeeperAccess = true
    await wrapper.get('[data-test="access-retry-btn"]').trigger('click')
    await flushPromises()
    expect(guichetLoad).toHaveBeenCalledTimes(2)
    expect(navigateToMock).toHaveBeenCalledWith('/guichet')
    expect(wrapper.find('[data-test="access-retry"]').exists()).toBe(false)
  })

  it('« Réessayer » : un seul essai à la fois', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: false })
    guichetState.loaded = false
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    let release!: () => void
    guichetLoad.mockReturnValueOnce(new Promise<void>((r) => { release = r }))
    await wrapper.get('[data-test="access-retry-btn"]').trigger('click')
    await wrapper.get('[data-test="access-retry-btn"]').trigger('click')
    expect(guichetLoad).toHaveBeenCalledTimes(2)
    release()
    await flushPromises()
  })

  it('un compte PRO va au cockpit sans consulter les adhésions', async () => {
    confirmOtpMock.mockResolvedValue({ isProAccount: true })
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '123456')
    await flushPromises()
    expect(guichetLoad).not.toHaveBeenCalled()
  })

  it('shows error message on confirmOtp failure', async () => {
    confirmOtpMock.mockRejectedValue(new Error('Code incorrect'))
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '000000')
    await flushPromises()
    expect(wrapper.text()).toContain('Code incorrect')
  })

  it("remplace l'erreur technique email OTP 400 par un message utilisateur", async () => {
    confirmEmailOtpMock.mockRejectedValue(new Error('[POST] "https://api.yadony.com/api/v1/auth/email-otp/verify": 400'))
    const wrapper = mount(OtpForm, { props: { mode: 'email', email: 'user@example.com' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '000000')
    await flushPromises()
    expect(wrapper.text()).toContain('Code incorrect ou expiré')
    expect(wrapper.text()).not.toContain('[POST]')
    expect(wrapper.text()).not.toContain('api.yadony.com')
  })

  it('emits resend when resend button clicked (countdown at 0)', async () => {
    vi.useFakeTimers()
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    vi.advanceTimersByTime(60000)
    await wrapper.vm.$nextTick()
    const btn = wrapper.find('[data-test="resend-btn"]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    expect(wrapper.emitted('resend')).toBeTruthy()
    vi.useRealTimers()
  })

  it('falls back to "Code incorrect" when error has no message', async () => {
    confirmOtpMock.mockRejectedValue(new Error(''))
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    await wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '000000')
    await flushPromises()
    expect(wrapper.text()).toContain('Code incorrect')
  })

  it('does not throw when otpInput ref is null on error', async () => {
    confirmOtpMock.mockRejectedValue(new Error('fail'))
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    // Set internal ref to null to test optional chaining (reset() should not crash)
    ;(wrapper.vm as unknown as { otpInput: null }).otpInput = null
    wrapper.findComponent({ name: 'OtpInput' }).vm.$emit('complete', '000000')
    // Wait for the rejected promise to settle
    await vi.runAllTimersAsync()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('fail')
  })

  it('decrements countdown on each tick', async () => {
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    expect((wrapper.vm as unknown as { countdown: number }).countdown).toBe(60)
    vi.advanceTimersByTime(1000)
    await wrapper.vm.$nextTick()
    expect((wrapper.vm as unknown as { countdown: number }).countdown).toBe(59)
  })

  it('stops timer and shows resend button when countdown reaches 0', async () => {
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    vi.advanceTimersByTime(60000)
    await wrapper.vm.$nextTick()
    expect((wrapper.vm as unknown as { countdown: number }).countdown).toBe(0)
    expect(wrapper.find('[data-test="resend-btn"]').exists()).toBe(true)
    // One more tick — should not go below 0, timer clears itself
    vi.advanceTimersByTime(1000)
    await wrapper.vm.$nextTick()
    expect((wrapper.vm as unknown as { countdown: number }).countdown).toBe(0)
  })

  it('clears timer on unmount', () => {
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval')
    const wrapper = mount(OtpForm, { props: { phone: '+33612345678' } })
    wrapper.unmount()
    expect(clearIntervalSpy).toHaveBeenCalled()
    clearIntervalSpy.mockRestore()
  })
})
