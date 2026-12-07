import { useState } from "react";

// Drag-to-reorder for a list of rows (accounts, sidebar sections, status sections, budget line items). This was
// written out by hand in four places. Usage:
//   const drag = useDragReorder((draggedId, targetId) => ...move it...);
//   <div {...drag.rowProps(item.id)} className={`row ${drag.dragging(item.id) ? "is-dragging" : ""} ...`}>
// `rowProps` can take its own handler as a second argument for lists where the move depends on which group the
// row is in (see BudgetModal). Dropping a row on itself, or dropping something that isn't being dragged from
// this list, does nothing.
export function useDragReorder(defaultOnReorder) {
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const reset = () => { setDragId(null); setOverId(null); };

  return {
    dragging: (id) => dragId === id,
    dropTarget: (id) => overId === id && !!dragId && dragId !== id,
    rowProps: (id, onReorder = defaultOnReorder) => ({
      draggable: true,
      onDragStart: () => setDragId(id),
      onDragEnd: reset,
      onDragOver: (event) => { event.preventDefault(); if (id !== overId) setOverId(id); },
      onDrop: (event) => {
        event.preventDefault();
        if (dragId && dragId !== id) onReorder(dragId, id);
        reset();
      },
    }),
  };
}
