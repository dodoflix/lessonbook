export interface PrintEnv {
  standalone: boolean;
  ios: boolean;
}

/**
 * How a document is printed here. An installed app (standalone) has no browser chrome or back button, so a new tab or a page of its own would trap the user:
 * it (and every iOS browser, where a new tab is just as bad) previews in-app. `window` prints the top document with the app hidden, because iOS prints
 * the page that calls print() even from a frame; everywhere else `frame` prints the preview's iframe alone. Desktop browsers print straight away.
 */
export const printPlan = ({ standalone, ios }: PrintEnv): { preview: boolean; via: 'frame' | 'window' } => ({ preview: standalone || ios, via: ios ? 'window' : 'frame' });
