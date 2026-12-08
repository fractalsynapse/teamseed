import { sitePath } from '../../contracts/src/site.ts';

export const organizationName = 'Fractal Synapse';
export const corporateSummary = 'Fractal Synapse is a cooperative and Public Benefit Corporation. We build open software so people and communities can have more control over the technology they depend on.';

export const projects = {
  platfolio: {
    name: 'Platfolio', accent: 'lavender',
    title: 'Run platforms on infrastructure you control.',
    summary: 'Platfolio is an open, self-hostable project for managing standalone software platforms. It’s designed to help a team manage deployments in its own infrastructure account.',
    site: 'https://platfolio.dev/', source: 'https://github.com/fractalsynapse/platfolio',
  },
  teamseed: {
    name: 'Teamseed', accent: 'pine',
    title: 'Govern a cooperative through shared documents and decisions.',
    summary: 'Teamseed powers our member portal. Members propose, debate, and vote on changes to bylaws and strategies. The approved documents can be exported as knowledge.',
    source: 'https://github.com/fractalsynapse/teamseed',
  },
} as const;

export const objectives = [
  {
    slug: 'individual-ownership', version: 'ver_individual_ownership_1', editionNumber: 1, title: 'Individual ownership',
    headline: 'Put ownership in people’s hands',
    summary: 'Decentralize computing and promote individual ownership of hardware, software systems, and technology organizations themselves.',
    explanation: 'We build open and self-hostable software so teams can choose where their systems run and who can access their data. Cooperative membership gives people a way to help direct the organization behind the technology.',
  },
  {
    slug: 'environment-and-communities', version: 'ver_environment_and_communities_1', editionNumber: 1, title: 'Environment and communities',
    headline: 'Build for communities and the environment',
    summary: 'Promote computing systems that benefit the environment and the communities they serve.',
    explanation: 'People who rely on computing systems should be able to influence how they are built and maintained. We look for ways to keep useful infrastructure in service longer and let communities choose systems suited to their needs.',
  },
  {
    slug: 'accessible-ai', version: 'ver_accessible_ai_1', editionNumber: 1, title: 'Accessible AI',
    headline: 'Make AI accessible to everyone',
    summary: 'Help make AI available to all and easy to integrate into everyday work while preserving freedom and security.',
    explanation: 'People should be able to choose how they use AI, which systems they connect, and what information they share. We focus on making those choices practical for people building and using software in their own work.',
  },
];

export const chambers = [
  { name: 'Employees', slug: 'employees', role: 'Build and maintain', value: 'Shape how we work', summary: 'Bring day-to-day experience into decisions about work priorities and the policies that affect your team.', entry: 'Fractal Synapse account' },
  { name: 'Customers', slug: 'customers', role: 'Use the software', value: 'Make your needs visible', summary: 'Connect the problems you encounter to proposals and follow the decisions that shape the software you rely on.', entry: 'Platfolio account' },
  { name: 'Suppliers', slug: 'suppliers', role: 'Provide tools and services', value: 'Improve how we partner', summary: 'Bring evidence from onboarding and delivery into decisions about how the cooperative works with suppliers.', entry: 'Platfolio account' },
  { name: 'Investors', slug: 'investors', role: 'Provide capital', value: 'Follow the direction you back', summary: 'See which strategies are in force, how progress is measured, and where investor members can weigh in.', entry: 'By invitation' },
];

export const governanceSteps = [
  { label: 'Purpose and objectives', text: 'Define why the cooperative exists and what it wants to accomplish.' },
  { label: 'Bylaws', text: 'Set the rules for membership and decisions.' },
  { label: 'Goals', text: 'State what success looks like for each objective.' },
  { label: 'Strategies', text: 'Choose how to reach a goal.' },
  { label: 'Measures', text: 'Set targets and track results against them.' },
  { label: 'Knowledge export', text: 'Share approved direction with the people and agents doing the work.' },
];

export const decisionSteps = [
  { label: 'Propose', text: 'Show the exact revision and explain why it is needed.' },
  { label: 'Debate', text: 'Consider the arguments for and against the revision.' },
  { label: 'Vote', text: 'Eligible members vote under the applicable rules, including class weights.' },
  { label: 'Record & share', text: 'Record the decision and effective date. Publish or export the approved edition.' },
];

export function publicSite() {
  return {
    name: organizationName, summary: corporateSummary,
    offerings: Object.entries(projects).map(([id, project]) => ({ title: project.name, summary: project.summary, path: `${sitePath('what-we-do')}#${id}` })),
    participation: chambers.map((chamber) => ({ title: chamber.name, summary: chamber.summary, path: `${sitePath('membership')}#${chamber.slug}` })),
  };
}
