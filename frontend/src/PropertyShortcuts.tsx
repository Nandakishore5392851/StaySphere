const shortcuts = [
  { href: "/saved", icon: "♡", title: "Saved for later", description: "Return to listings that caught your eye.", action: "Open saved listings" },
  { href: "/stays", icon: "⌂", title: "Planned stays", description: "Review dates, confirmations, and booking details.", action: "View stays" },
  { href: "/rentals", icon: "↔", title: "Rental arrangements", description: "Continue the conversation and schedule a viewing.", action: "View inquiries" },
  { href: "/account/notifications", icon: "◎", title: "Your notifications", description: "Check confirmations, proposed times, and updates.", action: "Open notifications" },
];

export default function PropertyShortcuts() {
  return <section className="ph-shortcuts" aria-labelledby="shortcuts-title">
    <div className="ph-section-heading"><div><p className="ph-eyebrow">YOUR STAYSPHERE</p><h2 id="shortcuts-title">Pick up where you left off.</h2><p>Listings, stays, and arrangements in one place. Sign in is required for personal data.</p></div></div>
    <div className="ph-shortcut-grid">{shortcuts.map(item => <a className="ph-shortcut" href={item.href} key={item.href}>
      <span className="ph-shortcut-icon" aria-hidden="true">{item.icon}</span>
      <h3>{item.title}</h3><p>{item.description}</p><span className="ph-shortcut-action">{item.action} <span aria-hidden="true">↗</span></span>
    </a>)}</div>
  </section>;
}
