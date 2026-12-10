(async () => {
  const brand = document.querySelector<HTMLAnchorElement>('[data-cooperative-brand]');
  if (!brand) return;
  const origin = new URL(brand.href).origin;
  try {
    const response = await fetch(new URL('/api/v1/public/workspace', origin), { credentials: 'omit' });
    if (!response.ok) return;
    const { name, branding = {} }: { name: unknown; branding?: Record<string, unknown> } = await response.json();
    if (typeof name !== 'string') return;
    const asset = (path: unknown, slot: 'logo' | 'wordmark' | 'favicon') => {
      if (typeof path !== 'string' || !new RegExp(`^/api/v1/public/workspace/brand/${slot}/[0-9a-f]{64}$`).test(path)) return;
      return new URL(path, origin).href;
    };
    const logoPath = asset(branding.logoPath, 'logo');
    const wordmarkPath = asset(branding.wordmarkPath, 'wordmark');
    const icon = asset(branding.faviconPath, 'favicon') ?? logoPath;
    const image = async (src: string | undefined, type: 'logo' | 'wordmark') => {
      if (!src) return;
      const element = new Image();
      element.src = src;
      element.alt = '';
      element.className = `cooperative-image ${type}`;
      try { await element.decode(); return element; }
      catch { return undefined; }
    };
    const [logo, mark] = await Promise.all([image(logoPath, 'logo'), image(wordmarkPath, 'wordmark')]);
    brand.setAttribute('aria-label', name);
    brand.replaceChildren(...(logo ? [logo] : []), mark ?? document.createTextNode(name));
    if (icon) {
      const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? document.createElement('link');
      link.rel = 'icon';
      link.href = icon;
      link.type = 'image/png';
      if (!link.isConnected) document.head.append(link);
    }
  } catch {
    // Bundled sign-in remains usable with its realm name when Teamseed is unavailable.
  }
})();
