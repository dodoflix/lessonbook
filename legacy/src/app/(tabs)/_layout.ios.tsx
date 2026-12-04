import { router, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useT } from "@/i18n";
import { Icon, TabBarInset } from "@/ui/kit";
import { haptic, PressableScale } from "@/ui/motion";
import { RainbowRing } from "@/ui/rainbow";
import { Shell, TABS } from "@/ui/Shell";
import { SF_SYMBOLS } from "@/ui/symbols";
import { setActiveSection, space, useLayout, useTheme } from "@/ui/theme";

const FAB = 60;
/** UITabBar height without the home-indicator inset (which screens add themselves). */
const BAR = 49;
/** Scroll padding screens add so the last row clears the tab bar and the floating button. */
const BOTTOM_INSET = BAR + FAB + space.lg;

/**
 * iPhone: the system tab bar (UITabBar, Liquid Glass on iOS 26) with SF Symbols, tinted per section, plus a floating
 * "Log lesson" button above it. iPad / landscape (wide): the same sidebar shell as Android and web.
 */
export default function TabsLayout() {
  const { wide } = useLayout();
  return wide ? <Shell /> : <PhoneTabs />;
}

function PhoneTabs() {
  const { c, sections, shadows } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  // Typed routes (.expo/types) only exist after a dev server run; read segments as plain strings so CI typechecks too.
  const segments: string[] = useSegments();

  // Sheets opened from a tab inherit the section the user was last in (the JS shell does this in its TabScreen).
  const current = segments[0] === "(tabs)" ? (segments[1] ?? "index") : null;
  useEffect(() => {
    const tab = TABS.find((x) => x.name === current);
    if (tab) setActiveSection(tab.section);
  }, [current]);

  return (
    <TabBarInset value={BOTTOM_INSET}>
      <View style={{ flex: 1 }}>
        <NativeTabs>
          {TABS.map((tab) => (
            <NativeTabs.Trigger
              key={tab.name}
              name={tab.name}
              disableAutomaticContentInsets
              contentStyle={{ backgroundColor: c.bg }}
            >
              <NativeTabs.Trigger.Icon
                sf={SF_SYMBOLS[tab.icon]}
                selectedColor={sections[tab.section].fg}
              />
              <NativeTabs.Trigger.Label
                selectedStyle={{ color: sections[tab.section].fg }}
              >
                {t(tab.label)}
              </NativeTabs.Trigger.Label>
            </NativeTabs.Trigger>
          ))}
        </NativeTabs>
        {/* Logging isn't a Settings task, and there the button would cover controls. */}
        {current === "settings" ? null : (
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              right: space.lg,
              bottom: insets.bottom + BAR + space.lg,
            }}
          >
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t("common.logLesson")}
              onPress={() => {
                haptic();
                router.push("/log");
              }}
              scaleTo={0.9}
              style={[
                { width: FAB, height: FAB, borderRadius: FAB / 2 },
                shadows.raised,
              ]}
            >
              <RainbowRing
                width={FAB}
                radius={FAB / 2}
                thickness={4}
                fill={c.text}
              >
                <Icon name="plus" size={26} color={c.bg} />
              </RainbowRing>
            </PressableScale>
          </View>
        )}
      </View>
    </TabBarInset>
  );
}
