  const mode = new URLSearchParams(location.search).get('view') ?? 'sign-in';
  const custom = !['admin-default','sign-in-default'].includes(mode);
  const fractal = ['sign-in', 'provider', 'admin-sign-in', 'admin-connection'].includes(mode);
  const name = fractal ? 'Fractal Synapse' : 'Riverbend Cooperative';
  const logo = '<span class="logo" aria-hidden="true">R</span>';
  const mark = fractal
    ? '<img src="../../../fractalsynapse-website/docs/mockups/assets/fractalsynapse-wordmark.png" alt="">'
    : `${custom ? logo : ''}<span>${name}</span>`;
  const publicDestination = fractal ? 'http://127.0.0.1:4322/' : '/record';
  const wordmark = `<a class="wordmark ${fractal ? 'image' : ''}" aria-label="${name}" href="${publicDestination}">${mark}</a>`;
  const heading = fractal ? 'Sign in to Teamseed' : 'Sign in';
  const choices = fractal ? [
    { provider: 'Platfolio', label: 'Continue with Platfolio', help: 'For customers and suppliers with a Platfolio account.', status: 'Verified' },
    { provider: 'Local account', label: 'Use your Teamseed account', help: 'For employees and investors with an account set up by Fractal Synapse.', status: 'Available' },
  ] : [{ provider: 'Local account', label: 'Use your cooperative account', status: 'Available' }];
  const publicOptions = () => `<div class="sign-in-copy">${choices.map((choice,index) =>
    `<div class="sign-in-choice-row"><a class="sign-in-option ${index === 0 ? 'filled' : ''}" href="/sign-in">
    ${choice.label}<span aria-hidden="true">→</span></a>${choice.help ? `<p>${choice.help}</p>` : ''}</div>`).join('')}</div>`;
  function settingsHeader(active) {
    return `<a href="/work/admin">← Administration</a><h1>Organization settings</h1>
      <p>Manage your cooperative’s identity, sign-in, and public reader.</p>
      <nav class="settings-tabs" aria-label="Organization settings">
        <a href="?view=profile" ${active === 'profile' ? 'aria-current="page"' : ''}>Profile</a>
        <a href="?view=admin-custom" ${active === 'branding' ? 'aria-current="page"' : ''}>Branding</a>
        <a href="?view=admin-sign-in" ${active === 'sign-in' ? 'aria-current="page"' : ''}>Sign-in options</a></nav>`;
  }
  function signInSettings() {
    return `${settingsHeader('sign-in')}<div class="settings"><form class="sign-in-cards">
      <section class="card"><label>Sign-in heading<input class="text" value="${heading}"></label></section>
      ${choices.map(choice => `<section class="card">
        <div class="sign-in-choice"><h2>${choice.provider}</h2><span class="badge">${choice.status}</span></div>
        <label>Button label<input class="text" value="${choice.label}"></label>
        <label>Help text<input class="text" value="${choice.help}"></label>
        ${choice.provider === 'Platfolio' ? '<div class="slot-actions"><a class="secondary primary-action" href="?view=admin-connection">Edit connection</a><button type="button" class="secondary">Test sign-in</button><a href="#disable">Disable</a></div>' : ''}
        <div class="slot-actions"><button type="button" class="secondary">${choice.provider === 'Platfolio' ? 'Move down' : 'Move up'}</button></div>
      </section>`).join('')}
      <div><button type="button" class="primary-action">Save sign-in options</button></div>
    </form><section class="card form-preview"><h2>Sign-in preview</h2><p><strong>${heading}</strong></p>${publicOptions()}</section></div>`;
  }
  function branding() {
    const slot = (label, sample, note, pending = false) => `<div class="slot">
      <h3>${label}</h3><div class="sample">${sample || note}</div>
      ${pending ? '<p class="pending-image">Selected file: riverbend-logo.png</p>' : ''}
      <div class="slot-actions">
        <button type="button" class="secondary">${pending ? 'Choose another PNG' : sample ? 'Replace' : 'Choose PNG'}</button>
        ${pending ? '<button type="button" class="primary-action">Save image</button><a href="?view=admin-custom">Cancel</a>' :
          sample ? '<a href="#remove">Remove</a>' : ''}
      </div></div>`;
    return `<section class="card preview"><h2>Branding</h2>
      <p>PNG up to 1 MiB and 2048 pixels per side.</p>
      ${slot('Logo', custom ? logo : '', 'Optional', custom)}
      ${slot('Wordmark', custom ? wordmark : '', 'Uses the cooperative name')}
      ${slot('Favicon', '', custom ? 'Uses the logo' : 'Uses the default icon')}
      </section>`;
  }
  function authPage() {
    const provider = mode === 'provider';
    return `<header class="auth-header">${wordmark}<a href="${provider ? '/sign-in' : publicDestination}">${provider ? 'Back to sign-in options' : fractal ? 'Public site' : 'Public library'}</a></header>
      <main class="card auth-panel">
      ${provider ? `<h1>Sign in</h1><form><label class="provider-label">Username or email<input class="text" autocomplete="username"></label>
        <label class="provider-label">Password<input type="password" class="text" autocomplete="current-password"></label><button type="button" class="primary-action">Sign in</button></form>
        <footer><a href="/sign-in/recovery">Forgot password?</a></footer>`
      : `<h1>${heading}</h1><p>Access the cooperative’s documents, proposals, and decisions.</p>
        ${publicOptions()}<footer><a href="/sign-in/recovery">Trouble signing in?</a></footer>`}
      </main>`;
  }
  function editConnection() {
    return `${settingsHeader('sign-in')}<div class="settings">
      <section class="card"><h2>Edit Platfolio connection</h2>
        <p>Choose the settings provisioned for this connection.</p>
        <label>Issuer<select class="text"><option>Platfolio</option></select></label>
        <label>Client<select class="text"><option>Fractal Synapse member portal</option></select></label>
        <label>Credential<select class="text"><option>Provisioned broker credential</option></select></label>
        <div class="slot-actions"><button class="primary-action">Save connection</button><a href="?view=admin-sign-in">Cancel</a></div>
      </section>
      <section class="card"><h2>Current connection</h2>
        <p><span class="badge">Verified</span></p><p>Changing connection settings requires a new test before sign-in is available through Platfolio.</p>
      </section></div>`;
  }
  function brandingSettings() {
    return `${settingsHeader('branding')}<div class="settings">
      ${branding()}<section class="card"><h2>Header preview</h2><p>${wordmark}</p>
        <p>Favicon: ${custom ? 'uses the logo' : 'uses the default icon'}</p></section></div>`;
  }
  function admin() {
    return `${settingsHeader('profile')}<div class="settings">
        <section class="card"><h2>Cooperative profile</h2><label>Cooperative name<input class="text" value="${name}"></label>
          <strong>Public reader</strong>
          <label class="reader"><input type="radio" name="reader" checked> Use Teamseed<small>http://127.0.0.1:4321/record</small></label>
          <label class="reader"><input type="radio" name="reader"> Use your website<small>http://127.0.0.1:4322/record</small></label>
          <button type="button" class="primary-action save">Save settings</button>
        </section>
        <div><section class="card"><h2>Public addresses</h2>
          <p class="metadata">Teamseed<small>http://127.0.0.1:4321</small></p>
          <p class="metadata">Current reader<small>http://127.0.0.1:4321/record</small></p>
          <a href="/record">Open public library →</a></section>
          </div>
      </div>`;
  }
  function workspace() {
    const home = mode === 'workspace';
    const navigation = ['Home', 'Knowledge', 'Governance', 'Progress', 'Administration', 'Public site'];
    return `<header class="work-header"><div class="workspace-brand">
      <a class="wordmark cooperative ${fractal ? 'image' : ''}" aria-label="${name}" href="/work">${mark}</a></div>
      <nav class="utilities"><a class="desktop" href="/work/search">Search</a><a class="desktop" href="/work/account/notices">Notices</a>
      <a aria-label="Account for Jordan Rivera" href="/work/account"><span class="initials">JR</span> <span class="desktop">Jordan Rivera</span></a>
      <a href="/work/knowledge" class="primary-action desktop">Export</a><a class="mobile-menu" href="/work">Menu</a></nav></header>
      <div class="work-grid"><nav class="sidebar" aria-label="Workspace navigation">${navigation.map((label, index) => `<a ${index === (home ? 0 : 4) ? 'aria-current="page"' : ''} href="/work">${label}</a>`).join('')}</nav>
      <main class="work-main">${home ? `<h1>Work Home</h1><div class="tasks">
        <section class="card"><h2>Knowledge</h2><p>Find approved documents and follow the decisions that put them in force.</p><a href="/work/knowledge">Browse Knowledge →</a></section>
        <section class="card"><h2>Governance</h2><p>Review proposals, ballots, and recent decisions.</p><a href="/work/governance">Open Governance →</a></section></div>` : mode === 'admin-sign-in' ? signInSettings() : mode === 'admin-connection' ? editConnection() : mode === 'profile' ? admin() : brandingSettings()}</main></div>`;
  }
  document.body.innerHTML = ['sign-in', 'sign-in-default', 'provider'].includes(mode) ? authPage() : workspace();
