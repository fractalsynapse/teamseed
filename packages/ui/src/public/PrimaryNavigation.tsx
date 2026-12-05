export type NavigationItem = { label: string; href: string };

export function PrimaryNavigation({ items, currentPath, label }: {
  items: NavigationItem[];
  currentPath: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="public-navigation">
      {items.map(({ label, href }) => (
        <a key={href} href={href} aria-current={currentPath === href ? 'page' : undefined}>{label}</a>
      ))}
    </nav>
  );
}
