/** "Alice Martin" → "AM". */
export function initials(fullName: string | null | undefined): string {
  return (fullName ?? '?')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/** "Alice Martin" → "Alice". */
export const firstName = (fullName: string | null | undefined) => (fullName ?? '').split(' ')[0] ?? ''
