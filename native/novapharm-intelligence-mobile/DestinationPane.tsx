import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

// Until we know the system preference, present the destination at rest.
// A new selection interrupts the previous transition. Filtering and typing
// never animate the results or lose the focused field.
function useDestinationOffset(destination: string) {
  const [reduceMotion, setReduceMotion] = useState(true);
  const offset = useRef(new Animated.Value(0)).current;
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
    const changed = previous.current !== destination;
    previous.current = destination;
    if (!changed || reduceMotion) {
      offset.setValue(0);
      return;
    }
    offset.setValue(6);
    const transition = Animated.timing(offset, {
      toValue: 0, duration: 210, easing: Easing.bezier(0.2, 0.8, 0.25, 1),
      useNativeDriver: true, isInteraction: false
    });
    transition.start();
    return () => transition.stop();
  }, [destination, reduceMotion, offset]);
  return offset;
}

export function DestinationPane({ destination, children }: React.PropsWithChildren<{ destination: string }>) {
  const offset = useDestinationOffset(destination);
  return (
    <Animated.View style={{ flex: 1, overflow: "hidden", transform: [{ translateY: offset }] }}>
      {children}
    </Animated.View>
  );
}
