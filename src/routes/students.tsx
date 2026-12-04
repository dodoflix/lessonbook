import { Outlet } from 'react-router';

import { PagePlaceholder } from './Placeholder';

/** /students layout: the list, plus the detail routes (/students/:id, /students/group/:id) through <Outlet/> (split view >= 1000px is this slice's job). */
export function Students() {
  return (
    <>
      <PagePlaceholder name="Students" section="students" />
      <Outlet />
    </>
  );
}
