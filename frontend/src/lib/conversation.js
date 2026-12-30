// RTVI can report a spoken segment again as its playback progresses. Keep one
// transcript entry per agent turn, and one copy of each segment in that entry.
export function addUserMessage(items, text, id) {
  const value = text?.trim();
  if (!value) return items;
  return [...items, { id, role: 'user', text: value }].slice(-30);
}

export function addBotOutput(items, output, id) {
  const text = output?.text?.trim();
  const type = output?.output_type || output?.text_type || output?.aggregated_by;
  if (!text || (type && type !== 'sentence')) return items;

  const previous = items.at(-1);
  const segmentId = output.segment_id;
  if (previous?.role === 'agent') {
    if (segmentId != null && previous.segmentIds?.includes(segmentId)) return items;
    if (previous.segmentTexts?.includes(text)) return items;
    return [...items.slice(0, -1), {
      ...previous,
      text: `${previous.text} ${text}`,
      segmentIds: segmentId == null ? previous.segmentIds : [...previous.segmentIds, segmentId],
      segmentTexts: [...previous.segmentTexts, text],
    }];
  }

  return [...items, {
    id, role: 'agent', text,
    segmentIds: segmentId == null ? [] : [segmentId],
    segmentTexts: [text],
  }].slice(-30);
}
