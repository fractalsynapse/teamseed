const email = document.querySelector<HTMLInputElement>('#kc-idp-review-profile-form input[name="email"]');

// Let a visitor complete a missing address or correct a field Keycloak rejected.
if (email?.value && email.getAttribute('aria-invalid') !== 'true') {
  email.readOnly = true;
}
