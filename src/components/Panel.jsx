import React from 'react';
import { Card } from './ui.jsx';

/** Card ile aynı; eski ekranların "sub" adını korur */
export default function Panel({ sub, ...rest }) {
  return <Card subtitle={sub} {...rest} />;
}
