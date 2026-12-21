import { useMemo } from 'react';
import { noteName } from '@/input/notes';
import type { NodeBodyProps } from '../types';
import { arpSettings } from './processor';
import { arpCycle } from './patterns';

const PREVIEW = [60, 64, 67].map((note) => ({ note, velocity: 1 }));
const MAX_STEPS = 9;

/** Shows one cycle of the pattern for a held C-E-G chord. */
export function ArpBody({ node }: NodeBodyProps) {
  const text = useMemo(() => {
    const settings = arpSettings(node.params);
    if (settings.mode === 'random') return 'random order';
    const cycle = arpCycle(PREVIEW, settings.mode, settings.octaves).map((step) =>
      step.map((n) => noteName(n.note)).join('+'),
    );
    return cycle.length > MAX_STEPS ? `${cycle.slice(0, MAX_STEPS).join(' ')} …` : cycle.join(' ');
  }, [node.params]);
  return (
    <div className="arp-body" data-testid="arp-preview" title="Pattern for a held C-E-G chord">
      <span className="arp-preview-label">CEG →</span> {text}
    </div>
  );
}
