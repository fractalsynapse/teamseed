import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    homeParticipation: '../work/CooperativeHomeParticipation.astro',
    homeMembership: '../work/CooperativeHomeMembership.astro',
    publicationPreviewBody: '../work/PublicationPreviewBody.astro',
    templateAdministration: '../knowledge-xml/CooperativeTemplateAdministration.astro',
    auditEvents: '../work/AuditEvents.astro',
    signInSettings: './SignInSettingsPanel.astro',
    publicLayout: '../public/PublicLayout.astro',
    workspaceLayout: '../work/WorkspaceLayout.astro',
    invitationNavigation: '../work/InvitationNavigation.astro',
    accountSections: '../work/CooperativeAccountSections.astro',
    noticeNavigation: '../work/NoticeNavigation.astro',
  },
  routes: [
    {id: 'not-found', pattern: '/404', entrypoint: '@fractalsynapse/treeseed/web/pages/unavailable.astro', components: ['publicLayout']},
    {id: 'admin-identity-recovery', pattern: '/work/admin/identity/recoveries/[recoveryId]', entrypoint: './pages/work/admin/identity/recoveries/[recoveryId].astro'},
    {id: 'invitation', pattern: '/work/account/invitations/[invitationId]', entrypoint: './pages/work/account/invitations/[invitationId].astro'},
    {id: 'admin-member', pattern: '/work/admin/memberships/[membershipId]', entrypoint: './pages/work/admin/memberships/[membershipId].astro'},
    {id: 'notices', pattern: '/work/account/notices', entrypoint: '@fractalsynapse/treeseed/web/pages/notices.astro', components: ['workspaceLayout', 'noticeNavigation']},
    {id: 'admin-chamber', pattern: '/work/admin/chambers/[chamberId]', entrypoint: './pages/work/admin/chambers/[chamberId].astro'},
    {id: 'search', pattern: '/work/search', entrypoint: '@fractalsynapse/treeseed/web/pages/workspace-search.astro', components: ['workspaceLayout']},
    {id: 'admin-policies', pattern: '/work/admin/policies', entrypoint: './pages/work/admin/policies.astro'},
    {id: 'membership-request', pattern: '/work/account/membership', entrypoint: './pages/work/account/membership.astro'},
    {id: 'admin-membership-subject', pattern: '/work/admin/membership-subjects/[holderKind]/[holderId]', entrypoint: './pages/work/admin/membership-subjects/[holderKind]/[holderId].astro'},
    {id: 'admin-memberships', pattern: '/work/admin/memberships', entrypoint: './pages/work/admin/memberships/index.astro'},
    {id: 'workspace', pattern: '/work', entrypoint: '@fractalsynapse/treeseed/web/pages/workspace-home.astro', components: ['workspaceLayout', 'homeParticipation', 'homeMembership']},
    {id: 'admin-chambers', pattern: '/work/admin/chambers', entrypoint: './pages/work/admin/chambers/index.astro'},
    {id: 'account', pattern: '/work/account', entrypoint: '@fractalsynapse/treeseed/web/pages/account.astro', components: ['workspaceLayout', 'noticeNavigation', 'accountSections']},
  ], apply() {} });
