/** URL do servidor — permite jogar de outra casa via IP público */
export function getServerOrigin() {
  const custom = localStorage.getItem('sw8_server');
  if (custom) return custom.replace(/\/$/, '');
  if (location.protocol === 'file:') return 'http://localhost:3456';
  return `${location.protocol}//${location.host}`;
}

export function getApiBase() {
  return `${getServerOrigin()}/api`;
}

export function getWsUrl() {
  const origin = getServerOrigin();
  const proto = origin.startsWith('https') ? 'wss' : 'ws';
  const host = origin.replace(/^https?:\/\//, '');
  return `${proto}://${host}`;
}

export function setServerOrigin(url) {
  if (!url) {
    localStorage.removeItem('sw8_server');
    return;
  }
  localStorage.setItem('sw8_server', url.replace(/\/$/, ''));
}
