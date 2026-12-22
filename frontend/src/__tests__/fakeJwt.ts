import { Role } from '@/types/api'

const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** An unsigned token with the claims the backend puts in a real one (the browser never verifies the signature). */
export function fakeJwt(role: Role = Role.REQUESTER, claims: Record<string, unknown> = {}): string {
  const payload = {
    sub: 'u-1',
    email: role === Role.VALIDATOR ? 'claire@example.com' : 'alice@example.com',
    name: role === Role.VALIDATOR ? 'Claire Validator' : 'Alice Requester',
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  }
  return `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(payload)}.signature`
}

export const userFor = (role: Role) => ({
  id: 'u-1',
  email: role === Role.VALIDATOR ? 'claire@example.com' : 'alice@example.com',
  fullName: role === Role.VALIDATOR ? 'Claire Validator' : 'Alice Requester',
  role,
  annualAllowance: 25,
})
