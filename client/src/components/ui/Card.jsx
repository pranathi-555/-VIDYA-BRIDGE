export function Card({ children, className = '', padded = true }) {
  const classes = ['card', padded ? 'card-padded' : '', className]
    .filter(Boolean)
    .join(' ');

  return <div className={classes}>{children}</div>;
}
