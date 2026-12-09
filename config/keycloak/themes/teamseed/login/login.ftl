<#import "teamseed-page.ftl" as theme>
<#import "field.ftl" as field>
<#import "buttons.ftl" as buttons>
<#import "passkeys.ftl" as passkeys>

<#macro credentialError>
  <p id="credential-error" class="teamseed-error" role="alert">${messagesPerField.getFirstError("username", "password")} Try again or reset your password.</p>
</#macro>

<#assign resetSent = message?has_content && message.type == "success" && message.summary == msg("emailSentMessage")>
<#assign expired = theme.managed && message?has_content && message.summary == msg("expiredActionTokenSessionExistsMessage")>
<#if resetSent>
  <#assign accountName = theme.managed?then("Teamseed", "Platfolio")>
  <@theme.page title="Check your email" intro="If the address matches a " + accountName + " account, we’ll send a password reset link." displayMessage=false mailIcon=true>
    <@theme.action href=url.loginRestartFlowUrl label="Back to sign in" arrow=false />
    <p class="teamseed-help">If the email doesn’t arrive, check spam or
      <a href="${url.loginResetCredentialsUrl}">try entering your address again</a>.
    </p>
  </@theme.page>
<#elseif expired>
  <@theme.expiredResetPage resetUrl=url.loginResetCredentialsUrl />
<#else>
  <#assign title = theme.managed?then(theme.retainedLayout?then("Use your Teamseed account", "Sign in to your account"), "Sign in to Platfolio")>
  <#assign intro = theme.managed?then("Sign in with the account " + theme.organization + " set up for you.", "Use your Platfolio account to continue to Teamseed.")>
  <#assign invalidCredentials = messagesPerField.existsError("username", "password")>
  <@theme.page title=title intro=intro displayMessage=!invalidCredentials>
    <#if realm.password>
      <#if invalidCredentials && theme.cooperative>
        <@credentialError />
      </#if>
      <form id="kc-form-login" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post" onsubmit="login.disabled = true; return true;"
        <#if invalidCredentials>aria-describedby="credential-error"</#if>>
        <#if invalidCredentials && !theme.cooperative>
          <@credentialError />
        </#if>
        <#if !usernameHidden??>
          <#assign label = realm.loginWithEmailAllowed?then(realm.registrationEmailAsUsername?then(msg("email"), msg("usernameOrEmail")), msg("username"))>
          <@field.input name="username" label=label error="" value=login.username!'' autofocus=false
            autocomplete=(enableWebAuthnConditionalUI?has_content)?then("username webauthn", "username") />
        </#if>
        <@field.password name="password" label=msg("password") error="" autocomplete="current-password" autofocus=usernameHidden??>
          <#if realm.rememberMe && !usernameHidden??>
            <@field.checkbox name="rememberMe" label=msg("rememberMe") value=login.rememberMe?? />
          </#if>
        </@field.password>
        <#if realm.resetPasswordAllowed>
          <div class="teamseed-forgot-password"><a href="${url.loginResetCredentialsUrl}">${msg("doForgotPassword")}</a></div>
        </#if>
        <input type="hidden" name="credentialId" value="${auth.selectedCredential!''}" />
        <#if theme.cooperative>
          <@buttons.button id="kc-login" name="login" label="teamseedProviderSignIn" />
        <#else>
          <@buttons.loginButton />
        </#if>
      </form>
    </#if>
    <@passkeys.conditionalUIData />
  </@theme.page>
</#if>
