export const apiConfig = Object.freeze({
  apiUrl: 'https://satisapi.intothepro.com/api',
  base_url: 'https://satisapi.intothepro.com/'
});

export function toAbsoluteUrl(path) {
  if (!path) {
    return path;
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
  return new URL(normalizedPath, apiConfig.base_url).toString();
}
