    import { render } from './phase-3-screens.ts';
    document.getElementById('view').innerHTML = render(new URLSearchParams(location.search).get('state') ?? 'welcome');
