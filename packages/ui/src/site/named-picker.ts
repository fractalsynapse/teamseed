import type { NamedOption } from '@fractalsynapse/treeseed/ui/workspace/NamedPicker';
import { fetchOperation } from './api-client.ts';

export async function selectedOption(request: Request, operation: string, key: string, id: string | null,
  path: Record<string, string> = {}, fixed: Record<string, string> = {}): Promise<NamedOption | undefined> {
  if (!id) return;
  const response = await fetchOperation(request, operation, path, new URLSearchParams({ ...fixed, [key]: id }));
  if (!response.ok) return;
  const { items }: { items: ({ id: string; title: string } | { id: string; displayName: string })[] } = await response.json();
  const [item] = items;
  if (item) return { id: item.id, label: 'title' in item ? item.title : item.displayName };
}
