<#assign productName = "Teamseed">
<#assign cssPrefix = "teamseed">
<#import "template.ftl" as layout>
<#assign managed = realm.name == "teamseed">
<#assign retainedLayout = (properties.teamseedRetainedLayout!"") == "1">
<#assign cooperative = managed && !retainedLayout>
<#assign organization = realm.displayName!"Teamseed">
<#assign signIn = properties.teamseedOrigin + "/sign-in">
<#assign freshReset = properties.teamseedIssuer + "/login-actions/reset-credentials?client_id=teamseed-web">

<#assign useProductRecovery = managed>
<#assign accountName = managed?then("Teamseed", "Platfolio")>
<#assign credentialErrorBeforeForm = cooperative>
<#assign useProviderButton = cooperative>
<#assign resetFromLogin = true>
<#assign signInTitle = managed?then(retainedLayout?then("Use your Teamseed account", "Sign in to your account"), "Sign in to Platfolio")>
<#assign signInIntro = managed?then("Sign in with the account " + organization + " set up for you.", "Use your Platfolio account to continue to Teamseed.")>
<#assign resetBackLabel = managed?then("Back to Teamseed sign-in", "")>

<#macro page title intro="" backLabel="" displayMessage=true mailIcon=false>
  <@layout.registrationLayout displayMessage=displayMessage; section>
    <#if section == "header">
      <#if mailIcon><span class="teamseed-mail" aria-hidden="true">✉</span></#if>
      ${title}
    <#elseif section == "form">
      <div class="teamseed-provider"<#if !managed> data-broker<#elseif cooperative> data-cooperative</#if>>
        <div class="teamseed-masthead">
          <a class="teamseed-provider-name" href="${signIn}"<#if managed> data-cooperative-brand</#if>>
            <#if managed><img class="cooperative-image logo" src="${url.resourcesPath}/img/logo.png" width="26" height="26" alt=""></#if>
            ${organization}
          </a>
          <#if managed><script defer src="${url.resourcesPath}/js/cooperative-brand.js"></script></#if>
          <a href="${signIn}"><#if backLabel?has_content>${backLabel}<#elseif managed>Back to sign-in options<#else>Back to Teamseed</#if></a>
        </div>
        <#if intro?has_content><p class="teamseed-intro">${intro}</p></#if>
        <#nested>
      </div>
    </#if>
  </@layout.registrationLayout>
</#macro>

<#macro action href label arrow=true>
  <#local inlineArrow = cooperative && arrow>
  <#local linkText = label + inlineArrow?then(" →", "")>
  <a class="pf-v5-c-button pf-m-primary teamseed-provider-action" href="${href}"<#if inlineArrow> aria-label="${label}"</#if>>${linkText}<#if arrow && !inlineArrow><span aria-hidden="true"> →</span></#if></a>
</#macro>

<#macro expiredResetPage resetUrl>
  <@page title="Reset link expired" intro="This password reset link is no longer valid. Request a fresh link for your Teamseed account."
    backLabel="Back to Teamseed sign-in" displayMessage=false>
    <div class="teamseed-reset-expired"><@action href=resetUrl label="Request a new link" /></div>
  </@page>
</#macro>
