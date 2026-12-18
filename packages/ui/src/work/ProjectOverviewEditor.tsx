import { MarkdownEditor } from '@fractalsynapse/treeseed/ui/authoring/MarkdownEditor';

export function ProjectOverviewEditor(props: { initial: string; onChange: (value: string) => void }) {
  return <MarkdownEditor {...props} labelId="project-overview-heading" sourceLabel="Overview Markdown" placeholder="Write a project overview…" />;
}
