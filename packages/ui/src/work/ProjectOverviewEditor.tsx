/// <reference types="vite/client" />
import { useEffect, useRef, useState } from 'react';
import { MDXEditor, toolbarPlugin, headingsPlugin, listsPlugin, linkPlugin, linkDialogPlugin, markdownShortcutPlugin,
  UndoRedo, BlockTypeSelect, BoldItalicUnderlineToggles, ListsToggle, CreateLink, Separator } from '@mdxeditor/editor';
import '@mdxeditor/editor/style.css';

const plugins = [
  headingsPlugin(), listsPlugin(), linkPlugin(), linkDialogPlugin(), markdownShortcutPlugin(),
  toolbarPlugin({ toolbarContents: () => <><UndoRedo /><Separator /><BlockTypeSelect /><Separator />
    <BoldItalicUnderlineToggles options={['Bold', 'Italic']} /><ListsToggle options={['bullet', 'number']} /><CreateLink /></> }),
];

export function ProjectOverviewEditor({ initial, onChange }: { initial: string; onChange: (value: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<string>();
  useEffect(() => {
    const editor = root.current?.querySelector('[contenteditable=true]');
    editor?.setAttribute('aria-labelledby', 'project-overview-heading');
  }, []);
  if (source !== undefined) {
    return <div className="project-fields">
      <p role="status">Some formatting couldn’t open in the rich-text editor. You can edit the Markdown source here.</p>
      <label>Overview Markdown<textarea rows={8} value={source} maxLength={262144} onChange={(event) => {
        setSource(event.currentTarget.value);
        onChange(event.currentTarget.value);
      }} /></label>
    </div>;
  }
  return <div ref={root}><MDXEditor className="project-overview-editor" contentEditableClassName="project-prose"
    markdown={initial} onChange={(value, normalized) => { if (!normalized) onChange(value); }} placeholder="Write a project overview…"
    onError={({ source: markdown }) => { setSource(markdown); onChange(markdown); }} suppressHtmlProcessing plugins={plugins} /></div>;
}
