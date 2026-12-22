import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SortableHead from '@/components/SortableHead.vue'

const mountHead = (current: { sort: 'employee' | 'createdAt'; order: 'asc' | 'desc' }) =>
  mount(SortableHead, {
    props: { field: 'employee', label: 'Employee', current },
    attachTo: document.body,
  })

describe('SortableHead', () => {
  it('announces the direction only on the active column and asks to sort on click', async () => {
    const active = mountHead({ sort: 'employee', order: 'asc' })
    expect(active.find('th').attributes('aria-sort')).toBe('ascending')
    await active.find('button').trigger('click')
    expect(active.emitted('sort')).toEqual([['employee']])

    const inactive = mountHead({ sort: 'createdAt', order: 'desc' })
    expect(inactive.find('th').attributes('aria-sort')).toBeUndefined()
    active.unmount()
    inactive.unmount()
  })
})
