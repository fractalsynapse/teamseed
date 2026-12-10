    import { render } from './phase-2-screens.ts';
    import { openModerationArtwork } from './phase-2-moderation.ts';
    document.getElementById('view').innerHTML = render(new URLSearchParams(location.search).get('state') ?? 'registry');
    const dialog = document.querySelector('[data-moderation-design]');
    if (dialog) openModerationArtwork(dialog);
    const menu = document.querySelector('[data-menu]');
    menu?.addEventListener('click', () => {
      const open = menu.getAttribute('aria-expanded') === 'true';
      menu.setAttribute('aria-expanded', String(!open));
      document.querySelector('.rail').classList.toggle('expanded', !open);
    });
