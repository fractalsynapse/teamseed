    const state = new URLSearchParams(location.search).get('state') ?? 'settings';
    const compatibility = state === 'administration-fractal';
    const name = compatibility ? 'Fractal Synapse' : 'Riverbend Cooperative';
    const app = 'http://127.0.0.1:14324';
    const website = 'http://127.0.0.1:14325';
    const signIn = `${app}/sign-in`;
    const record = `${app}/record`;
    const brand = '<a class="brand" href="/work"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Teamseed</a>';
    const control = (label, url, extra = '') => `<a class="button ${extra}" href="${url}">${label}</a>`;
    const back = '<a class="back" href="/work/admin">← Administration</a>';
    const heading = (title, hint) => `<h1>${title}</h1><p class="subtitle">${hint}</p>`;
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const link = (url, label) => `<a href="${url}">${label}</a>`;
    const bylawsPath = '/record/riverbend-bylaws/versions/ver_riverbend_bylaws_1';
    const source = '/work/knowledge/doc_riverbend_bylaws/versions/ver_riverbend_bylaws_1';
    const publishedDay = '<time datetime="2026-12-04">Dec 4, 2026</time>';
    function workspace(content) {
      return `<header class="work-header"><div class="brand-line">${brand}<span class="workspace-label">${name}</span></div>
        <nav class="tools" aria-label="Workspace tools"><a class="search-link" href="/work/search" aria-label="Search"><span class="search-icon" aria-hidden="true"></span><span class="search-label">Search</span></a><a href="/work/account/notices">Notices${compatibility ? '<span class="notice-count">3</span>' : ''}</a>
        <a class="member" href="/work/account"><span class="initial">JR</span><span class="member-name">Jordan Rivera</span></a></nav>
        ${control('Export', '/work/knowledge?export=new')}</header>
        <div class="compact-controls">${link('/work', '▸ Menu')}${control('Export', '/work/knowledge?export=new')}</div>
        <div class="workspace"><nav class="rail" aria-label="Workspace">${link('/work', 'Home')}${link('/work/knowledge', 'Knowledge')}
        ${link('/work/governance', 'Governance')}${link('/work/progress', 'Progress')}
        <a href="/work/admin" aria-current="location">Administration</a>${link(compatibility ? '/what-we-do' : ['external', 'preview', 'withdrawal'].includes(state) ? website + '/record' : record, 'Public site')}</nav>
        <main>${content}</main></div>`;
    }
    function publicHeader(action, mark = '') {
      return `<header class="public-header"><a class="brand" href="${record}">${mark}${name}</a>${action}</header>`;
    }
    function organizationSettings() {
      const external = state === 'external' || state === 'conflict';
      const available = state !== 'unavailable';
      const canonical = state === 'external' ? website : app;
      const option = (value, title, details, flags) => `<label class="option"><input name="reader" type="radio" value="${value}" ${flags}><span><strong>${title}</strong><small>${details}</small></span></label>`;
      return workspace(`${back}${heading('Organization settings', 'Manage your cooperative’s name and where visitors read its published records.')}
        ${state === 'external' ? '<div class="banner" role="status"><strong>Organization settings saved</strong><p>Public records now open on your website.</p></div>' : ''}
        ${state === 'conflict' ? '<div class="banner attention" role="alert"><strong>Organization settings changed</strong><p>Your edits are still here. Review the settings another operator saved before trying again.</p><button class="text-button" type="button">Review current settings</button></div>' : ''}
        ${state === 'save-error' ? '<div class="banner attention" role="alert"><strong>Save is temporarily unavailable</strong><p>Your edits are still here. Try saving again.</p></div>' : ''}
        <div class="panels"><section class="panel"><h2>Cooperative profile</h2><form>
        <label class="field">Cooperative name<input value="${['conflict', 'save-error'].includes(state) ? 'Riverbend Food Cooperative' : name}"></label>
        <fieldset><legend>Public reader</legend><div class="options">
          ${option('built_in', 'Use Teamseed', `${app}/record`, !external ? 'checked' : '')}
          ${option('external', 'Use your website', available ? `${website}/record` : 'Available when this installation has an external reader address.', available ? (external ? 'checked' : '') : 'disabled')}
        </div></fieldset>
        <div class="actions"><button type="button" ${state === 'conflict' ? 'disabled' : ''}>Save settings</button></div>
        </form></section>
        <section class="panel"><h2>Public addresses</h2><dl class="facts">
        ${fact('Teamseed', app)}${fact('Current reader', canonical + '/record')}</dl>
        ${link(canonical + '/record', 'Open public library →')}</section></div>`);
    }
    function directory() {
      const destinations = [
        ['Memberships', 'Review membership sources, admission decisions, and representatives.', 'memberships'],
        ['Authority', 'Review and delegate specific permissions for people and teams.', 'authority'],
        ['Identity connections', 'Configure and verify how people sign in.', 'identity'],
        ['Voting policy', 'Read the cooperative’s voting rules and test them with sample votes.', 'policies'],
        ['Publications', 'Open and share the exact editions available to visitors.', 'publications'],
        ['Audit', 'Trace administrative and governance actions to their records.', 'audit'],
        ['Organization settings', 'Set the cooperative name and public reader.', 'organization']
      ];
      const priority = compatibility ? `<section class="banner admission-priority" aria-label="Investor admission to review">
        <div><h2>Investor admission to review</h2><p>Maya Ortiz · Pending admission</p></div>
        ${control('Review membership →', '/work/admin/memberships/mem_visual_admin_1')}</section>` : '';
      return workspace(`${heading('Administration', 'Manage memberships, access, and governance operations.')}${priority}<div class="directory">
        ${destinations.map(([title, copy, route]) => `<section class="destination"><h3>${link('/work/admin/' + route, title + ' →')}</h3><p>${copy}</p>
        ${route === 'publications' ? link('/work/admin/publications?view=records', 'Manage publication records') : ''}</section>`).join('')}</div>`);
    }
    function accessView() {
      const login = state === 'sign-in';
      const title = login ? 'Sign in to Teamseed' : 'Recover sign-in';
      const copy = login ? 'Access the cooperative’s documents, proposals, and decisions.' :
        'Reset the password for the Teamseed account you use to sign in.';
      const controls = `<div class="actions">${control(login ? 'Use your Teamseed account →' : 'Reset Teamseed password →',
        login ? '/sign-in?provider=teamseed' : '/realms/teamseed/login-actions/reset-credentials', 'wide-button')}</div>`;
      const tail = login ? link('/sign-in/recovery', 'Trouble signing in?') : link('/sign-in', 'Back to sign in');
      return `${publicHeader(link(record, 'Public library'))}<main class="panel access-panel"><h1>${title}</h1>
        <p class="subtitle">${copy}</p>${controls}<div class="tail">${tail}</div></main>`;
    }
    function providerView() {
      const resetPath = '/realms/teamseed/login-actions/reset-credentials';
      const loginPath = '/realms/teamseed/protocol/openid-connect/auth';
      const invalid = state === 'provider-invalid';
      const secret = (label, id, autocomplete) => `<div><label class="field" for="${id}">${label}</label>
        <div class="provider-secret"><input id="${id}" type="password" autocomplete="${autocomplete}">
        <button class="secondary" data-secret="${id}" type="button" aria-label="Show ${label.toLowerCase()}">Show</button></div></div>`;
      const signInForm = `<form><label class="field">Username or email<input autocomplete="username" ${invalid ? 'value="avery@example.invalid"' : ''}></label>
        ${secret('Password', 'password', 'current-password')}<div class="provider-recovery">${link(resetPath, 'Forgot password?')}</div>
        <button type="button">Sign In</button></form>`;
      const passwordForm = `<form>${secret('New password', 'new-password', 'new-password')}
        ${secret('Confirm new password', 'confirm-password', 'new-password')}<button type="button">Save password</button></form>`;
      const [title, intro, controls] = {
        provider: ['Sign in to your account', `Sign in with the account ${name} set up for you.`, signInForm],
        'provider-invalid': ['Sign in to your account', `Sign in with the account ${name} set up for you.`,
          `<p class="provider-error" role="alert">The username or password was incorrect. Try again or reset your password.</p>${signInForm}`],
        'provider-reset': ['Reset your password', 'Enter the email address you use with Teamseed.',
          `<form><label class="field">Email address<input type="email" autocomplete="email"></label><button type="button">Send reset link</button></form>`],
        'provider-check-email': ['Check your email', 'If the address matches a Teamseed account, we’ll send a password reset link.',
          `${control('Back to sign in', loginPath, 'provider-action')}<div class="tail"><p>If the email doesn’t arrive, check spam or ${link(resetPath, 'try entering your address again')}.</p></div>`],
        'provider-expired': ['Reset link expired', 'This password reset link is no longer valid. Request a fresh link for your Teamseed account.',
          control('Request a new link →', resetPath, 'provider-action')],
        'provider-first-password': ['Set your Teamseed password', `Finish setting up your ${name} account.`, passwordForm],
        'provider-update-password': ['Choose a new password', 'Set a new password for your Teamseed account.', passwordForm],
      }[state];
      const backLabel = ['provider-reset', 'provider-expired'].includes(state) ? 'Back to Teamseed sign-in' : 'Back to sign-in options';
      const icon = state === 'provider-check-email' ? '<span class="email-icon" aria-hidden="true">✉</span>' : '';
      return `${publicHeader(link(signIn, backLabel))}<main class="panel access-panel">${icon}${heading(title, intro)}${controls}</main>`;
    }
    function publicLibrary() {
      return `${publicHeader(control('Sign in', signIn, 'secondary'))}<main class="public-main">
        ${heading('Governance documents', 'Read and cite the cooperative’s published bylaws, purpose, goals, and strategies.')}
        ${control('Export knowledge ↓', '?export=choose')}<div class="panel search-panel"><form class="public-filters">
        <label class="field">Find a book<input type="search" placeholder="Search by title or keyword"></label>
        <label class="field">Shelf<select><option>All shelves</option></select></label>
        <label class="field">Objective<select><option>All objectives</option></select></label>
        <label class="field">Goal<select><option>All goals</option></select></label><button>Search</button></form></div>
        <section class="shelf"><h2>Bylaws</h2><a class="book bylaw" href="/record/riverbend-bylaws"><small>Bylaws</small>
        <h3>Riverbend Cooperative bylaws</h3><p>Edition 1 →</p></a></section>
        <section class="shelf"><h2>Purpose and objectives</h2><a class="book" href="/record/riverbend-purpose"><small>Purpose</small>
        <h3>Why we exist</h3><p>Edition 1 →</p></a></section></main>`;
    }
    function publicationPreview() {
      const exact = website + bylawsPath;
      return workspace(`<div class="preview"><a class="back" href="/work/admin/publications">← Publications</a>
        ${heading('Publication preview', 'Riverbend Cooperative bylaws · Edition 1')}
        <section class="panel publication-receipt"><h2>Edition 1 published</h2><p>Published <time datetime="2026-12-04">Dec 4, 2026</time> · Anyone with the link can read and cite it.</p>
        <div class="actions">${control('Open public edition →', exact)}<button class="text-button" type="button">Copy public link</button></div></section>
        <dl class="facts publication-facts">${fact('Source', link('/work/knowledge/doc_riverbend_bylaws/versions/ver_riverbend_bylaws_1', 'Riverbend Cooperative bylaws · v1'))}
        ${fact('Audience', 'Public · No sign-in required')}
        ${fact('Effective date', '<time datetime="2026-12-04">Dec 4, 2026</time>')}
        ${fact('Exact edition link', link(exact, exact))}</dl>
        <section><h2>Visitor view</h2><p>The text and links currently visible to visitors.</p>
        <div class="panel publication-receipt visitor"><p>Bylaws</p><h3>Riverbend Cooperative bylaws</h3>
        <p>Membership and decision rules for Riverbend Cooperative.</p><div class="edition-meta">Current publication · Edition 1</div>
        <p>Published <time datetime="2026-12-04">December 4, 2026</time></p></div>
        <details><summary>Contents</summary><a href="#membership">Membership</a></details>
        <div class="shelf"><h3 id="membership">Membership</h3><p>Members participate through the chambers established in the cooperative’s governing policy.</p></div>
        </section></div>`);
    }
    function withdrawal() {
      const exact = website + bylawsPath;
      return workspace(`<div class="preview withdrawal">${back}${heading('Publications', 'Riverbend Cooperative bylaws · Edition 1')}
        <section class="panel"><h2>Effect on access</h2><dl class="facts fact-grid">
        ${fact('Exact public link', '<strong>Becomes unavailable</strong><br>' + exact)}
        ${fact('Current book address', '<strong>Becomes unavailable until another edition is published</strong>')}
        ${fact('Public library and new exports', '<strong>Exclude this edition</strong>')}
        ${fact('Official bylaws', link(source, 'Version 1 in force'))}</dl></section>
        <section class="panel"><h2>Withdraw Riverbend Cooperative bylaws · Edition 1?</h2>
        <p class="subtitle">Published ${publishedDay}</p><form>
        <label class="field">Reason recorded for withdrawal<textarea rows="3">The publisher received authorization to remove this public edition pending a disclosure review.</textarea></label>
        <div class="actions"><button type="button" class="destructive">Withdraw public edition</button>
        ${link('/work/admin/publications', 'Keep edition published')}</div></form></section></div>`);
    }
    function exactBook() {
      return `${publicHeader(control('Sign in', signIn, 'secondary'))}<main class="public-main public-book">
        <a class="back" href="/record">← Governance documents</a>
        <section class="book-heading"><p><strong>Bylaws</strong></p><h1>Riverbend Cooperative bylaws</h1>
        <p>Membership and decision rules for Riverbend Cooperative.</p>
        <div class="edition-meta">Current publication · Edition 1</div><p>Published ${publishedDay}</p>
        <button type="button" class="button">Copy citation</button></section>
        <details><summary>Contents</summary><a href="#membership">Membership</a></details>
        <section class="shelf"><h2 id="membership">Membership</h2>
        <p>Members participate through the chambers established in the cooperative’s governing policy.</p></section>
        <section class="panel" aria-label="Cite this edition"><h2>Cite this edition</h2>
        <p>Riverbend Cooperative. “Riverbend Cooperative bylaws.” Edition 1. Published December 4, 2026.</p>
        <p>${link(app + bylawsPath, 'Exact edition link')}</p></section></main>`;
    }
    const view = document.querySelector('#view');
    if (state === 'administration' || compatibility) view.innerHTML = directory();
    else if (['sign-in', 'recovery'].includes(state)) view.innerHTML = accessView();
    else if (state === 'provider' || state.startsWith('provider-')) view.innerHTML = providerView();
    else if (state === 'record') view.innerHTML = publicLibrary();
    else if (state === 'preview') view.innerHTML = publicationPreview();
    else if (state === 'withdrawal') view.innerHTML = withdrawal();
    else if (state === 'exact-book') view.innerHTML = exactBook();
    else view.innerHTML = organizationSettings();
    for (const button of view.querySelectorAll('button[data-secret]')) {
      button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.secret);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.textContent = show ? 'Hide' : 'Show';
        button.setAttribute('aria-label', button.getAttribute('aria-label').replace(/^(Show|Hide)/, button.textContent));
      });
    }
