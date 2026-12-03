import { Slot, Stack } from 'expo-router';
import { View } from 'react-native';

import { PeopleList } from '@/features/people/PeopleList';
import { useTheme, useLayout } from '@/ui/theme';

export const unstable_settings = { initialRouteName: 'index' };

/** Phone: stack (list → detail with native back). Wide: list pane beside the selected detail; same URLs. */
export default function StudentsLayout() {
  const { c } = useTheme();
  const { wide } = useLayout();
  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        <View style={{ width: 340, borderRightWidth: 1, borderRightColor: c.border }}>
          <PeopleList />
        </View>
        <View style={{ flex: 1 }}>
          <Slot />
        </View>
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        title: '',
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: c.accent,
        headerStyle: { backgroundColor: c.bg },
        contentStyle: { backgroundColor: c.bg },
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
