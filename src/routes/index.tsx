import { Route } from 'react-router';

import { Avatar } from './avatar';
import { Calendar } from './calendar';
import { GroupDetail } from './group-detail';
import { GroupForm } from './group-form';
import { Log } from './log';
import { Money } from './money';
import { Payment } from './payment';
import { Report } from './report';
import { Session } from './session';
import { Settings } from './settings';
import { StudentDetail } from './student-detail';
import { StudentForm } from './student-form';
import { Students } from './students';
import { Today } from './today';

/** Sheet routes: render as a dialog over the page they were opened from (see src/nav.ts). */
export const MODAL_PATHS = ['/log', '/session', '/payment', '/student-form', '/group-form', '/avatar', '/report'] as const;
export const isModalPath = (pathname: string) => MODAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Pages inside the shell (tabs). Owners: see README.md. */
export const pageRoutes = (
  <>
    <Route index element={<Today />} />
    <Route path="calendar" element={<Calendar />} />
    <Route path="students" element={<Students />}>
      <Route path=":id" element={<StudentDetail />} />
      <Route path="group/:id" element={<GroupDetail />} />
    </Route>
    <Route path="money" element={<Money />} />
    <Route path="settings" element={<Settings />} />
  </>
);

export const modalRoutes = (
  <>
    <Route path="log" element={<Log />} />
    <Route path="session" element={<Session />} />
    <Route path="payment" element={<Payment />} />
    <Route path="student-form" element={<StudentForm />} />
    <Route path="group-form" element={<GroupForm />} />
    <Route path="avatar" element={<Avatar />} />
    <Route path="report/:id" element={<Report />} />
  </>
);
