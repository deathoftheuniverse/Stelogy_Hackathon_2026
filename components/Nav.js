'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export default function Nav({ items }) {
  const p = usePathname();
  return items.map(([href, label, icon]) => {
    const active = href === '/' ? p === '/' : p.startsWith(href);
    return (
      <Link key={href} href={href} className={`nav ${active ? 'active' : ''}`}>
        <span>{icon}</span>
        {label}
      </Link>
    );
  });
}
