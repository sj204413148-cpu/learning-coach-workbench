import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '../../ui'
import { useAuthStore } from '../../stores/authStore'
import { getPublicSystemConfig } from '../../services/systemApi'
import { checkPasswordReset } from '../../services/authApi'
import { LoginPage } from './LoginPage'
import { ResetPasswordPage } from './ResetPasswordPage'

vi.mock('../../services/systemApi', () => ({ getPublicSystemConfig: vi.fn() }))
vi.mock('../../services/authApi', async importOriginal => {
  const actual = await importOriginal<typeof import('../../services/authApi')>()
  return { ...actual, checkPasswordReset: vi.fn() }
})

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.mocked(getPublicSystemConfig).mockResolvedValue({
    app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'open', first_user: false,
  })
  vi.mocked(checkPasswordReset).mockResolvedValue({ valid: true, username: 'learner' })
  useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: false })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  useAuthStore.setState({ user: null, isAuthenticated: false })
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
})

function wrap(element: React.ReactNode, entry = '/login') {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[entry]}>{element}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  )
}

async function render(element: React.ReactNode, entry = '/login') {
  await act(async () => root.render(wrap(element, entry)))
  for (let i = 0; i < 4; i++) {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)) })
  }
}

it('opens the registration tab while loading and waits for permission before showing the form', async () => {
  const config = { app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'open' as const }
  let finish!: (value: typeof config) => void
  vi.mocked(getPublicSystemConfig).mockReturnValueOnce(new Promise<typeof config>(resolve => { finish = resolve }))
  await render(<LoginPage />)
  expect(host.textContent).not.toContain('暂未开放注册')
  expect(host.textContent).not.toContain('无法获取注册状态')
  expect(host.textContent).not.toContain('注册一个')
  const tab = [...host.querySelectorAll('button')].find(b => b.textContent === '注册')
  await act(async () => tab!.click())
  expect(host.textContent).toContain('正在检查')
  expect(host.querySelector('form')).toBeNull()
  await act(async () => { finish(config) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
  expect(host.querySelector('input[name="email"]')).not.toBeNull()
})

it('retries transient failures and allows a manual retry without claiming registration is closed', async () => {
  vi.useFakeTimers()
  try {
    vi.mocked(getPublicSystemConfig).mockRejectedValue(new Error('offline'))
    await act(async () => root.render(wrap(<LoginPage />)))
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(getPublicSystemConfig).toHaveBeenCalledTimes(3)
    expect(host.textContent).not.toContain('暂未开放注册')
    expect(host.textContent).toContain('无法获取注册状态')
    expect(host.querySelector('button[type="submit"]')).not.toBeNull()
    vi.mocked(getPublicSystemConfig).mockResolvedValue({
      app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'open',
    })
    const retry = [...host.querySelectorAll('button')].find(b => b.textContent === '重试')
    await act(async () => retry!.click())
    await act(async () => { await vi.advanceTimersByTimeAsync(50) })
    expect(host.textContent).toContain('注册一个')
    expect(host.textContent).not.toContain('无法获取注册状态')
  } finally {
    vi.useRealTimers()
  }
})

it('does not treat missing registration settings as open or closed', async () => {
  vi.mocked(getPublicSystemConfig).mockResolvedValue({ app_name: '研习台', source_code_url: '', license: 'MIT' })
  await render(<LoginPage />)
  expect(host.textContent).toContain('无法获取注册状态')
  expect(host.textContent).not.toContain('暂未开放注册')
  expect(host.textContent).not.toContain('注册一个')
})

it('hides registration when closed and displays the self-hosted reset fallback', async () => {
  vi.mocked(getPublicSystemConfig).mockResolvedValue({
    app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'closed', first_user: false,
  })
  await render(<LoginPage />)
  expect(host.textContent?.match(/这个站点暂未开放注册/g)).toHaveLength(1)
  expect([...host.querySelectorAll('button')].some(b => b.textContent === '注册')).toBe(false)
  const forgot = [...host.querySelectorAll('button')].find(x => x.textContent?.includes('忘记密码？'))
  expect(forgot).toBeTruthy()
  await act(async () => forgot!.click())
  expect(host.textContent).toContain('python -m app.cli.accounts reset-link')
})

it('shows first admin onboarding even in closed mode', async () => {
  vi.mocked(getPublicSystemConfig).mockResolvedValue({
    app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'closed', first_user: true,
  })
  await render(<LoginPage />)
  const register = [...host.querySelectorAll('button')].find(x => x.textContent === '注册')
  expect(register).toBeTruthy()
  await act(async () => register!.click())
  expect(host.textContent).toContain('它会成为管理员')
})

it('fills invitation mode and displays the required invite field', async () => {
  vi.mocked(getPublicSystemConfig).mockResolvedValue({
    app_name: '研习台', source_code_url: '', license: 'MIT', registration_mode: 'invite', first_user: false,
  })
  await render(<LoginPage />, '/login?invite=ABCD-EFGH-JKMN')
  expect(host.querySelector('input[name="invite"]')).not.toBeNull()
  expect((host.querySelector('input[name="invite"]') as HTMLInputElement).value).toBe('ABCD-EFGH-JKMN')
})

it('removes reset token from browser history without losing the request token', async () => {
  window.history.replaceState(null, '', '/reset-password?token=very-long-and-secret-reset-code')
  await render(<ResetPasswordPage />, '/reset-password')
  expect(window.location.href).not.toContain('very-long-and-secret-reset-code')
  expect(vi.mocked(checkPasswordReset)).toHaveBeenCalledWith('very-long-and-secret-reset-code')
  expect(host.textContent).toContain('设置新密码')
})
