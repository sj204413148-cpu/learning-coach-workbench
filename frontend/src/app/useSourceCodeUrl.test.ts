import { expect, it } from 'vitest'
import { safeSourceCodeUrl } from './useSourceCodeUrl'

it('only renders source links when the deployment provides an http(s) URL', () => {
  expect(safeSourceCodeUrl('https://github.com/sj204413148-cpu/learning-coach-workbench')).toBe('https://github.com/sj204413148-cpu/learning-coach-workbench')
  expect(safeSourceCodeUrl('http://localhost:8000/source')).toBe('http://localhost:8000/source')
  expect(safeSourceCodeUrl('')).toBeNull()
  expect(safeSourceCodeUrl('javascript:alert(1)')).toBeNull()
  expect(safeSourceCodeUrl('//example.com/repository')).toBeNull()
  expect(safeSourceCodeUrl('/internal')).toBeNull()
})
