<#import "teamseed-page.ftl" as theme>
<#import "buttons.ftl" as buttons>
<#import "user-profile-commons.ftl" as profiles>

<@theme.page title="Confirm your details" intro="Your Platfolio account supplied part of your profile. Complete the details Teamseed needs."
  displayMessage=messagesPerField.exists("global")>
  <form id="kc-idp-review-profile-form" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post">
    <@profiles.userProfileFormFields; position, attribute>
      <#if position == "beforeField">
        <div class="teamseed-profile-field"<#if attribute.name == "username" && attribute.value?has_content && !messagesPerField.existsError("username")> hidden</#if>>
      <#else>
        </div>
      </#if>
    </@profiles.userProfileFormFields>
    <@buttons.actionGroup>
      <@buttons.button id="kc-form-buttons" label="teamseedSaveProfile" />
    </@buttons.actionGroup>
  </form>
  <script type="module" src="${url.resourcesPath}/js/broker-profile.js"></script>
</@theme.page>
