import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import App from '../App'
import { queryClient } from './queryClient'
import { getPublicSystemConfig } from '../services/systemApi'

vi.mock('../services/systemApi', async importOriginal => ({
  ...await importOriginal<typeof import('../services/systemApi')>(),
  getPublicSystemConfig: vi.fn(),
}))

it('keeps public config alive on a direct guest /login reload while clearing private data', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  window.history.replaceState(null, '', '/login')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const config = { app_name: '研习台', source_code_url: 'https://github.com/', license: 'MIT', registration_mode: 'open' as const }
  let finish!: (value: typeof config) => void
  vi.mocked(getPublicSystemConfig).mockReturnValue(new Promise<typeof config>(resolve => { finish = resolve }))
  queryClient.setQueryData(['system', 'onboarding'], { private: true })
  try {
    await act(async () => root.render(<App />))
    expect(queryClient.getQueryData(['system', 'onboarding'])).toBeUndefined()
    expect(getPublicSystemConfig).toHaveBeenCalled()
    await act(async () => { finish(config) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
    expect(host.textContent).toContain('源代码')
    const register = [...host.querySelectorAll('button')].find(b => b.textContent === '注册')
    expect(register).toBeTruthy()
    await act(async () => register!.click())
    expect(host.querySelector('input[name="email"]')).not.toBeNull()
  } finally {
    act(() => root.unmount())
    queryClient.clear()
    host.remove()
    window.history.replaceState(null, '', '/')
    vi.unstubAllGlobals()
  }
})
