import { useState, useEffect, useCallback, useRef } from 'react';

export type NavScreenId =
  | 'home'
  | 'confirmation'
  | 'workfloor'
  | 'preview'
  | 'history'
  | 'settings'
  | 'quota';

interface UseNavigationHistoryOptions {
  /** Called whenever a pop/back restores a previous screen. */
  onRestoreScreen: (targetScreen: NavScreenId, fromScreen: NavScreenId) => void;
  /** Optional guard returning true if leaving `currentScreen` requires confirmation. */
  shouldConfirmLeave?: (currentScreen: NavScreenId) => boolean;
  /** Called when `shouldConfirmLeave` returns true; caller can later invoke `forceGoBack()`. */
  onRequestLeaveConfirm?: (currentScreen: NavScreenId) => void;
}

export function useNavigationHistory({
  onRestoreScreen,
  shouldConfirmLeave,
  onRequestLeaveConfirm,
}: UseNavigationHistoryOptions) {
  const [stack, setStack] = useState<NavScreenId[]>(['home']);
  const stackRef = useRef<NavScreenId[]>(['home']);
  const ignorePopCountRef = useRef<number>(0);

  const onRestoreRef = useRef(onRestoreScreen);
  onRestoreRef.current = onRestoreScreen;

  const shouldConfirmRef = useRef(shouldConfirmLeave);
  shouldConfirmRef.current = shouldConfirmLeave;

  const onConfirmRef = useRef(onRequestLeaveConfirm);
  onConfirmRef.current = onRequestLeaveConfirm;

  const currentScreen = stack[stack.length - 1] || 'home';
  const canGoBack = stack.length > 1;

  // Initialize base #home history entry
  useEffect(() => {
    try {
      if (!window.location.hash || window.location.hash === '#') {
        window.history.replaceState({ navScreen: 'home', navDepth: 0 }, '', '#home');
      }
    } catch {
      // Ignore history API errors in restricted environments
    }
  }, []);

  const navigateTo = useCallback((screen: NavScreenId) => {
    const prevStack = stackRef.current;
    const top = prevStack[prevStack.length - 1];
    if (top === screen) return;

    const nextStack = screen === 'home' ? (['home'] as NavScreenId[]) : [...prevStack, screen];
    stackRef.current = nextStack;
    setStack(nextStack);

    try {
      window.history.pushState(
        { navScreen: screen, navDepth: nextStack.length - 1 },
        '',
        `#${screen}`
      );
    } catch {
      // Ignore
    }
  }, []);

  const performPop = useCallback((fromBrowserPop: boolean) => {
    const prevStack = stackRef.current;
    if (prevStack.length <= 1) return;

    const popped = prevStack[prevStack.length - 1];
    const nextStack = prevStack.slice(0, -1);
    const target = nextStack[nextStack.length - 1] || 'home';

    stackRef.current = nextStack;
    setStack(nextStack);
    onRestoreRef.current(target, popped);

    if (!fromBrowserPop) {
      ignorePopCountRef.current += 1;
      try {
        window.history.back();
      } catch {
        ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
      }
    }
  }, []);

  const goBack = useCallback(
    (force = false) => {
      const prevStack = stackRef.current;
      if (prevStack.length <= 1) return;
      const top = prevStack[prevStack.length - 1];

      if (!force && shouldConfirmRef.current?.(top)) {
        onConfirmRef.current?.(top);
        return;
      }
      performPop(false);
    },
    [performPop]
  );

  const resetToHome = useCallback(() => {
    const nextStack: NavScreenId[] = ['home'];
    stackRef.current = nextStack;
    setStack(nextStack);
    try {
      window.history.replaceState({ navScreen: 'home', navDepth: 0 }, '', '#home');
    } catch {
      // Ignore
    }
  }, []);

  // Sync browser Back button / phone back gesture + Alt+Left shortcut
  useEffect(() => {
    const handlePopState = () => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }
      const prevStack = stackRef.current;
      if (prevStack.length <= 1) return;

      const top = prevStack[prevStack.length - 1];
      if (shouldConfirmRef.current?.(top)) {
        // Re-push current state so browser stays on current screen while user decides
        try {
          window.history.pushState(
            { navScreen: top, navDepth: prevStack.length - 1 },
            '',
            `#${top}`
          );
        } catch {
          // Ignore
        }
        onConfirmRef.current?.(top);
        return;
      }
      performPop(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        if (stackRef.current.length > 1) {
          e.preventDefault();
          goBack(false);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [performPop, goBack]);

  return {
    currentScreen,
    canGoBack,
    stack,
    navigateTo,
    goBack,
    resetToHome,
  };
}
