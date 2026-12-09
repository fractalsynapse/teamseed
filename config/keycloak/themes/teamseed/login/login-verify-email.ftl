<#import "template.ftl" as layout>
<#import "teamseed-page.ftl" as teamseed>
<#assign initiated = isAppInitiatedAction??>
<#assign founding = initiated && teamseed.cooperative>
<@layout.registrationLayout displayInfo=!initiated; section>
  <#if section == 'header'>
    ${founding?then('Email verification', msg('emailVerifyTitle'))}
  <#elseif section == 'form'>
    <#if founding>
      <div class="teamseed-provider" data-cooperative data-founding-verification>
        <div class="teamseed-masthead"><span class="teamseed-provider-name">${teamseed.organization}</span></div>
        <p class="teamseed-intro"><#if verifyEmail??>We sent a verification link to <strong>${verifyEmail}</strong><#else>We’ll send a verification link to <strong>${user.email}</strong></#if>. Open it to continue setting up Teamseed.</p>
        <form id="kc-verify-email-form" class="founding-verify-actions" action="${url.loginAction}" method="post">
          <button type="submit" class="pf-v5-c-button <#if verifyEmail??>pf-m-secondary<#else>pf-m-primary</#if>">${msg((verifyEmail??)?then('emailVerifyResend', 'emailVerifySend'))}</button>
          <button type="submit" name="cancel-aia" value="true" formnovalidate class="founding-verify-cancel">${msg('doCancel')}</button>
        </form>
      </div>
    <#else>
      <p class="instruction"><#if verifyEmail??>${msg('emailVerifyInstruction1', verifyEmail)}<#else>${msg('emailVerifyInstruction4', user.email)}</#if></p>
      <#if initiated>
        <form id="kc-verify-email-form" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post">
          <div class="${properties.kcFormGroupClass!}"><div id="kc-form-buttons" class="${properties.kcFormButtonsClass!}">
            <button class="${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!}" type="submit">${msg((verifyEmail??)?then('emailVerifyResend', 'emailVerifySend'))}</button>
            <button class="${properties.kcButtonClass!} ${properties.kcButtonDefaultClass!}" type="submit" name="cancel-aia" value="true" formnovalidate>${msg('doCancel')}</button>
          </div></div>
        </form>
      </#if>
    </#if>
  <#elseif section == 'info' && !initiated>
    <p class="instruction">${msg('emailVerifyInstruction2')}<br><a href="${url.loginAction}">${msg('doClickHere')}</a> ${msg('emailVerifyInstruction3')}</p>
  </#if>
</@layout.registrationLayout>
