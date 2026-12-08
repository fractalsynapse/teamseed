<#import "template.ftl" as layout>
<#assign managed = realm.name == "teamseed">
<#assign signIn = properties.teamseedOrigin + "/sign-in">
<#assign freshReset = properties.teamseedIssuer + "/login-actions/reset-credentials?client_id=teamseed-web">

<#macro page title intro="" backLabel="" displayMessage=true mailIcon=false>
  <@layout.registrationLayout displayMessage=displayMessage; section>
    <#if section == "header">
      <#if mailIcon><span class="teamseed-mail" aria-hidden="true">✉</span></#if>
      ${title}
    <#elseif section == "form">
      <div class="teamseed-provider"<#if !managed> data-platfolio</#if>>
        <div class="teamseed-masthead">
          <a class="teamseed-provider-name" href="${signIn}"><#if managed><span class="teamseed-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Teamseed<#else>Platfolio</#if></a>
          <a href="${signIn}"><#if backLabel?has_content>${backLabel}<#elseif managed>Back to sign-in options<#else>Back to Teamseed</#if></a>
        </div>
        <#if intro?has_content><p class="teamseed-intro">${intro}</p></#if>
        <#nested>
      </div>
    </#if>
  </@layout.registrationLayout>
</#macro>

<#macro action href label arrow=true>
  <a class="pf-v5-c-button pf-m-primary teamseed-provider-action" href="${href}">${label}<#if arrow><span aria-hidden="true"> →</span></#if></a>
</#macro>

<#macro expiredResetPage resetUrl>
  <@page title="Reset link expired" intro="This password reset link is no longer valid. Request a fresh link for your Teamseed account."
    backLabel="Back to Teamseed sign-in" displayMessage=false>
    <div class="teamseed-reset-expired"><@action href=resetUrl label="Request a new link" /></div>
  </@page>
</#macro>
