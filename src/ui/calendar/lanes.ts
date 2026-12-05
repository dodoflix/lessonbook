/** Side-by-side lanes for overlapping blocks of one day column. */
export function layoutLanes(items: { start: number; end: number }[]): { lane: number; lanes: number }[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].start - items[b].start || items[a].end - items[b].end);
  const out = items.map(() => ({ lane: 0, lanes: 1 }));
  let cluster: number[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];
  const close = () => {
    for (const i of cluster) out[i].lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const i of order) {
    if (items[i].start >= clusterEnd) close();
    let lane = laneEnds.findIndex((end) => end <= items[i].start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = items[i].end;
    out[i].lane = lane;
    cluster.push(i);
    clusterEnd = Math.max(clusterEnd, items[i].end);
  }
  close();
  return out;
}
