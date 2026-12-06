export type NavigationItem = { label: string; href: string };

export function PrimaryNavigation({ items, currentPath, section, label }: {
  items: NavigationItem[];
  currentPath: string;
  section?: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="public-navigation">
      {items.map(({ label, href }) => (
        <a key={href} href={href} aria-current={currentPath === href ? 'page' : section === href ? 'location' : undefined}>{label}</a>
      ))}
    </nav>
  );
}
