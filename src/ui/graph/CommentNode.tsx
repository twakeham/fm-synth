import type { NodeProps } from '@xyflow/react';
import { StickyNote } from 'lucide-react';
import { memo } from 'react';
import { usePatchStoreApi } from '@/state/patchStores';
import type { SynthFlowNode } from './flowAdapter';

export const CommentNode = memo(function CommentNode({
  id,
  data,
  selected,
}: NodeProps<SynthFlowNode>) {
  const store = usePatchStoreApi();
  const text = typeof data.node.data?.['text'] === 'string' ? data.node.data['text'] : '';

  return (
    <div
      className={`comment-node${selected ? ' is-selected' : ''}`}
      data-testid="node-comment"
      data-node-id={id}
    >
      <div className="comment-node-header">
        <StickyNote size={12} aria-hidden="true" />
        Comment
      </div>
      <textarea
        className="comment-node-text nodrag nowheel"
        aria-label="Comment text"
        placeholder="Write a note…"
        value={text}
        onChange={(e) => store.getState().setNodeData(id, { text: e.target.value })}
      />
    </div>
  );
});
