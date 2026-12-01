const MAX_URL_LENGTH = 4096

export function normalizeScanUrl(value) {
  const trimmedUrl = String(value ?? '').trim()
  if (!trimmedUrl) {
    return { url: null, error: 'Enter a URL to scan.' }
  }
  if (trimmedUrl.length > MAX_URL_LENGTH) {
    return { url: null, error: 'URLs must be 4096 characters or fewer.' }
  }

  const schemeMatch = trimmedUrl.match(/^([a-z][a-z\d+.-]*):\/\//i)
  if (schemeMatch && !/^https?$/i.test(schemeMatch[1])) {
    return { url: null, error: 'Use an HTTP or HTTPS URL, or enter a domain such as example.com.' }
  }

  const url = schemeMatch
    ? trimmedUrl
    : `http://${trimmedUrl.replace(/^\/+/, '')}`
  if (url.length > MAX_URL_LENGTH) {
    return { url: null, error: 'URLs must be 4096 characters or fewer.' }
  }

  let parsedUrl
  try {
    parsedUrl = new URL(url)
  } catch (error) {
    if (error instanceof TypeError) {
      return { url: null, error: 'Enter a valid URL, such as spoke.com/path or http://spoke.com/path.' }
    }
    throw error
  }

  const hostname = parsedUrl.hostname.replace(/\.$/, '')
  if (
    !['http:', 'https:'].includes(parsedUrl.protocol)
    || !hostname.includes('.')
    || hostname.split('.').some((label) => !label)
  ) {
    return { url: null, error: 'Enter a domain that includes a dot, such as example.com.' }
  }

  return { url, error: '' }
}
