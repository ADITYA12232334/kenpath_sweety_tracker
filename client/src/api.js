export async function api(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api' + path, {
    method,
    signal,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 204) return
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: response.status })
  return data
}
