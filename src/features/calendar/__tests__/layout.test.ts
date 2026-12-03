import { layoutLanes } from '../layout';

it('gives separate sessions the full width', () => {
  expect(layoutLanes([{ start: 540, end: 600 }, { start: 600, end: 660 }])).toEqual([{ lane: 0, lanes: 1 }, { lane: 0, lanes: 1 }]);
});

it('splits an overlapping cluster into lanes and reuses freed lanes', () => {
  const r = layoutLanes([{ start: 540, end: 660 }, { start: 570, end: 600 }, { start: 600, end: 630 }, { start: 720, end: 780 }]);
  expect(r).toEqual([{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 }]);
});
