import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, I18nManager } from "react-native";

// Peer tabs settle vertically. Detail navigation travels along the reading
// direction, with the reverse movement on return to the parent screen.
const tabRoots = new Set(["overview", "workspaces", "sources", "more"]);

// Until we know the system preference, present the destination at rest.
// A new selection interrupts the previous transition. Filtering and typing
// never animate the results or lose the focused field.
function useDestinationOffset(destination: string) {
  const [reduceMotion, setReduceMotion] = useState(true);
  const offset = useRef(new Animated.Value(0)).current;
  const horizontal = useRef(new Animated.Value(0)).current;
  const previous = useRef(destination);

  useEffect(() => {
    let acceptInitial = true;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      acceptInitial = false;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (acceptInitial) setReduceMotion(enabled);
    }).catch(() => { /* Keep the motion-free default if the OS is unavailable. */ });
    return () => {
      acceptInitial = false;
      subscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    const from = previous.current;
    const changed = from !== destination;
    previous.current = destination;
    if (!changed || reduceMotion) {
      offset.setValue(0);
      horizontal.setValue(0);
      return;
    }
    const returning = tabRoots.has(destination);
    const peer = returning && tabRoots.has(from);
    const direction = I18nManager.isRTL ? -1 : 1;
    offset.setValue(peer ? 6 : 0);
    horizontal.setValue(peer ? 0 : direction * (returning ? -14 : 20));
    const transition = Animated.timing(peer ? offset : horizontal, {
      toValue: 0, duration: peer ? 220 : 320, easing: Easing.bezier(0.22, 0.8, 0.24, 1),
      useNativeDriver: true, isInteraction: false
    });
    transition.start();
    return () => transition.stop();
  }, [destination, reduceMotion, offset, horizontal]);
  return { offset, horizontal };
}

export function DestinationPane({ destination, children }: React.PropsWithChildren<{ destination: string }>) {
  const { offset, horizontal } = useDestinationOffset(destination);
  return (
    <Animated.View style={{ flex: 1, overflow: "hidden", transform: [{ translateX: horizontal }, { translateY: offset }] }}>
      {children}
    </Animated.View>
  );
}
