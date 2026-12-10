    import { render } from './phase-2-screens.ts';

    const view = document.getElementById('view');
    view.innerHTML = render('historic-decision');
    const mark = view.querySelector('.brand .mark');
    const logo = document.createElement('img');
    logo.src = '../../packages/ui/src/assets/teamseed-logo.png';
    logo.alt = '';
    mark.classList.add('logo-review');
    mark.replaceChildren(logo);
    const menu = view.querySelector('[data-menu]');
    menu.addEventListener('click', () => {
      const expanded = menu.getAttribute('aria-expanded') === 'true';
      menu.setAttribute('aria-expanded', String(!expanded));
      view.querySelector('.rail').classList.toggle('expanded', !expanded);
    });
