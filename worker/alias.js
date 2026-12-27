const bytes = text => new TextEncoder().encode(text)

export const alias = async (secret, user) => {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(user)))].map(byte => byte.toString(16).padStart(2, '0')).join('')
}
