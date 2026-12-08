import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { BottomNav } from './BottomNav'

describe('BottomNav', () => {
  it('renders the five primary sections in order', () => {
    render(
      <MemoryRouter>
        <BottomNav />
      </MemoryRouter>,
    )
    const links = screen.getAllByRole('link').map((a) => a.textContent)
    expect(links).toEqual(['Home', 'Wardrobe', 'Outfits', 'Discover', 'Calendar'])
  })

  it('marks only the current section active, including nested routes', () => {
    render(
      <MemoryRouter initialEntries={['/wardrobe/123']}>
        <BottomNav />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Wardrobe' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })
})
