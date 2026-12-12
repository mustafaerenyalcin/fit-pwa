import React from 'react';

export default function EmptyState({ icon: Icon, title, description, children }) {
  return (
    <div className="dz-empty">
      {Icon && <Icon size={28} aria-hidden="true" />}
      <b>{title}</b>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}
