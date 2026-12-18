import type { ComponentProps } from 'react';
import { WorkspaceBranding } from '@fractalsynapse/treeseed/ui/workspace/branding';
export function OrganizationBranding(props: ComponentProps<typeof WorkspaceBranding>) {
  return <WorkspaceBranding {...props} nameFallback="Uses the cooperative name" />;
}
