  if (new URLSearchParams(location.search).get('state') === 'sent') {
    document.querySelector('#message').firstChild.textContent = 'We sent a verification link to ';
    const resend = document.querySelector('#verify');
    resend.classList.replace('primary-action', 'secondary-action');
    resend.textContent = 'Re-send verification email';
  }
