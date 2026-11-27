import { motion } from 'framer-motion';

// Liquid Glass Navbar: items = [{ key, label, icon }]
export default function LiquidNavbar({ items, active, onChange }) {
  return (
    <nav className="liquid-nav glass" aria-label="Main navigation">
      {items.map(({ key, label, icon: Icon }) => {
        const on = active === key;
        return (
          <button
            key={key}
            className={on ? 'on' : ''}
            onClick={() => onChange(key)}
            aria-current={on ? 'page' : undefined}
          >
            {on && (
              <motion.span
                layoutId="liquid-pill"
                className="pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              />
            )}
            <motion.span
              className="ico"
              animate={{ y: on ? -2 : 0, scale: on ? 1.1 : 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 25 }}
            >
              <Icon size={22} strokeWidth={2} />
            </motion.span>
            <span className="lbl">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
