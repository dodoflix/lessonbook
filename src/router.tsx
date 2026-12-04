import { createBrowserRouter } from 'react-router';

import { App } from './App';
import { setRouter } from './nav';

// Vite's base ("/lessonbook/" on Pages, "/" elsewhere) without the trailing slash react-router does not want.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export const router = createBrowserRouter([{ path: '*', element: <App /> }], { basename });
setRouter(router);

// Today lives at "<base>": keep the trailing slash so a reload or offline start stays inside the service worker's scope.
if (basename !== '/') {
  router.subscribe(({ location: l }) => {
    if (l.pathname === basename) history.replaceState(history.state, '', `${basename}/${l.search}${l.hash}`);
  });
}
