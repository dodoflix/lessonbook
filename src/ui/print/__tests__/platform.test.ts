import { printPlan } from '../platform';

describe('printPlan', () => {
  it('prints straight from a desktop browser tab; previews in-app when installed or on any iOS browser', () => {
    expect(printPlan({ standalone: false, ios: false })).toEqual({ preview: false, via: 'frame' });
    expect(printPlan({ standalone: true, ios: false })).toEqual({ preview: true, via: 'frame' }); // installed Chromium, Android, desktop Safari Dock app
    expect(printPlan({ standalone: false, ios: true })).toEqual({ preview: true, via: 'window' }); // Safari tab on iPhone/iPad
    expect(printPlan({ standalone: true, ios: true })).toEqual({ preview: true, via: 'window' }); // home-screen app
  });
});
