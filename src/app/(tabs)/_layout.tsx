import { View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';

import { Bar } from '@/components/bar';
import { useLook } from '@/theme/look';

// The bar shows three of these. The rest are opened from More and keep the bar in sight.
export default function TabLayout() {
  const look = useLook();
  return (
    <View style={{ flex: 1, backgroundColor: look.wall }}>
      <Tabs
        backBehavior="history"
        tabBar={(props) => <Bar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: look.wall },
          // The bar floats over the screen.
          tabBarStyle: { position: 'absolute' },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
        <Tabs.Screen name="more" options={{ title: 'More' }} />
        <Tabs.Screen name="focus" options={{ title: 'Focus timer' }} />
        <Tabs.Screen name="ideas" options={{ title: 'Ideas' }} />
        <Tabs.Screen name="lists" options={{ title: 'Lists' }} />
        <Tabs.Screen name="list/[id]" options={{ title: 'List' }} />
        <Tabs.Screen name="routine" options={{ title: 'Daily routine' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </View>
  );
}
