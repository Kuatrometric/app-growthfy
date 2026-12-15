// Markdown simple (párrafos y listas con «- »), siempre como texto: nunca HTML (packages/client/src/proposals/model.js → mdBlocks).
import { mdBlocks } from '@growthfy/client/proposals/model.js';

type Block = { type: 'p'; text: string } | { type: 'ul'; items: string[] };

export function Md({ text, className, empty }: { text: string | null | undefined; className?: string; empty?: string }) {
  const blocks = mdBlocks(text) as Block[];
  return (
    <div className={className}>
      {blocks.map((b, i) => (b.type === 'p' ? <p key={i}>{b.text}</p> : <ul key={i}>{b.items.map((li, k) => <li key={k}>{li}</li>)}</ul>))}
      {!blocks.length && empty && <span className="muted small">{empty}</span>}
    </div>
  );
}
