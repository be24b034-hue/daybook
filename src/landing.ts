import './landing.css';

const hint = (navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform ?? navigator.userAgent;
const platform = /android/i.test(hint) ? 'android' : /windows/i.test(hint) ? 'windows' : undefined;
if (platform) {
  document.querySelectorAll<HTMLAnchorElement>('[data-platform]').forEach(link => {
    const active = link.dataset.platform === platform;
    link.classList.toggle('primary', active);
    if (active) link.setAttribute('aria-label', link.textContent!.trim() + ' (recommended for this device)');
  });
}
const configured = import.meta.env.VITE_GITHUB_REPOSITORY;
if (configured && /^[\w.-]+\/[\w.-]+$/.test(configured)) {
  const repo = 'https://github.com/' + configured;
  document.querySelectorAll<HTMLAnchorElement>('[data-asset]').forEach(link => {
    const asset = link.dataset.asset;
    if (asset) link.href = repo + '/releases/latest/download/' + asset;
  });
  const source = document.querySelector<HTMLAnchorElement>('[data-github]');
  if (source) { source.href = repo; source.hidden = false; }
} else {
  document.querySelectorAll<HTMLAnchorElement>('[data-asset]').forEach(link => {
    link.addEventListener('click', () => { document.getElementById('release-status')!.hidden = false; });
  });
}

