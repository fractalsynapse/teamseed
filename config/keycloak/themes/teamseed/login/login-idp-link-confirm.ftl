<#import "teamseed-page.ftl" as theme>
<#import "buttons.ftl" as buttons>

<@theme.page title="Link your Teamseed account" intro="Verify your existing Teamseed account before linking it to Platfolio." displayMessage=false>
  <form id="kc-register-form" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post">
    <@buttons.actionGroup>
      <button type="submit" class="${properties.kcButtonPrimaryClass}" name="submitAction" id="linkAccount" value="linkAccount">Verify Teamseed account</button>
      <#if !hideReviewButton?has_content>
        <button type="submit" class="${properties.kcButtonSecondaryClass}" name="submitAction" id="updateProfile" value="updateProfile">Review profile</button>
      </#if>
    </@buttons.actionGroup>
  </form>
</@theme.page>
