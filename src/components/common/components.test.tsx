import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Button, Chip, EmptyState, PageHeader, SegmentedControl } from '.'

describe('Button', () => {
  it('calls onClick and is disabled while loading', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledOnce()

    rerender(
      <Button onClick={onClick} loading>
        Save
      </Button>,
    )
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('Chip', () => {
  it('exposes its pressed state', () => {
    render(<Chip selected>Tops</Chip>)
    expect(screen.getByRole('button', { name: 'Tops' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('SegmentedControl', () => {
  it('reports the chosen option', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        label="Theme"
        value="light"
        onChange={onChange}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    await userEvent.click(screen.getByText('Dark'))
    expect(onChange).toHaveBeenCalledWith('dark')
  })
})

describe('PageHeader', () => {
  it('renders the title with its count', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Wardrobe" count={42} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wardrobe42')
  })
})

describe('EmptyState', () => {
  it('renders title, description and action', () => {
    render(<EmptyState title="Nothing here" description="Add something" action={<button>Add</button>} />)
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument()
    expect(screen.getByText('Add something')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })
})
